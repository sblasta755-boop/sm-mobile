const fs = require("node:fs");
const path = require("node:path");
const { withProjectBuildGradle } = require("expo/config-plugins");

const MARK = "// label-printer: Brother SDK";

/** The app has to see the same folder as the module to package Brother's library. Does nothing without it. */
module.exports = (config) => {
  const libs = path.join(__dirname, "libs");
  if (!fs.existsSync(path.join(libs, "BrotherPrintLibrary.aar"))) return config;
  return withProjectBuildGradle(config, (gradle) => {
    if (!gradle.modResults.contents.includes(MARK)) {
      gradle.modResults.contents += `\n${MARK}\nallprojects { repositories { flatDir { dirs ${JSON.stringify(libs)} } } }\n`;
    }
    return gradle;
  });
};
