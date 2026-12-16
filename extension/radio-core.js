'use strict';
/* Cockpit – Radio: gemeinsame Daten für Seite und Hintergrundskript. */
const RADIO_DEFAULT = {
  stations: [{ name: 'Virgin Radio', url: 'https://stream.streambase.ch/vrock/mp3-192/' }],
  current: 0,
  volume: 0.8,
};
async function radioConfig() {
  const { settings } = await chrome.storage.sync.get('settings');
  const r = { ...RADIO_DEFAULT, ...(settings?.radio || {}) };
  if (!Array.isArray(r.stations) || !r.stations.length) r.stations = RADIO_DEFAULT.stations;
  if (!(r.current >= 0 && r.current < r.stations.length)) r.current = 0;
  return r;
}
