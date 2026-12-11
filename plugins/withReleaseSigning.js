/**
 * Signs release builds with your own key instead of the public debug key.
 *
 * The generated android/ folder isn't committed, so this plugin adds the
 * signing config to android/app/build.gradle on every `expo prebuild`.
 * The key's location and passwords are read from Gradle properties, normally
 * kept outside the repo in ~/.gradle/gradle.properties:
 *
 *   LEDGER_RELEASE_STORE_FILE=C:/path/to/release.jks
 *   LEDGER_RELEASE_STORE_PASSWORD=...
 *   LEDGER_RELEASE_KEY_ALIAS=ledger
 *   LEDGER_RELEASE_KEY_PASSWORD=...
 *
 * Without them, release builds fall back to the debug key, so anyone can still
 * build the app from source.
 */
const { withAppBuildGradle } = require("expo/config-plugins");

const MARKER = "// withReleaseSigning";

const RELEASE_CONFIG = `
        release { ${MARKER}
            if (project.hasProperty('LEDGER_RELEASE_STORE_FILE')) {
                storeFile file(LEDGER_RELEASE_STORE_FILE)
                storePassword LEDGER_RELEASE_STORE_PASSWORD
                keyAlias LEDGER_RELEASE_KEY_ALIAS
                keyPassword LEDGER_RELEASE_KEY_PASSWORD
            }
        }`;

function addReleaseSigning(gradle) {
  if (gradle.includes(MARKER)) return gradle;

  // 1. A release entry in signingConfigs, right after the debug one.
  const debugConfig = /(signingConfigs\s*\{\s*debug\s*\{[^}]*\})/;
  if (!debugConfig.test(gradle)) {
    throw new Error("withReleaseSigning: signingConfigs.debug not found in app/build.gradle");
  }
  let out = gradle.replace(debugConfig, `$1${RELEASE_CONFIG}`);

  // 2. The release build type uses it when the key is configured.
  const releaseType = /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/;
  if (!releaseType.test(out)) {
    throw new Error("withReleaseSigning: release build type's signingConfig not found");
  }
  out = out.replace(
    releaseType,
    "$1signingConfig project.hasProperty('LEDGER_RELEASE_STORE_FILE') ? signingConfigs.release : signingConfigs.debug"
  );
  return out;
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== "groovy") {
      throw new Error("withReleaseSigning: only Groovy build.gradle is supported");
    }
    cfg.modResults.contents = addReleaseSigning(cfg.modResults.contents);
    return cfg;
  });
};

module.exports.addReleaseSigning = addReleaseSigning;
