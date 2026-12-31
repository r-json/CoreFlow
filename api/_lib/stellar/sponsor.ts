import { Asset, Horizon, Keypair, Memo, Operation, StrKey, TransactionBuilder } from '@stellar/stellar-sdk';
import { eq } from 'drizzle-orm';
import { assertNetworkSponsorAllowed, explorerTxUrl, type PlatformConfig } from '../config.js';
import {
  encryptSeedEnvelope,
  type EncryptedSeedBlob,
} from '../crypto/envelope.js';
import { openWalletSeed } from '../crypto/wallet-key.js';
import { ensurePlatformSchema } from '../db/client.js';
import { platformSystemConfig } from '../db/schema.js';

const TESTNET_SPONSOR_CONFIG_KEY = 'testnet_sponsor_v1';
const TESTNET_SPONSOR_AAD = 'system:testnet_sponsor_v1';

interface StoredSponsorRecord {
  publicKey: string;
  encryptedSeedBlob: EncryptedSeedBlob;
  createdAt: string;
}

async function fundViaFriendbot(publicKey: string): Promise<void> {
  const res = await fetch(`https://friendbot.stellar.org/?addr=${encodeURIComponent(publicKey)}`);
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    // Friendbot returns 400 "createAccountAlreadyExist" if already funded — safe to ignore
    if (!body.includes('createAccountAlreadyExist')) {
      throw new Error(`Stellar Testnet Friendbot funding failed (${res.status}): ${body.slice(0, 160)}`);
    }
  }
}

/**
 * Resolves the Stellar Sponsor Treasury secret key safely:
 * - Uses explicit STELLAR_SPONSOR_SECRET env var when configured.
 * - On Stellar Mainnet, NEVER auto-provisions (fails closed).
 * - On Stellar Testnet, lazily creates a Friendbot-funded Sponsor Treasury keypair,
 *   encrypts its 32-byte seed with AES-256-GCM envelope encryption into `platform_system_config`,
 *   and re-funds via Friendbot automatically if a Testnet reset clears it.
 */
export async function resolveEffectiveSponsorSecret(
  config: PlatformConfig,
  opts: { fundTestnetAccount?: (publicKey: string) => Promise<void>; checkTestnetAccountExists?: (publicKey: string) => Promise<boolean> } = {},
): Promise<string> {
  assertNetworkSponsorAllowed(config);

  if (config.stellarSponsorSecret && StrKey.isValidEd25519SecretSeed(config.stellarSponsorSecret)) {
    return config.stellarSponsorSecret;
  }

  if (config.stellarNetwork !== 'testnet') {
    throw new Error('STELLAR_SPONSOR_SECRET must be configured explicitly for Stellar Mainnet.');
  }
  if (!config.databaseUrl || !config.walletEncryptionKey) {
    throw new Error('DATABASE_URL and WALLET_ENCRYPTION_KEY are required for Testnet Sponsor Treasury storage.');
  }

  const db = await ensurePlatformSchema(config.databaseUrl);
  const funder = opts.fundTestnetAccount ?? fundViaFriendbot;

  const loadStored = async (): Promise<{ keypair: Keypair; publicKey: string } | null> => {
    const [row] = await db
      .select()
      .from(platformSystemConfig)
      .where(eq(platformSystemConfig.key, TESTNET_SPONSOR_CONFIG_KEY))
      .limit(1);
    if (!row) return null;
    const rec = row.valueJson as unknown as StoredSponsorRecord;
    if (!rec?.encryptedSeedBlob || !rec?.publicKey) return null;
    const rawSeed = openWalletSeed(rec.encryptedSeedBlob, TESTNET_SPONSOR_AAD, config);
    const kp = keypairFromRawSeed(rawSeed);
    rawSeed.fill(0);
    return { keypair: kp, publicKey: rec.publicKey };
  };

  let stored = await loadStored();
  if (!stored) {
    const fresh = Keypair.random();
    await funder(fresh.publicKey());
    const rawSeed = fresh.rawSecretKey();
    const encryptedSeedBlob = encryptSeedEnvelope(
      new Uint8Array(rawSeed),
      TESTNET_SPONSOR_AAD,
      config.walletEncryptionKey,
      config.walletEncryptionKeyVersion,
    );
    rawSeed.fill(0);

    const record: StoredSponsorRecord = {
      publicKey: fresh.publicKey(),
      encryptedSeedBlob,
      createdAt: new Date().toISOString(),
    };
    await db
      .insert(platformSystemConfig)
      .values({
        key: TESTNET_SPONSOR_CONFIG_KEY,
        valueJson: record as unknown as Record<string, unknown>,
      })
      .onConflictDoNothing();

    // Re-read the winning row in case two cold starts raced simultaneously
    stored = (await loadStored()) ?? { keypair: fresh, publicKey: fresh.publicKey() };
  } else {
    // Self-heal if Stellar Testnet was periodically reset
    const checkExists =
      opts.checkTestnetAccountExists ??
      (async (pub: string) => {
        try {
          const server = new Horizon.Server(config.stellarHorizonUrl);
          await server.loadAccount(pub);
          return true;
        } catch (err) {
          if (isNotFoundError(err)) return false;
          return true;
        }
      });
    const exists = await checkExists(stored.publicKey);
    if (!exists) {
      await funder(stored.publicKey);
    }
  }

  return stored.keypair.secret();
}

