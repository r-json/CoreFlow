import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, FileCode2, KeyRound, SearchCode, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { CLI_NPX, SCAFFOLD_CMD } from '../../lib/cli';
import { DURATION, EASE, SPRING, VIEWPORT_ONCE } from '../../lib/motion';
import { hrefFor } from '../../lib/router';
import { CliNpmNote } from '../CliNpmNote';

interface StepSpec {
  id: string;
  num: string;
  title: string;
  headline: string;
  description: string;
  highlights: string[];
  filename: string;
  code: string;
  icon: typeof FileCode2;
  usesCli?: boolean;
}

const STEPS: StepSpec[] = [
  {
    id: 'scaffold',
    num: '01',
    title: 'Scaffold',
    headline: 'Generate a hardened Soroban workspace in one command',
    description:
      'coreflow create generates your contract (__constructor, add_issuer, act), exact-auth unit tests, mutation checks, TypeScript bindings, and a SEP-55 release workflow.',
    highlights: [
      'Exact-auth tests (env.mock_auths — zero mock_all_auths)',
      'Mutation suite verifies every guard fails when deleted',
      'Pinned Rust 1.97.1 + wasm32v1-none + soroban-sdk 29',
    ],
    usesCli: true,
    filename: 'terminal · scaffold',
    icon: FileCode2,
    code: `$ ${SCAFFOLD_CMD}

  + contracts/my-app/src/lib.rs      (__constructor, add_issuer, act)
  + contracts/my-app/tests/contract.rs (exact-auth + negative tests)
  + scripts/mutation-check.sh        (6 contract mutants)
  + src/sign-claim.ts                (@coreflow/sdk issuer signer)
  + .github/workflows/release-wasm.yml (SEP-55 attested build)

Ready. Run: cd my-app && cargo test && npm install && npm test`,
  },
  {
    id: 'sign',
    num: '02',
    title: 'Sign Off-Chain',
    headline: 'Your backend signs a 256-byte fact with zero XLM gas',
    description:
      'Sign the fixed-width 256-byte claim using @coreflow/sdk or coreflow sign with a standard Ed25519 key. Your backend never holds XLM, never submits a Stellar transaction, and never drifts from Rust.',
    highlights: [
      '0 XLM gas required on the signing backend',
      'Ed25519 over raw 256-byte preimage (no JSON drift)',
      'Secret loaded only via env var or local file — never CLI args',
    ],
    filename: 'src/sign-claim.ts',
    icon: KeyRound,
    code: `import { Networks } from '@stellar/stellar-base';
import { claimType, issuerPublicKey, randomClaimId,
         sha256, signClaim } from '@coreflow/sdk';

const ctx = {
  networkPassphrase: Networks.TESTNET,
  contractId: process.env.CONTRACT_ID!,
};

const { claim, signature } = signClaim({
  issuer: issuerPublicKey(process.env.ISSUER_SECRET!),
  claimType: claimType('marketplace.delivery.v1'),
  subject: sha256('order:42'),
  payloadHash: sha256('{"order":42,"status":"delivered"}'),
  payloadEncoding: 'raw',
  replay: { mode: 'unique-id', claimId: randomClaimId() },
  issuedAt: now, expiresAt: now + 900n,
}, ctx, process.env.ISSUER_SECRET!);`,
  },
  {
    id: 'verify',
    num: '03',
    title: 'Verify On-Chain',
    headline: 'One call enforces all five security checks in exact order',
    description:
      'Anyone—buyer, seller, or relayer—submits the claim and signature. coreflow-attest checks Issuer Registry, Network & Contract Binding, Signed Time Window, Persistent Replay Marker, and Ed25519 Signature.',
    highlights: [
      'Step 1: Issuer key registered in CfaIssuer (1101)',
      'Step 2–4: Signed window (1102), expiry (1103), replay fields (1104)',
      'Step 5–7: Persistent replay guard (1105/1106) + Ed25519 + consume',
    ],
    filename: 'contracts/marketplace-hold/src/lib.rs',
    icon: ShieldCheck,
    code: `pub fn release(
    env: Env,
    hold_id: u32,
    claim: Claim,
    signature: BytesN<64>,
) -> Result<(), HoldError> {
    let mut hold = Self::load_hold(&env, hold_id)?;
    if claim.claim_type != Self::delivery_claim_type(&env) {
        return Err(HoldError::WrongClaimType);
    }
    if claim.subject != hold.order {
        return Err(HoldError::WrongSubject);
    }

    // 1. Issuer  2. Window  3. Expiry  4. Replay  5. Ed25519
    verify_claim(&env, &claim, &signature)?;

    hold.status = HoldStatus::Released;
    Self::transfer_to_seller(&env, &hold);
    Ok(())
}`,
  },
  {
    id: 'debug',
    num: '04',
    title: 'Inspect & Debug',
    headline: 'Catch error 1106 replays and byte diffs before paying a fee',
    description:
      'Use deterministic CLI tools (coreflow verify, inspect, diff, explain, state, simulate) to pinpoint exact byte mismatches, replay markers, and archived TTLs locally.',
    highlights: [
      'coreflow diff pinpoints the exact differing field & byte offset',
      'coreflow explain 1106 maps Soroban codes to remediation steps',
      'coreflow state & simulate inspect CfaIssuer/CfaUsed read-only',
    ],
    usesCli: true,
    filename: 'terminal · inspect & debug',
    icon: SearchCode,
    code: `$ ${CLI_NPX} explain 1106 --json
{
  "ok": true,
  "matched": "1106",
  "code": 1106,
  "name": "ClaimAlreadyUsed",
  "step": 5,
  "meaning": "This (issuer, claim_id) was already accepted.",
  "nextStep": "Sign a fresh claim with a new 32-byte claim_id."
}

$ ${CLI_NPX} diff --file-a signer.hex --file-b contract.hex
  1 field differs: subject (bytes 134..165)`,
  },
];

