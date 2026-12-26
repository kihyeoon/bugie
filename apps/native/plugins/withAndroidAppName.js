const { AndroidConfig, withStringsXml } = require('expo/config-plugins');

/**
 * 안드로이드 홈 화면에 보이는 앱 이름만 바꾼다.
 * app.json의 name을 바꾸면 iOS 프로젝트 이름까지 바뀌어서 따로 둔다.
 */
module.exports = (config, { name }) =>
  withStringsXml(config, (config) => {
    config.modResults = AndroidConfig.Strings.setStringItem(
      [{ $: { name: 'app_name' }, _: name }],
      config.modResults
    );
    return config;
  });
