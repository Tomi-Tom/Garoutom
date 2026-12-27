// Le choix de la voix du meneur, avec de fausses voix (de simples notes) posées pour l'univers des pirates.
// Vérifie : ce qui se charge, l'extrait, et que la nuit sonne pareil pour un rôle vivant et un rôle mort.
import fs from 'fs'; import { ouvrir, tel, touche, mesure, dit, T, U } from './lib.mjs';
if(!process.env.CI){console.log('À lancer sur GitHub, pas sur ce PC.');process.exit(1)}
const SRC='../packages/client/src/local/'; const code=fs.readFileSync(SRC+'meneur.ts','utf8');
const IDS=[...code.slice(code.indexOf('PHRASES = ['),code.indexOf('] as const;',code.indexOf('PHRASES = ['))).matchAll(/'([a-z-]+)'/g)].map(m=>m[1]);
const note=s=>{const n=Math.round(8000*s),b=Buffer.alloc(44+n*2);b.write('RIFF',0);b.writeUInt32LE(36+n*2,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)b.writeInt16LE(Math.round(3000*Math.sin(i/6)),44+i*2);return b};
const VIT={'1-vieux-conteur':[6.2,3.9],'2-conteuse':[2.4,1.3]};
for(const [v,[o,f]] of Object.entries(VIT)){fs.mkdirSync(SRC+`meneur/${v}/pirates`,{recursive:true});for(const id of IDS)fs.writeFileSync(SRC+`meneur/${v}/pirates/${id}.mp3`,note(id.endsWith('-ouvre')?o:id.endsWith('-referme')?f:2));}
// Le jeu a maintenant toutes ses voix : on en retire une, sur la machine de GitHub seulement, pour garder le cas « voix absente ».
fs.rmSync(SRC+'meneur/3-maitre-de-ceremonie/pirates',{recursive:true,force:true});
await new Promise(r=>setTimeout(r,3000));
let ko=0; const juge=(ok,t)=>{console.log((ok?'ok ':'KO EXC ')+t);if(!ok)ko++};
const b=await ouvrir(); const p=await tel(b,T.b,'about:blank');
await p.addInitScript(()=>{window.__sons=[];const s=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...a){if(this.buffer&&this.buffer.duration>1)window.__sons.push({q:'phrase',d:+this.buffer.duration.toFixed(1),t:Date.now()});return s.apply(this,a)};const o=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...a){const l=window.__sons.at(-1);if(!l||l.q!='signal'||Date.now()-l.t>300)window.__sons.push({q:'signal',d:0,t:Date.now()});return o.apply(this,a)}});
let vus=[]; p.on('request',r=>{const m=r.url().match(/local\/meneur\/([^/]+)\/([^/]+)\/([^/?]+)\.mp3/);if(m&&r.resourceType()=='fetch')vus.push(m.slice(1).join('/'))});
await p.goto(U); fs.mkdirSync('apres/local',{recursive:true}); const cap=async n=>{await p.waitForTimeout(200);await p.screenshot({path:`apres/local/voix-${n}.png`});console.log('voix-'+n,dit(await mesure(p)).replace(/couvertes=.*?(;|$)/,''))};
const bt=t=>p.getByRole('button',{name:t}).first(); const tap=async l=>{await l.scrollIntoViewIfNeeded();const r=await l.boundingBox();await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);await p.waitForTimeout(250)};
const poser=async(l,ms=800)=>{const r=await l.boundingBox();await touche(p,'touchStart',r.x+r.width/2,r.y+r.height/2);await p.waitForTimeout(ms);await touche(p,'touchEnd');await p.waitForTimeout(450)};
const voix=n=>p.locator('.local-meneur label',{hasText:n}); const bloc=async()=>{await p.locator('.local-meneur').evaluate(e=>e.scrollIntoView({block:'center'}));await p.waitForTimeout(200)};
await tap(bt(/Un seul téléphone/)); const NOMS=['Léa','Tom','Maxime','Inès','Zoé','Karim']; for(let i=0;i<6;i++)await p.locator('.local-noms input').nth(i).fill(NOMS[i]); await p.evaluate(()=>document.activeElement.blur());
await tap(p.locator('.local-resume')); await bloc(); await cap('1-thiercelieux'); vus=[]; await tap(p.locator('.local-univers label',{hasText:'Pirates'})); await p.waitForTimeout(1500); await bloc(); await cap('2-pirates');
juge(vus.length>0&&vus.every(x=>x.startsWith('1-vieux-conteur/pirates/')),`seule la voix choisie se charge (${vus.length} fichiers)`);
vus=[]; await p.evaluate(()=>{__sons.length=0}); await tap(bt('Écouter La conteuse')); await p.waitForTimeout(800); juge(vus.join()=='2-conteuse/pirates/nuit-tombe','écouter ne charge que l’extrait : '+vus.join()); juge((await p.evaluate(()=>__sons.filter(s=>s.q=='phrase').length))==1,'l’extrait se joue');
juge(await voix('maître').locator('.local-absente').count()==1,'la voix absente le dit'); juge(await p.getByRole('button',{name:/Écouter Le maître/}).count()==0,'et ne propose pas d’extrait');
vus=[]; await tap(voix('Sans voix')); await p.waitForTimeout(500); juge(vus.length==0,'sans voix, rien ne se charge'); await tap(voix('La conteuse')); await p.waitForTimeout(1000); juge(vus.length>0&&vus.every(x=>x.startsWith('2-conteuse/pirates/')),`changer de voix ne charge qu’elle (${vus.length})`);
await p.reload(); await p.waitForSelector('[data-ecran]'); juge(await p.evaluate(()=>localStorage.getItem('garoutom.meneur'))=='2-conteuse','le choix survit au rechargement');
await tap(bt(/Distribuer 6/)); for(let i=0;i<6;i++){await poser(p.locator('.local-carte-geste button'));await tap(bt(/Passer à|Tout le monde a sa/));}
await tap(bt('Tout le monde est prêt')); await p.waitForSelector('[data-ecran=appel]',{timeout:15000}); const depart=await p.evaluate(()=>localStorage.getItem('garoutom.local'));
await tap(bt('Menu')); await tap(bt(/^Voix du meneur/)); await cap('3-menu-nuit'); await tap(voix('vieux conteur')); juge(!/Loup-garou|Mutin\b/.test(await p.locator('.local').innerText()),'le menu ne montre aucun rôle'); await tap(bt('Refermer')); await p.waitForTimeout(400);
const nuit=async(vivant,v)=>{const r=JSON.parse(depart);const m=r.table;const role=m.etape.role;if(!vivant){m.etape.fantomeMs=12000;m.partie.players.forEach(j=>{if(j.role==role)j.alive=false})}else m.etape.fantomeMs=null;
 // Rangé avant que la page ne s'ouvre : celle qu'on quitte ne doit pas le recouvrir.
 await p.goto('about:blank'); const s=await p.context().newPage(); await s.goto(U+'favicon.svg'); await s.evaluate(([x,y])=>{localStorage.setItem('garoutom.local',x);localStorage.setItem('garoutom.meneur',y)},[JSON.stringify(r),v]); await s.close(); await p.goto(U); await p.waitForSelector('[data-ecran=pause]'); await p.waitForTimeout(1200); await p.evaluate(()=>{__sons.length=0}); await tap(bt('Reprendre')); await p.waitForSelector('[data-ecran=appel]');
 if(vivant){await poser(p.locator('.local-barre button').first(),700); const moi=r.table.partie.players.findIndex(j=>j.role==role); await tap(p.locator('.local-jeton').nth(moi==0?1:0)); await tap(p.locator('.local-barre button').last()); await tap(p.locator('.local-barre button').last());}
 await p.waitForFunction(x=>{const e=JSON.parse(localStorage.getItem('garoutom.local')).table.etape;return e.k=='appel'&&e.role!=x},role,{timeout:60000}); const l=await p.evaluate(()=>__sons); const t0=l[0].t; return l.map(s=>({...s,t:s.t-t0})).filter(s=>s.t<l.at(-1).t-t0+1)};
for(const v of ['1-vieux-conteur','2-conteuse','aucune']){const viv=(await nuit(true,v)).slice(0,5),mort=(await nuit(false,v)).slice(0,5); const f=l=>l.map(s=>`${s.q}${s.d?' '+s.d+'s':''} à ${(s.t/1000).toFixed(1)}`).join(', '); console.log(v,'\n  vivant :',f(viv),'\n  mort   :',f(mort));
 const n=v=='aucune'?3:5; juge(viv.length>=n&&mort.length>=n&&viv.slice(0,n).every((s,i)=>s.q==mort[i].q&&s.d==mort[i].d&&Math.abs(s.t-mort[i].t)<900),v+' : même suite pour un vivant et un mort');
 if(v!='aucune')juge(viv.slice(0,4).every((s,i)=>s.t+s.d*1000<=viv[i+1].t+50),v+' : aucune phrase coupée');}
const e=[...new Set(p.err)]; if(e.length)console.log('KO console',e.slice(0,4).join(' / ')); await b.close(); process.exit(ko||e.length?1:0);
