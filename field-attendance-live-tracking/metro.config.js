const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Fix for react-native package.json exports resolution warning
config.resolver.unstable_enablePackageExports = false;

module.exports = config;
