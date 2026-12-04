const { withXcodeProject } = require('expo/config-plugins');

/**
 * Turns off Xcode's User Script Sandboxing across the generated project, so
 * CocoaPods' resource-copy script can write into `ios/Pods`. The diagnosis is
 * in "Running the App" in README.md; the settings live in the generated `ios/`
 * project, so they belong here rather than in a hand edit.
 *
 * Keep this last in `app.json` so it wins over other plugins' Xcode mods.
 */
module.exports = function withNoUserScriptSandboxing(config) {
  return withXcodeProject(config, (config) => {
    const buildConfigurations = config.modResults.pbxXCBuildConfigurationSection();

    for (const entry of Object.values(buildConfigurations)) {
      if (entry && typeof entry === 'object' && entry.buildSettings) {
        entry.buildSettings.ENABLE_USER_SCRIPT_SANDBOXING = 'NO';
      }
    }

    return config;
  });
};
