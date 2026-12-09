# Brother Print SDK

USB printing to Brother QL printers needs `BrotherPrintLibrary.aar` from the Brother Print SDK for Android v4.

1. Download the SDK from Brother's developer site and accept its licence.
2. Copy `BrotherPrintLibrary.aar` into this folder.
3. Build a new APK (`npx expo prebuild --clean`, then the usual build).

Without the file the app still builds; printing then goes through the phone's own print screen.

The file is ignored by git. Check Brother's licence before committing it. If it may not be committed, the build
machine (CI) has to put it here before `expo prebuild`.
