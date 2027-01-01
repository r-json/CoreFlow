import { Asset, Keypair, Networks, Operation, StrKey, TransactionBuilder } from '@stellar/stellar-sdk';
import { eq } from 'drizzle-orm';
import { assertNetworkSponsorAllowed, explorerTxUrl, type PlatformConfig } from '../config.js';
import {
  encryptSeedEnvelope,
  type EncryptedSeedBlob,
} from '../crypto/envelope.js';
import { openWalletSeed } from '../crypto/wallet-key.js';
import { ensurePlatformSchema } from '../db/client.js';
import { platformSystemConfig } from '../db/schema.js';
import {
  formatHorizonError,
  horizonServer,
  isNotFoundError,
  settleTransaction,
  submitFromTreasury,
} from './treasury.js';

export const TESTNET_SPONSOR_CONFIG_KEY = 'testnet_sponsor_v1';
export const TESTNET_SPONSOR_AAD = 'system:testnet_sponsor_v1';

export interface StoredSponsorRecord {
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

/** The treasury's public address: from the configured key, or else from the stored Testnet record. Creates nothing. */
export async function sponsorPublicKey(config: PlatformConfig): Promise<string | null> {
  if (StrKey.isValidEd25519SecretSeed(config.stellarSponsorSecret)) {
    return Keypair.fromSecret(config.stellarSponsorSecret).publicKey();
  }
  const db = await ensurePlatformSchema(config.databaseUrl);
  const [row] = await db
    .select()
    .from(platformSystemConfig)
    .where(eq(platformSystemConfig.key, TESTNET_SPONSOR_CONFIG_KEY));
  return (row?.valueJson as unknown as StoredSponsorRecord | undefined)?.publicKey ?? null;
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
          await horizonServer(config).loadAccount(pub);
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
  /** Must store the signed transaction. It is sent only after this resolves. */
  onSigned?: (xdr: string) => Promise<void>;
}

export interface WalletRegistrationInput {
  userPublicKey: string;
  commitmentHashHex: string;
  onSigned?: (xdr: string) => Promise<void>;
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
  /** Finds out what became of a saved transaction. Null means it never landed and never will. */
  settle?(xdr: string, config: PlatformConfig): Promise<SponsorProvisionResult | null>;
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

const landedResult = (
  tx: { hash: string; ledger: number },
  sponsorPublicKey: string,
  registrationMode: SponsorProvisionResult['registrationMode'],
  config: PlatformConfig,
): SponsorProvisionResult => ({
  txHash: tx.hash,
  ledger: tx.ledger,
  explorerUrl: explorerTxUrl(config.stellarNetwork, tx.hash),
  sponsorPublicKey,
  network: config.stellarNetwork,
  registrationMode,
});

/**
 * Default live Stellar Horizon Sponsor Transport.
 * Guarantees EVERY account creation (both Google and Varial) logs a verifiable Stellar transaction:
 * - Google signups: atomic CAP-33 sponsored `createAccount(0 XLM)` + `Memo.hash(commitment)`.
 * - Varial signups: server-sponsored on-chain registration transaction with `Memo.hash(commitment)`
 *   (0.0000001 XLM marker to an existing G... account, Testnet 1 XLM activation for an unfunded Testnet
 *   Varial account, or sponsor-anchored commitment on Mainnet if unfunded so bots cannot drain XLM).
 */
export const liveHorizonSponsorTransport: SponsorTransport = {
  async settle(xdr, config) {
    const landed = await settleTransaction(xdr, config);
    if (!landed) return null;
    const tx = TransactionBuilder.fromXDR(xdr, config.stellarNetworkPassphrase);
    const source = 'source' in tx ? tx.source : tx.feeSource;
    return landedResult(landed, source, 'RECOVERED_EXISTING_TX', config);
  },

  async findExistingRegistration(input, config) {
    const sponsorPublicKey = Keypair.fromSecret(config.stellarSponsorSecret).publicKey();
    try {
      const page = await horizonServer(config).transactions().forAccount(input.userPublicKey).order('desc').limit(200).call();
      const tx = findRegistrationInHistory(page.records, input.commitmentHashHex, sponsorPublicKey);
      return tx
        ? landedResult({ hash: tx.hash, ledger: tx.ledger_attr }, sponsorPublicKey, 'RECOVERED_EXISTING_TX', config)
        : null;
    } catch (err) {
      if (isNotFoundError(err)) return null; // The account does not exist yet.
      throw new Error(formatHorizonError(err));
    }
  },

  async submitSponsoredCreateAccount(input, config) {
    const user = input.userKeypair.publicKey();
    const sent = await submitFromTreasury(
      {
        ...input,
        coSigner: input.userKeypair,
        addOperations: (builder) =>
          builder
            .addOperation(Operation.beginSponsoringFutureReserves({ sponsoredId: user }))
            .addOperation(Operation.createAccount({ destination: user, startingBalance: '0' }))
            .addOperation(Operation.endSponsoringFutureReserves({ source: user })),
      },
      config,
    );
    return landedResult(sent, sent.sponsorPublicKey, 'CAP33_SPONSORED_CREATE', config);
  },

  async submitWalletRegistrationTx(input, config) {
    if (!StrKey.isValidEd25519PublicKey(input.userPublicKey)) {
      throw new Error('userPublicKey must be a valid Stellar G... public key.');
    }
    let accountExists = true;
    try {
      await horizonServer(config).loadAccount(input.userPublicKey);
    } catch (err) {
      if (!isNotFoundError(err)) throw new Error(formatHorizonError(err));
      accountExists = false;
    }

    const activate = !accountExists && config.stellarNetworkPassphrase === Networks.TESTNET;
    const sent = await submitFromTreasury(
      {
        ...input,
        addOperations: (builder, sponsorPublicKey) =>
          builder.addOperation(
            activate
              ? // A fresh Testnet account starts with the 1 XLM it needs to exist.
                Operation.createAccount({ destination: input.userPublicKey, startingBalance: '1' })
              : // One stroop links the treasury to the account. On Mainnet an account that does not exist
                // gets nothing, so bots cannot drain the treasury: the record goes to the treasury itself.
                Operation.payment({
                  destination: accountExists ? input.userPublicKey : sponsorPublicKey,
                  asset: Asset.native(),
                  amount: '0.0000001',
                }),
          ),
      },
      config,
    );
    const mode = accountExists ? 'VARIAL_REGISTRATION_PAYMENT' : activate ? 'VARIAL_TESTNET_ACTIVATE' : 'VARIAL_COMMITMENT_ANCHOR';
    return landedResult(sent, sent.sponsorPublicKey, mode, config);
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
