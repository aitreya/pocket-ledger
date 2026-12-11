module.exports = function (api) {
  api.cache(true);
  return {
    // babel-preset-expo auto-includes the react-native-worklets plugin when
    // reanimated is installed (required by ReanimatedSwipeable in the ledger).
    presets: ["babel-preset-expo"],
  };
};
