import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Keypair, StrKey } from '@stellar/stellar-sdk';

const SEP53_PREFIX = 'Stellar Signed Message:\n';

/**
 * Verifies a SEP-53 signed message produced by Varial (@stellar/varial-sdk) or `stellar message sign`.
 * Per SEP-53: digest = SHA-256(UTF8("Stellar Signed Message:\n" + message)), signed with Ed25519.
 */
export function verifySep53Signature(message: string, base64Signature: string, stellarPublicKey: string): boolean {
  if (!StrKey.isValidEd25519PublicKey(stellarPublicKey)) return false;
  const sigBytes = Buffer.from(base64Signature.trim(), 'base64');
  if (sigBytes.length !== 64) return false;
  const digest = createHash('sha256').update(`${SEP53_PREFIX}${message}`, 'utf8').digest();
  try {
    const kp = Keypair.fromPublicKey(stellarPublicKey);
    return kp.verify(digest, sigBytes);
  } catch {
    return false;
  }
}

/**
 * Signs a message according to SEP-53 (used in unit/integration tests and CLI parity checks).
 */
export function signSep53Message(message: string, keypair: Keypair): string {
  const digest = createHash('sha256').update(`${SEP53_PREFIX}${message}`, 'utf8').digest();
  return Buffer.from(keypair.sign(digest)).toString('base64');
}

export interface EncryptedSeedBlob {
  keyVersion: string;
  alg: 'AES-256-GCM-ENVELOPE';
  wrappedDek: string; // base64
  wrapIv: string; // base64 (12 bytes)
  wrapTag: string; // base64 (16 bytes)
  ciphertext: string; // base64
  cipherIv: string; // base64 (12 bytes)
  cipherTag: string; // base64 (16 bytes)
}

function parseKek(kekHex: string): Buffer {
  const clean = kekHex.trim();
  if (!/^[0-9a-fA-F]{64}$/.test(clean)) {
    throw new Error('WALLET_ENCRYPTION_KEY must be exactly 64 hex characters (32 bytes).');
  }
  return Buffer.from(clean, 'hex');
}

/**
 * Envelope-encrypts a sensitive secret payload (e.g. 32-byte Stellar Ed25519 or ML-DSA seed)
 * using a fresh per-wallet 256-bit DEK wrapped by the versioned server KEK.
 */
export function encryptSeedEnvelope(
  secretBytes: Uint8Array,
  aadContext: string,
  kekHex: string,
  keyVersion = 'v1',
): EncryptedSeedBlob {
  const kek = parseKek(kekHex);
  const dek = randomBytes(32);

  try {
    const cipherIv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', dek, cipherIv);
    cipher.setAAD(Buffer.from(`seed:${keyVersion}:${aadContext}`, 'utf8'));
    const ciphertext = Buffer.concat([cipher.update(secretBytes), cipher.final()]);
    const cipherTag = cipher.getAuthTag();

    const wrapIv = randomBytes(12);
    const wrapCipher = createCipheriv('aes-256-gcm', kek, wrapIv);
    wrapCipher.setAAD(Buffer.from(`dek:${keyVersion}:${aadContext}`, 'utf8'));
    const wrappedDek = Buffer.concat([wrapCipher.update(dek), wrapCipher.final()]);
    const wrapTag = wrapCipher.getAuthTag();

    return {
      keyVersion,
      alg: 'AES-256-GCM-ENVELOPE',
      wrappedDek: wrappedDek.toString('base64'),
      wrapIv: wrapIv.toString('base64'),
      wrapTag: wrapTag.toString('base64'),
      ciphertext: ciphertext.toString('base64'),
      cipherIv: cipherIv.toString('base64'),
      cipherTag: cipherTag.toString('base64'),
    };
  } finally {
    dek.fill(0);
    kek.fill(0);
  }
}

/**
 * Unwraps the DEK and decrypts the protected seed bytes. Fails closed on any AAD/tag tamper.
 */
export function decryptSeedEnvelope(blob: EncryptedSeedBlob, aadContext: string, kekHex: string): Uint8Array {
  const kek = parseKek(kekHex);
  let dek: Buffer | null = null;
  try {
    const wrapDecipher = createDecipheriv('aes-256-gcm', kek, Buffer.from(blob.wrapIv, 'base64'));
    wrapDecipher.setAAD(Buffer.from(`dek:${blob.keyVersion}:${aadContext}`, 'utf8'));
    wrapDecipher.setAuthTag(Buffer.from(blob.wrapTag, 'base64'));
    dek = Buffer.concat([wrapDecipher.update(Buffer.from(blob.wrappedDek, 'base64')), wrapDecipher.final()]);

    const decipher = createDecipheriv('aes-256-gcm', dek, Buffer.from(blob.cipherIv, 'base64'));
    decipher.setAAD(Buffer.from(`seed:${blob.keyVersion}:${aadContext}`, 'utf8'));
    decipher.setAuthTag(Buffer.from(blob.cipherTag, 'base64'));
    const plaintext = Buffer.concat([decipher.update(Buffer.from(blob.ciphertext, 'base64')), decipher.final()]);
    return new Uint8Array(plaintext);
  } finally {
    kek.fill(0);
    if (dek) dek.fill(0);
  }
}

export function sha256Hex(input: string | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

/**
 * Computes a privacy-preserving 32-byte on-chain signup commitment.
 * Never embeds raw email PII on the public Stellar ledger so user Right to Erasure holds.
 */
export function computeSignupCommitment(userId: string, perUserSalt: string): string {
  return sha256Hex(`coreflow:signup:v1:${userId}:${perUserSalt}`);
}

export function hashSessionToken(rawToken: string, sessionSecret: string): string {
  return createHmac('sha256', sessionSecret).update(rawToken).digest('hex');
}

export function generateOpaqueToken(numBytes = 32): string {
  return randomBytes(numBytes).toString('base64url');
}

export function generateId(prefix: string): string {
  return `${prefix}_${randomBytes(12).toString('hex')}`;
}

export function pkceCodeChallenge(codeVerifier: string): string {
  return createHash('sha256').update(codeVerifier, 'ascii').digest('base64url');
}

export function signPayload(payloadJson: string, secret: string): string {
  const b64 = Buffer.from(payloadJson, 'utf8').toString('base64url');
  const mac = createHmac('sha256', secret).update(b64).digest('base64url');
  return `${b64}.${mac}`;
}

export function verifySignedPayload<T>(token: string, secret: string): T | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [b64, mac] = parts;
  if (!b64 || !mac) return null;
  const expected = createHmac('sha256', secret).update(b64).digest('base64url');
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function timingSafeEqualsString(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}
