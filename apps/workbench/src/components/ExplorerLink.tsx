import { ExternalLink } from 'lucide-react';
import { EXPLORER_URL } from '../lib/data';

export const explorerTx = (hash: string) => `${EXPLORER_URL}/tx/${hash}`;
export const explorerContract = (id: string) => `${EXPLORER_URL}/contract/${id}`;

/** A link to a public Stellar record. `of` tells apart links that read the same. */
export function ExplorerLink({
  href,
  children,
  of,
  onClick,
}: {
  href: string;
  children: string;
  of?: string;
  onClick?: () => void;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={onClick}
      className="inline-flex min-h-6 items-center gap-1.5 text-sm font-medium text-[var(--accent-text)] no-underline hover:underline"
    >
      <span>
        {children}
        <span className="visually-hidden">{of ? `: ${of}` : ''} (opens in a new tab)</span>
      </span>
      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    </a>
  );
}
