package expo.modules.labelprinter

import android.content.Context
import android.hardware.usb.UsbManager

/** Built when Brother's library is not in libs/. */
object BrotherDriver {
  const val available = false

  @Suppress("UNUSED_PARAMETER")
  fun print(context: Context, usbManager: UsbManager, path: String, widthMm: Int, redRoll: Boolean, copies: Int): String? =
    "This build does not include the Brother printer software."
}