export interface SponsorProvisionInput {
  userKeypair: Keypair;
  commitmentHashHex: string;
}

export interface WalletRegistrationInput {
  userPublicKey: string;
  commitmentHashHex: string;
}

export interface SponsorProvisionResult {
  txHash: string;
  ledger: number;
  explorerUrl: string;
  sponsorPublicKey: string;
  network: 'testnet' | 'mainnet';
  registrationMode: 'CAP33_SPONSORED_CREATE' | 'VARIAL_REGISTRATION_PAYMENT' | 'VARIAL_TESTNET_ACTIVATE' | 'VARIAL_COMMITMENT_ANCHOR' | 'RECOVERED_EXISTING_TX';
}

export interface SponsorTransport {
  submitSponsoredCreateAccount(input: SponsorProvisionInput, config: PlatformConfig): Promise<SponsorProvisionResult>;
  submitWalletRegistrationTx(input: WalletRegistrationInput, config: PlatformConfig): Promise<SponsorProvisionResult>;
  /** Finds a signup transaction that already landed for this wallet, so a retry does not repeat it. */
  findExistingRegistration?(
    input: WalletRegistrationInput,
    config: PlatformConfig,
  ): Promise<SponsorProvisionResult | null>;
}

interface HistoryTransaction {
  hash: string;
  source_account: string;
  memo_type: string;
  memo?: string;
}

/**
 * Picks the signup transaction out of an account's history. The commitment is public once on-chain,
 * so the source must also be our sponsor: anyone could copy the memo into their own transaction.
 */
export function findRegistrationInHistory<T extends HistoryTransaction>(
  history: T[],
  commitmentHashHex: string,
  sponsorPublicKey: string,
): T | undefined {
  const memo = Buffer.from(commitmentHashHex, 'hex').toString('base64');
  return history.find(
    (tx) => tx.source_account === sponsorPublicKey && tx.memo_type === 'hash' && tx.memo === memo,
  );
}

function isBadSequenceError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { response?: { data?: { extras?: { result_codes?: { transaction?: string } } } }; message?: string };
  const txCode = anyErr.response?.data?.extras?.result_codes?.transaction;
  if (txCode === 'tx_bad_seq') return true;
  return typeof anyErr.message === 'string' && anyErr.message.includes('tx_bad_seq');
}

function isNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { response?: { status?: number }; status?: number };
  return anyErr.response?.status === 404 || anyErr.status === 404;
}

function formatHorizonError(err: unknown): string {
  if (err && typeof err === 'object') {
    const anyErr = err as { response?: { data?: { title?: string; extras?: { result_codes?: unknown } } }; message?: string };
    const codes = anyErr.response?.data?.extras?.result_codes;
    if (codes) {
      return `Stellar Horizon rejected transaction: ${JSON.stringify(codes)}`;
    }
    if (anyErr.message) return anyErr.message;
  }
  return String(err);
}

