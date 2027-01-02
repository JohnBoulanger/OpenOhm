// Opens the website at phone and desktop widths and fails on script errors,
// missing files, or sideways scrolling.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';

const root = 'website';
const types = { '.html': 'text/html', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg' };

const server = createServer(async (req, res) => {
  const path = normalize(new URL(req.url, 'http://localhost').pathname);
  try {
    const file = path === '/' ? '/index.html' : path;
    const body = await readFile(join(root, file));
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const problems = [];
const browser = await chromium.launch({ channel: process.env.CHROME_PATH ? undefined : 'chrome', executablePath: process.env.CHROME_PATH });

for (const width of [390, 1440]) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.on('pageerror', (error) => problems.push(`${width}px: ${error.message}`));
  page.on('response', (response) => {
    if (response.url().startsWith(origin) && response.status() >= 400 && !response.url().endsWith('/favicon.ico')) {
      problems.push(`${width}px: missing ${response.url().slice(origin.length)}`);
    }
  });
  await page.goto(origin, { waitUntil: 'load' });

  // Visit every take-apart, colour and wiring picture, not only the first ones shown.
  await page.evaluate(() => {
    const slider = document.getElementById('slide');
    for (let value = Number(slider.min); value <= Number(slider.max); value++) {
      slider.value = value;
      slider.oninput();
    }
    document.querySelectorAll('#sw button').forEach((button) => button.click());
    for (let step = 0; step < 4; step++) document.getElementById('next').click();
    document.querySelectorAll('img').forEach((image) => (image.loading = 'eager'));
  });
  await page.waitForLoadState('networkidle');

  const { scroll, broken } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    broken: [...document.images].filter((image) => image.complete && !image.naturalWidth).map((image) => image.src),
  }));
  if (scroll > width) problems.push(`${width}px: page is ${scroll}px wide and scrolls sideways`);
  broken.forEach((src) => problems.push(`${width}px: broken picture ${src}`));
  await page.close();
}

await browser.close();
server.close();
if (problems.length) {
  console.error([...new Set(problems)].join('\n'));
  process.exit(1);
}
console.log('Website opens cleanly at 390px and 1440px.');
