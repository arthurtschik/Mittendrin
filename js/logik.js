/* Spielregeln ohne Oberfläche: Wörterbuch, Codes, Partie, Tipps, Statistik. */
'use strict';
const ALPHABET='abcdefghijklmnopqrstuvwxyzäöü';
const VERSUCHE=14, STUFEN=[5,3,3,2,1], PUNKTE=STUFEN.length;   // 5 Punkte für die ersten 5 Versuche, dann 4 …
const TAG_1=[2026,11,28];                                       // Tageswort Nr. 1 (Monat ab 0)

/* ---------- Wörterbuch (sortiert wie im Duden: Ä wie A) ---------- */
const DICT=[], INDEX=new Map();
for(let i=0;i<WOERTER.length;i+=5){const w=WOERTER.slice(i,i+5);INDEX.set(w,DICT.length);DICT.push(w)}
const grund=c=>({'ä':'a','ö':'o','ü':'u'})[c]||c;
const falten=w=>[...w].map(grund).join('');

/* ---------- Codes: Wort <-> 5 Zeichen, damit es nicht lesbar im Link steht ---------- */
const MOD=29**5, MUL=12345701, ADD=7654321;                     // muss zu tools/build_words.py passen
function malMod(a,b){let r=0;a%=MOD;while(b){if(b%2)r=(r+a)%MOD;a=a*2%MOD;b=Math.floor(b/2)}return r}
const INV=(()=>{let[a,b,x,y]=[MUL%MOD,MOD,1,0];while(b){const q=Math.floor(a/b);[a,b]=[b,a-q*b];[x,y]=[y,x-q*y]}return(x%MOD+MOD)%MOD})();
function wortZuCode(w){let n=0;for(const c of w)n=n*29+ALPHABET.indexOf(c);
  return((malMod(n,MUL)+ADD)%MOD).toString(36).padStart(5,'0')}
function codeZuWort(code){if(!/^[0-9a-z]{5}$/.test(code))return null;let n=parseInt(code,36);if(n>=MOD)return null;
  n=malMod((n-ADD+MOD)%MOD,INV);let w='';for(let i=0;i<5;i++){w=ALPHABET[n%29]+w;n=Math.floor(n/29)}return w}
const entpacken=s=>s.match(/.{5}/g).map(codeZuWort);
/* Zwei Wortsammlungen: alle Wörter und leichte Wörter für die Grundschule. pool = Stellen im Wörterbuch */
const sammlung=(l,t)=>{const level=entpacken(l),tage=entpacken(t);return{level,tage,pool:[...level,...tage].map(w=>INDEX.get(w)).sort((a,b)=>a-b)}};
const ALLE=sammlung(LEVEL_CODES,TAGES_CODES), GRUNDSCHULE=sammlung(GS_LEVEL_CODES,GS_TAGES_CODES);

/* ---------- Tageswort ---------- */
const mitternacht=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate());
const tagNr=(d=new Date())=>Math.max(1,Math.round((mitternacht(d)-new Date(...TAG_1))/864e5)+1);
const tagesWort=(nr,s=ALLE)=>s.tage[(nr-1)%s.tage.length];
function bisMorgen(d=new Date()){const s=Math.max(0,Math.ceil((new Date(d.getFullYear(),d.getMonth(),d.getDate()+1)-d)/1000));
  return[s/3600,s/60%60,s%60].map(x=>String(Math.floor(x)).padStart(2,'0')).join(':')}

