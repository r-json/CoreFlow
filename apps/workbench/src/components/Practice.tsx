/** Shown wherever amounts appear, so practice money is never mistaken for real money. */
export function PracticeNote() {
  return (
    <p className="rounded-xl bg-[var(--accent-soft)] px-4 py-2.5 text-sm" role="note">
      <strong className="font-semibold">Practice mode.</strong> No real money moves, and your entries stay in this
      browser.
    </p>
  );
}

export const PAGE = 'mx-auto grid w-full max-w-3xl content-start gap-7 px-4 py-7 sm:px-8 sm:py-10';

export const formatDate = (ms: number): string =>
  new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export const formatTime = (ms: number): string =>
  new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