export function HowItWorksStage() {
  const [activeId, setActiveId] = useState<string>(STEPS[0]!.id);
  const current = STEPS.find((s) => s.id === activeId) ?? STEPS[0]!;

  return (
    <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-20 sm:px-6 md:py-24">
      <div className="mx-auto max-w-2xl text-center">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#0070F3]">How It Works</p>
        <h2 className="mt-2 text-3xl font-bold tracking-[-0.035em] text-[var(--text)] md:text-4xl">
          From scaffold to verified on-chain action in 4 steps.
        </h2>
        <p className="mt-3 text-[15px] leading-relaxed text-[var(--text-muted)]">
          Every stage uses the exact same 256-byte wire format, tested across 16 shared canonical vectors in Rust and
          TypeScript.
        </p>
      </div>

      {/* Recessed Clerk-Style Soft-Grey Showcase Container */}
      <div className="mx-auto mt-10 max-w-5xl rounded-3xl border border-[var(--border)] bg-[var(--surface-2)] p-3 md:p-4">
        {/* Framer Motion Spring Tab Switcher */}
        <div
          role="tablist"
          aria-label="How CoreFlow works in 4 steps"
          className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
        >
          {STEPS.map((step) => {
            const isSelected = step.id === current.id;
            const StepIcon = step.icon;
            return (
              <button
                key={step.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveId(step.id)}
                className={`relative flex items-center gap-2.5 rounded-2xl px-3.5 py-3 text-left transition cursor-pointer ${
                  isSelected ? 'text-[var(--text)]' : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {isSelected ? (
                  <motion.span
                    layoutId="coreflow-flow-tab"
                    transition={SPRING.snappy}
                    className="absolute inset-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xs"
                  />
                ) : null}
                <span
                  className={`relative z-10 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                    isSelected ? 'bg-[#EFF6FF] text-[#0070F3]' : 'bg-[var(--surface)]/70 text-[var(--text-muted)]'
                  }`}
                >
                  {step.num}
                </span>
                <span className="relative z-10 min-w-0">
                  <span className="flex items-center gap-1.5 text-xs font-bold tracking-tight sm:text-[13px]">
                    <StepIcon className="hidden h-3.5 w-3.5 sm:inline" aria-hidden="true" />
                    {step.title}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Animated Stage Content Card */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: DURATION.slow, ease: EASE.outExpo }}
          className="mt-3 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 md:p-7"
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={current.id}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: DURATION.fast, ease: EASE.outExpo }}
              className="grid items-start gap-6 lg:grid-cols-12"
            >
              {/* Left: Plain-English Outcome */}
              <div className="grid gap-4 lg:col-span-5">
                <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#0070F3]/30 bg-[#EFF6FF] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0052CC]">
                  Step {current.num} · {current.title}
                </div>
                <h3 className="text-xl font-bold tracking-[-0.025em] text-[var(--text)]">{current.headline}</h3>
                <p className="text-sm leading-relaxed text-[var(--text-muted)]">{current.description}</p>
                <ul className="grid list-none gap-2 p-0 text-xs text-[var(--text)]">
                  {current.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0070F3]" aria-hidden="true" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
                {current.usesCli ? <CliNpmNote className="text-[var(--text-muted)]" /> : null}
                <div className="pt-1">
                  <a
                    href={hrefFor('compose')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0070F3] no-underline hover:text-[#0058CC]"
                  >
                    Try step {current.num} live in the Offline Workbench
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>

              {/* Right: Clean Unclipped Code / Terminal Window */}
              <div className="min-w-0 overflow-hidden rounded-xl border border-neutral-800 bg-[#080808] text-neutral-200 lg:col-span-7">
                <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-3.5 py-2.5">
                  <span className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                    <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                    <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                  </span>
                  <span className="font-mono text-[11px] text-neutral-400">{current.filename}</span>
                </div>
                <pre className="m-0 overflow-x-auto p-4 font-mono text-[12px] leading-relaxed text-neutral-200">
                  <code>{current.code}</code>
                </pre>
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>
    </section>
  );
}
