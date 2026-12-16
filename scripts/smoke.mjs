// Rauchtest im echten Browser: startet einen lokalen Server, öffnet die App
// wie auf einem iPhone, klickt durch alle Tabs, startet ein Training und
// meldet jeden Fehler in der Konsole. Bilder landen in .smoke/.
//
// Braucht Playwright (nicht in package.json, weil groß):
//   npm i -D playwright && npx playwright install chromium
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  console.error('Playwright fehlt: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

const PORT = 8790;
const OUT = fileURLToPath(new URL('../.smoke/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, [fileURLToPath(new URL('./serve.mjs', import.meta.url))], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 600));

const errors = [];
const browser = await playwright.chromium.launch();
try {
  const context = await browser.newContext({ ...playwright.devices['iPhone 13'], serviceWorkers: 'block' });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  for (const tab of ['today', 'training', 'supplements', 'history']) {
    await page.click(`.tab[data-tab="${tab}"]`);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}${tab}.png` });
  }
  // Mobility-Bereich öffnen (lädt three.js und das 3D-Modell erst bei Bedarf)
  await page.click('.tab[data-tab="training"]');
  await page.waitForTimeout(400);
  const mob = page.getByText('Mobility', { exact: true }).first();
  if (await mob.count()) {
    await mob.click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}mobility.png` });
  }
  // Ein Training starten (Plan „Oberkörper“ ist beim ersten Start angelegt)
  await page.click('.tab[data-tab="today"]');
  await page.waitForTimeout(400);
  const start = page.locator('[data-action="start-routine"]').first();
  if (await start.count()) {
    await start.click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}workout.png` });
  } else {
    errors.push('Kein Knopf „Training starten“ gefunden');
  }
} finally {
  await browser.close();
  server.kill();
}

if (errors.length) {
  console.error(`Rauchtest mit Fehlern:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log(`Rauchtest ok. Bilder in ${OUT}`);
