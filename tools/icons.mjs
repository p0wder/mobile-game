// Draws the app icons and launch screens from the game's own art and writes them into both projects.
//   npm start, then: node tools/icons.mjs   (needs Playwright)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const at = p => fileURLToPath(new URL('../' + p, import.meta.url));

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto('http://localhost:8080/');
async function draw(path, w, h, { kitten, y = 0.5, scene = false, round = false }) {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(async ([w, h, kitten, y, scene, round]) => {
    const { catSprite } = await import('/js/art.js');
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d'), m = Math.min(w, h);
    if (round) { c.beginPath(); c.arc(w / 2, h / 2, m / 2, 0, 7); c.clip(); }
    if (scene) {
      c.fillStyle = '#ffdca8'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff4d2'; c.beginPath(); c.arc(w / 2, h * 0.42, m * 0.36, 0, 7); c.fill();
      c.fillStyle = '#2b8461'; c.fillRect(0, h * 0.66, w, h);
      c.fillStyle = '#175743'; c.fillRect(0, h * 0.86, w, h);
    } else if (scene === null) { c.fillStyle = '#175743'; c.fillRect(0, 0, w, h); }
    const s = m * kitten;
    c.drawImage(catSprite(0, 'meow', Math.round(s)), (w - s) / 2, h * y - s * 0.53, s, s);
    document.body.replaceChildren(cv);
    document.body.style.cssText = 'margin:0;padding:0;display:block;background:none'; document.documentElement.style.background = 'none';
    cv.style.display = 'block';
  }, [w, h, kitten, y, scene, round]);
  await page.screenshot({ path: at(path), omitBackground: round || scene === false });
}

await draw('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', 1024, 1024, { kitten: 0.94, y: 0.53, scene: true });
for (const n of ['', '-1', '-2']) await draw(`ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732${n}.png`, 2732, 2732, { kitten: 0.16, scene: null });
const res = 'android/app/src/main/res/';
for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  await draw(`${res}mipmap-${d}/ic_launcher.png`, 48 * k, 48 * k, { kitten: 0.94, y: 0.53, scene: true });
  await draw(`${res}mipmap-${d}/ic_launcher_round.png`, 48 * k, 48 * k, { kitten: 0.8, y: 0.53, scene: true, round: true });
  await draw(`${res}mipmap-${d}/ic_launcher_foreground.png`, 108 * k, 108 * k, { kitten: 0.62 });
}
await browser.close();
