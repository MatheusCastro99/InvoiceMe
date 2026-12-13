'use strict';
// The Playwright half of the `ui-check` kit (D28, ProdHarnessConfig#11 §5). A check's script holds only its steps:
//   const { open } = require('<repo>/.claude/scripts/ui-page.cjs');
//   const ui = await open({ issue: 42, path: '/', width: 375, height: 812, scale: 1.3 });
//   await ui.tree('main');           // the accessibility tree, as text
//   await ui.boxes('nav a');         // per element: name, x, y, w, h, clipped, visible
//   await ui.contrast('nav a');      // per element: ratio, colours, font size; `unsure` over an image or a gradient
//   await ui.shot('nav-375', 'nav'); // cropped to the selector, in .harness/work/<issue>/ui/; returns the path
//   ui.page                          // the Playwright page, for everything else
//   await ui.close();
// It opens only the app `ui-kit up` runs, and refuses when that isn't running or its copy has changed.
// Playwright comes from the project; a project without it uses the browser pane on the same address.

const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');
const { HarnessError, repoRoot, workDir, loadConfig } = require('../lib/harness.cjs');
const { area, running, atCommit } = require('./ui-kit.cjs');

function playwright(app, ui) {
  const dirs = [app, ...[...(ui.setup || []), ...ui.start].map(c => path.resolve(app, c.cwd || '.'))];
  for (const dir of new Set(dirs)) for (const name of ['@playwright/test', 'playwright', 'playwright-core']) {
    try { return createRequire(path.join(dir, 'x.js'))(name); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
  }
  throw new HarnessError('this project has no Playwright; use the browser pane on the kit\'s address');
}

// Runs in the page.
function measureBoxes(els) {
  return els.map(el => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el), n = Math.round;
    return { name: (el.getAttribute('aria-label') || el.innerText || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 60),
      x: n(r.x), y: n(r.y), w: n(r.width), h: n(r.height),
      clipped: (s.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1) || (s.overflowY !== 'visible' && el.scrollHeight > el.clientHeight + 1),
      visible: r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' };
  });
}

// Runs in the page. WCAG contrast of each element's text on what is painted behind it, by its ancestors' colours.
function measureContrast(els) {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (top, under) => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3]));
  const lum = c => { const [r, g, b] = c.map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  return els.map(el => {
    const layers = []; let unsure = false;
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.backgroundImage !== 'none' || Number(s.opacity) < 1) unsure = true;
      const c = rgba(s.backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] === 1) break;
    }
    const bg = layers.reverse().reduce((under, top) => over(top, under), [255, 255, 255]);
    const s = getComputedStyle(el), fg = over(rgba(s.color), bg), [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
    const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
    return { name: (el.getAttribute('aria-label') || el.innerText || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 60),
      ratio: Math.floor((hi + 0.05) / (lo + 0.05) * 100) / 100, color: hex(fg), background: hex(bg), size: s.fontSize, weight: s.fontWeight, unsure };
  });
}

async function open({ issue, path: route = '/', width = 1280, height = 800, scale = 1, ...context } = {}) {
  const root = repoRoot(), ui = loadConfig(root).ui, a = area(root);
  if (!/^\d+$/.test(String(issue))) throw new HarnessError('open() needs the issue number, for its screenshots');
  if (!ui || !running(a)) throw new HarnessError('the kit isn\'t running; run ui-kit.cjs up <sha> first');
  const { sha } = JSON.parse(fs.readFileSync(a.state, 'utf8'));
  if (!atCommit(a, sha)) throw new HarnessError(`the kit's copy no longer matches ${sha}; run ui-kit.cjs stop, then up <sha>`);
  const shots = path.join(workDir(root), String(issue), 'ui');
  fs.mkdirSync(shots, { recursive: true });

  // Downloads land in the scratch area too, however the page starts them.
  const browser = await playwright(a.app, ui).chromium.launch({ downloadsPath: path.join(a.scratch, 'downloads') });
  try {
    const ctx = await browser.newContext({ viewport: { width, height }, acceptDownloads: true, ...context });
    for (const glob of ui.block || []) await ctx.route(glob, r => r.abort());
    const page = await ctx.newPage();
    // The browser's own text-size setting, so a size set in px stays put, as it does for a visitor.
    if (scale !== 1) await (await ctx.newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: Math.round(16 * scale), fixed: Math.round(13 * scale) } });
    await page.goto(new URL(route, ui.url).href);
    return {
      page, sha, close: () => browser.close(),
      tree: (selector = 'body') => page.locator(selector).first().ariaSnapshot(),
      boxes: selector => page.locator(selector).evaluateAll(measureBoxes),
      contrast: selector => page.locator(selector).evaluateAll(measureContrast),
      shot: async (name, selector) => {
        const file = path.join(shots, `${String(name).replace(/[^\w.-]+/g, '-')}.png`);
        await (selector ? page.locator(selector).first() : page).screenshot({ path: file });
        return file;
      },
    };
  } catch (e) { await browser.close(); throw e; }
}

module.exports = { open };
