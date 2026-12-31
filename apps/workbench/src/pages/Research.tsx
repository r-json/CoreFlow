import type { ReactNode } from 'react';
import { LinkButton } from '../components/kit';
import { EVIDENCE, LESSONS, READ_CODE, READ_PAGES, type Source } from '../lib/research';
import { hrefFor } from '../lib/router';

const TITLE = 'Who confirms the payment? Institutions, wallets and repeat payments on Stellar';
const LINK = 'text-[var(--accent-text)] underline-offset-2';

const SECTIONS = [
  ['key-findings', 'Key findings'],
  ['introduction', 'Introduction'],
  ['methods', 'Methods'],
  ['repeat-payments', 'Repeat payments'],
  ['who-releases', 'Who releases the money'],
  ['tools-in-use', 'Tools already in use'],
  ['limitations', 'Limitations'],
  ['next', 'What comes next'],
  ['disclosure', 'Disclosure'],
  ['citation', 'Citation'],
] as const;

const jump = (id: string) => (e: React.MouseEvent) => {
  e.preventDefault();
  document.getElementById(id)?.scrollIntoView({ block: 'start' });
};

const SourceLink = ({ source }: { source: Source }) => (
  <a href={source.href} target="_blank" rel="noreferrer" className={LINK}>
    {source.label}
  </a>
);

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="mb-5 mt-16 text-2xl font-bold tracking-[-0.026em] sm:text-3xl">{title}</h2>
      <div className="grid gap-5">{children}</div>
    </section>
  );
}

function Figure({ caption, children }: { caption: ReactNode; children: ReactNode }) {
  return (
    <figure className="m-0 my-3 min-w-0">
      {children}
      <figcaption className="mt-3 text-sm text-[var(--text-muted)]">{caption}</figcaption>
    </figure>
  );
}

