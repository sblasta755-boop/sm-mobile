import * as FileSystem from "expo-file-system/legacy";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as XLSX from "xlsx";
import { appAlert } from "@/components/Dialog";
import { csvSafe } from "@/domain/scheduleReports";

export type TableFormat = "pdf" | "xlsx" | "csv";

export interface SharedTable {
  filename: string;
  title: string;
  organisation: string;
  color: string;
  sheetName: string;
  header: string[];
  rows: (string | number)[][];
}

const esc = (v: string | number) =>
  String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Writes a report as CSV, Excel or PDF and hands it to the share sheet. */
export async function shareTable(format: TableFormat, table: SharedTable) {
  const { filename, title, organisation, color, header, rows, sheetName } = table;
  const uri = `${FileSystem.cacheDirectory}${filename}.${format}`;
  let mimeType = "text/csv";
  let UTI = "public.comma-separated-values-text";
  if (format === "pdf") {
    const cells = (row: (string | number)[], tag: string) =>
      `<tr>${row.map((c) => `<${tag}>${esc(c)}</${tag}>`).join("")}</tr>`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body { font: 10px Helvetica, Arial, sans-serif; margin: 20px; color: #111827; }
header { border-left: 6px solid ${esc(color)}; padding-left: 10px; margin-bottom: 12px; }
h1 { font-size: 16px; margin: 0; }
table { width: 100%; border-collapse: collapse; }
th { text-align: left; background: ${esc(color)}; color: #ffffff; padding: 4px; }
td { padding: 4px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
</style></head><body><header><h1>${esc(title)}</h1><div>${esc(organisation)}</div></header><table>${cells(header, "th")}${rows.map((r) => cells(r, "td")).join("")}</table></body></html>`;
    const printed = await Print.printToFileAsync({
      html,
      width: 842,
      height: 595,
    });
    await FileSystem.deleteAsync(uri, { idempotent: true });
    await FileSystem.moveAsync({ from: printed.uri, to: uri });
    mimeType = "application/pdf";
    UTI = "com.adobe.pdf";
  } else if (format === "xlsx") {
    const book = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      [title],
      [organisation],
      [],
      header,
      ...rows,
    ]);
    sheet["!cols"] = header.map((_, i) => ({
      wch: i === 8 ? 44 : 16,
    }));
    XLSX.utils.book_append_sheet(book, sheet, sheetName);
    const base64 = XLSX.write(book, {
      bookType: "xlsx",
      type: "base64",
    }) as string;
    await FileSystem.writeAsStringAsync(uri, base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
    mimeType =
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    UTI = "org.openxmlformats.spreadsheetml.sheet";
  } else {
    const csv = `\uFEFF${[header, ...rows].map((r) => r.map(csvSafe).join(",")).join("\r\n")}`;
    await FileSystem.writeAsStringAsync(uri, csv, {
      encoding: FileSystem.EncodingType.UTF8,
    });
  }
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(uri, { mimeType, UTI, dialogTitle: title });
  else appAlert("Report ready", "Sharing isn't available on this device.");
}
