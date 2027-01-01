/** Keeps the page the same height while the first answer is on its way. */
export function LoadingRows({ label, rows }: { label: string; rows: number }) {
  return (
    <div role="status" className="overflow-hidden rounded-2xl bg-[var(--surface)]">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="group-row flex min-h-16 items-center px-4" aria-hidden="true">
          <div className="wb-skeleton h-4" style={{ width: `${60 - (i % 3) * 12}%` }} />
        </div>
      ))}
    </div>
  );
}
