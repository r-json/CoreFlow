import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  FileCheck2,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { CLI_COMMANDS } from '../../lib/cliSamples';
import { DURATION, EASE, SPRING } from '../../lib/motion';
import { hrefFor } from '../../lib/router';
import { CopyButton } from '../ui';

const CLEAN_JSON_LINES = [
  '{',
  '  "ok": true,',
  '  "exitCode": 0,',
  '  "bytes": 256,',
  '  "issuer": "registered",',
  '  "contractBinding": "CBZZ4A...KL7H6K",',
  '  "window": "valid (expires_at > now)",',
  '  "replay": "unused (unique-id)",',
  '  "signature": "Ed25519 verified"',
  '}',
];

const REPLAY_JSON_LINES = [
  '{',
  '  "ok": false,',
  '  "exitCode": 1,',
  '  "bytes": 256,',
  '  "code": 1106,',
  '  "error": "ClaimAlreadyUsed",',
  '  "storageKey": "CfaUsed (Persistent)",',
  '  "nextStep": "Sign a fresh claim with a new claim_id."',
  '}',
];

const RUST_SNIPPET = `use coreflow_attest::{registry, verify_claim, Claim};
use soroban_sdk::{contract, contractimpl, BytesN, Env};

#[contract]
pub struct MarketplaceHold;

#[contractimpl]
impl MarketplaceHold {
    pub fn release(
        env: Env,
        hold_id: u32,
        claim: Claim,
        signature: BytesN<64>,
    ) -> Result<(), HoldError> {
        let mut hold = Self::load_hold(&env, hold_id)?;
        Self::assert_delivery_claim(&env, &hold, &claim)?;

        // Checks issuer registry, network/contract binding,
        // signed expiry, persistent replay state, & Ed25519
        verify_claim(&env, &claim, &signature)?;

        hold.status = HoldStatus::Released;
        Self::settle_to_seller(&env, &hold);
        Ok(())
    }
}`;

const TS_SNIPPET = `import { Networks } from '@stellar/stellar-base';
import {
  claimType, issuerPublicKey, randomClaimId,
  sha256, signClaim, verifyClaim,
} from '@coreflow/sdk';

const ctx = {
  networkPassphrase: Networks.TESTNET,
  contractId: 'CBZZ4ATLYUNXXGQHIBYRJK7ZONFWXI5RDOYMXQGDPAHR6HGHFKKL7H6K',
};

const secret = process.env.ISSUER_SECRET!;
const now = BigInt(Math.floor(Date.now() / 1000));

const { claim, signature } = signClaim({
  issuer: issuerPublicKey(secret),
  claimType: claimType('marketplace.delivery.v1'),
  subject: sha256('order:42'),
  payloadHash: sha256('{"order":42,"status":"delivered"}'),
  payloadEncoding: 'raw',
  replay: { mode: 'unique-id', claimId: randomClaimId() },
  issuedAt: now,
  expiresAt: now + 900n,
}, ctx, secret);

// Pre-verify off-chain before paying any Soroban fee
verifyClaim(claim, ctx, signature);`;

const PROVES_ITEMS = [
  'Who signed the claim (the 32-byte Ed25519 public key is in your contract’s CfaIssuer registry)',
  'That it belongs strictly to this Soroban contract and this Stellar network (network_id + contract digest rebuilt on-chain)',
  'That it is within its signed issued_at / expires_at window (never accidentally tied to storage TTL)',
  'That it has not been replayed (enforced via Persistent CfaSeq or CfaUsed markers)',
];

const DOES_NOT_PROVE_ITEMS = [
  'Independent real-world truth — your contract trusts the registered issuer key for the off-chain fact',
  'Issuer secret key custody — if your backend key leaks, call registry::revoke or registry::rotate immediately',
  'Mainnet audit readiness — CoreFlow is an unaudited 0.x Alpha built for Stellar Testnet only',
  'Application authorization — your contract still enforces admin require_auth and checks claim_type / subject',
];