/* ---------- Partie ---------- */
class Partie{
  constructor(loesung,versuche=[],tipp=false,aufgegeben=false){
    this.loesung=loesung;this.ziel=INDEX.get(loesung);this.versuche=[];this.tipp=tipp;this.aufgegeben=aufgegeben;
    this.oben=-1;this.unten=DICT.length;versuche.forEach(w=>this.raten(w))}
  get geloest(){return this.versuche.at(-1)===this.loesung}
  get verloren(){return!this.geloest&&(this.aufgegeben||this.versuche.length>=VERSUCHE)}
  get fertig(){return this.geloest||this.verloren}
  get nummer(){return Math.min(VERSUCHE,Math.max(1,this.versuche.length+(this.fertig?0:1)))}
  get punkte(){if(this.verloren)return 0;let bis=0;for(let i=0;i<STUFEN.length;i++){bis+=STUFEN[i];if(this.nummer<=bis)return PUNKTE-i}return 0}
  get obenWort(){return this.oben<0?null:DICT[this.oben]}
  get untenWort(){return this.unten>=DICT.length?null:DICT[this.unten]}
  /* Abstand in Prozent des ganzen Wörterbuchs */
  get abstandOben(){return(this.ziel-Math.max(0,this.oben))/DICT.length*100}
  get abstandUnten(){return(Math.min(DICT.length-1,this.unten)-this.ziel)/DICT.length*100}
  /* null = erlaubt, sonst Grund */
  pruefen(w){const i=INDEX.get(w);if(i===undefined)return'unbekannt';if(i<=this.oben)return'davor';if(i>=this.unten)return'danach';return null}
  /* liefert 'oben' (Lösung kommt danach), 'unten' (Lösung kommt davor) oder 'treffer' */
  raten(w){const i=INDEX.get(w);this.versuche.push(w);if(i===this.ziel)return'treffer';
    if(i<this.ziel){this.oben=Math.max(this.oben,i);return'oben'}this.unten=Math.min(this.unten,i);return'unten'}
  /* Welche Buchstaben sind an der nächsten Stelle noch möglich? */
  moeglich(anfang){const a=falten(anfang),n=a.length,o=this.obenWort&&falten(this.obenWort),u=this.untenWort&&falten(this.untenWort);
    if(n>=5)return()=>true;
    if((o&&a<o.slice(0,n))||(u&&a>u.slice(0,n)))return()=>false;
    const min=o&&o.slice(0,n)===a?o[n]:'a',max=u&&u.slice(0,n)===a?u[n]:'z';
    return c=>{c=grund(c);return c>=min&&c<=max}}
  /* Bis zu 10 Vorschläge aus dem offenen Bereich, gleichmäßig verteilt. Die Lösung ist nur manchmal dabei. */
  vorschlaege(sammlung=ALLE,zufall=Math.random){
    const max=10,wahl=n=>Math.floor(zufall()*n);
    let pool=sammlung.pool.filter(i=>i>this.oben&&i<this.unten);
    if(!pool.includes(this.ziel))pool=[...pool,this.ziel].sort((a,b)=>a-b);
    if(pool.length<=max)return pool.map(i=>DICT[i]);
    const mit=wahl(100)<(pool.length<=15?20:pool.length<=20?10:0);
    if(!mit)pool=pool.filter(i=>i!==this.ziel);
    const p=pool.indexOf(this.ziel),aus=[];
    for(let k=0;k<max;k++){const a=Math.floor(k*pool.length/max),b=Math.floor((k+1)*pool.length/max);
      aus.push(p>=a&&p<b?this.ziel:pool[a+wahl(b-a)])}
    return aus.map(i=>DICT[i])}
}
const prozent=x=>(x>=9.95?Math.round(x).toString():x>=1?x.toFixed(1):x.toFixed(2)).replace('.',',');

/* ---------- Statistik ---------- 
   ergebnisse: Liste von {n, s:1|0, v:Versuche, p:Punkte}. fortlaufend: Lücken in n beenden die Serie. */
function statistik(ergebnisse,{fortlaufend=true,heute=null}={}){
  const liste=fortlaufend?[...ergebnisse].sort((a,b)=>a.n-b.n):ergebnisse;
  let serie=0,beste=0,vorher=null;const verteilung=[0,0,0,0,0];
  for(const e of liste){if(fortlaufend&&vorher!==null&&e.n!==vorher+1)serie=0;
    if(e.s){serie++;verteilung[PUNKTE-e.p]++}else serie=0;
    beste=Math.max(beste,serie);vorher=e.n}
  if(heute!==null&&vorher!==null&&vorher<heute-1)serie=0;       // gestern nicht gespielt
  const siege=liste.filter(e=>e.s).length;
  return{gespielt:liste.length,siege,quote:liste.length?Math.round(siege/liste.length*100):0,serie,beste,verteilung}}

/* ---------- Text zum Teilen ---------- */
function teilenText(titel,partie,link){
  const z=partie.versuche.map(w=>w===partie.loesung?'🟩':INDEX.get(w)<partie.ziel?'⬇️':'⬆️');
  while(z.length<VERSUCHE)z.push('⬜');
  let i=0;const reihen=STUFEN.map(n=>z.slice(i,i+=n).join('')).join(' ');
  return`${titel}: ${partie.punkte}/${PUNKTE}\n${'🏆'.repeat(partie.punkte)}\n${reihen}\n${link}`.replace('\n\n','\n')}

if(typeof module!=='undefined')module.exports={DICT,INDEX,ALLE,GRUNDSCHULE,Partie,wortZuCode,codeZuWort,tagNr,tagesWort,bisMorgen,statistik,teilenText,prozent,falten,VERSUCHE};
