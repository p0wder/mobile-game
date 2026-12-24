// The game has no bundler, so the one library the native apps need is copied beside it.
import { copyFileSync, mkdirSync } from 'node:fs';
const root = new URL('..', import.meta.url);
mkdirSync(new URL('www/vendor/', root), { recursive: true });
copyFileSync(new URL('node_modules/@capacitor/core/dist/index.js', root), new URL('www/vendor/capacitor.js', root));
