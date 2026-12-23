import { sha256, toHex } from '@coreflow/sdk';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';

export interface MlDsa65SandboxKeypair {
  seedHex: string;
  publicKey: Uint8Array;
  secretKey: Uint8Array;
  publicKeyBytes: number;
  publicKeyPreviewHex: string;
  publicKeySha256Hex: string;
}

export interface MlDsa65VerificationDemo {
  signatureBytes: number;
  signaturePreviewHex: string;
  context: string;
  validSignaturePassed: boolean;
  tamperedBitRejected: boolean;
  contextMismatchRejected: boolean;
  elapsedMs: number;
}

/**
 * Generates a real NIST FIPS 204 ML-DSA-65 keypair purely in browser memory
 * from a 32-byte cryptographically random seed (Protocol 30 / CAP-87 compatible).
 * The secret seed never leaves the browser.
 */
export function generateMlDsa65SandboxKeypair(): MlDsa65SandboxKeypair {
  const seed = crypto.getRandomValues(new Uint8Array(32));
  const { publicKey, secretKey } = ml_dsa65.keygen(seed);
  const publicKeySha256Hex = toHex(sha256(publicKey));
  const preview = toHex(publicKey.slice(0, 24));
  return {
    seedHex: toHex(seed),
    publicKey,
    secretKey,
    publicKeyBytes: publicKey.length,
    publicKeyPreviewHex: `${preview}… (${publicKey.length} bytes)`,
    publicKeySha256Hex,
  };
}

/**
 * Signs a sample 32-byte Soroban authorization digest with pure FIPS 204 ML-DSA-65,
 * then verifies valid acceptance, 1-bit tamper rejection, and context-mismatch rejection
 * (matching CAP-87 `ml_dsa_65_verify` semantics).
 */
export function runMlDsa65VerificationDemo(
  sampleMessage: string,
  keypair: MlDsa65SandboxKeypair,
  contextStr: string,
): MlDsa65VerificationDemo {
  const t0 = performance.now();
  const payload = sha256(sampleMessage || 'coreflow:soroban:auth-digest:v1');
  const contextBytes = new TextEncoder().encode(contextStr);

  const signature = ml_dsa65.sign(payload, keypair.secretKey, { context: contextBytes });
  const validSignaturePassed = ml_dsa65.verify(signature, payload, keypair.publicKey, { context: contextBytes });

  const tampered = payload.slice();
  tampered[0] = tampered[0]! ^ 0x01;
  const tamperedBitRejected = !ml_dsa65.verify(signature, tampered, keypair.publicKey, { context: contextBytes });

  const wrongCtx = new TextEncoder().encode(contextStr ? `${contextStr}:mismatch` : 'unexpected-context');
  const contextMismatchRejected = !ml_dsa65.verify(signature, payload, keypair.publicKey, { context: wrongCtx });

  const elapsedMs = Math.max(1, Math.round(performance.now() - t0));

  return {
    signatureBytes: signature.length,
    signaturePreviewHex: `${toHex(signature.slice(0, 24))}… (${signature.length} bytes)`,
    context: contextStr,
    validSignaturePassed,
    tamperedBitRejected,
    contextMismatchRejected,
    elapsedMs,
  };
}
