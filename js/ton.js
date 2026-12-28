/* Sanfte Töne, im Browser erzeugt (keine Audiodateien). Klang: weiche Marimba mit etwas Raum. */
'use strict';
const TON={
  an:true, ctx:null, aus:null,
  aufbau(ctx){                                              // auch für tools/toene.js (Vorhören) nutzbar
    const leise=ctx.createGain(),weich=ctx.createBiquadFilter(),raum=ctx.createConvolver(),hall=ctx.createGain();
    leise.gain.value=.9;weich.type='lowpass';weich.frequency.value=3200;hall.gain.value=.22;
    const n=Math.floor(ctx.sampleRate*1.1),b=ctx.createBuffer(2,n,ctx.sampleRate);
    for(let k=0;k<2;k++){const d=b.getChannelData(k);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n)**3.5}
    raum.buffer=b;weich.connect(leise);weich.connect(raum);raum.connect(hall);hall.connect(leise);leise.connect(ctx.destination);
    this.ctx=ctx;this.aus=weich},
  wecken(){                                                 // Browser erlauben Ton erst nach einer Berührung
    if(!this.an)return;const A=window.AudioContext||window.webkitAudioContext;if(!A)return;
    try{if(!this.ctx)this.aufbau(new A());if(this.ctx.state!=='running')this.ctx.resume().catch(()=>{})}catch{}},
  note(f,{ab=0,laut=.3,lang=.35,bis=f,holz=.25}={}){
    const c=this.ctx,t=c.currentTime+ab+.005;
    for(const[mal,anteil,dauer]of[[1,1,lang],[4,holz,lang*.22]]){
      const o=c.createOscillator(),g=c.createGain();o.frequency.setValueAtTime(f*mal,t);
      if(bis!==f)o.frequency.exponentialRampToValueAtTime(bis*mal,t+lang*.5);
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(laut*anteil,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+dauer);
      o.connect(g);g.connect(this.aus);o.start(t);o.stop(t+dauer+.03)}},
  spiele(name,...a){if(this.an&&this.ctx&&(this.ctx.state==='running'||this.ctx.length))try{KLANG[name](...a)}catch{}}
};
const LEITER=[392,440,523.25,587.33,659.25];               // G A C D E: klingt in jeder Reihenfolge angenehm
const n=(...a)=>TON.note(...a);
const KLANG={
  taste:i=>n(LEITER[i],{laut:.2,lang:.22}),                 // jeder Buchstabe ein Schritt höher
  weg:i=>n(LEITER[i]/2,{laut:.2,lang:.16,holz:.12}),
  knopf:()=>n(523.25,{laut:.15,lang:.16}),
  nein:()=>{n(196,{laut:.26,lang:.2,holz:.06});n(174.61,{ab:.11,laut:.26,lang:.28,holz:.06})},
  oben:()=>{n(392,{laut:.24,lang:.4});n(587.33,{ab:.13,laut:.22,lang:.55})},
  unten:()=>{n(587.33,{laut:.24,lang:.4});n(392,{ab:.13,laut:.22,lang:.55})},
  treffer:i=>n([523.25,587.33,659.25,783.99,1046.5][i],{laut:.26,lang:.7}),
  geloest:()=>[261.63,392,523.25,659.25,783.99].forEach((f,i)=>n(f,{ab:i*.045,laut:.17,lang:1.6,holz:.1})),
  verloren:()=>[440,392,329.63,261.63].forEach((f,i)=>n(f,{ab:i*.17,laut:.2,lang:.8,holz:.08})),
  tipp:()=>[659.25,783.99,987.77].forEach((f,i)=>n(f,{ab:i*.08,laut:.16,lang:.7}))
};
