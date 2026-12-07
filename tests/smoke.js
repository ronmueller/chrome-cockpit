#!/usr/bin/env node
/*
 * Smoke-Test für Cockpit.
 * Lädt die Erweiterung in einem frischen Chromium-Profil, legt Beispiel-Lesezeichen an
 * und prüft die wichtigsten Abläufe. Aufruf: node tests/smoke.js
 * Voraussetzung: Playwright mit Chromium (npm i -D playwright && npx playwright install chromium)
 */
'use strict';
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { chromium } = require('playwright');

const EXT = path.resolve(__dirname, '..', 'extension');
const PROFILE = path.resolve(__dirname, '.profile');
// ID einer entpackten Erweiterung = SHA-256 des Pfads, Hex → a–p
const ID = [...crypto.createHash('sha256').update(EXT).digest('hex').slice(0, 32)]
  .map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');

let failed = 0;
const check = (name, ok, info = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${info ? '  – ' + info : ''}`);
  if (!ok) failed++;
};

(async () => {
  fs.rmSync(PROFILE, { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(PROFILE, {
    headless: true, channel: 'chromium',
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
    viewport: { width: 1600, height: 900 },
  });
  const errors = [];
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`chrome-extension://${ID}/newtab.html`);
  await page.waitForTimeout(600);

  // Beispiel-Lesezeichen
  await page.evaluate(async () => {
    const bar = (await chrome.bookmarks.getTree())[0].children[0].id;
    const mk = (p, title, url) => chrome.bookmarks.create({ parentId: p, title, url });
    const fill = async (p, l) => { for (const [t, u] of l) await mk(p, t, u); };
    const P = await mk(bar, 'Privat');
    const G = await mk(bar, 'Geschäft');
    await fill(P.id, [['Bank Login', 'https://www.meinebank.example/login'], ['E-Banking', 'https://meinebank.example/login/'],
      ['YouTube', 'https://www.youtube.com'], ['NZZ', 'https://www.nzz.ch']]);
    const fw = await mk(P.id, 'Feuerwehr');
    await fill(fw.id, [['Einsatzplan', 'https://feuerwehr.example/einsatz'], ['Kurse', 'https://feuerwehr.example/kurse'], ['Kurse', 'https://feuerwehr.example/kurse?utm_source=x']]);
    const d1 = await mk(fw.id, 'Drohne'); await fill(d1.id, [['DJI', 'https://www.dji.com'], ['FlightHub', 'https://fh.dji.com']]);
    const d2 = await mk(P.id, 'Drohnen'); await fill(d2.id, [['DJI Store', 'https://store.dji.com'], ['FlightHub 2', 'https://fh.dji.com/#/p']]);
    const go = await mk(P.id, 'Golang'); await fill(go.id, [['Go Tour', 'https://go.dev/tour'], ['GitHub', 'https://github.com']]);
    const wf = await mk(P.id, 'Workflow'); await fill(wf.id, [['GitLab', 'https://gitlab.com'], ['JSON Formatter', 'https://jsonformatter.org']]);
    const sh = await mk(P.id, 'Shopping'); await fill(sh.id, [['Galaxus', 'https://galaxus.ch'], ['Digitec', 'https://digitec.ch']]);
    const ek = await mk(P.id, 'Einkaufen'); await fill(ek.id, [['Galaxus', 'https://www.galaxus.ch/'], ['Migros', 'https://migros.ch'], ['Digitec', 'https://www.digitec.ch']]);
    await fill(G.id, [['Teams', 'https://teams.microsoft.com'], ['Outlook', 'https://outlook.office.com']]);
  });
  await page.reload();
  await page.waitForTimeout(900);

  const snap = () => page.evaluate(async () => {
    const out = [];
    (function walk(n, p) { if (n.url) out.push(p + '|' + n.title + '|' + n.url); for (const c of n.children || []) walk(c, n.url ? p : p + '/' + n.title); })((await chrome.bookmarks.getTree())[0], '');
    return out.sort().join('\n');
  });
  const original = await snap();

  // Darstellung
  const groups = await page.$$eval('#board .card h2', (e) => e.map((x) => x.textContent.replace(/[▾]/g, '').trim()));
  check('Gruppen werden angezeigt', groups.some((g) => g.includes('Feuerwehr')) && groups.some((g) => g.includes('Allgemein')), groups.join(', '));
  check('Spaltenlayout aktiv', (await page.$$('#board .col')).length > 1);

  // Umbenennen im Bearbeiten-Modus
  await page.keyboard.press('e');
  await page.waitForTimeout(300);
  const input = page.locator('.link .rename').first();
  await input.fill('Umbenannt');
  await input.press('Enter');
  await page.waitForTimeout(500);
  check('Umbenennen schreibt ins Lesezeichen', (await page.evaluate(async () => (await chrome.bookmarks.search({ title: 'Umbenannt' })).length)) === 1);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  check('Rückgängig nach Umbenennen', (await snap()) === original);

  // Aufräumen
  await page.click('#btn-tidy');
  await page.waitForTimeout(300);
  const dupes = await page.locator('#tidy details[data-sec=dupes] .tip').count();
  check('Duplikate gefunden (Bank, Kurse, Galaxus, Digitec)', dupes >= 4, `${dupes} Gruppen`);
  check('Unterschiede markiert', (await page.locator('#tidy .entry mark').count()) > 0);
  const merges = await page.$$eval('#tidy details[data-sec=merge] .tip .what', (e) => e.map((x) => x.textContent));
  check('Zusammenführen vorgeschlagen (Drohne/Drohnen, Shopping/Einkaufen)',
    merges.some((m) => m.includes('Drohne')) && merges.some((m) => m.includes('Shopping')), merges.join(' | '));
  await page.$eval('#tidy details[data-sec=merge]', (d) => { d.open = true; });
  await page.locator('#tidy details[data-sec=merge] .tip .primary').first().click();
  await page.waitForTimeout(600);
  check('Zusammenführen ändert Lesezeichen', (await snap()) !== original);
  await page.click('#toast-undo');
  await page.waitForTimeout(800);
  check('Rückgängig nach Zusammenführen stellt alles her', (await snap()) === original);

  // Struktur-Assistent
  await page.click('.struct-entry .primary');
  await page.waitForTimeout(400);
  const rows = await page.$$eval('.srow', (rs) => rs.map((r) => r.querySelector('.t').textContent + ' => ' + r.querySelector('select').selectedOptions[0].textContent));
  check('Struktur-Assistent: Golang → Programmierung', rows.some((r) => r.startsWith('Golang') && r.includes('Programmierung')), '');
  check('Struktur-Assistent: Feuerwehr wird Themengruppe', rows.some((r) => r.startsWith('Feuerwehr') && r.includes('Themengruppe')));
  await page.click('dialog.struct .actions .primary');
  await page.waitForTimeout(1500);
  const afterStruct = await snap();
  check('Neu ordnen ändert Struktur', afterStruct !== original);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(1500);
  check('Rückgängig nach Neu ordnen stellt alles her', (await snap()) === original);
  await page.keyboard.press('Escape');

  // Alle zuklappen bleibt nach Neuladen erhalten
  await page.click('#btn-collapse');
  await page.reload();
  await page.waitForTimeout(800);
  const open = await page.$$eval('#board .card:not(.collapsed)', (e) => e.length);
  check('Alle zugeklappt nach Neuladen', open === 0, `${open} offen`);

  // Tab-Sets
  const win = await page.evaluate(async () => (await chrome.windows.getCurrent()).id);
  await page.evaluate(async (w) => {
    for (const u of ['https://example.com/a', 'https://example.org/b']) await chrome.tabs.create({ windowId: w, url: u, pinned: true, active: false });
  }, win);
  await page.waitForTimeout(400);
  await page.click('#btn-pins');
  await page.click('#pins .pin-actions .secondary');
  await page.waitForTimeout(400);
  check('Angepinnte Tabs übernommen', (await page.locator('#pins .pin-row').count()) === 2);
  await page.evaluate(async (w) => { for (const t of await chrome.tabs.query({ windowId: w, pinned: true })) await chrome.tabs.remove(t.id); }, win);
  await page.click('#pins .pin-actions .primary');
  await page.waitForTimeout(800);
  await page.click('#pins .pin-actions .primary');
  await page.waitForTimeout(800);
  const pinned = await page.evaluate(async (w) => (await chrome.tabs.query({ windowId: w, pinned: true })).length, win);
  check('Tab-Set öffnet angepinnt und ohne Doppelte', pinned === 2, `${pinned} angepinnt`);

  check('Keine Skriptfehler', errors.length === 0, errors.join(' | '));
  await ctx.close();
  fs.rmSync(PROFILE, { recursive: true, force: true });
  console.log(failed ? `\n${failed} Prüfung(en) fehlgeschlagen` : '\nAlle Prüfungen bestanden');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
