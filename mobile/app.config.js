module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    ['expo-build-properties', {
      android: process.platform === 'win32' ? { cmakeVersion: '3.31.6' } : {},
    }],
  ],
});
