// Shared "Export CSV" flow for admin lists: load the rows (usually every page
// with the current filters), build the file, download it, and tell the user
// how it went. Owners get full phone numbers; everyone else gets the masked
// form the lists show.
import { useCallback, useState } from "react";
import { useAppToast } from "components/feedback";
import { useAppSelector } from "store/hooks";
import { isOwnerRole, selectRole } from "store/slices/authSlice";
import { CSV_EXPORT_ROW_CAP } from "utils/exportCsv";
import {
  buildStyledXlsx,
  downloadXlsx,
  xlsxFileName,
} from "utils/exportXlsx";

export const useCsvExport = () => {
  const toast = useAppToast();
  const role = useAppSelector(selectRole);
  const [exporting, setExporting] = useState(false);

  /**
   * load: async () => ({ rows, capped? }) — throw on failure.
   * columns: see utils/exportCsv buildCsv / utils/exportXlsx buildStyledXlsx.
   * fileBase: e.g. "complaints" -> complaints_2026-12-16.xlsx
   * sheetName: optional worksheet tab title.
   */
  const runExport = useCallback(
    async ({ load, columns, fileBase, sheetName }) => {
      if (exporting) return;
      setExporting(true);
      try {
        const { rows = [], capped = false } = (await load()) || {};
        if (rows.length === 0) {
          toast.info("Nothing to export with the current filters.", {
            title: "No rows",
          });
          return;
        }
        const workbook = buildStyledXlsx(rows, columns, {
          fullPhones: isOwnerRole(role),
          sheetName: sheetName || fileBase || "Export",
        });
        downloadXlsx(workbook, xlsxFileName(fileBase));
        if (capped) {
          toast.warning(
            `Only the first ${CSV_EXPORT_ROW_CAP.toLocaleString("en-IN")} rows were exported. Narrow the filters to export the rest.`,
            { title: "Export capped" }
          );
        } else {
          toast.success(`${rows.length.toLocaleString("en-IN")} rows exported.`, {
            title: "Excel downloaded",
          });
        }
      } catch (err) {
        toast.error(err, { title: "Export failed" });
      } finally {
        setExporting(false);
      }
    },
    [exporting, role, toast]
  );

  return { exporting, runExport };
};

export default useCsvExport;
