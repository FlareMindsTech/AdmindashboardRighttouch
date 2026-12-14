// One CSV cell, safe to open in Excel / Sheets.
// Text that starts with = + - @ tab or CR is prefixed with ' so it is shown as text,
// not run as a formula (CSV/formula injection). Plain numbers are left as numbers.
export const csvCell = (value) => {
  if (value === null || value === undefined) return '""';
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  let text = typeof value === "object" ? JSON.stringify(value) : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

export const toCsvRow = (cells = []) => cells.map(csvCell).join(",");
