import { randomBytes } from 'node:crypto';
import { Keypair } from '@stellar/stellar-sdk';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { createGisNonceChallenge, parseAndVerifyGisNonce, verifyGoogleIdToken } from '../_lib/auth/google.js';
import { getPlatformConfig } from '../_lib/config.js';
import {
  computeSignupCommitment,
  decryptSeedEnvelope,
  encryptSeedEnvelope,
  pkceCodeChallenge,
  sha256Hex,
  signPayload,
  signSep53Message,
  verifySep53Signature,
  verifySignedPayload,
} from '../_lib/crypto/envelope.js';

describe('envelope encryption & privacy commitments', () => {
  const kek = randomBytes(32).toString('hex');

  it('encrypts and decrypts a 32-byte Stellar seed cleanly with AAD binding', () => {
    const seed = randomBytes(32);
    const aad = 'usr_abc123:GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
    const blob = encryptSeedEnvelope(seed, aad, kek, 'v1');

    expect(blob.alg).toBe('AES-256-GCM-ENVELOPE');
    expect(blob.keyVersion).toBe('v1');
    expect(blob.ciphertext).not.toContain(seed.toString('hex'));

    const recovered = decryptSeedEnvelope(blob, aad, kek);
    expect(Buffer.from(recovered).equals(seed)).toBe(true);
  });

  it('fails closed when AAD context, ciphertext, or KEK is tampered', () => {
    const seed = randomBytes(32);
    const aad = 'usr_1:GTEST1';
    const blob = encryptSeedEnvelope(seed, aad, kek, 'v1');

    expect(() => decryptSeedEnvelope(blob, 'usr_2:GTEST1', kek)).toThrow();
    expect(() => decryptSeedEnvelope(blob, aad, randomBytes(32).toString('hex'))).toThrow();

    const tamperedBytes = Buffer.from(blob.ciphertext, 'base64');
    tamperedBytes[0] = tamperedBytes[0]! ^ 0xff;
    expect(() =>
      decryptSeedEnvelope({ ...blob, ciphertext: tamperedBytes.toString('base64') }, aad, kek),
    ).toThrow();
  });

  it('computes deterministic, non-PII 32-byte signup commitments', () => {
    const c1 = computeSignupCommitment('usr_123', 'salt_abc');
    const c2 = computeSignupCommitment('usr_123', 'salt_abc');
    const c3 = computeSignupCommitment('usr_123', 'salt_different');
    expect(c1).toMatch(/^[0-9a-f]{64}$/);
    expect(c1).toBe(c2);
    expect(c1).not.toBe(c3);
  });

  it('generates valid PKCE S256 challenges and tamper-proof signed OAuth state cookies', () => {
    const challenge = pkceCodeChallenge('test-verifier-123');
    expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const signed = signPayload(JSON.stringify({ state: 'xyz', ok: true }), 'super-secret');
    expect(verifySignedPayload<{ state: string; ok: boolean }>(signed, 'super-secret')).toEqual({
      state: 'xyz',
      ok: true,
    });
    expect(verifySignedPayload(signed, 'wrong-secret')).toBeNull();
    expect(verifySignedPayload(`${signed}tamper`, 'super-secret')).toBeNull();
  });

  it('verifies Protocol 30 FIPS 204 ML-DSA-65 key/sig byte sizes and strict context separation', () => {
    const seed = randomBytes(32);
    const { publicKey, secretKey } = ml_dsa65.keygen(seed);
    expect(publicKey.length).toBe(1952);
    expect(sha256Hex(publicKey)).toMatch(/^[0-9a-f]{64}$/);

    const msg = randomBytes(32);
    const ctx = new TextEncoder().encode('coreflow-pq/v1');
    const sig = ml_dsa65.sign(msg, secretKey, { context: ctx });
    expect(sig.length).toBe(3309);

    expect(ml_dsa65.verify(sig, msg, publicKey, { context: ctx })).toBe(true);
    // Pitfall #2 from stellar-post-quantum: context mismatch must always fail
    expect(ml_dsa65.verify(sig, msg, publicKey, { context: new Uint8Array() })).toBe(false);
    // Single-bit payload tamper must always fail
    const badMsg = Buffer.from(msg);
    badMsg[0] = badMsg[0]! ^ 1;
    expect(ml_dsa65.verify(sig, badMsg, publicKey, { context: ctx })).toBe(false);
  });

  it('verifies SEP-53 signed messages for Varial wallet auth and rejects tamper/wrong key', () => {
    const kp = Keypair.random();
    const other = Keypair.random();
    const message = 'coreflow.asia requests authentication via SEP-53.\nNonce: abc123';
    const sigB64 = signSep53Message(message, kp);

    expect(verifySep53Signature(message, sigB64, kp.publicKey())).toBe(true);
    expect(verifySep53Signature(`${message}!`, sigB64, kp.publicKey())).toBe(false);
    expect(verifySep53Signature(message, sigB64, other.publicKey())).toBe(false);
    expect(verifySep53Signature(message, 'not-valid-base64', kp.publicKey())).toBe(false);
  });

  it('verifies Google Identity Services RS256 ID tokens with nonce binding and rejects mismatch/unverified', async () => {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const jwk = await exportJWK(publicKey);
    jwk.kid = 'test-google-key-1';
    jwk.alg = 'RS256';
    const localJwks = createLocalJWKSet({ keys: [jwk] });

    const cfg = getPlatformConfig({
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      GOOGLE_CLIENT_ID: '12345.apps.googleusercontent.com',
      SESSION_SECRET: randomBytes(32).toString('hex'),
    });
    expect(cfg.googleAuthMode).toBe('gis');

    const challenge = createGisNonceChallenge(cfg);
    expect(parseAndVerifyGisNonce(challenge.signedNonceCookie, cfg)?.nonce).toBe(challenge.nonce);

    const validJwt = await new SignJWT({
      sub: 'google-sub-gis-1',
      email: 'builder@coreflow.asia',
      email_verified: true,
      name: 'CoreFlow Builder',
      nonce: challenge.nonce,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-google-key-1' })
      .setIssuer('https://accounts.google.com')
      .setAudience('12345.apps.googleusercontent.com')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);

    const verified = await verifyGoogleIdToken(validJwt, cfg, {
      expectedNonce: challenge.nonce,
      keySet: localJwks,
    });
    expect(verified.email).toBe('builder@coreflow.asia');
    expect(verified.googleSub).toBe('google-sub-gis-1');

    // Wrong nonce must be rejected
    await expect(
      verifyGoogleIdToken(validJwt, cfg, { expectedNonce: 'wrong-nonce', keySet: localJwks }),
    ).rejects.toThrow(/nonce mismatch/i);

    // Unverified email must be rejected
    const unverifiedJwt = await new SignJWT({
      sub: 'google-sub-gis-2',
      email: 'unverified@example.com',
      email_verified: false,
      nonce: challenge.nonce,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-google-key-1' })
      .setIssuer('https://accounts.google.com')
      .setAudience('12345.apps.googleusercontent.com')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);

    await expect(
      verifyGoogleIdToken(unverifiedJwt, cfg, { expectedNonce: challenge.nonce, keySet: localJwks }),
    ).rejects.toThrow(/must be verified/i);
  });
});
