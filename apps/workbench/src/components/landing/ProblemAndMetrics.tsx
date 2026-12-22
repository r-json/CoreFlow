import {
  ArrowRight,
  CheckCircle2,
  Clock,
  CloudRain,
  Flag,
  Lock,
  PackageCheck,
  Repeat,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { REAL_WORLD_PRESETS, type PresetId } from '../../lib/presets';
import { useHandoff } from '../../state';

const USE_CASE_ICONS: Record<PresetId, typeof PackageCheck> = {
  delivery: PackageCheck,
  typhoon: CloudRain,
  milestone: Flag,
};

const HAND_ROLLED_TRAPS = [
  {
    title: 'Signed bytes drift silently',
    body: 'Your TypeScript signer and Rust contract serialize structs slightly differently, causing opaque host traps—or quietly dropping a field.',
  },
  {
    title: 'Cross-contract & cross-network replay',
    body: 'A valid claim signed for Contract A on Testnet gets submitted to Contract B or replayed twice against the same vault.',
  },
  {
    title: 'Storage TTL misused as claim expiry',
    body: 'Anyone on Stellar can extend a storage entry’s TTL permissionlessly, and temporary replay markers disappear when rent lapses.',
  },
  {
    title: 'Tests pass even when checks vanish',
    body: 'Using mock_all_auths approves every require_auth call, so accidentally deleting an admin guard still leaves CI green.',
  },
];

const COREFLOW_PILLARS = [
  {
    icon: ShieldCheck,
    title: 'Signed Off-Chain Receipts for Soroban',
    body: 'Your backend signs a strict 256-byte fact off-chain (0 XLM gas). Your Soroban contract verifies it in one call—byte-identical across Rust and TypeScript.',
  },
  {
    icon: Repeat,
    title: 'One-Time Use (Replay-Proof)',
    body: 'Built-in issuer registry (register, revoke, atomic rotate) plus Persistent storage replay markers reject duplicate submissions immediately (1106 · ClaimAlreadyUsed).',
  },
  {
    icon: Lock,
    title: 'Locked to One Contract & Network',
    body: 'verify_claim rebuilds network_id and the verifying contract digest inside the contract, so a claim signed for Contract A can never verify on Contract B.',
  },
  {
    icon: Clock,
    title: 'Real Expiry (Not Storage TTL)',
    body: 'Claims expire strictly by their signed issued_at/expires_at timestamp—never tied to ledger TTL—backed by exact-auth tests and mutation checks.',
  },
];

const METRICS_ROW_1 = [
  { value: '256 B', label: 'fixed claim layout', detail: 'Zero variable-length serialization drift' },
  { value: '16 / 16', label: 'Rust mutants killed', detail: 'Every check in coreflow-attest verified' },
  { value: '8 / 8', label: 'TS mutants killed', detail: 'Every check in @coreflow/sdk verified' },
  { value: '10,000+', label: 'generated claims / CI run', detail: 'Property & vector cross-language parity' },
];

const ECOSYSTEM_ROW_2 = [
  { value: 'coreflow-attest', badge: 'Rust', detail: 'soroban-sdk 29 · wasm32v1-none · Persistent state' },
  { value: '@coreflow/sdk', badge: 'TS', detail: 'Encode, Ed25519 sign, pre-verify & error mapping' },
  {
    value: '@coreflow/cli',
    badge: '9 cmds',
    detail: 'sign, verify, inspect, diff, explain, doctor, create, state, simulate',
  },
  { value: 'SEP-55', badge: 'WASM', detail: 'Attested contract build provenance workflow' },
];

export function ProblemAndMetrics() {
  const { openInCompose } = useHandoff();

  return (
    <>
      {/* 3 Relatable Real-World Use Cases */}
      <section id="use-cases" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-20 sm:px-6">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#FA5D19]">
            Real-World Use Cases
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-[-0.035em] text-[var(--text)] md:text-4xl">
            Built for facts your backend already knows.
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-[var(--text-muted)]">
            Whenever a real-world event happens off-chain—a delivery scan, a weather bulletin, or a grant review—sign a
            256-byte receipt and let anyone relay it on-chain.
          </p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {REAL_WORLD_PRESETS.map((preset) => {
            const IconComp = USE_CASE_ICONS[preset.id];
            return (
              <article
                key={preset.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 transition hover:border-[var(--border-strong)] hover:shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#FA5D19]/25 bg-[#FFF3ED] text-[#FA5D19]">
                      <IconComp className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--text-muted)]">
                      {preset.replayMode}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-bold tracking-[-0.02em] text-[var(--text)]">
                    {preset.id === 'delivery'
                      ? 'Delivery-Gated Release'
                      : preset.id === 'typhoon'
                        ? 'Parametric Typhoon Relief'
                        : 'Milestone Approval'}
                  </h3>
                  <p className="mt-1 font-mono text-[11.5px] text-[#FA5D19]">
                    {preset.id === 'delivery'
                      ? 'examples/marketplace-hold'
                      : preset.id === 'typhoon'
                        ? 'PAGASA Signal No. 3'
                        : preset.claimTypeName}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">{preset.story}</p>
                </div>

                <div className="mt-5 border-t border-dashed border-[var(--border)] pt-4">
                  <button
                    type="button"
                    onClick={() => openInCompose(preset.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text)] transition hover:text-[#FA5D19] cursor-pointer"
                  >
                    Try this claim in Workbench
                    <ArrowRight className="h-3.5 w-3.5 text-[#FA5D19]" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Before vs. After — Why Not Hand-Roll ed25519_verify? */}
      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#FA5D19]">Why CoreFlow Kit</p>
          <h2 className="mt-2 text-3xl font-bold tracking-[-0.035em] text-[var(--text)] md:text-4xl">
            Why not hand-roll{' '}
            <code className="rounded-lg bg-[var(--surface-2)] px-2 py-0.5 text-[0.86em]">ed25519_verify</code>?
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-[var(--text-muted)]">
            Calling Ed25519 takes one line. Getting domain separation, cross-language byte encoding, persistent replay
            markers, and key rotation right takes weeks—and bugs hide silently.
          </p>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          {/* Left: Hand-Rolled */}
          <div className="rounded-2xl border border-rose-500/20 bg-[var(--surface-2)]/65 p-6">
            <div className="flex items-center justify-between gap-2 border-b border-dashed border-[var(--border)] pb-4">
              <div>
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-rose-600">
                  Before · Ad-Hoc Verification
                </span>
                <h3 className="mt-1 text-lg font-bold tracking-[-0.02em] text-[var(--text)]">
                  Hand-Rolled Verification
                </h3>
              </div>
              <XCircle className="h-5 w-5 text-rose-500" aria-hidden="true" />
            </div>
            <ul className="mt-5 grid list-none gap-4 p-0">
              {HAND_ROLLED_TRAPS.map((item) => (
                <li key={item.title} className="flex items-start gap-3">
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[var(--text)]">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">{item.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Right: With CoreFlow Kit */}
          <div className="rounded-2xl border border-[#FA5D19]/30 bg-[var(--surface)] p-6 shadow-xs">
            <div className="flex items-center justify-between gap-2 border-b border-dashed border-[var(--border)] pb-4">
              <div>
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  After · Tested Reference Standard
                </span>
                <h3 className="mt-1 text-lg font-bold tracking-[-0.02em] text-[var(--text)]">With CoreFlow Kit</h3>
              </div>
              <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            </div>
            <ul className="mt-5 grid list-none gap-4 p-0">
              {COREFLOW_PILLARS.map((item) => {
                const IconComp = item.icon;
                return (
                  <li key={item.title} className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-500/12 text-emerald-700">
                      <IconComp className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[var(--text)]">{item.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">{item.body}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>

      {/* Clerk-Style 2x4 Dashed Hairline Credibility Grid */}
      <section
        aria-label="Engineering metrics and ecosystem stack"
        className="border-y border-dashed border-[var(--border)] bg-[var(--bg-subtle)]"
      >
        <div className="mx-auto max-w-6xl">
          {/* Row 1: Real Engineering Metrics */}
          <div className="grid grid-cols-2 border-b border-dashed border-[var(--border)] lg:grid-cols-4">
            {METRICS_ROW_1.map((cell, idx) => (
              <div
                key={cell.label}
                className={`p-6 sm:p-7 ${idx % 2 === 0 ? 'border-r border-dashed border-[var(--border)]' : ''} ${
                  idx < 3 ? 'lg:border-r lg:border-dashed lg:border-[var(--border)]' : 'lg:border-r-0'
                } ${idx < 2 ? 'border-b border-dashed border-[var(--border)] lg:border-b-0' : ''}`}
              >
                <p className="font-mono text-2xl font-bold tracking-[-0.04em] text-[var(--text)] sm:text-3xl">
                  {cell.value}
                </p>
                <p className="mt-1 text-xs font-semibold text-[#FA5D19]">{cell.label}</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{cell.detail}</p>
              </div>
            ))}
          </div>

          {/* Row 2: Complete Ecosystem Stack */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
            {ECOSYSTEM_ROW_2.map((cell, idx) => (
              <div
                key={cell.value}
                className={`p-6 sm:p-7 ${idx < 3 ? 'border-b border-dashed border-[var(--border)] lg:border-b-0 lg:border-r' : ''} ${
                  idx === 0 || idx === 2 ? 'sm:border-r sm:border-dashed sm:border-[var(--border)]' : ''
                } ${idx === 2 ? 'sm:border-b-0' : ''}`}
              >
                <div className="flex items-center gap-2">
                  <code className="text-sm font-bold text-[var(--text)]">{cell.value}</code>
                  <span className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-muted)]">
                    {cell.badge}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">{cell.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
