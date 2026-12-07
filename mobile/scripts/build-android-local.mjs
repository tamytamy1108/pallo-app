#!/usr/bin/env node
/**
 * 이 PC 의 Android Studio SDK 로 안드로이드 앱을 직접 빌드해요 (EAS 클라우드를 안 거쳐요).
 *
 *   npm run android:local            → 개발 빌드를 연결된 폰 · 에뮬레이터에 깔고 Metro 를 띄워요 (expo run:android)
 *   npm run android:apk              → 설치용 release APK 를 만들어요 (debug 키로 서명 — 테스트용, 스토어엔 못 올려요)
 *
 * - JDK 는 Android Studio 에 든 것(jbr)을 이 빌드에만 써요. 전역 JAVA_HOME(백엔드용)은 건드리지 않아요.
 * - ANDROID_HOME 이 없으면 %LOCALAPPDATA%\Android\Sdk 를 써요.
 * - android/ 폴더는 prebuild 가 app.json · app.config.js 로 만들어요 (gitignore). 손으로 고치지 않아요.
 * - .env.local 의 EXPO_PUBLIC_* 값이 앱에 들어가요. 카카오 키 · google-services.json 유무에 따라 네이티브 플러그인이 달라지니
 *   값을 바꾼 뒤엔 --clean 으로 android/ 를 다시 만들어요.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const args = process.argv.slice(2);
const mode = args[0] === 'apk' ? 'apk' : 'run';
const clean = args.includes('--clean');
const passthrough = args.filter((a) => a !== 'apk' && a !== 'run' && a !== '--clean');

const fail = (msg) => {
  console.error(`\n[android] ${msg}`);
  process.exit(1);
};

const androidHome =
  process.env.ANDROID_HOME ??
  process.env.ANDROID_SDK_ROOT ??
  (isWin ? path.join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk') : path.join(process.env.HOME ?? '', 'Library', 'Android', 'sdk'));
if (!existsSync(androidHome)) fail(`Android SDK 를 못 찾았어요: ${androidHome} — Android Studio › SDK Manager 에서 설치해 주세요.`);

const studioJbr = isWin
  ? path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Android', 'Android Studio', 'jbr')
  : '/Applications/Android Studio.app/Contents/jbr/Contents/Home';
const javaHome = existsSync(studioJbr) ? studioJbr : process.env.JAVA_HOME;
if (!javaHome) fail('JDK 를 못 찾았어요 — Android Studio 를 설치하거나 JAVA_HOME 을 잡아 주세요.');

const env = {
  ...process.env,
  ANDROID_HOME: androidHome,
  JAVA_HOME: javaHome,
  PATH: [path.join(javaHome, 'bin'), path.join(androidHome, 'platform-tools'), path.join(androidHome, 'emulator'), process.env.PATH].join(path.delimiter),
};

const run = (cmd, cmdArgs, cwd = root) => {
  console.log(`\n[android] ${cmd} ${cmdArgs.join(' ')}`);
  const r = spawnSync(cmd, cmdArgs, { cwd, env, stdio: 'inherit', shell: isWin });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

console.log(`[android] ANDROID_HOME=${androidHome}`);
console.log(`[android] JAVA_HOME=${javaHome}`);

// prebuild 는 처음 돌 때 package.json 의 android · ios 스크립트를 expo run:* 으로 바꿔 써요. 우리 스크립트는 그대로 둬요.
const prebuild = () => {
  const pkgPath = path.join(root, 'package.json');
  const before = readFileSync(pkgPath, 'utf8');
  try {
    run('npx', ['expo', 'prebuild', '--platform', 'android', '--no-install', ...(clean ? ['--clean'] : [])]);
  } finally {
    if (readFileSync(pkgPath, 'utf8') !== before) {
      writeFileSync(pkgPath, before);
      console.log('[android] prebuild 가 바꾼 package.json 을 되돌렸어요.');
    }
  }
};

/**
 * Windows: SDK 기본 CMake 3.22.1 의 ninja(1.10)는 260자 넘는 경로를 못 만들어요 — react-native-worklets 등 C++ 빌드가
 * 프로젝트 절대 경로를 두 번 품은 중간 파일 경로에서 멈춰요. 설치된 CMake 중 가장 새 것(ninja 1.12+)을 cmake.dir 로 고정해요.
 * 없으면 Android Studio › SDK Manager › SDK Tools › CMake 에서 3.31 이상을 깔아요. (레지스트리 LongPathsEnabled=1 도 필요)
 */
const pinCmake = (androidDir) => {
  const cmakeRoot = path.join(androidHome, 'cmake');
  const toNum = (v) => v.split('.').map(Number);
  const newer = (a, b) => {
    const [x, y] = [toNum(a), toNum(b)];
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
    return false;
  };
  const versions = existsSync(cmakeRoot) ? readdirSync(cmakeRoot).filter((v) => /^\d+(\.\d+)+$/.test(v)) : [];
  const latest = versions.reduce((best, v) => (!best || newer(v, best) ? v : best), null);
  if (!latest || !newer(latest, '3.30')) {
    if (isWin) fail(`CMake 3.30 이상이 없어요 (${cmakeRoot}). Android Studio › SDK Manager › SDK Tools › CMake 에서 설치해 주세요.`);
    return;
  }
  const propsPath = path.join(androidDir, 'local.properties');
  const lines = existsSync(propsPath) ? readFileSync(propsPath, 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('cmake.dir=')) : [];
  lines.push(`cmake.dir=${path.join(cmakeRoot, latest).replaceAll('\\', '/')}`);
  writeFileSync(propsPath, `${lines.join('\n')}\n`);
  console.log(`[android] CMake ${latest} 를 써요 (android/local.properties cmake.dir)`);
};

prebuild();
const androidDir = path.join(root, 'android');
pinCmake(androidDir);

if (mode === 'run') {
  run('npx', ['expo', 'run:android', ...passthrough]);
} else {
  run(path.join(androidDir, isWin ? 'gradlew.bat' : 'gradlew'), ['assembleRelease', ...passthrough], androidDir);
  const apk = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
  console.log(`\n[android] 완료: ${apk}`);
  console.log('[android] 설치: adb install -r "<위 경로>"');
}