export function Research() {
  return (
    <article className="mx-auto max-w-5xl px-4 pb-24 pt-14 sm:px-6 sm:pt-20">
      <header className="border-b border-[var(--border)] pb-10">
        <h1 className="max-w-4xl text-balance text-4xl font-bold leading-[1.08] tracking-[-0.036em] sm:text-5xl">
          {TITLE}
        </h1>
        <dl className="m-0 mt-8 flex flex-wrap gap-x-12 gap-y-4 text-sm [&_dd]:m-0 [&_dt]:text-[var(--text-muted)]">
          <div>
            <dt>Published</dt>
            <dd>January 1, 2027</dd>
          </div>
          <div>
            <dt>Author</dt>
            <dd>Arjay Rosel, independent author</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>Working paper, not peer reviewed</dd>
          </div>
        </dl>
      </header>

      <div className="grid lg:grid-cols-[12rem_minmax(0,42rem)] lg:gap-16">
        <nav aria-label="Contents" className="hidden lg:block">
          <ul className="sticky top-28 m-0 mt-16 grid list-none gap-2.5 p-0 text-sm">
            {SECTIONS.map(([id, label]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  onClick={jump(id)}
                  className="text-[var(--text-muted)] no-underline hover:text-[var(--text)]"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0">
          <Section id="key-findings" title="Key findings">
            <ul className="m-0 grid list-disc gap-4 pl-5">
              <li>
                <strong className="font-semibold">Auditors found people listed more than once.</strong> The Philippine
                Commission on Audit reported 722 students billed more than once in one voucher program.
              </li>
              <li>
                <strong className="font-semibold">
                  A wallet releases the money in all twelve payment projects we read.
                </strong>
                None checks a signed statement from a school or clinic inside its contracts. Two other projects do check
                institutional signatures, for certificates and for identity.
              </li>
              <li>
                <strong className="font-semibold">A signed proof can stop one kind of repeat payment.</strong> It can
                refuse the same ID twice in one program. It cannot catch one person registered under two IDs.
              </li>
              <li>
                <strong className="font-semibold">Demand is untested.</strong> We have not yet interviewed foundations,
                schools or clinics.
              </li>
            </ul>
          </Section>

          <Section id="introduction" title="Introduction">
            <p>
              Scholarships, medical aid and training stipends share a problem. The person paying does not know
              first-hand who qualifies. A registrar, a clinic or a trainer does.
            </p>
            <p>
              Software on Stellar can already hold money and release it under a rule. This paper asks who that software
              listens to, and whether an institution without a crypto wallet can be the one that confirms.
            </p>
          </Section>

          <Section id="methods" title="Methods">
            <p>
              We looked for projects that hold or send money for a purpose, using GitHub search, project directories and
              published case studies. We read the contract source of twelve payment projects and the public pages of
              nine more. The work was done in the last days of December 2026 and on January 1, 2027.
            </p>
            <p>
              In the twelve code bases we searched every Rust file for the calls a Soroban contract uses to check a
              signature itself (<code>ed25519_verify</code>, <code>secp256k1_recover</code> and{' '}
              <code>secp256r1_verify</code>), then read how each contract authorises a payment. For the Philippines we
              used news reports of audits and one published experiment.
            </p>
            <p>
              This is a convenience sample, not a survey. A GitHub search for “stellar escrow” returned 1,006
              repositories created since March 1, 2026. A search for “stellar scholarship” returned 28, and we read six
              of those that hold money.
            </p>
          </Section>

          <Section id="repeat-payments" title="Repeat payments">
            <p>Two audits describe people being paid, or billed for, more than once. One of them is disputed.</p>
            <Figure caption="Figure 1. Reported cases and one experiment. The sources are linked under each figure.">
              <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                {EVIDENCE.map((e) => (
                  <div key={e.figure} className="grid gap-x-8 gap-y-2 py-6 sm:grid-cols-[9.5rem_1fr]">
                    <p className="text-3xl font-bold tracking-[-0.035em] tabular-nums">{e.figure}</p>
                    <div>
                      <p>{e.text}</p>
                      <p className="my-2 text-sm text-[var(--text-muted)]">{e.caveat}</p>
                      <p className="text-sm">
                        <SourceLink source={e.source} />
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </Figure>
          </Section>

          <Section id="who-releases" title="Who releases the money">
            <p>
              Each contract asks a Stellar account to authorise the payment. We found no signature-checking call in any
              of the twelve. In InterIskolar a university can release the money itself, if it holds a registered wallet.
              Elsewhere, a registrar would have to ask whoever holds the approving wallet.
            </p>
            <Figure caption="Table 1. Projects whose contract code we read. Each link opens the exact version.">
              <div className="wb-table-wrap" tabIndex={0} role="region" aria-label="Projects whose code we read">
                <table className="wb-table min-w-[36rem]">
                  <thead>
                    <tr>
                      <th scope="col">Project</th>
                      <th scope="col">What it is for</th>
                      <th scope="col">Who releases the money</th>
                    </tr>
                  </thead>
                  <tbody>
                    {READ_CODE.map((p) => (
                      <tr key={p.name}>
                        <th scope="row" className="font-medium">
                          <a
                            href={`https://github.com/${p.repo}/tree/${p.commit}`}
                            target="_blank"
                            rel="noreferrer"
                            className={LINK}
                          >
                            {p.name}
                          </a>
                        </th>
                        <td>{p.purpose}</td>
                        <td>{p.release}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Figure>
            <p>
              Checking a signature inside a Stellar contract is not new. In{' '}
              <a
                href="https://github.com/lorenzo-romano/CampusChain/blob/f139dcc/contracts/certificate/src/lib.rs"
                target="_blank"
                rel="noreferrer"
                className={LINK}
              >
                CampusChain
              </a>
              , an institution can revoke a certificate with a signature from its own key. OpenZeppelin’s{' '}
              <a
                href="https://github.com/OpenZeppelin/stellar-contracts/tree/main/packages/tokens/src/rwa/identity_verification/claim_issuer"
                target="_blank"
                rel="noreferrer"
                className={LINK}
              >
                claim issuer module
              </a>{' '}
              checks signed identity claims for regulated tokens. In that module a claim is checked again each time, and
              is not used up. A payment needs the opposite: a claim that works once.
            </p>
            <Figure caption="Table 2. Other projects, described from their public pages only.">
              <dl className="m-0 grid gap-x-10 gap-y-4 border-y border-[var(--border)] py-6 sm:grid-cols-2">
                {READ_PAGES.map((p) => (
                  <div key={p.name}>
                    <dt>
                      <a href={p.href} target="_blank" rel="noreferrer" className={`${LINK} font-medium`}>
                        {p.name}
                      </a>
                    </dt>
                    <dd className="m-0 text-sm text-[var(--text-muted)]">{p.purpose}</dd>
                  </div>
                ))}
              </dl>
            </Figure>
          </Section>

          <Section id="tools-in-use" title="Tools already in use">
            <p>We also asked what established tools do well, and used that to decide what CoreFlow should do.</p>
            <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
              {LESSONS.map((l) => (
                <div key={l.seen} className="grid gap-2 py-5 sm:grid-cols-2 sm:gap-8">
                  <p>
                    {l.seen}{' '}
                    <span className="text-sm">
                      <SourceLink source={l.source} />
                    </span>
                  </p>
                  <p className="text-[var(--text-muted)]">
                    <span className="font-medium text-[var(--text)]">In CoreFlow: </span>
                    {l.built}
                  </p>
                </div>
              ))}
            </div>
          </Section>

          <Section id="limitations" title="Limitations">
            <ul className="m-0 grid list-disc gap-4 pl-5">
              <li>The sample is small and hand-picked. Other projects may already do what we describe.</li>
              <li>
                Code changes. Our findings apply to the linked versions. We looked for signature checks inside the
                contracts, not for smart wallets that could accept an institution’s key.
              </li>
              <li>
                The audit figures come from news reports, not from the audit documents. They cover government programs,
                so they may not describe private foundations.
              </li>
              <li>
                A signed proof shows who confirmed, not that they told the truth. The institution must also protect its
                signing key.
              </li>
              <li>We have not measured whether CoreFlow prevents repeat payments in a real program.</li>
            </ul>
          </Section>

          <Section id="next" title="What comes next">
            <p>
              We plan to interview people at foundations, schools and clinics about how they confirm who qualifies, how
              often someone is paid twice, and what that costs them. We also plan to measure how long a confirmation
              takes and what it costs on Stellar’s test network.
            </p>
            <LinkButton className="justify-self-start" href={hrefFor('programs')}>
              Try practice mode
            </LinkButton>
          </Section>

          <Section id="disclosure" title="Disclosure">
            <p>
              Arjay Rosel is the founder of CoreFlow, which this paper discusses and which would gain from its
              conclusions. The author has no university affiliation for this work. Claude, an AI model made by
              Anthropic, helped search, read code and draft the text.
            </p>
          </Section>

          <Section id="citation" title="Citation">
            <p className="rounded-2xl bg-[var(--bg-subtle)] p-5">
              Rosel, A. (2027). <cite>{TITLE}</cite>. CoreFlow working paper. https://coreflow.asia/#/research
            </p>
          </Section>
        </div>
      </div>
    </article>
  );
}
