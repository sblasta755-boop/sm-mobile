package expo.modules.labelprinter

import android.content.Context
import android.hardware.usb.UsbManager
import com.brother.sdk.lmprinter.Channel
import com.brother.sdk.lmprinter.OpenChannelError
import com.brother.sdk.lmprinter.PrintError
import com.brother.sdk.lmprinter.PrinterDriverGenerator
import com.brother.sdk.lmprinter.PrinterModel
import com.brother.sdk.lmprinter.setting.QLPrintSettings

/** Brother Print SDK v4. Returns null when printed, else what to tell the person. */
object BrotherDriver {
  const val available = true

  fun print(context: Context, usbManager: UsbManager, path: String, widthMm: Int, redRoll: Boolean, copies: Int): String? {
    val opened = PrinterDriverGenerator.openChannel(Channel.newUsbChannel(usbManager))
    if (opened.error.code != OpenChannelError.ErrorCode.NoError) {
      return "Could not connect to the printer. Check the cable, and that Editor Lite is off (its green light)."
    }
    val driver = opened.driver
    try {
      val settings = QLPrintSettings(PrinterModel.QL_800)
      settings.labelSize = rollFor(widthMm, redRoll)
      settings.isAutoCut = true
      settings.workPath = context.cacheDir.absolutePath
      repeat(copies.coerceIn(1, 20)) {
        val result = driver.printImage(path, settings)
        if (result.code != PrintError.ErrorCode.NoError) return describe(result)
      }
      return null
    } finally {
      driver.closeChannel()
    }
  }

  /** The narrowest continuous roll that holds the label. */
  private fun rollFor(widthMm: Int, redRoll: Boolean): QLPrintSettings.LabelSize = when {
    widthMm <= 29 -> QLPrintSettings.LabelSize.RollW29
    widthMm <= 38 -> QLPrintSettings.LabelSize.RollW38
    widthMm <= 50 -> QLPrintSettings.LabelSize.RollW50
    widthMm <= 54 -> QLPrintSettings.LabelSize.RollW54
    redRoll -> QLPrintSettings.LabelSize.RollW62RB
    else -> QLPrintSettings.LabelSize.RollW62
  }

  private fun describe(error: PrintError): String = when (error.code) {
    PrintError.ErrorCode.PrinterStatusErrorPaperEmpty -> "The printer is out of labels."
    PrintError.ErrorCode.PrinterStatusErrorCoverOpen -> "Close the printer's cover."
    PrintError.ErrorCode.PrinterStatusErrorBusy -> "The printer is busy. Try again in a moment."
    PrintError.ErrorCode.PrinterStatusErrorPrinterTurnedOff -> "Switch the printer on."
    PrintError.ErrorCode.PrinterStatusErrorPaperJam -> "The labels are jammed."
    PrintError.ErrorCode.SetLabelSizeError ->
      "The roll in the printer does not match. Check its width, and the black and red roll setting."
    else -> "Printing failed (${error.code})."
  }
}
