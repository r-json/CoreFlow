import { useState } from 'react';
import { useAuth } from '../../auth';
import {
  generateMlDsa65SandboxKeypair,
  runMlDsa65VerificationDemo,
  type MlDsa65SandboxKeypair,
  type MlDsa65VerificationDemo,
} from '../../lib/pqSandbox';
import { Button, Group } from '../kit';
import { Callout, Field, Status } from '../ui';

const DOCS = 'https://developers.stellar.org/docs/build/quantum-readiness';

const SUPPORT = [
  {
    account: 'Contract accounts (C…)',
    state: 'Available on Stellar',
    note: 'A contract can verify ML-DSA signatures with ml_dsa_65_verify, since Protocol 30.',
  },
  {
    account: 'Standard accounts (G…), including yours',
    state: 'Planned by Stellar',
    note: 'Stellar plans to let these accounts add a post-quantum signer in early 2027. The date can change.',
  },
];

export function LabPage() {
  const { authenticated, pqWallet, registerPqPreview, markChecklist } = useAuth();
  const [keypair, setKeypair] = useState<MlDsa65SandboxKeypair | null>(null);
  const [demo, setDemo] = useState<MlDsa65VerificationDemo | null>(null);
  const [message, setMessage] = useState('coreflow:soroban:auth-digest:order:42');
  const [context, setContext] = useState('coreflow-pq/v1');
  const [saved, setSaved] = useState<{ ok: boolean; text: string } | null>(null);
  const contextTooLong = new TextEncoder().encode(context).length > 255;

  function run(kp: MlDsa65SandboxKeypair) {
    if (contextTooLong) return;
    setKeypair(kp);
    setDemo(runMlDsa65VerificationDemo(message, kp, context));
    setSaved(null);
    markChecklist('exploredPq');
  }

  async function save() {
    if (!keypair || !demo) return;
    const res = await registerPqPreview({
      keyScheme: 'ML_DSA_65',
      publicKeyHash: keypair.publicKeySha256Hex,
      mlDsaContext: context,
      testedSignatureInBrowser: demo.validSignaturePassed && demo.tamperedBitRejected,
    });
    setSaved({
      ok: res.ok,
      text: res.ok
        ? 'Fingerprint saved. The key itself stayed in this tab.'
        : (res.error ?? 'Could not save. Try again.'),
    });
  }

  return (
    <>
      <section className="wb-card grid gap-5">
        <div>
          <h2 className="text-xl font-bold tracking-[-0.018em]">Try a post-quantum signature</h2>
          <p className="mt-1 text-[var(--text-muted)]">
            Future quantum computers could break today’s signatures. ML-DSA-65 is a newer standard designed to resist
            them. Create a test key here, sign a message and check it. Everything runs in this tab.
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Message to sign">
            {({ id }) => (
              <input
                id={id}
                type="text"
                className="wb-input font-mono"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            )}
          </Field>
          <Field
            label="Context"
            hint="A label bound into the signature. The signer and the contract must use the same one."
            error={contextTooLong ? 'Use 255 bytes or fewer.' : undefined}
          >
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                type="text"
                className="wb-input font-mono"
                value={context}
                onChange={(e) => setContext(e.target.value)}
              />
            )}
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => run(generateMlDsa65SandboxKeypair())}>Create a key and test it</Button>
          {keypair ? (
            <Button look="secondary" onClick={() => run(keypair)}>
              Test again with the same key
            </Button>
          ) : null}
        </div>
        {keypair && demo ? (
          <div role="status" className="grid gap-4 rounded-xl bg-[var(--surface-2)] p-4">
            <ul className="m-0 grid list-none gap-2 p-0">
              <li>
                <Status kind={demo.validSignaturePassed ? 'pass' : 'fail'}>
                  {demo.validSignaturePassed ? 'Valid signature accepted' : 'Valid signature refused'}
                </Status>
              </li>
              <li>
                <Status kind={demo.tamperedBitRejected ? 'pass' : 'fail'}>
                  {demo.tamperedBitRejected ? 'Changed message refused' : 'Changed message accepted'}
                </Status>
              </li>
              <li>
                <Status kind={demo.contextMismatchRejected ? 'pass' : 'fail'}>
                  {demo.contextMismatchRejected ? 'Different context refused' : 'Different context accepted'}
                </Status>
              </li>
            </ul>
            <dl className="m-0 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
              <dt className="text-[var(--text-muted)]">Signature size</dt>
              <dd className="m-0 tabular-nums">{demo.signatureBytes.toLocaleString('en')} bytes</dd>
              <dt className="text-[var(--text-muted)]">Public key size</dt>
              <dd className="m-0 tabular-nums">{keypair.publicKeyBytes.toLocaleString('en')} bytes</dd>
              <dt className="text-[var(--text-muted)]">Key fingerprint (SHA-256)</dt>
              <dd className="m-0 font-mono [overflow-wrap:anywhere]">{keypair.publicKeySha256Hex}</dd>
            </dl>
            {authenticated ? (
              <div>
                <Button look="secondary" onClick={() => void save()}>
                  Save fingerprint to my account
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
        {saved ? (
          <Callout role={saved.ok ? 'status' : 'alert'} tone={saved.ok ? 'ok' : 'bad'} title={saved.text} />
        ) : null}
        {pqWallet ? (
          <p className="text-sm text-[var(--text-muted)]">
            Saved fingerprint: <code className="font-mono [overflow-wrap:anywhere]">{pqWallet.publicKeyHash}</code>
          </p>
        ) : null}
      </section>
      <Group
        title="What Stellar supports"
        note={
          <>
            This lab does not change or protect your Stellar account.{' '}
            <a href={DOCS} target="_blank" rel="noreferrer" className="text-[var(--accent-text)]">
              Read Stellar’s quantum readiness guide
            </a>
          </>
        }
      >
        {SUPPORT.map((s) => (
          <div key={s.account} className="group-row px-4 py-3.5">
            <p className="font-medium">{s.account}</p>
            <p className="text-sm">{s.state}</p>
            <p className="mt-1 text-sm text-[var(--text-muted)]">{s.note}</p>
          </div>
        ))}
      </Group>
    </>
  );
}
