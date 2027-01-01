function cell(val: unknown): string {
  const str = val === null || val === undefined ? '' : String(val);
  // Spreadsheets run a cell that starts with one of these as a formula; the apostrophe stops that.
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return safe !== str || /[",\n\r]/.test(str) ? `"${safe.replace(/"/g, '""')}"` : str;
}

/** A CSV file with these columns, safe to open in a spreadsheet. */
export function toCsv(columns: string[], records: Array<Record<string, unknown>>): string {
  return [columns.join(','), ...records.map((r) => columns.map((c) => cell(r[c])).join(','))].join('\n');
}
