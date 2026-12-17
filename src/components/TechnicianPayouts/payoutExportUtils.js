/**
 * payoutExportUtils.js
 * Safe CSV export and spreadsheet formula-injection sanitization for RightTouch Payout Console.
 *
 * Implements RFC 4180 compliant CSV generation:
 * - Proper quote escaping for fields with commas, newlines, or quotes
 * - OWASP / CWE-1236 Formula Injection Mitigation:
 *   Prefixes potentially dangerous leading characters (=, +, -, @, \t, \r) with a single quote (')
 *   while preserving valid negative numeric amounts.
 * - Integer paise to INR rupees conversion.
 */
import { formatCsvDate, maskPhoneValue } from "utils/exportCsv";
import { downloadExcelFromGrid } from "utils/exportXlsx";

import { resolvePenaltyPaise } from "./payoutPenalty";

/**
 * Sanitizes a cell value to prevent CSV / Spreadsheet formula injection.
 * @param {any} value
 * @returns {string}
 */
export const sanitizeCsvCell = (value) => {
  if (value === null || value === undefined) {
    return "";
  }
  let str = String(value);

  // If the value starts with formula triggers (=, +, @, \t, \r), prefix with a single quote (')
  // For negative numbers (starts with -), only sanitize if it is NOT a pure number (e.g. -CMD|... vs -125.50)
  if (/^[=+@\t\r]/.test(str)) {
    str = `'${str}`;
  } else if (/^-[A-Za-z_=(@]/.test(str)) {
    str = `'${str}`;
  }

  // RFC 4180: If the string contains comma, quote, or newline, escape quotes and wrap in quotes
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

/**
 * Converts a list of withdrawal objects into safe, RFC 4180 CSV text.
 * @param {Array<object>} withdrawals
 * @param {{ maskPhones?: boolean }} [options] maskPhones: write 98••••1618
 *   instead of the full number (for non-Owner exports).
 * @returns {string}
 */
export const buildWithdrawalsGrid = (withdrawals = [], { maskPhones = false } = {}) => {
  if (!Array.isArray(withdrawals) || withdrawals.length === 0) {
    throw new Error("No withdrawal records found to export.");
  }

  const headers = [
    "Withdrawal ID",
    "Technician Name",
    "Mobile Number",
    "Requested Date",
    "Gross Amount (INR)",
    "Commission Deduction (INR)",
    "Penalty Deduction (INR)",
    "Net Payable (INR)",
    "Payout Mode",
    "Status",
    "Bank Ref / UTR",
    "Destination Account",
    "Paid Date",
    "Origin",
    "Admin Note",
  ];

  const rows = withdrawals.map((item) => {
    const grossPaise =
      item.requestedAmountPaise ??
      item.amountPaise ??
      (item.amount ? Math.round(item.amount * 100) : 0);
    const commPaise = item.commissionDeductionPaise ?? (item.commissionAmount ? Math.round(item.commissionAmount * 100) : 0);
    const penaltyPaise = resolvePenaltyPaise(item);
    const netPaise =
      item.netPayoutAmountPaise ??
      item.financials?.netPayoutAmountPaise ??
      grossPaise - (commPaise + penaltyPaise);

    // Resolve technician name & phone safely
    let techName = item.technicianName || "";
    let techPhone = "";
    const tech = item.technicianId || item.technician;
    if (tech && typeof tech === "object") {
      if (tech.userId && typeof tech.userId === "object") {
        techName = techName || `${tech.userId.fname || ""} ${tech.userId.lname || ""}`.trim() || tech.userId.name || "";
        techPhone = tech.userId.mobileNumber || "";
      }
      techName = techName || tech.name || `${tech.fname || ""} ${tech.lname || ""}`.trim();
      techPhone = techPhone || tech.mobileNumber || "";
    }
    if (!techName) techName = "Technician";

    const paidRaw = item.timestamps?.paidAt || item.paidAt;

    const destination = item.payoutDestination || item.bankDetails?.accountNumber
      ? `****${String(item.bankDetails?.accountNumber || item.payoutDestination).slice(-4)}`
      : "";

    return [
      item._id || item.withdrawalId || "",
      techName,
      maskPhones ? maskPhoneValue(techPhone) : techPhone,
      formatCsvDate(item.createdAt),
      Number((grossPaise / 100).toFixed(2)),
      Number((commPaise / 100).toFixed(2)),
      Number((penaltyPaise / 100).toFixed(2)),
      Number((netPaise / 100).toFixed(2)),
      item.payoutMode || "Bank Transfer",
      item.status || "requested",
      item.utr || "",
      destination,
      formatCsvDate(paidRaw),
      item.origin || "technician_requested",
      item.adminNote || item.reason || "",
    ];
  });

  return { headers, rows };
};

export const generateWithdrawalsCsv = (withdrawals = [], options = {}) => {
  const { headers, rows } = buildWithdrawalsGrid(withdrawals, options);
  const lines = rows.map((row) => row.map(sanitizeCsvCell).join(","));
  return [headers.join(","), ...lines].join("\r\n");
};

/** Downloads a styled Excel workbook for technician withdrawals. */
export const exportWithdrawalsExcel = (
  withdrawals = [],
  { maskPhones = false, fileBase = "RightTouch_Payouts", sheetName = "Payouts" } = {}
) => {
  const { headers, rows } = buildWithdrawalsGrid(withdrawals, { maskPhones });
  downloadExcelFromGrid({ headers, rows, fileBase, sheetName });
};

/**
 * Converts approved withdrawals into a batch bank upload CSV file.
 * @param {Array<object>} withdrawals
 * @returns {string}
 */
export const generateBulkBankCsv = (withdrawals = []) => {
  if (!Array.isArray(withdrawals) || withdrawals.length === 0) {
    throw new Error("No approved withdrawal records available for batch bank transfer.");
  }

  const headers = [
    "Payment Reference / Withdrawal ID",
    "Beneficiary Name",
    "Bank Account Number",
    "IFSC Code",
    "Amount (INR)",
    "Payment Mode",
    "Remarks",
  ];

  const rows = withdrawals.map((item) => {
    const grossPaise =
      item.requestedAmountPaise ??
      item.amountPaise ??
      (item.amount ? Math.round(item.amount * 100) : 0);
    const commPaise = item.commissionDeductionPaise ?? 0;
    const penaltyPaise = resolvePenaltyPaise(item);
    const netPaise =
      item.netPayoutAmountPaise ??
      item.financials?.netPayoutAmountPaise ??
      grossPaise - (commPaise + penaltyPaise);

    const bank = item.bankDetails || {};
    const tech = item.technicianId || item.technician || {};
    const beneficiaryName =
      bank.accountHolderName ||
      tech.name ||
      (tech.userId ? `${tech.userId.fname || ""} ${tech.userId.lname || ""}`.trim() : "") ||
      "Technician";

    return [
      sanitizeCsvCell(item._id || item.withdrawalId || ""),
      sanitizeCsvCell(beneficiaryName),
      sanitizeCsvCell(bank.accountNumber || item.payoutDestination || ""),
      sanitizeCsvCell(bank.ifscCode || ""),
      sanitizeCsvCell((netPaise / 100).toFixed(2)),
      sanitizeCsvCell(item.payoutMode || "NEFT"),
      sanitizeCsvCell(`RightTouch Payout #${String(item._id || "").slice(-8)}`),
    ].join(",");
  });

  return [headers.join(","), ...rows].join("\r\n");
};

/**
 * Triggers a client-side file download of CSV content with proper BOM and UTF-8 encoding.
 * @param {string} csvContent
 * @param {string} filename
 */
export const downloadCsvFile = (csvContent, filename) => {
  if (!csvContent || typeof csvContent !== "string") {
    throw new Error("Invalid CSV content. Cannot download empty file.");
  }

  // Prepend UTF-8 BOM (\uFEFF) so Excel correctly displays Unicode characters
  const blob = new Blob(["\uFEFF" + csvContent], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
