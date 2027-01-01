import { ChevronRight, type LucideIcon } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import type { PersonStatus } from '../lib/programs';
import { hrefFor, type Route } from '../lib/router';

/** Shared controls: capsule buttons, grouped lists and status labels. */
type Look = 'primary' | 'secondary' | 'plain' | 'danger';

const LOOKS: Record<Look, string> = {
  primary: 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]',
  secondary: 'bg-[var(--fill)] text-[var(--text)] hover:bg-[var(--fill-hover)]',
  plain: 'text-[var(--accent-text)] hover:underline',
  // White text passes on this red in both themes.
  danger: 'bg-[#c5001a] text-white hover:bg-[#a30016]',
};

export const buttonClass = (look: Look = 'primary', large = false): string =>
  `inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full font-medium no-underline transition-colors active:opacity-80 disabled:cursor-default disabled:opacity-45 ${
    large ? 'min-h-12 text-base' : 'min-h-10 text-sm'
  } ${look === 'plain' ? 'px-1' : large ? 'px-6' : 'px-4'} ${LOOKS[look]}`;

export function Button({
  look,
  large,
  className = '',
  ...rest
}: ComponentProps<'button'> & { look?: Look; large?: boolean }) {
  return <button type="button" className={`${buttonClass(look, large)} ${className}`} {...rest} />;
}

export function LinkButton({
  look,
  large,
  className = '',
  ...rest
}: ComponentProps<'a'> & { look?: Look; large?: boolean }) {
  return <a className={`${buttonClass(look, large)} ${className}`} {...rest} />;
}

/** Large page title. Takes focus after in-app navigation so keyboard and screen-reader users land on it. */
export function Title({ children, lede, actions }: { children: ReactNode; lede?: ReactNode; actions?: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (document.activeElement?.closest('nav')) ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1
          ref={ref}
          tabIndex={-1}
          className="text-3xl font-bold tracking-[-0.025em] text-[var(--text)] focus:outline-none sm:text-4xl"
        >
          {children}
        </h1>
        {lede ? <p className="mt-1.5 max-w-2xl text-[var(--text-muted)]">{lede}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function Group({ title, note, children }: { title?: ReactNode; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid min-w-0 gap-2">
      {title ? <h2 className="px-1 text-xl font-bold tracking-[-0.018em]">{title}</h2> : null}
      <div className="group-list overflow-hidden rounded-2xl bg-[var(--surface)]">{children}</div>
      {note ? <p className="px-4 text-xs text-[var(--text-muted)]">{note}</p> : null}
    </section>
  );
}

const TILE: Record<string, string> = {
  blue: 'bg-[#007aff]',
  green: 'bg-[#1f7a35]',
  orange: 'bg-[#c65102]',
  purple: 'bg-[#8944ab]',
  gray: 'bg-[#6c6c70]',
};

/** White glyph on a filled tile, as in a system settings list. */
export function Glyph({ icon: Icon, color }: { icon: LucideIcon; color: keyof typeof TILE & string }) {
  return (
    <span
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white ${TILE[color]}`}
      aria-hidden="true"
    >
      <Icon className="h-[1.125rem] w-[1.125rem]" strokeWidth={2.2} />
    </span>
  );
}

export function Row({
  href,
  lead,
  title,
  detail,
  trail,
}: {
  href?: string;
  lead?: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  trail?: ReactNode;
}) {
  const body = (
    <>
      {lead}
      <span className="min-w-0 flex-1">
        <span className="block font-medium [overflow-wrap:anywhere]">{title}</span>
        {detail ? (
          <span className="block text-sm text-[var(--text-muted)] [overflow-wrap:anywhere]">{detail}</span>
        ) : null}
      </span>
      {trail ? <span className="shrink-0 text-right">{trail}</span> : null}
      {href ? <ChevronRight className="h-4 w-4 shrink-0 text-[var(--border-strong)]" aria-hidden="true" /> : null}
    </>
  );
  const cls = 'group-row flex min-h-14 items-center gap-3.5 px-4 py-3 text-[var(--text)]';
  return href ? (
    <a href={href} className={`${cls} no-underline transition-colors hover:bg-[var(--surface-2)]`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}

const STATUS: Record<PersonStatus, [string, string]> = {
  waiting: ['Waiting for proof', 'bg-[var(--warn-soft)] text-[var(--warn)]'],
  paid: ['Paid', 'bg-[var(--ok-soft)] text-[var(--ok)]'],
  returned: ['Returned to you', 'bg-[var(--fill)] text-[var(--text)]'],
};

export function StatusLabel({ status }: { status: PersonStatus }) {
  const [text, cls] = STATUS[status];
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {text}
    </span>
  );
}

const TONES = {
  neutral: 'bg-[var(--fill)] text-[var(--text)]',
  ok: 'bg-[var(--ok-soft)] text-[var(--ok)]',
  warn: 'bg-[var(--warn-soft)] text-[var(--warn)]',
  bad: 'bg-[var(--bad-soft)] text-[var(--bad)]',
};
export type Tone = keyof typeof TONES;

/** A state in words. The colour only repeats what the words say. */
export function Tag({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[tone]}`}>
      {children}
    </span>
  );
}

/** What each set-up state of a Stellar account is called, everywhere. */
export const SETUP: Record<'PENDING' | 'SUBMITTED' | 'CONFIRMED' | 'FAILED_RETRYABLE' | 'EXTERNAL', [string, Tone]> = {
  CONFIRMED: ['On Stellar', 'ok'],
  PENDING: ['Not set up yet', 'warn'],
  SUBMITTED: ['Setting up', 'neutral'],
  FAILED_RETRYABLE: ['Set-up not finished', 'warn'],
  EXTERNAL: ['Own wallet', 'neutral'],
};

/** Links between the parts of one page. Each part has its own address. */
export function PageNav({
  label,
  route,
  pages,
  current,
}: {
  label: string;
  route: Route;
  pages: { path: string; label: string }[];
  current: string;
}) {
  const nav = useRef<HTMLElement>(null);
  // On a narrow screen the row scrolls sideways. Keep the current page in view.
  useLayoutEffect(() => {
    const link = nav.current?.querySelector('[aria-current]');
    if (!nav.current || !link) return;
    nav.current.scrollLeft += link.getBoundingClientRect().left - nav.current.getBoundingClientRect().left - 16;
  }, [current]);
  return (
    <nav ref={nav} aria-label={label} className="-mx-1 flex gap-1 overflow-x-auto px-1">
      {pages.map((p) => (
        <a
          key={p.path}
          href={hrefFor(route, p.path)}
          aria-current={p.path === current ? 'page' : undefined}
          className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-3.5 text-sm no-underline transition-colors ${
            p.path === current
              ? 'bg-[var(--fill)] font-medium text-[var(--text)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          {p.label}
        </a>
      ))}
    </nav>
  );
}