export function DeveloperExperienceBlack() {
  const [replayMode, setReplayMode] = useState(false);
  const [codeTab, setCodeTab] = useState<'rust' | 'ts'>('rust');

  const activeJsonLines = replayMode ? REPLAY_JSON_LINES : CLEAN_JSON_LINES;

  return (
    <section id="dx" className="scroll-mt-20 border-t border-white/10 bg-black py-24 text-white md:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Editorial Heading */}
        <div className="max-w-3xl">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#38BDF8]">
            Developer Experience
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.04em] text-white sm:text-4xl md:text-5xl">
            First-class Soroban developer experience
          </h2>
          <p className="mt-4 text-base leading-relaxed text-neutral-400">
            Debug byte offsets, see which contract storage guards each claim (
            <code className="oled-pill mx-0.5">CfaIssuer</code>
            <code className="oled-pill mx-0.5">CfaSeq</code>
            <code className="oled-pill mx-0.5">CfaUsed</code>
            ), and prove why a claim failed—before spending a single stroop.
          </p>
        </div>

        {/* 2-Column Resend Animated Bento Cards */}
        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          {/* Left Card: Deterministic CLI & Byte Inspector */}
          <div className="oled-card flex flex-col justify-between overflow-hidden p-6">
            <div>
              {/* Floating Dark Command Pill + Interactive Replay Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#111113] px-3 py-2">
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                      replayMode
                        ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                        : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    }`}
                  >
                    {replayMode ? 'Exit 1' : 'Exit 0'}
                  </span>
                  <span className="text-neutral-200">coreflow verify --json</span>
                </div>

                <button
                  type="button"
                  onClick={() => setReplayMode((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold transition cursor-pointer ${
                    replayMode
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                      : 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                  }`}
                >
                  {replayMode ? 'Reset Clean Pass' : 'Test Replay 1106'}
                </button>
              </div>

              {/* Animated Cascading Terminal/JSON Output with Smooth Black Fade Mask */}
              <div className="terminal-fade-mask mt-4 min-h-[220px] rounded-xl border border-white/8 bg-[#050506] p-4 font-mono text-xs leading-relaxed">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={replayMode ? 'replay' : 'clean'}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    transition={{ duration: DURATION.fast, ease: EASE.outExpo }}
                  >
                    {activeJsonLines.map((line, i) => {
                      const isBad =
                        line.includes('"ok": false') || line.includes('1106') || line.includes('ClaimAlreadyUsed');
                      const isOk =
                        line.includes('"ok": true') ||
                        line.includes('Ed25519 verified') ||
                        line.includes('"registered"');
                      return (
                        <div
                          key={`${replayMode}-${i}`}
                          className={isBad ? 'text-rose-400' : isOk ? 'text-emerald-400' : 'text-neutral-300'}
                        >
                          {line}
                        </div>
                      );
                    })}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            <div className="mt-6 flex items-start gap-3 border-t border-white/10 pt-5">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-[#38BDF8]">
                <Terminal className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-white">{CLI_COMMANDS.length} Deterministic CLI Commands</h3>
                <p className="mt-1 font-mono text-xs leading-relaxed text-neutral-400">{CLI_COMMANDS.join(', ')}</p>
              </div>
            </div>
          </div>

          {/* Right Card: On-Chain Storage & Attack Guard Timeline */}
          <div className="oled-card flex flex-col justify-between overflow-hidden p-6">
            <div className="relative pl-10">
              {/* Vertical Connected Timeline Line */}
              <div
                className="pointer-events-none absolute bottom-4 left-[11px] top-4 w-px bg-gradient-to-b from-emerald-500/60 via-white/15 to-white/5"
                aria-hidden="true"
              />

              <ol className="m-0 grid list-none gap-5 p-0 text-xs">
                {/* Node 1: Verified */}
                <li className="relative">
                  <span
                    className="absolute -left-10 top-0.5 grid h-6 w-6 place-items-center rounded-full border border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                    aria-hidden="true"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 leading-6 text-neutral-300">
                    <span className="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                      Verified
                    </span>
                    <span>256-byte claim for</span>
                    <span className="oled-pill">examples/marketplace-hold</span>
                    <span>on</span>
                    <span className="oled-pill">Stellar Testnet</span>
                  </div>
                </li>

                {/* Node 2: Blocked */}
                <li className="relative">
                  <span
                    className="absolute -left-10 top-0.5 grid h-6 w-6 place-items-center rounded-full border border-rose-500/40 bg-rose-500/15 text-rose-400"
                    aria-hidden="true"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 leading-6 text-neutral-300">
                    <span className="rounded-md border border-rose-500/30 bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-300">
                      Blocked
                    </span>
                    <span>duplicate submission with code</span>
                    <span className="oled-pill text-rose-300">1106 · ClaimAlreadyUsed</span>
                  </div>
                </li>

                {/* Node 3: State Read */}
                <li className="relative">
                  <span
                    className="absolute -left-10 top-0.5 grid h-6 w-6 place-items-center rounded-full border border-amber-500/40 bg-amber-500/15 text-amber-400"
                    aria-hidden="true"
                  >
                    <Database className="h-3.5 w-3.5" />
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 leading-6 text-neutral-300">
                    <span className="rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-300">
                      State Read
                    </span>
                    <span>key</span>
                    <span className="oled-pill">CfaIssuer</span>
                    <span>durability</span>
                    <span className="oled-pill">Persistent</span>
                    <span>TTL</span>
                    <span className="oled-pill">liveUntilLedgerSeq</span>
                  </div>
                </li>

                {/* Node 4: Provenance */}
                <li className="relative">
                  <span
                    className="absolute -left-10 top-0.5 grid h-6 w-6 place-items-center rounded-full border border-fuchsia-500/45 bg-fuchsia-500/15 text-fuchsia-300"
                    aria-hidden="true"
                  >
                    <FileCheck2 className="h-3.5 w-3.5" />
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 leading-6 text-neutral-300">
                    <span className="rounded-md border border-fuchsia-500/35 bg-fuchsia-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-fuchsia-300">
                      Provenance
                    </span>
                    <span>WASM hash verified via</span>
                    <span className="oled-pill">SEP-55 Attestation</span>
                  </div>
                </li>
              </ol>
            </div>

            <div className="mt-6 flex items-start gap-3 border-t border-white/10 pt-5">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-[#38BDF8]">
                <Database className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-white">Zero Hand-Built Ledger Keys</h3>
                <p className="mt-1 text-xs leading-relaxed text-neutral-400">
                  <code className="text-neutral-200">coreflow state</code> and{' '}
                  <code className="text-neutral-200">coreflow simulate</code> are planned for v0.2.0-alpha. They will
                  query Soroban RPC read-only on Testnet—never signing or submitting transactions.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Clean Dark 2-Tab Code Card (Rust Contract | TypeScript Signer) */}
        <div className="oled-card mt-8 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-white/[0.02] px-4 py-3">
            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black p-1" role="tablist">
              {(
                [
                  { id: 'rust', label: 'Rust Contract (coreflow-attest)' },
                  { id: 'ts', label: 'TypeScript Signer (@coreflow/sdk)' },
                ] as const
              ).map((tab) => {
                const active = codeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCodeTab(tab.id)}
                    className={`relative rounded-lg px-3 py-1.5 font-mono text-xs font-medium transition cursor-pointer ${
                      active ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="dx-code-tab"
                        transition={SPRING.snappy}
                        className="absolute inset-0 rounded-lg border border-white/15 bg-[#161618]"
                      />
                    ) : null}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <CopyButton text={codeTab === 'rust' ? RUST_SNIPPET : TS_SNIPPET} label="Copy snippet" dark />
              <a
                href={hrefFor('compose')}
                className="inline-flex items-center gap-1 rounded-md bg-[#0070F3] px-3 py-1 text-xs font-semibold text-white no-underline transition hover:bg-[#0058CC]"
              >
                Open Workbench
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          <pre className="m-0 overflow-x-auto p-5 font-mono text-[12.5px] leading-relaxed text-neutral-200">
            <code>{codeTab === 'rust' ? RUST_SNIPPET : TS_SNIPPET}</code>
          </pre>
        </div>

        {/* Honest Security Boundaries Section */}
        <div id="security" className="mt-16 scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-amber-400">
                Honest Security Model
              </p>
              <h3 className="mt-2 text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">
                Clear guarantees. Zero security theater.
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-neutral-400">
                CoreFlow 0.x alpha is <strong className="text-amber-300">unaudited and Stellar Testnet only</strong>.
                Know exactly what <code className="oled-pill">verify_claim</code> proves—and what still belongs to your
                contract and issuer key custody.
              </p>
            </div>
            <a
              href={hrefFor('evidence')}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white no-underline transition hover:border-white/30 hover:bg-white/10"
            >
              Inspect Recorded Testnet Evidence
              <ArrowRight className="h-3.5 w-3.5 text-[#0070F3]" aria-hidden="true" />
            </a>
          </div>

          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <div className="oled-card p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                What verify_claim proves
              </div>
              <ul className="mt-4 grid list-none gap-3 p-0 text-xs leading-relaxed text-neutral-300">
                {PROVES_ITEMS.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="oled-card p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-400">
                <XCircle className="h-4 w-4" aria-hidden="true" />
                What it does NOT independently prove
              </div>
              <ul className="mt-4 grid list-none gap-3 p-0 text-xs leading-relaxed text-neutral-300">
                {DOES_NOT_PROVE_ITEMS.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