/**
 * Default live Stellar Horizon Sponsor Transport.
 * Guarantees EVERY account creation (both Google and Varial) logs a verifiable Stellar transaction:
 * - Google signups: atomic CAP-33 sponsored `createAccount(0 XLM)` + `Memo.hash(commitment)`.
 * - Varial signups: server-sponsored on-chain registration transaction with `Memo.hash(commitment)`
 *   (0.0000001 XLM marker to an existing G... account, Testnet 1 XLM activation for an unfunded Testnet
 *   Varial account, or sponsor-anchored commitment on Mainnet if unfunded so bots cannot drain XLM).
 */
export const liveHorizonSponsorTransport: SponsorTransport = {
  async findExistingRegistration(input, config) {
    const sponsorPublicKey = Keypair.fromSecret(config.stellarSponsorSecret).publicKey();
    const server = new Horizon.Server(config.stellarHorizonUrl);
    try {
      const page = await server.transactions().forAccount(input.userPublicKey).order('desc').limit(200).call();
      const tx = findRegistrationInHistory(page.records, input.commitmentHashHex, sponsorPublicKey);
      if (!tx) return null;
      return {
        txHash: tx.hash,
        ledger: tx.ledger_attr,
        explorerUrl: explorerTxUrl(config.stellarNetwork, tx.hash),
        sponsorPublicKey,
        network: config.stellarNetwork,
        registrationMode: 'RECOVERED_EXISTING_TX',
      };
    } catch (err) {
      if (isNotFoundError(err)) return null; // The account does not exist yet.
      throw new Error(formatHorizonError(err));
    }
  },

  async submitSponsoredCreateAccount(
    input: SponsorProvisionInput,
    config: PlatformConfig,
  ): Promise<SponsorProvisionResult> {
    assertNetworkSponsorAllowed(config);

    if (!config.stellarSponsorSecret || !StrKey.isValidEd25519SecretSeed(config.stellarSponsorSecret)) {
      throw new Error('STELLAR_SPONSOR_SECRET is missing or not a valid Stellar S... secret seed.');
    }
    if (!/^[0-9a-fA-F]{64}$/.test(input.commitmentHashHex)) {
      throw new Error('commitmentHashHex must be a 32-byte (64-char) hex SHA-256 digest.');
    }

    const sponsorKeypair = Keypair.fromSecret(config.stellarSponsorSecret);
    const server = new Horizon.Server(config.stellarHorizonUrl);

    let lastError: unknown;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const sponsorAccount = await server.loadAccount(sponsorKeypair.publicKey());
        const baseFee = await server.fetchBaseFee();
        const perOpFee = Math.max(baseFee, 500);

        const tx = new TransactionBuilder(sponsorAccount, {
          fee: String(perOpFee),
          networkPassphrase: config.stellarNetworkPassphrase,
        })
          .addOperation(
            Operation.beginSponsoringFutureReserves({
              sponsoredId: input.userKeypair.publicKey(),
            }),
          )
          .addOperation(
            Operation.createAccount({
              destination: input.userKeypair.publicKey(),
              startingBalance: '0',
            }),
          )
          .addOperation(
            Operation.endSponsoringFutureReserves({
              source: input.userKeypair.publicKey(),
            }),
          )
          .addMemo(Memo.hash(input.commitmentHashHex))
          .setTimeout(60)
          .build();

        tx.sign(sponsorKeypair, input.userKeypair);

        const submitted = await server.submitTransaction(tx);
        const txHash = submitted.hash;
        const ledger = typeof submitted.ledger === 'number' ? submitted.ledger : Number(submitted.ledger ?? 0);

        return {
          txHash,
          ledger,
          explorerUrl: explorerTxUrl(config.stellarNetwork, txHash),
          sponsorPublicKey: sponsorKeypair.publicKey(),
          network: config.stellarNetwork,
          registrationMode: 'CAP33_SPONSORED_CREATE',
        };
      } catch (err) {
        lastError = err;
        if (isBadSequenceError(err) && attempt < 3) {
          continue;
        }
        throw new Error(formatHorizonError(err));
      }
    }

    throw new Error(formatHorizonError(lastError));
  },

  async submitWalletRegistrationTx(
    input: WalletRegistrationInput,
    config: PlatformConfig,
  ): Promise<SponsorProvisionResult> {
    assertNetworkSponsorAllowed(config);

    if (!config.stellarSponsorSecret || !StrKey.isValidEd25519SecretSeed(config.stellarSponsorSecret)) {
      throw new Error('STELLAR_SPONSOR_SECRET is missing or not a valid Stellar S... secret seed.');
    }
    if (!StrKey.isValidEd25519PublicKey(input.userPublicKey)) {
      throw new Error('userPublicKey must be a valid Stellar G... public key.');
    }
    if (!/^[0-9a-fA-F]{64}$/.test(input.commitmentHashHex)) {
      throw new Error('commitmentHashHex must be a 32-byte (64-char) hex SHA-256 digest.');
    }

    const sponsorKeypair = Keypair.fromSecret(config.stellarSponsorSecret);
    const server = new Horizon.Server(config.stellarHorizonUrl);

    // Check whether the Varial user's G... account already exists on the configured network
    let accountExists = false;
    try {
      await server.loadAccount(input.userPublicKey);
      accountExists = true;
    } catch (err) {
      if (isNotFoundError(err)) {
        accountExists = false;
      } else {
        throw new Error(formatHorizonError(err));
      }
    }

    let lastError: unknown;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const sponsorAccount = await server.loadAccount(sponsorKeypair.publicKey());
        const baseFee = await server.fetchBaseFee();
        const perOpFee = Math.max(baseFee, 500);

        const builder = new TransactionBuilder(sponsorAccount, {
          fee: String(perOpFee),
          networkPassphrase: config.stellarNetworkPassphrase,
        });

        let registrationMode: SponsorProvisionResult['registrationMode'];
        if (accountExists) {
          // 1 stroop marker directly links Sponsor Treasury -> User's Varial G... account + Memo.hash
          builder.addOperation(
            Operation.payment({
              destination: input.userPublicKey,
              asset: Asset.native(),
              amount: '0.0000001',
            }),
          );
          registrationMode = 'VARIAL_REGISTRATION_PAYMENT';
        } else if (config.stellarNetwork === 'testnet') {
          // Activate fresh Testnet Varial account cleanly with minimum 1 XLM + Memo.hash proof
          builder.addOperation(
            Operation.createAccount({
              destination: input.userPublicKey,
              startingBalance: '1',
            }),
          );
          registrationMode = 'VARIAL_TESTNET_ACTIVATE';
        } else {
          // Mainnet anti-drain guard: never gift 1 XLM to arbitrary unfunded accounts; anchor commitment on-chain
          builder.addOperation(
            Operation.payment({
              destination: sponsorKeypair.publicKey(),
              asset: Asset.native(),
              amount: '0.0000001',
            }),
          );
          registrationMode = 'VARIAL_COMMITMENT_ANCHOR';
        }

        const tx = builder.addMemo(Memo.hash(input.commitmentHashHex)).setTimeout(60).build();
        tx.sign(sponsorKeypair);

        const submitted = await server.submitTransaction(tx);
        const txHash = submitted.hash;
        const ledger = typeof submitted.ledger === 'number' ? submitted.ledger : Number(submitted.ledger ?? 0);

        return {
          txHash,
          ledger,
          explorerUrl: explorerTxUrl(config.stellarNetwork, txHash),
          sponsorPublicKey: sponsorKeypair.publicKey(),
          network: config.stellarNetwork,
          registrationMode,
        };
      } catch (err) {
        lastError = err;
        if (isBadSequenceError(err) && attempt < 3) {
          continue;
        }
        throw new Error(formatHorizonError(err));
      }
    }

    throw new Error(formatHorizonError(lastError));
  },
};

export function validateStellarAddress(address: string): { valid: boolean; accountType?: 'CLASSIC_G' | 'SOROBAN_SMART_C' } {
  const trimmed = address.trim();
  if (StrKey.isValidEd25519PublicKey(trimmed)) {
    return { valid: true, accountType: 'CLASSIC_G' };
  }
  if (StrKey.isValidContract(trimmed)) {
    return { valid: true, accountType: 'SOROBAN_SMART_C' };
  }
  return { valid: false };
}

export function keypairFromRawSeed(rawSeed: Uint8Array): Keypair {
  if (rawSeed.length !== 32) {
    throw new Error('Stellar Ed25519 raw seed must be 32 bytes.');
  }
  return Keypair.fromRawEd25519Seed(Buffer.from(rawSeed));
}
