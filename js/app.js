/* Oberfläche: Seiten, Brett, Tastatur, Fenster, Speichern. Regeln stehen in logik.js. */
'use strict';
const $=id=>document.getElementById(id);
const ruhig=matchMedia('(prefers-reduced-motion: reduce)').matches;
const warte=ms=>new Promise(r=>setTimeout(r,ruhig?0:ms));
const gross=w=>w.toUpperCase();
const svg=n=>`<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;

/* ---------- Speicher (nur auf diesem Gerät) ---------- */
const lager={
  lesen(k,sonst){try{return JSON.parse(localStorage.getItem('mittendrin_'+k))??sonst}catch{return sonst}},
  schreiben(k,v){try{localStorage.setItem('mittendrin_'+k,JSON.stringify(v))}catch{}}
};
/* Grundschulmodus: gleiche Spielarten, eigene Wörter, eigener Spielstand (Einträge mit gs_) */
let gs=false;
const worte=()=>gs?GRUNDSCHULE:ALLE;
const stand=m=>(gs?'gs_':'')+m;
function setzeGs(an){gs=an;document.body.classList.toggle('gs',an)}
const ergebnisse=m=>lager.lesen('ergebnisse_'+stand(m),[]);
const ergebnis=(m,n)=>ergebnisse(m).find(e=>e.n===n);
const offen=m=>lager.lesen('offen_'+stand(m),null);
const levelNr=()=>ergebnisse('level').length+1;            // Level werden der Reihe nach gespielt

/* ---------- Ton ---------- */
const ton=(...a)=>TON.spiele(...a);
function tonSetzen(an){TON.an=an;for(const b of document.querySelectorAll('[data-ton]')){
  b.innerHTML=svg(an?'ton':'stumm');b.classList.toggle('stumm',!an);b.setAttribute('aria-label',an?'Ton ausschalten':'Ton einschalten')}}
tonSetzen(lager.lesen('ton',1)===1);
for(const e of['pointerdown','pointerup','click','keydown'])addEventListener(e,()=>TON.wecken(),true);
addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.matches('[data-ton]')){lager.schreiben('ton',TON.an?0:1);tonSetzen(!TON.an);TON.wecken();setTimeout(ton,60,'knopf')}
  else if(!b.matches('.taste,[data-w],#s-aufgeben,#s-tipp,[data-ja]'))ton('knopf')});

/* ---------- Fühlen ---------- */
/* Android: navigator.vibrate. iPhone kennt das nicht und tickt nur, wenn der Finger selbst einen Schalter
   (input switch) umlegt; ab iOS 26.5 zählt kein Klick aus dem Skript. Deshalb liegt dort in jeder Taste ein unsichtbares Label. */
let finger=false;
addEventListener('pointerdown',e=>{finger=e.pointerType==='touch'},true);
addEventListener('keydown',()=>{finger=false},true);
const fuehl=muster=>{if(finger&&navigator.vibrate&&navigator.userActivation?.hasBeenActive!==false)navigator.vibrate(muster)};
function tickLabels(){
  if(navigator.vibrate||!navigator.maxTouchPoints||!('switch' in HTMLInputElement.prototype))return;
  for(const t of document.querySelectorAll('.taste')){
    t.insertAdjacentHTML('beforeend','<label class="tick" aria-hidden="true"><input type="checkbox" switch tabindex="-1"></label>');
    t.querySelector('input').addEventListener('click',e=>e.stopPropagation())}}   // der weitergereichte zweite Klick

/* ---------- Seiten ---------- */
let seite='start', spiel=null, beschaeftigt=false, lauf=0;
function zeige(name){
  lauf++;beschaeftigt=false;$('meldung').hidden=true;
  document.activeElement?.blur();                           // sonst löst Enter noch den Knopf der alten Seite aus
  for(const s of document.querySelectorAll('.seite'))s.hidden=s.id!==name;
  seite=name;scrollTo(0,0)}
function gehe(name){                                       // vorwärts, damit die Zurück-Taste funktioniert
  if(seite==='start'||!history.state)history.pushState({s:name,gs},'',basis());
  zeige(name)}
const basis=()=>location.origin+location.pathname+(gs?'?grundschule':'');
function heim(){if(history.state)history.back();else{history.replaceState(null,'',basis());startseite()}}
addEventListener('popstate',()=>{
  if(!$('fenster').hidden){fensterZu();if(seite!=='start'){history.pushState({s:seite,gs},'',spiel?.modus==='eigen'?wortLink(spiel.n):basis());return}}
  setzeGs(!!history.state?.gs);
  startseite()});
for(const b of document.querySelectorAll('[data-zurueck]'))b.onclick=()=>{
  if(!$('s-tippliste').hidden)return tippSchliessen(heim);heim()};

$('k-schule').onclick=()=>{setzeGs(true);history.pushState({s:'start',gs,vor:true},'',basis());startseite();scrollTo(0,0)};
$('k-normal').onclick=()=>{if(history.state?.vor)return history.back();setzeGs(false);history.replaceState(null,'',basis());startseite();scrollTo(0,0)};

function startseite(){
  zeige('start');spiel=null;uhr();
  const n=levelNr(),e=offen('endlos'),s=ergebnisse('endlos').filter(x=>x.s).length;
  $('k-level-info').textContent=n>worte().level.length?`Alle ${worte().level.length} gespielt`:`Level ${n} von ${worte().level.length}`;
  $('k-endlos-info').textContent=e&&e.w.length?'Weiterspielen':s?`${s} ${s===1?'Wort':'Wörter'} gelöst`:'So viele Wörter, wie du magst'}
let uhrTag=0;
function uhr(){
  const t=tagNr(),e=ergebnis('tag',t),o=offen('tag');
  if(seite==='start'){
    $('k-tag-info').textContent=e?`Nr. ${t} ${e.s?'gelöst':'nicht gelöst'}. Neues Wort in ${bisMorgen()}`:`Nr. ${t} wartet auf dich`;
    $('k-tag-go').textContent=e?'Ergebnis':o&&o.n===t&&o.w.length?'Weiter':'Spielen'}
  const c=$('f-uhr');if(c)c.textContent=t===uhrTag?bisMorgen():'jetzt'}
setInterval(uhr,1000);

/* ---------- Spiel starten ---------- */
function starte(modus,n,loesung,wieder){
  const o=wieder||(offen(modus)||{}),passt=o.n===n,e=ergebnis(modus,n);
  const p=e?new Partie(loesung,e.w,e.t,!e.s):new Partie(loesung,passt?o.w:[],passt&&o.t);
  spiel={modus,n,p,wort:''};
  gehe('spiel');if(modus==='eigen')history.replaceState(history.state,'',wortLink(n)); // Neuladen führt zurück zum Wort
  $('s-titel').textContent={tag:`Tageswort Nr. ${n}`,level:`Level ${n}`,endlos:'Endlos',eigen:'Eigenes Wort'}[modus];
  $('s-tippliste').hidden=true;
  if(!e)sichern();
  zeichne();
  if(!lager.lesen('hilfe',0)){lager.schreiben('hilfe',1);hilfe()}
  else if(e)auswertung()}
function sichern(){const{modus,n,p}=spiel;
  const d={n,w:p.versuche,t:p.tipp};if(modus==='endlos'||modus==='eigen')d.c=wortZuCode(p.loesung);
  lager.schreiben('offen_'+stand(modus),d)}
const tagSpielen=()=>{uhrTag=tagNr();starte('tag',uhrTag,tagesWort(uhrTag,worte()))};
function endlosSpielen(){
  const o=offen('endlos'),l=o&&codeZuWort(o.c);
  if(l&&INDEX.has(l)&&!ergebnis('endlos',o.n))return starte('endlos',o.n,l,o);
  const pool=worte().pool,letzte=ergebnisse('endlos').slice(-200).map(e=>e.w.at(-1));let w;
  do w=DICT[pool[Math.floor(Math.random()*pool.length)]];while(letzte.includes(w)||w===tagesWort(tagNr(),worte()));
  starte('endlos',ergebnisse('endlos').length+1,w,{})}
$('k-tag').onclick=tagSpielen;$('k-endlos').onclick=endlosSpielen;
$('k-level').onclick=levelSeite;$('k-eigen').onclick=eigenSeite;$('k-hilfe').onclick=()=>hilfe();$('s-hilfe').onclick=()=>hilfe();

/* ---------- Brett ---------- */
const felder=(w,kl='')=>[...w].map(c=>`<span class="feld ${kl}">${c}</span>`).join('');
function brettHTML(p,wort='',zustand=''){
  const los=p.versuche.length>0,a=p.abstandOben,b=p.abstandUnten;
  const reihe=(w,platz)=>`<div class="reihe${w?'':' platz'}">${felder(w||platz)}</div>`;
  const mitte=Array.from({length:5},(_,i)=>`<span class="feld${wort[i]?' voll':i===wort.length&&!zustand?' dran':''}">${wort[i]||''}</span>`).join('');
  return`<div class="skala"><span class="strich"></span><span class="zahl oz${los&&a<b?' nah':''}">${los?prozent(a):'?'}</span><span class="zahl uz${los&&b<a?' nah':''}">${los?prozent(b):'?'}</span>${los?'<span class="punkt"></span>':''}</div>
  <div class="reihen">${reihe(p.obenWort,'aaaaa')}<div class="reihe aktiv ${zustand}">${mitte}</div>${reihe(p.untenWort,'zzzzz')}</div>`}
function punktSetzen(el,p,von){
  const d=el.querySelector('.punkt');if(!d)return;
  const teil=p.abstandOben/((p.abstandOben+p.abstandUnten)||1),top=x=>`${31+x*38}%`;
  if(von!=null&&!ruhig){d.style.top=top(von);d.getBoundingClientRect()}
  d.style.top=top(teil);return teil}
function zeichne(){
  const{p,wort}=spiel,ende=p.fertig,b=$('brett');
  b.innerHTML=brettHTML(p,ende?p.loesung:wort,p.geloest?'richtig':ende?'falsch':'');
  spiel.teil=punktSetzen(b,p,spiel.teil);
  $('s-versuch').textContent=`${p.nummer} / ${VERSUCHE}`;
  $('s-punkte').innerHTML=p.verloren?'Keine Punkte':`<b>${p.punkte}</b> ${p.punkte===1?'Punkt':'Punkte'}${p.fertig?'':' möglich'}`;
  zonen(p);
  $('s-text').innerHTML=erklaerung(p);
  const liste=!$('s-tippliste').hidden;
  $('s-aktionen').hidden=ende||liste;$('abc').hidden=$('tastatur').hidden=ende||liste;$('s-ende').hidden=!ende;
  $('s-tipp').disabled=p.tipp;
  if(ende)$('s-weiter').textContent={tag:'Startseite',level:spiel.n<worte().level.length?'Nächstes Level':'Startseite',endlos:'Nächstes Wort',eigen:'Startseite'}[spiel.modus];
  tasten()}
/* Fünf Zonen mit 14 Versuchen: Pfeil = wohin das Wort gerutscht ist, großer Punkt = aktueller Versuch */
function zonen(p){
  let i=0;$('s-zonen').innerHTML=STUFEN.map((anzahl,z)=>{const wert=PUNKTE-z,ab=i;let html='';
    for(;i<ab+anzahl;i++){const w=p.versuche[i];
      html+=`<i class="${w?(w===p.loesung?'ziel':'pfeil '+(INDEX.get(w)<p.ziel?'hoch':'runter')):i===p.versuche.length&&!p.fertig?'dran':''}"></i>`}
    const jetzt=!p.verloren&&p.punkte===wert,vorbei=p.verloren||p.punkte<wert;
    return`<div class="zone${jetzt?' jetzt':vorbei?' vorbei':''}"><div>${html}</div><b>${wert}</b></div>`}).join('');
  $('s-zonen').setAttribute('aria-label',p.verloren?'Keine Punkte':`Versuch ${p.nummer} von ${VERSUCHE}, ${p.punkte} von ${PUNKTE} Punkten`)}
function erklaerung(p){
  if(p.geloest)return`Gelöst mit <b>${p.versuche.length}</b> ${p.versuche.length===1?'Versuch':'Versuchen'}.`;
  if(p.verloren)return`Das gesuchte Wort war <b>${gross(p.loesung)}</b>.`;
  if(!p.versuche.length)return'Gib ein beliebiges Wort ein. Du erfährst, ob das geheime Wort im Alphabet davor oder danach kommt.';
  if(p.versuche.length>3)return'';
  const o=p.obenWort&&gross(p.obenWort),u=p.untenWort&&gross(p.untenWort),a=prozent(p.abstandOben),b=prozent(p.abstandUnten);
  const wo=o&&u?`zwischen <b>${o}</b> und <b>${u}</b>`:o?`nach <b>${o}</b>`:`vor <b>${u}</b>`;
  if(gs)return`Das Wort kommt ${wo}.${o&&u&&a!==b?` Es ist näher an <b>${p.abstandOben<p.abstandUnten?o:u}</b>.`:''}`;
  const nah=a===b?`Es ist von beiden gleich weit weg.`:`Es liegt näher ${p.abstandOben<p.abstandUnten?'am oberen':'am unteren'} Rand: <b>${p.abstandOben<p.abstandUnten?a:b}&nbsp;%</b> des Wörterbuchs entfernt.`;
  return`Das Wort kommt ${wo}. ${nah}`}

/* ---------- Tastatur ---------- */
$('tastatur').innerHTML=['qwertzuiopü<','asdfghjklöä','yxcvbnm>'].map(r=>'<div>'+[...r].map(c=>
  c==='>'?'<button class="taste ok" data-t="ok">OK</button>':c==='<'?`<button class="taste loeschen" data-t="weg" aria-label="Löschen">${svg('loeschen')}</button>`:
  `<button class="taste" data-t="${c}">${gross(c)}</button>`).join('')+'</div>').join('');
$('tastatur').addEventListener('pointerdown',e=>{const t=e.target.closest('.taste');if(t&&e.button===0){e.preventDefault();fuehl(10);taste(t.dataset.t)}});
$('tastatur').addEventListener('mousedown',e=>e.preventDefault());           // Fokus nicht wegnehmen
$('tastatur').addEventListener('click',e=>{const t=e.target.closest('.taste');if(t&&e.detail===0)taste(t.dataset.t)}); // Bedienhilfen
tickLabels();
/* Alphabet über der Tastatur: mögliche Anfangsbuchstaben. Die Tastatur selbst richtet sich nach der aktuellen Stelle. */
$('abc').innerHTML=[...ALPHABET.slice(0,26)].map(c=>`<span>${gross(c)}</span>`).join('');
function tasten(){
  const{p,wort}=spiel,ok=p.moeglich(wort),start=p.moeglich(''),an=[...ALPHABET.slice(0,26)].filter(start);
  [...$('abc').children].forEach((s,i)=>s.classList.toggle('aus',!start(ALPHABET[i])));
  $('abc').setAttribute('aria-label',`Mögliche Anfangsbuchstaben: ${gross(an[0])} bis ${gross(an.at(-1))}`);
  for(const t of document.querySelectorAll('.taste')){const c=t.dataset.t;
    if(c==='ok')t.classList.toggle('aus',wort.length<5);else if(c!=='weg')t.classList.toggle('aus',!ok(c))}}
addEventListener('keydown',e=>{
  if(!$('fenster').hidden){if(e.key==='Escape')fensterZu();else if(e.key==='Tab')fokusHalten(e);return}
  if(seite!=='spiel'||e.ctrlKey||e.metaKey||e.altKey)return;
  const k=e.key.toLowerCase();
  if(k==='enter'){if(e.target.closest?.('button:not(.taste)'))return;e.preventDefault();if(!e.repeat)taste('ok')}
  else if(k==='backspace')taste('weg');
  else if(k.length===1&&ALPHABET.includes(k))taste(k)});
function taste(t){
  if(!spiel||beschaeftigt||spiel.p.fertig||!$('s-tippliste').hidden)return;
  $('meldung').hidden=true;
  if(t==='ok')return raten();
  if(t==='weg'){if(!spiel.wort)return;spiel.wort=spiel.wort.slice(0,-1);ton('weg',spiel.wort.length)}
  else if(spiel.wort.length<5){ton('taste',spiel.wort.length);spiel.wort+=t}else return;
  mitteZeichnen();tasten()}
function mitteZeichnen(){
  const w=spiel.wort;$('brett').querySelectorAll('.aktiv .feld').forEach((f,i)=>{
    const neu=w[i]&&!f.textContent;f.textContent=w[i]||'';f.className='feld'+(w[i]?' voll':i===w.length?' dran':'');
    if(neu&&!ruhig)f.animate([{transform:'scale(.8)'},{transform:'scale(1.06)'},{transform:'none'}],140)})}

/* ---------- Raten ---------- */
let mTimer;
function melde(text,dauer=2600){const m=$('meldung');m.innerHTML=text;m.hidden=false;clearTimeout(mTimer);mTimer=setTimeout(()=>m.hidden=true,dauer)}
const wackeln=el=>ruhig||el.animate([0,-8,8,-6,6,0].map(x=>({transform:`translateX(${x}px)`})),340);
async function raten(){
  const{p,wort}=spiel,aktiv=$('brett').querySelector('.aktiv');
  if(wort.length<5){ton('nein');fuehl([25,60,25]);wackeln(aktiv);return melde('Das Wort braucht 5 Buchstaben')}
  const grund=p.pruefen(wort);
  if(grund){ton('nein');fuehl([25,60,25]);wackeln(aktiv);
    return melde(grund==='unbekannt'?'Dieses Wort kenne ich nicht':grund==='davor'?`Das Wort muss nach ${gross(p.obenWort)} kommen`:`Das Wort muss vor ${gross(p.untenWort)} kommen`)}
  const l=lauf;beschaeftigt=true;
  const folge=p.raten(wort);sichern();if(p.fertig)abschliessen();
  const f=[...aktiv.children];if(folge!=='treffer')ton(folge);else fuehl([15,90,15,90,15,90,40]);
  if(folge==='treffer'){
    for(const[i,x]of f.entries()){ton('treffer',i);if(!ruhig)x.animate([{transform:'none'},{transform:'translateY(-22%) scale(1.06)'},{transform:'none'}],360);
      x.style.background='linear-gradient(135deg,#22d3ee,#3ddc84)';x.style.color='#0b1230';await warte(110)}
    ton('geloest');await warte(500)
  }else if(!ruhig){
    const weg=aktiv.offsetHeight*1.16*(folge==='oben'?-1:1);aktiv.style.position='relative';aktiv.style.zIndex=2;
    f.forEach((x,i)=>x.animate([{transform:'none'},{transform:`translateY(${weg}px)`,background:'linear-gradient(160deg,#7c5cf0,#5b3fd0)',color:'#fff'}],{duration:320,delay:i*60,easing:'ease-in-out',fill:'forwards'}));
    await warte(590)}
  if(l!==lauf)return;
  spiel.wort='';beschaeftigt=false;zeichne();
  $('ansage').textContent=folge==='treffer'?'Gelöst!':`${wort}: Das geheime Wort kommt ${folge==='oben'?'danach':'davor'}. Oben ${prozent(p.abstandOben)} Prozent, unten ${prozent(p.abstandUnten)} Prozent.`;
  if(p.verloren)ton('verloren');
  if(p.fertig){await warte(p.geloest?250:1100);if(l===lauf&&$('fenster').hidden)auswertung()}}
function abschliessen(){
  const{modus,n,p}=spiel;if(ergebnis(modus,n))return;
  lager.schreiben('ergebnisse_'+stand(modus),[...ergebnisse(modus),{n,s:p.geloest?1:0,p:p.punkte,w:p.versuche,t:p.tipp}]);
  lager.schreiben('offen_'+stand(modus),null)}
$('s-aufgeben').onclick=()=>{if(beschaeftigt)return;
  frage('Aufgeben?','Das Rätsel zählt dann als verloren und du siehst die Lösung.','Aufgeben','Weiterspielen',()=>{
    spiel.p.aufgegeben=true;abschliessen();zeichne();ton('verloren');const l=lauf;warte(900).then(()=>l===lauf&&$('fenster').hidden&&auswertung())})};
$('s-ergebnis').onclick=$('s-statistik').onclick=()=>auswertung();
$('s-weiter').onclick=weiter;
function weiter(){
  const l=worte().level;if(spiel.modus==='level'&&spiel.n<l.length)return starte('level',spiel.n+1,l[spiel.n]);
  if(spiel.modus==='endlos')return endlosSpielen();
  heim()}

/* ---------- Tipp: einer pro Rätsel ---------- */
$('s-tipp').onclick=()=>{const p=spiel.p;if(beschaeftigt||p.tipp)return;
  frage('Tipp benutzen?','Du bekommst bis zu 10 Wörter, die in die Lücke passen. Eins davon darfst du raten. Das geht einmal pro Rätsel.','Wörter zeigen','Abbrechen',()=>{
    p.tipp=true;sichern();ton('tipp');
    $('s-tippworte').innerHTML=p.vorschlaege(worte()).map(w=>`<button data-w="${w}">${w}</button>`).join('');
    $('s-tippliste').hidden=false;zeichne()})};
$('s-tippworte').onclick=async e=>{const b=e.target.closest('button');if(!b)return;
  $('s-tippliste').hidden=true;spiel.wort='';zeichne();beschaeftigt=true;const l=lauf;
  for(const c of b.dataset.w){await warte(100);if(l!==lauf)return;ton('taste',spiel.wort.length);spiel.wort+=c;mitteZeichnen()}
  await warte(250);if(l!==lauf)return;beschaeftigt=false;raten()};
function tippSchliessen(danach){frage('Ohne Wort schließen?','Die Vorschläge kommen in diesem Rätsel nicht wieder.','Schließen','Wort aussuchen',()=>{$('s-tippliste').hidden=true;zeichne();danach?.()})}
$('s-tippzu').onclick=()=>tippSchliessen();

/* ---------- Fenster ---------- */
let vorFokus;
function fenster(html,zu=true){const k=$('f-karte');if($('fenster').hidden)vorFokus=document.activeElement;
  k.innerHTML=(zu?`<button class="rund" data-zu aria-label="Schließen">${svg('zu')}</button>`:'')+html;$('fenster').hidden=false;k.scrollTop=0;
  k.setAttribute('aria-label',k.querySelector('h2')?.textContent||'');k.focus({preventScroll:true});
  if(!ruhig)k.animate([{transform:'translateY(30px)',opacity:0},{transform:'none',opacity:1}],{duration:220,easing:'ease-out'});return k}
function fensterZu(){$('fenster').hidden=true;if(vorFokus?.matches?.('.tile,.rund'))vorFokus.focus({preventScroll:true});else document.activeElement?.blur()}
function fokusHalten(e){const b=[...$('f-karte').querySelectorAll('button,a')];if(!b.length)return;const i=b.indexOf(document.activeElement);
  if(e.shiftKey&&i<=0){e.preventDefault();b.at(-1).focus()}else if(!e.shiftKey&&i===b.length-1){e.preventDefault();b[0].focus()}}
$('fenster').addEventListener('click',e=>{if(e.target===$('fenster')||e.target.closest('[data-zu]'))fensterZu()});
function frage(titel,text,ja,nein,tun){
  const k=fenster(`<h2>${titel}</h2><p>${text}</p><div class="knoepfe"><button class="knopf haupt" data-ja>${ja}</button><button class="knopf" data-zu>${nein}</button></div>`,false);
  k.querySelector('[data-ja]').onclick=()=>{fensterZu();tun()}}

/* ---------- Auswertung und Statistik ---------- */
function statistikHTML(modus,jetzt){
  const s=statistik(ergebnisse(modus),{fortlaufend:modus!=='eigen',heute:modus==='tag'?tagNr():null}),max=Math.max(1,...s.verteilung);
  const zahl=(w,t)=>`<div><b>${w}</b>${t}</div>`;
  return{html:`<div class="zahlen">${zahl(s.gespielt,'gespielt')}${zahl(s.siege,'gelöst')}${zahl(s.quote+' %','Quote')}${zahl(s.serie,'Serie')}${zahl(s.beste,'beste Serie')}</div>
  <div class="verteilung">${s.verteilung.map((v,i)=>`<div class="${jetzt===PUNKTE-i?'jetzt':''}"><span>${PUNKTE-i} ${PUNKTE-i===1?'Punkt':'Punkte'}</span><i><span data-b="${v/max*100}"></span></i><em>${v}</em></div>`).join('')}</div>`}}
const balken=k=>k.querySelectorAll('[data-b]').forEach(b=>b.style.width=b.dataset.b+'%');
const MODUS={tag:'Tageswort',level:'Level',endlos:'Endlos',eigen:'Eigene Wörter'};
function auswertung(){
  const{modus,n,p}=spiel;
  if(!p.fertig){balken(fenster(`<h2>Statistik</h2><p>${gs?'Grundschule: ':''}${MODUS[modus]}</p>${statistikHTML(modus).html}`));return}
  const lob=p.geloest?(p.punkte===5?'Meisterhaft!':p.punkte>=3?'Gelöst!':'Geschafft!'):'Leider nicht gelöst';
  const k=fenster(`<h2>${lob}</h2><div class="wort ${p.geloest?'richtig':'falsch'}"><div class="reihe">${felder(p.loesung)}</div></div>
   <p>${p.geloest?`${p.versuche.length} ${p.versuche.length===1?'Versuch':'Versuche'}, ${p.punkte} ${p.punkte===1?'Punkt':'Punkte'}`:'Beim nächsten Wort klappt es bestimmt.'}</p>
   ${p.geloest?`<div class="punktreihe">${Array.from({length:PUNKTE},(_,i)=>`<span class="${i<p.punkte?'an':''}"></span>`).join('')}</div>`:''}
   ${statistikHTML(modus,p.geloest?p.punkte:0).html}
   ${modus==='tag'?`<p>Nächstes Tageswort in <b id="f-uhr"></b></p>`:''}
   <div class="knoepfe">${modus==='tag'||modus==='eigen'?`<button class="knopf haupt" data-teilen>${svg('teilen')}Teilen</button>`:''}<button class="knopf${modus==='level'||modus==='endlos'?' haupt':''}" data-weiter>${$('s-weiter').textContent}</button></div>`);
  balken(k);uhr();
  k.querySelector('[data-weiter]').onclick=()=>{fensterZu();weiter()};
  const t=k.querySelector('[data-teilen]');
  if(t)t.onclick=()=>teilen(teilenText(`Mittendrin${gs?' Grundschule':''}${modus==='tag'?` Nr. ${n}`:', eigenes Wort'}`,p,modus==='eigen'?wortLink(n):basis()))}
const wortLink=c=>basis()+(gs?'&':'?')+'wort='+c;
async function teilen(text){
  if(navigator.share&&matchMedia('(pointer: coarse)').matches){try{return await navigator.share({text})}catch(e){if(e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(text);melde('In die Zwischenablage kopiert')}catch{melde('Kopieren hat nicht geklappt')}}

/* ---------- Level ---------- */
function levelSeite(){
  gehe('levelwahl');const erg=new Map(ergebnisse('level').map(e=>[e.n,e])),n=levelNr(),g=[...erg.values()].filter(e=>e.s).length,l=worte().level;
  $('l-info').textContent=`${g} von ${l.length} gelöst`;
  $('l-raster').innerHTML=l.map((_,i)=>{const e=erg.get(i+1),k=e?(e.s?'ok':'nein'):i+1===n?'dran':'zu';
    return`<button class="${k}" data-n="${i+1}" ${k==='zu'?'disabled':''} aria-label="Level ${i+1}${e?(e.s?', gelöst':', nicht gelöst'):''}">${i+1}</button>`}).join('');
  $('l-raster').querySelector('.dran')?.scrollIntoView({block:'center'})}
$('l-raster').onclick=e=>{const b=e.target.closest('button');if(b)starte('level',+b.dataset.n,worte().level[b.dataset.n-1])};
$('l-statistik').onclick=()=>balken(fenster(`<h2>Statistik</h2><p>${gs?'Grundschule: ':''}Level</p>${statistikHTML('level').html}`));

/* ---------- Eigenes Wort ---------- */
function eigenSeite(){gehe('eigen');$('e-form').hidden=false;$('e-fertig').hidden=true;$('e-wort').value='';$('e-fehler').textContent='';$('e-wort').focus()}
$('e-neu').onclick=eigenSeite;
$('e-wort').oninput=()=>$('e-fehler').textContent='';
$('e-form').onsubmit=e=>{e.preventDefault();const w=$('e-wort').value.trim().toLowerCase();
  if([...w].length!==5)return $('e-fehler').textContent='Das Wort braucht genau 5 Buchstaben.';
  if(!INDEX.has(w))return $('e-fehler').textContent=w.includes('ß')?'Wörter mit ß gibt es im Spiel nicht.':'Dieses Wort kenne ich nicht.';
  const c=wortZuCode(w);lager.schreiben('meine',[...new Set([...lager.lesen('meine',[]),c])]);
  $('e-link').textContent=wortLink(c);$('e-form').hidden=true;$('e-fertig').hidden=false};
$('e-teilen').onclick=()=>teilen(`Errätst du mein Wort? Mittendrin:\n${$('e-link').textContent}`);
function eingeladen(code){
  const w=codeZuWort(code);
  if(!w||!INDEX.has(w))return fenster('<h2>Link ungültig</h2><p>Zu diesem Link gibt es kein Wort. Vielleicht wurde er nicht ganz kopiert.</p><div class="knoepfe"><button class="knopf haupt" data-zu>Zur Startseite</button></div>');
  if(ergebnis('eigen',code))return starte('eigen',code,w);
  if(lager.lesen('meine',[]).includes(code))return fenster(`<h2>Das ist dein Wort</h2><p>Du hast <b>${gross(w)}</b> selbst ausgesucht. Schick den Link an deine Freunde.</p><div class="knoepfe"><button class="knopf haupt" data-zu>Zur Startseite</button></div>`);
  const o=offen('eigen'),mitte=o&&o.n===code&&o.w.length;
  const k=fenster(`<h2>Ein Wort für dich</h2><p>Jemand hat sich ein Wort für dich ausgedacht. Findest du es?</p><div class="knoepfe"><button class="knopf haupt" data-los>${mitte?'Weiterspielen':'Los geht’s'}</button><button class="knopf" data-zu>Später</button></div>`);
  k.querySelector('[data-los]').onclick=()=>{fensterZu();history.replaceState(history.state,'',basis());starte('eigen',code,w)}}

/* ---------- Hilfe ---------- */
function hilfe(){
  const L='katze',b=[[[],'musik'],[['musik'],''],[['musik','blume'],'']].map(([v,w])=>[new Partie(L,v),w]);
  const k=fenster(`<h2>So geht’s</h2><div class="hilfetext"><p>Finde das geheime Wort mit <b>5 Buchstaben</b>. Du hast <b>${VERSUCHE} Versuche</b>. Alle Wörter sind sortiert wie im Wörterbuch, von A bis Z. Ä, Ö und Ü zählen wie A, O und U.</p><ol>
  <li><b>1. Rate irgendein Wort.</b><div class="brett"></div></li>
  <li><b>2. Dein Wort rutscht nach oben oder unten.</b> Hier nach unten: Das geheime Wort kommt also <b>vor MUSIK</b>. Rutscht es nach oben, kommt das geheime Wort danach.<div class="brett"></div></li>
  <li><b>3. Mach die Lücke kleiner.</b> Das nächste Wort muss zwischen die beiden passen. Der <b>gelbe Punkt</b> zeigt, an welchem Rand das geheime Wort näher liegt. Über der Tastatur siehst du, mit welchen Buchstaben das Wort noch anfangen kann.<div class="brett"></div></li>
  <li><b>4. Achte auf die Zahlen.</b> Sie sagen, wie viel Prozent des Wörterbuchs zwischen dem Rand und dem geheimen Wort liegen. Je kleiner die Zahl, desto näher bist du dran.</li>
  <li><b>Punkte:</b> Der Balken oben zeigt deine 14 Versuche in fünf Zonen. In der ersten bekommst du 5 Punkte, in jeder weiteren einen weniger. Die kleinen Pfeile zeigen, wohin deine Wörter gerutscht sind. <b>Tipp:</b> Einmal pro Rätsel zeigt dir die Lampe passende Wörter.</li></ol></div>
  <div class="knoepfe"><button class="knopf haupt" data-zu>Alles klar</button></div>`);
  k.querySelectorAll('.brett').forEach((el,i)=>{el.innerHTML=brettHTML(...b[i]);punktSetzen(el,b[i][0])})}

/* ---------- Start ---------- */
const adresse=new URLSearchParams(location.search),einladung=adresse.get('wort');
setzeGs(adresse.has('grundschule'));                       // …/Mittendrin/?grundschule öffnet direkt den Grundschulmodus
history.replaceState(gs?{s:'start',gs}:null,'',einladung?location.href:basis());
startseite();
if(einladung)eingeladen(einladung.toLowerCase());
