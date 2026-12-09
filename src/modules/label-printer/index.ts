import { Platform } from "react-native";
import { requireNativeModule } from "expo-modules-core";

// Android only: iPhones cannot print to these printers over USB.

interface LabelPrinterNative {
  isAvailable(): boolean;
  connectedPrinter(): string | null;
  printImage(path: string, widthMm: number, redRoll: boolean, copies: number): Promise<void>;
}

function native(): LabelPrinterNative | null {
  if (Platform.OS !== "android") return null;
  try {
    return requireNativeModule<LabelPrinterNative>("LabelPrinter");
  } catch {
    // Not linked into this build (an APK made before this module existed).
    return null;
  }
}

/** True when this build includes Brother's printer software. */
export function isUsbPrintingAvailable(): boolean {
  return native()?.isAvailable() ?? false;
}

export function connectedUsbPrinter(): string | null {
  return native()?.connectedPrinter() ?? null;
}

export async function printUsbImage(path: string, widthMm: number, redRoll: boolean, copies: number) {
  const printer = native();
  if (!printer) throw new Error("USB printing is not available on this phone.");
  await printer.printImage(path, widthMm, redRoll, copies);
}
