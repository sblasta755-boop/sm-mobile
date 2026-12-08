import * as FileSystem from "expo-file-system/legacy";
import * as Print from "expo-print";
import * as SecureStore from "expo-secure-store";
import * as Sharing from "expo-sharing";
import { mmToPoints, printDocument, type LabelPrintResult } from "@/domain/labels";
import { isUsbPrintingAvailable, printUsbImage } from "../../../modules/label-printer";

/**
 * Getting a label onto paper. The label arrives as a picture, so supporting another kind of printer means adding
 * one more way of sending that picture here.
 *  - "usb": a Brother QL printer plugged into an Android phone.
 *  - "system": the phone's print screen, which reaches any printer it already knows.
 */
export type PrinterKind = "usb" | "system";
export interface PrinterSettings {
  kind: PrinterKind;
  /** The black and red 62 mm roll needs to be named to the printer. */
  redRoll: boolean;
}

const KEY = "label-printer-settings";

export function usbAvailable(): boolean {
  return isUsbPrintingAvailable();
}

export async function loadPrinterSettings(): Promise<PrinterSettings> {
  const fallback: PrinterSettings = { kind: usbAvailable() ? "usb" : "system", redRoll: false };
  try {
    const saved = JSON.parse((await SecureStore.getItemAsync(KEY)) ?? "null") as Partial<PrinterSettings> | null;
    const settings = { ...fallback, ...saved };
    return settings.kind === "usb" && !usbAvailable() ? { ...settings, kind: "system" } : settings;
  } catch {
    return fallback;
  }
}

export async function savePrinterSettings(settings: PrinterSettings): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(settings));
}

export async function printLabelImage(label: LabelPrintResult, copies: number, settings: PrinterSettings): Promise<void> {
  if (settings.kind === "usb") {
    const file = `${FileSystem.cacheDirectory}label-${label.id}.png`;
    await FileSystem.writeAsStringAsync(file, label.image.split(",")[1], { encoding: FileSystem.EncodingType.Base64 });
    await printUsbImage(file.replace(/^file:\/\//, ""), label.widthMm, settings.redRoll, copies);
    return;
  }
  try {
    await Print.printAsync({ html: printDocument(label.image, label.widthMm, label.heightMm, copies) });
  } catch (error) {
    // Closing the print screen is not a failure.
    if (!/cancel|did not complete/i.test(error instanceof Error ? error.message : "")) throw error;
  }
}

/** A PDF at the label's own size, for a printer maker's app or to send on. */
export async function shareLabelPdf(label: LabelPrintResult, copies: number): Promise<void> {
  const { uri } = await Print.printToFileAsync({
    html: printDocument(label.image, label.widthMm, label.heightMm, copies),
    width: mmToPoints(label.widthMm),
    height: mmToPoints(label.heightMm),
  });
  await Sharing.shareAsync(uri, { mimeType: "application/pdf" });
}
