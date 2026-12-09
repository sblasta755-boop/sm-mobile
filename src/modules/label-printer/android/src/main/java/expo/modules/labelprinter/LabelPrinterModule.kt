package expo.modules.labelprinter

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbManager
import android.os.Build
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors

private const val BROTHER_VENDOR_ID = 0x04f9

class LabelPrinterModule : Module() {
  // Brother's driver must be used from one thread, and printing must not block the screen.
  private val worker = Executors.newSingleThreadExecutor()

  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "The app is not ready" }

  private val usbManager: UsbManager
    get() = context.getSystemService(Context.USB_SERVICE) as UsbManager

  private fun findDevice(): UsbDevice? = usbManager.deviceList.values.firstOrNull { it.vendorId == BROTHER_VENDOR_ID }

  override fun definition() = ModuleDefinition {
    Name("LabelPrinter")

    Function("isAvailable") { BrotherDriver.available }

    Function("connectedPrinter") { findDevice()?.let { it.productName ?: "Brother printer" } }

    AsyncFunction("printImage") { path: String, widthMm: Int, redRoll: Boolean, copies: Int, promise: Promise ->
      val device = findDevice()
      if (device == null) {
        promise.reject("no_printer", "No printer found. Plug it into the phone with a USB adapter and switch it on.", null)
        return@AsyncFunction
      }
      withPermission(device, promise) {
        worker.execute {
          try {
            val problem = BrotherDriver.print(context, usbManager, path, widthMm, redRoll, copies)
            if (problem == null) promise.resolve(null) else promise.reject("print_failed", problem, null)
          } catch (error: Throwable) {
            promise.reject("print_failed", error.message ?: "Printing failed", error)
          }
        }
      }
    }
  }

  /** Android asks the person once per plug-in whether the app may use the printer. */
  private fun withPermission(device: UsbDevice, promise: Promise, then: () -> Unit) {
    if (usbManager.hasPermission(device)) {
      then()
      return
    }
    val action = "${context.packageName}.USB_PRINTER_PERMISSION"
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(received: Context, intent: Intent) {
        received.unregisterReceiver(this)
        if (usbManager.hasPermission(device)) then()
        else promise.reject("permission_refused", "Allow the app to use the printer, then try again.", null)
      }
    }
    ContextCompat.registerReceiver(context, receiver, IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED)
    val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
    val reply = PendingIntent.getBroadcast(context, 0, Intent(action).setPackage(context.packageName), flags)
    usbManager.requestPermission(device, reply)
  }
}
