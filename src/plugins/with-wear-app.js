// Adds the Wear OS app (targets/wear) to the generated Android project, as a second app module `:wear`.
// Build it with `./gradlew :wear:assembleRelease`; see docs/wear-os-install.md in the workspace.
const fs = require("node:fs");
const path = require("node:path");
const { withDangerousMod, withProjectBuildGradle, withSettingsGradle } = require("expo/config-plugins");

// Must match the Kotlin version the Expo build uses.
const COMPOSE_PLUGIN = "org.jetbrains.kotlin:compose-compiler-gradle-plugin:";
const DEFAULT_KOTLIN = "2.1.20";

const escape = (value) => String(value).replace(/\\/g, "\\\\").replace(/\n/g, " ");

module.exports = function withWearApp(config) {
  config = withSettingsGradle(config, (mod) => {
    if (!mod.modResults.contents.includes("include ':wear'")) mod.modResults.contents += "\ninclude ':wear'\n";
    return mod;
  });

  config = withProjectBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes(COMPOSE_PLUGIN)) {
      mod.modResults.contents = mod.modResults.contents.replace(
        /(buildscript\s*\{[\s\S]*?dependencies\s*\{)/,
        `$1\n    classpath("${COMPOSE_PLUGIN}\${findProperty('android.kotlinVersion') ?: '${DEFAULT_KOTLIN}'}")`,
      );
    }
    return mod;
  });

  return withDangerousMod(config, [
    "android",
    (mod) => {
      const source = path.join(mod.modRequest.projectRoot, "targets", "wear");
      const target = path.join(mod.modRequest.platformProjectRoot, "wear");
      fs.rmSync(target, { recursive: true, force: true });
      fs.cpSync(source, target, { recursive: true });
      // The phone app reads the same variable (src/api/client.ts).
      const apiBaseUrl = (process.env.EXPO_PUBLIC_API_BASE_URL || mod.extra?.apiBaseUrl || "").replace(/\/+$/, "");
      const values = {
        applicationId: mod.android.package,
        apiBaseUrl,
        versionName: mod.version || "1.0",
        appName: mod.name,
      };
      fs.writeFileSync(
        path.join(target, "wear.properties"),
        Object.entries(values).map(([key, value]) => `${key}=${escape(value)}`).join("\n") + "\n",
        "utf8",
      );
      return mod;
    },
  ]);
};
