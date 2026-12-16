// CSV export for admin lists.
//
// - Cells go through csvCell (utils/csvSafe), so text that starts like a
//   spreadsheet formula (= + - @) is shown as text, not run.
// - The file starts with a UTF-8 BOM so Excel shows ₹, names and the
//   masked-phone dots correctly.
// - Phone numbers are written with a space ("98765 43210") so Excel keeps
//   them as text instead of turning them into numbers.
// - Dates are dd-mm-yyyy hh:mm in the browser's local time.
// - fetchAllPages reads a server-paged list with the current filters, page by
//   page, up to CSV_EXPORT_ROW_CAP rows.
import { csvCell } from "utils/csvSafe";

export const CSV_EXPORT_ROW_CAP = 10000;
const BOM = "﻿";

const pad = (n) => String(n).padStart(2, "0");

/** "05-03-2026 14:07", or "" for a missing or invalid date. */
export const formatCsvDate = (value) => {
  if (value === null || value === undefined || value === "") return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
};

/** Same mask the lists show (MaskedPhone): 98••••1618. */
export const maskPhoneValue = (phone) => {
  if (phone === null || phone === undefined) return "";
  const str = String(phone).trim();
  return str.length >= 8 ? `${str.slice(0, 2)}••••${str.slice(-4)}` : str;
};

/**
 * Phone for a CSV cell. Full numbers only when `full` (the Owner);
 * everyone else gets the masked form the lists show.
 * Full numbers are spaced so spreadsheets keep them as text.
 */
export const formatCsvPhone = (phone, { full = false } = {}) => {
  if (phone === null || phone === undefined || String(phone).trim() === "") return "";
  if (!full) return maskPhoneValue(phone);
  const digits = String(phone).replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 10) return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  return String(phone).trim();
};

const formatCell = (raw, type, options) => {
  if (type === "date") return formatCsvDate(raw);
  if (type === "phone") return formatCsvPhone(raw, options);
  return raw;
};

/**
 * columns: [{ label, value: (row) => any, type?: "text" | "date" | "phone" }]
 * options: { fullPhones?: boolean }
 */
export const buildCsv = (rows = [], columns = [], { fullPhones = false } = {}) => {
  const header = columns.map((col) => csvCell(col.label)).join(",");
  const lines = rows.map((row) =>
    columns
      .map((col) => {
        let raw;
        try {
          raw = col.value(row);
        } catch {
          raw = "";
        }
        return csvCell(formatCell(raw, col.type, { full: fullPhones }));
      })
      .join(",")
  );
  return BOM + [header, ...lines].join("\r\n");
};

/** "complaints_2026-12-16.csv" */
export const csvFileName = (base) => {
  const d = new Date();
  return `${base}_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.csv`;
};

export const downloadCsv = (csv, filename) => {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 0);
};

/**
 * Read every page of a server list.
 * fetchPage(page, limit) must resolve to { rows, totalPages?, total? } or
 * throw. Stops at the last page, an empty page, or `cap` rows.
 * Returns { rows, capped, total }.
 */
export const fetchAllPages = async (
  fetchPage,
  { pageSize = 100, cap = CSV_EXPORT_ROW_CAP, maxPages = 1000 } = {}
) => {
  const rows = [];
  let total = null;
  for (let page = 1; page <= maxPages; page += 1) {
    const result = (await fetchPage(page, pageSize)) || {};
    const pageRows = Array.isArray(result.rows) ? result.rows : [];
    if (Number.isFinite(Number(result.total))) total = Number(result.total);
    rows.push(...pageRows);
    if (rows.length >= cap) {
      return { rows: rows.slice(0, cap), capped: true, total };
    }
    const totalPages = Number(result.totalPages);
    const more = Number.isFinite(totalPages) && totalPages > 0
      ? page < totalPages
      : pageRows.length === pageSize;
    if (!more || pageRows.length === 0) break;
  }
  return { rows, capped: false, total };
};
