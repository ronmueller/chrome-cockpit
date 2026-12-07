'use strict';
/* Cockpit – Panel «Angepinnte Tabs» (Tab-Sets pro Bereich). Nutzt h, $, settings … aus newtab.js. */

let tabSets = { privat: [], geschaeft: [] };
let pinArea = null;

async function loadTabSets() {
  tabSets = await TabSets.load();
  updatePinBadge();
}

function updatePinBadge() {
  const b = $('#pin-count');
  if (!b) return;
  const n = (tabSets[settings.area] || []).length;
  b.textContent = n;
  b.hidden = !n;
}

async function saveTabSets() {
  await TabSets.save(tabSets);
  updatePinBadge();
  if (!$('#pins').hidden) renderPins();
}

function openPins() {
  pinArea = settings.area;
  $('#pins').hidden = false;
  $('#tidy').hidden = true;
  renderPins();
}

function renderPins() {
  const body = $('#pins-body');
  const area = pinArea || settings.area;
  const list = tabSets[area] || [];
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    saveTabSets();
  };
  const addUrl = async (input) => {
    const url = normalizeInputUrl(input.value);
    if (!url) return;
    list.push({ url, title: hostOf(url) || url });
    tabSets[area] = list;
    input.value = '';
    await saveTabSets();
  };
  const urlInput = h('input', { type: 'text', placeholder: 'Adresse hinzufügen, z.B. outlook.office.com',
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); addUrl(e.target); } } });

  body.replaceChildren(
    h('div', { class: 'areas-mini' }, ...AREAS.map((a) => h('button', { type: 'button', class: a.key === area ? 'on' : '',
      onclick: () => { pinArea = a.key; renderPins(); } }, `${a.label} (${(tabSets[a.key] || []).length})`))),
    h('p', { class: 'intro' }, 'Diese Seiten öffnen sich mit einem Klick als angepinnte Tabs im aktuellen Fenster – bereits offene werden nicht doppelt geöffnet. Die Liste ist in deinem Google-Konto gespeichert: ideal, um einen neuen Computer einzurichten.'),
    h('div', { class: 'pin-actions' },
      h('button', { type: 'button', class: 'primary', disabled: list.length ? null : true, onclick: async () => {
        const r = await TabSets.open(list, (await chrome.windows.getCurrent()).id);
        showToast(`${r.opened} ${r.opened === 1 ? 'Tab' : 'Tabs'} geöffnet, ${r.kept} ${r.kept === 1 ? 'war' : 'waren'} schon offen`, false);
      } }, `📌 ${list.length} Tabs öffnen`),
      h('button', { type: 'button', class: 'secondary', onclick: async () => {
        const tabs = await chrome.tabs.query({ currentWindow: true, pinned: true });
        const known = new Set(list.map((x) => TabSets.key(x.url)));
        let added = 0;
        for (const t of tabs) {
          const url = t.url || t.pendingUrl;
          if (!url || /^(chrome|chrome-extension|edge|about):/.test(url) || known.has(TabSets.key(url))) continue;
          list.push({ url, title: t.title || hostOf(url) });
          known.add(TabSets.key(url));
          added++;
        }
        tabSets[area] = list;
        await saveTabSets();
        showToast(added ? `${added} angepinnte Tabs übernommen` : 'Keine neuen angepinnten Tabs in diesem Fenster', false);
      } }, 'Angepinnte Tabs dieses Fensters übernehmen')),
    list.length
      ? h('div', { class: 'pin-list' }, ...list.map((it, i) => h('div', { class: 'pin-row' },
        h('span', { class: 'ico', style: `--c:${iconColor(hostOf(it.url))}` }, h('img', { src: favicon(it.url), alt: '' })),
        h('div', { class: 'pin-info' },
          h('input', { class: 'pin-title', value: it.title || '', 'aria-label': 'Name',
            onchange: (e) => { it.title = e.target.value.trim() || hostOf(it.url); saveTabSets(); } }),
          h('div', { class: 'pin-url', title: it.url }, it.url)),
        h('button', { type: 'button', class: 'mini show', title: 'Nach oben', disabled: i === 0 ? true : null, onclick: () => move(i, -1) }, '↑'),
        h('button', { type: 'button', class: 'mini show', title: 'Nach unten', disabled: i === list.length - 1 ? true : null, onclick: () => move(i, 1) }, '↓'),
        h('button', { type: 'button', class: 'mini del show', title: 'Aus dem Set entfernen', onclick: () => { list.splice(i, 1); saveTabSets(); } }, '×'))))
      : h('div', { class: 'ok' }, 'Noch keine Tabs im Set. Pinne deine Tabs wie gewohnt an und klicke auf «Angepinnte Tabs dieses Fensters übernehmen» – oder füge Adressen unten hinzu. Im Bearbeiten-Modus hat jeder Link einen 📌-Knopf.'),
    h('div', { class: 'pin-add' }, urlInput, h('button', { type: 'button', class: 'secondary', onclick: () => addUrl(urlInput) }, 'Hinzufügen')),
    h('label', { class: 'pin-auto' }, 'Beim Start von Chrome automatisch öffnen',
      h('select', { onchange: (e) => { settings.autoOpenTabs = e.target.value; saveSettings(); } },
        ...[['off', 'Aus'], ['privat', 'Set «Privat»'], ['geschaeft', 'Set «Geschäft»'], ['both', 'Beide Sets']].map(([v, l]) =>
          h('option', { value: v, selected: (settings.autoOpenTabs || 'off') === v ? true : null }, l)))),
  );
}

/** 📌-Knopf an Links (Bearbeiten-Modus): Link ins Set des aktuellen Bereichs. */
async function addLinkToPins(n) {
  const list = tabSets[settings.area] || (tabSets[settings.area] = []);
  if (list.some((x) => TabSets.key(x.url) === TabSets.key(n.url))) {
    showToast(`«${n.title}» ist schon im Tab-Set`, false);
    return;
  }
  list.push({ url: n.url, title: n.title || hostOf(n.url) });
  await saveTabSets();
  showToast(`«${n.title}» zu den angepinnten Tabs (${areaLabel(settings.area)}) hinzugefügt`, false);
}

function bindPins() {
  $('#btn-pins').addEventListener('click', () => ($('#pins').hidden ? openPins() : ($('#pins').hidden = true)));
  $('#pins-close').addEventListener('click', () => { $('#pins').hidden = true; });
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === 'sync' && ch.tabsets) { tabSets = { privat: [], geschaeft: [], ...(ch.tabsets.newValue || {}) }; updatePinBadge(); if (!$('#pins').hidden) renderPins(); }
  });
  loadTabSets();
}
bindPins();
