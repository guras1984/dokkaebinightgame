// Put the whole ttuk.pages.dev site together:
//   pages/site/            ← portal (game list)
//   pages/site/dokkaebi/   ← 도깨비 밤 (the Vite build)
// (pages/functions/ = small server parts: login, cloud saves)
// New games later get their own folder here.
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
rmSync('pages/site', { recursive: true, force: true });
mkdirSync('pages/site', { recursive: true });
cpSync('portal', 'pages/site', { recursive: true });
cpSync('dist', 'pages/site/dokkaebi', { recursive: true });
// the 뚝 Android app (built with: cd app && npm run apk)
const APK = 'app/android/app/build/outputs/apk/release/app-release.apk';
if (existsSync(APK)) cpSync(APK, 'pages/site/ttuk.apk');
console.log('site ready: portal + /dokkaebi');
