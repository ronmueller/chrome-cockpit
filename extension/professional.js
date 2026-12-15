'use strict';
// Zusätzliche UI; bestehende Bookmark- und Tab-Set-Operationen bleiben unverändert.
function areaLinks() {
  const root = byId.get(settings.folders[settings.area]);
  return root ? [...allNodes(root)].filter(n => n.url) : [];
}
function favoriteIds() { return settings.favorites?.[settings.area] || []; }
function isFavorite(n) { return favoriteIds().includes(n.id); }
async function toggleFavorite(n) {
  const ids = favoriteIds();
  settings.favorites = {...settings.favorites, [settings.area]: isFavorite(n) ? ids.filter(id=>id!==n.id) : [...ids,n.id]};
  await saveSettings(); render();
}
function quickLink(n) {
  return h('div',{class:'quick-link'},h('a',{href:n.url,target:settings.newTab?'_blank':null,rel:'noopener',title:n.url},h('img',{src:favicon(n.url),alt:''}),h('span',{},n.title||hostOf(n.url))),h('button',{type:'button',class:'quick-star',title:'Favorit umschalten','aria-label':'Favorit umschalten','aria-pressed':String(isFavorite(n)),onclick:()=>toggleFavorite(n)},isFavorite(n)?'★':'☆'));
}
function renderHealth() {
  // gleiche Zählung wie der Knopf «Aufräumen»
  const { relevant, optional } = tidyCounts();
  $('#health-count').textContent = relevant ? `${relevant} ${relevant === 1 ? 'Hinweis' : 'Hinweise'}` : 'Alles in Ordnung';
  $('#health-open').title = `${relevant} Hinweise (Duplikate, Zusammenführen, Zuordnen)`
    + (optional ? ` · ${optional} optionale Vorschläge (Namen, Sortierung, Nicht zugeordnet …)` : '');
}
function renderProfessional() {
  const links=areaLinks(), root=byId.get(settings.folders[settings.area]);
  $('#workspace-title').textContent=areaLabel(settings.area);
  $('#workspace-summary').textContent=`${links.length} Lesezeichen · ${root?.children.filter(n=>!n.url).length||0} Gruppen`;
  document.body.classList.toggle('density-compact',settings.density==='compact');
  $('#density-toggle').textContent=settings.density==='compact'?'Standard':'Kompakt';
  $('#layout-toggle').textContent=settings.layout==='kacheln'?'Liste':'Kacheln';
  const favorites=links.filter(isFavorite);
  const recent=usage ? links.filter(n=>usage.get(normUrl(n.url))?.last).sort((a,b)=>usage.get(normUrl(b.url)).last-usage.get(normUrl(a.url)).last).slice(0,8) : [];
  const section=(title,items,empty)=>h('section',{class:'quick-section'},h('h2',{},title),items.length?h('div',{class:'quick-grid'},...items.map(quickLink)):empty);
  $('#quick-access').replaceChildren(section('Favoriten',favorites,h('p',{class:'quick-empty'},'Markiere Lesezeichen mit einem Stern.')),section('Zuletzt verwendet',recent,usage?h('p',{class:'quick-empty'},'Noch keine besuchten Lesezeichen in diesem Bereich.'):h('button',{class:'secondary',type:'button',onclick:enableUsage},'Optional: Chrome-Verlauf freigeben')));
  renderHealth();
}
const commandDialog=$('#command-dialog');
let commandIndex=0;
function openCommand(){if(commandDialog.open)return; $('#command-input').value=''; commandDialog.showModal(); renderCommands(); $('#command-input').focus();}
function renderCommands(){
  const q=$('#command-input').value.trim().toLowerCase();
  const actions=[['Privat öffnen',()=>switchArea('privat')],['Geschäft öffnen',()=>switchArea('geschaeft')],['Cockpit Health / Aufräumen',openTidy],['Tab-Sets verwalten',openPins],['Einstellungen',openSettings],['Bearbeiten / Fertig',()=>{editMode=!editMode;render();}],['Gruppen ein- oder ausklappen',toggleAll],['Hell / Dunkel',()=>$('#theme-toggle').click()],['Darstellungsdichte wechseln',()=>$('#density-toggle').click()],['Lesezeichen exportieren',exportHtml]];
  const entries=actions.map(([title,run])=>({title,run,detail:'Befehl'}));
  for(const a of AREAS){const root=byId.get(settings.folders[a.key]);if(!root)continue;for(const n of allNodes(root)){if(!n.url)continue;entries.push({title:n.title||n.url,detail:a.label+' · '+hostOf(n.url),run:()=>{if(settings.newTab)chrome.tabs.create({url:n.url});else location.href=n.url;}});}}
  const matches=entries.filter(x=>(x.title+' '+x.detail).toLowerCase().includes(q)).slice(0,60);
  commandIndex=0;
  $('#command-results').replaceChildren(...matches.map((x,i)=>h('button',{type:'button',class:'command-result'+(i===0?' selected':''),onclick:()=>{commandDialog.close();x.run();}},h('span',{},x.title),h('small',{},x.detail))),...(!matches.length?[h('p',{class:'quick-empty'},'Keine Treffer')]:[]));
}
$('#command-open').onclick=openCommand; $('#command-close').onclick=()=>commandDialog.close(); $('#command-input').oninput=renderCommands;
commandDialog.addEventListener('keydown',e=>{const rows=$$('.command-result',commandDialog);if(!rows.length)return;if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();commandIndex=(commandIndex+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length;rows.forEach((r,i)=>r.classList.toggle('selected',i===commandIndex));rows[commandIndex].scrollIntoView({block:'nearest'});}else if(e.key==='Enter'&&e.target===$('#command-input')){e.preventDefault();rows[commandIndex].click();}});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!$('dialog[open]')){e.preventDefault();openCommand();}},true);
$('#health-open').onclick=openTidy;
$('#theme-toggle').onclick=async()=>{settings.design=settings.design==='studio-dark'?'studio':'studio-dark';applyTheme();await saveSettings();};
$('#density-toggle').onclick=async()=>{settings.density=settings.density==='compact'?'standard':'compact';await saveSettings();render();};
$('#layout-toggle').onclick=async()=>{settings.layout=settings.layout==='kacheln'?'liste':'kacheln';await saveSettings();render();};
chrome.permissions.onRemoved.addListener(p=>{if(p.permissions?.includes('history')){usage=null;render();}});
