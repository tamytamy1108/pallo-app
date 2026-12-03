// Expo 는 useWatchman 을 기본으로 끈다. Windows 엔 네이티브 감시자가 없어 대체 감시자가
// 폴더마다 fs.watch 를 거는데(모노레포 약 3만 폴더), 240초 안에 못 끝내면
// "Failed to start watch mode." → 웹 번들이 500(application/json)으로 실패한다.
// watchman 이 깔려 있으면 그걸 쓰고, 없으면 metro-file-map 이 확인 후 알아서 대체 감시자로 돌아간다.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.resolver.useWatchman = true;

module.exports = config;
