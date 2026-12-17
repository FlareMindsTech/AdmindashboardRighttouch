import { formatCsvDate, formatCsvPhone } from "utils/exportCsv";

const pad = (n) => String(n).padStart(2, "0");

const utf8Encode = (str) => {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(str);
  }
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(str, "utf8"));
  }
  const bytes = [];
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        const cp = 0x10000 + (((code - 0xd800) << 10) | (next - 0xdc00));
        bytes.push(
          0xf0 | (cp >> 18),
          0x80 | ((cp >> 12) & 0x3f),
          0x80 | ((cp >> 6) & 0x3f),
          0x80 | (cp & 0x3f)
        );
        i += 1;
        continue;
      }
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(bytes);
};

// Standard IEEE 802.3 CRC-32 lookup table for PKZIP entries.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

const crc32 = (bytes) => {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
};

const toDosDateTime = (date = new Date()) => {
  const year = Math.max(1980, date.getFullYear());
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { dosTime, dosDate };
};

/**
 * Packages `{ name, content }` entries into an uncompressed PKZIP archive (`Uint8Array`).
 */
const buildZipArchive = (entries) => {
  const { dosTime, dosDate } = toDosDateTime();
  const prepared = entries.map((entry) => {
    const nameBytes = utf8Encode(entry.name);
    const dataBytes =
      entry.content instanceof Uint8Array ? entry.content : utf8Encode(entry.content);
    return {
      nameBytes,
      dataBytes,
      crc: crc32(dataBytes),
    };
  });

  let localSize = 0;
  let centralSize = 0;
  for (const item of prepared) {
    localSize += 30 + item.nameBytes.length + item.dataBytes.length;
    centralSize += 46 + item.nameBytes.length;
  }
  const totalSize = localSize + centralSize + 22;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);

  let offset = 0;
  const offsets = [];
  for (const item of prepared) {
    offsets.push(offset);
    view.setUint32(offset, 0x04034b50, true);
    view.setUint16(offset + 4, 20, true);
    view.setUint16(offset + 6, 0x0800, true); // UTF-8 filename flag
    view.setUint16(offset + 8, 0, true); // compression: store
    view.setUint16(offset + 10, dosTime, true);
    view.setUint16(offset + 12, dosDate, true);
    view.setUint32(offset + 14, item.crc, true);
    view.setUint32(offset + 18, item.dataBytes.length, true);
    view.setUint32(offset + 22, item.dataBytes.length, true);
    view.setUint16(offset + 26, item.nameBytes.length, true);
    view.setUint16(offset + 28, 0, true);
    out.set(item.nameBytes, offset + 30);
    out.set(item.dataBytes, offset + 30 + item.nameBytes.length);
    offset += 30 + item.nameBytes.length + item.dataBytes.length;
  }

  const centralStart = offset;
  prepared.forEach((item, idx) => {
    view.setUint32(offset, 0x02014b50, true);
    view.setUint16(offset + 4, 20, true);
    view.setUint16(offset + 6, 20, true);
    view.setUint16(offset + 8, 0x0800, true);
    view.setUint16(offset + 10, 0, true);
    view.setUint16(offset + 12, dosTime, true);
    view.setUint16(offset + 14, dosDate, true);
    view.setUint32(offset + 16, item.crc, true);
    view.setUint32(offset + 20, item.dataBytes.length, true);
    view.setUint32(offset + 24, item.dataBytes.length, true);
    view.setUint16(offset + 28, item.nameBytes.length, true);
    view.setUint16(offset + 30, 0, true);
    view.setUint16(offset + 32, 0, true);
    view.setUint16(offset + 34, 0, true);
    view.setUint16(offset + 36, 0, true);
    view.setUint32(offset + 38, 0, true);
    view.setUint32(offset + 42, offsets[idx], true);
    out.set(item.nameBytes, offset + 46);
    offset += 46 + item.nameBytes.length;
  });

  view.setUint32(offset, 0x06054b50, true);
  view.setUint16(offset + 4, 0, true);
  view.setUint16(offset + 6, 0, true);
  view.setUint16(offset + 8, prepared.length, true);
  view.setUint16(offset + 10, prepared.length, true);
  view.setUint32(offset + 12, centralSize, true);
  view.setUint32(offset + 16, centralStart, true);
  view.setUint16(offset + 20, 0, true);

  return out;
};

const colLetter = (index) => {
  let n = index + 1;
  let letters = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
};

// Strip XML 1.0 invalid control characters and escape special XML entities.
const escapeXml = (str) =>
  String(str)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const sanitizeSheetName = (name) => {
  const cleaned = String(name || "Export")
    .replace(/[\\/?*[\]:]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 31);
  return cleaned || "Export";
};

// Neutralize spreadsheet formula injection while keeping valid numbers numeric.
const normalizeCell = (raw) => {
  if (raw === null || raw === undefined) {
    return { kind: "empty", text: "" };
  }
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return { kind: "number", num: raw, text: String(raw) };
  }
  let text = typeof raw === "object" ? JSON.stringify(raw) : String(raw);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) {
    text = `'${text}`;
  }
  return { kind: "string", text };
};

const formatTypedValue = (raw, type, { fullPhones = false } = {}) => {
  if (type === "date") return formatCsvDate(raw);
  if (type === "phone") return formatCsvPhone(raw, { full: fullPhones });
  return raw;
};

