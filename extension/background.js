'use strict';
/* Cockpit – Hintergrundskript: öffnet beim Start von Chrome auf Wunsch die Tab-Sets. */
importScripts('tabsets.js');

chrome.runtime.onStartup.addListener(async () => {
  const { settings } = await chrome.storage.sync.get('settings');
  const mode = settings?.autoOpenTabs || 'off';
  if (mode === 'off') return;
  const sets = await TabSets.load();
  const list = mode === 'both' ? [...sets.privat, ...sets.geschaeft] : sets[mode] || [];
  if (!list.length) return;
  // kurz warten, bis Chrome die letzte Sitzung wiederhergestellt hat
  await new Promise((r) => setTimeout(r, 2500));
  let win = null;
  try { win = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }); } catch { /* kein Fenster */ }
  if (!win) {
    const all = await chrome.windows.getAll({ windowTypes: ['normal'] });
    win = all[0];
  }
  if (win) await TabSets.open(list, win.id);
});
