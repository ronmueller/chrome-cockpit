'use strict';
/* Tab-Sets: gespeicherte angepinnte Tabs pro Bereich (wird von Cockpit-Seite und Hintergrundskript genutzt). */
const TabSets = {
  key(url) {
    try {
      const u = new URL(url);
      return (u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '') + u.search).toLowerCase();
    } catch { return String(url).toLowerCase(); }
  },
  host(url) {
    try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; }
  },
  async load() {
    const { tabsets } = await chrome.storage.sync.get('tabsets');
    return { privat: [], geschaeft: [], ...(tabsets || {}) };
  },
  async save(sets) {
    await chrome.storage.sync.set({ tabsets: sets });
  },
  /** Öffnet die Liste als angepinnte Tabs im Fenster; bereits offene werden nur angepinnt und einsortiert. */
  async open(list, windowId) {
    if (!list || !list.length) return { opened: 0, kept: 0 };
    let win = windowId;
    if (win == null) win = (await chrome.windows.getLastFocused({ windowTypes: ['normal'] })).id;
    const claimed = new Set();
    let opened = 0;
    let kept = 0;
    for (let i = 0; i < list.length; i++) {
      const tabs = await chrome.tabs.query({ windowId: win });
      const urlOf = (t) => t.url || t.pendingUrl || '';
      const k = TabSets.key(list[i].url);
      const free = tabs.filter((t) => !claimed.has(t.id));
      // 1. gleiche Adresse, 2. angepinnter Tab derselben Website (Seiten leiten oft um)
      const ex = free.find((t) => TabSets.key(urlOf(t)) === k)
        || free.find((t) => t.pinned && TabSets.host(urlOf(t)) === TabSets.host(list[i].url));
      if (ex) {
        claimed.add(ex.id);
        if (!ex.pinned) await chrome.tabs.update(ex.id, { pinned: true });
        await chrome.tabs.move(ex.id, { index: i });
        kept++;
      } else {
        const t = await chrome.tabs.create({ windowId: win, url: list[i].url, pinned: true, index: i, active: false });
        claimed.add(t.id);
        opened++;
      }
    }
    return { opened, kept };
  },
};