const maxLineLength = (text) =>
  String(text || "")
    .split(/\r?\n/)
    .reduce((max, line) => Math.max(max, line.length), 0);

const buildStylesXml = () => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font>
      <sz val="11"/>
      <color rgb="FF0F172A"/>
      <name val="Calibri"/>
      <family val="2"/>
    </font>
    <font>
      <b/>
      <sz val="11"/>
      <color rgb="FFFFFFFF"/>
      <name val="Calibri"/>
      <family val="2"/>
    </font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FF0D5E57"/></left>
      <right style="thin"><color rgb="FF0D5E57"/></right>
      <top style="thin"><color rgb="FF0D5E57"/></top>
      <bottom style="medium"><color rgb="FF0D5E57"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="6">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="0"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="0"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="0"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" wrapText="0"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" wrapText="0"/>
    </xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;

const buildWorksheetXml = (headers, matrix) => {
  const safeHeaders = headers.length > 0 ? headers : ["Export"];
  const colCount = safeHeaders.length;
  const maxLengths = safeHeaders.map((h) => maxLineLength(h));

  const normalizedRows = matrix.map((row) =>
    safeHeaders.map((_, cIdx) => {
      const cell = normalizeCell(row[cIdx]);
      const len = maxLineLength(cell.text);
      if (len > maxLengths[cIdx]) {
        maxLengths[cIdx] = len;
      }
      return cell;
    })
  );

  // Generous column widths so headers, ObjectIds, emails, and dd-mm-yyyy hh:mm dates never show ####.
  const colsXml = maxLengths
    .map((len, idx) => {
      const width = Math.min(52, Math.max(15, len + 6));
      return `<col min="${idx + 1}" max="${idx + 1}" width="${width}" customWidth="1"/>`;
    })
    .join("");

  const headerCellsXml = safeHeaders
    .map((label, cIdx) => {
      const ref = `${colLetter(cIdx)}1`;
      const text = escapeXml(String(label ?? ""));
      return `<c r="${ref}" s="1" t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
    })
    .join("");

  const rowsXml = [
    `<row r="1" ht="30" customHeight="1">${headerCellsXml}</row>`,
    ...normalizedRows.map((rowCells, rIdx) => {
      const excelRowNum = rIdx + 2;
      const isZebra = rIdx % 2 === 1;
      const cellsXml = rowCells
        .map((cell, cIdx) => {
          const ref = `${colLetter(cIdx)}${excelRowNum}`;
          if (cell.kind === "number") {
            const styleId = isZebra ? 5 : 4;
            return `<c r="${ref}" s="${styleId}"><v>${cell.num}</v></c>`;
          }
          const styleId = isZebra ? 3 : 2;
          return `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(
            cell.text
          )}</t></is></c>`;
        })
        .join("");
      return `<row r="${excelRowNum}" ht="22" customHeight="1">${cellsXml}</row>`;
    }),
  ].join("");

  const lastCol = colLetter(colCount - 1);
  const lastRow = Math.max(1, normalizedRows.length + 1);
  const refRange = `A1:${lastCol}${lastRow}`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="${refRange}"/>
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="22"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
  <autoFilter ref="${refRange}"/>
</worksheet>`;
};

/**
 * Generates a styled `.xlsx` workbook buffer (`Uint8Array`) from plain headers and 2D row values.
 */
export const buildStyledXlsxFromGrid = (
  headers = [],
  matrix = [],
  { sheetName = "Export" } = {}
) => {
  const safeSheetName = escapeXml(sanitizeSheetName(sheetName));
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${safeSheetName}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  return buildZipArchive([
    { name: "[Content_Types].xml", content: contentTypes },
    { name: "_rels/.rels", content: rootRels },
    { name: "xl/workbook.xml", content: workbook },
    { name: "xl/_rels/workbook.xml.rels", content: workbookRels },
    { name: "xl/styles.xml", content: buildStylesXml() },
    { name: "xl/worksheets/sheet1.xml", content: buildWorksheetXml(headers, matrix) },
  ]);
};

/**
 * Generates a styled `.xlsx` workbook buffer (`Uint8Array`) from row objects and `{ label, value, type }` column descriptors.
 */
export const buildStyledXlsx = (
  rows = [],
  columns = [],
  { fullPhones = false, sheetName = "Export" } = {}
) => {
  const headers = columns.map((col) => col.label);
  const matrix = rows.map((row) =>
    columns.map((col) => {
      let raw;
      try {
        raw = col.value(row);
      } catch {
        raw = "";
      }
      return formatTypedValue(raw, col.type, { fullPhones });
    })
  );
  return buildStyledXlsxFromGrid(headers, matrix, { sheetName });
};

/** Returns a dated `.xlsx` filename, e.g. `"customers_2026-12-17.xlsx"`. */
export const xlsxFileName = (base) => {
  const d = new Date();
  return `${base}_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.xlsx`;
};

/** Triggers a browser download for a binary `.xlsx` workbook payload. */
export const downloadXlsx = (bytes, filename) => {
  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 0);
};

/** Builds and downloads a styled `.xlsx` workbook from plain header + matrix arrays. */
export const downloadExcelFromGrid = ({
  headers = [],
  rows = [],
  fileBase = "export",
  sheetName = "Export",
}) => {
  const bytes = buildStyledXlsxFromGrid(headers, rows, { sheetName });
  downloadXlsx(bytes, xlsxFileName(fileBase));
};
