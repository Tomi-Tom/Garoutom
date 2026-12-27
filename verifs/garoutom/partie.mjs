// node partie.mjs <dossier> <robots> [tailles] : une vraie partie au doigt, captures à chaque écran nouveau
import { ouvrir, tel, vues, robots, mesure, dit, touche } from './lib.mjs';
const [D='avant',N='7',TA='abcde',MAXS='420']=process.argv.slice(2); const b=await ouvrir(); const p=await tel(b); const t0=Date.now();
const log=(...a)=>console.log(((Date.now()-t0)/1000).toFixed(0)+'s',...a);
await p.waitForSelector('#pseudo'); await p.locator('#pseudo').fill('Tom'); await p.getByRole('button',{name:'Ouvrir une table'}).tap();
await p.waitForURL(/table=/); const code=new URL(p.url()).searchParams.get('table'); log('table',code); await p.waitForTimeout(500); await vues(p,D,'salon0','b');
const r=robots(code,+N,'--vitesse','normal','--bavards'); await p.waitForTimeout(7000); await vues(p,D,'salon1',TA);
const sui=async()=>{const s=p.getByRole('button',{name:/^Suivant/}); if(await s.count()){await s.first().tap();await p.waitForTimeout(500);return true}return false};
if(await sui())await vues(p,D,'salon2',TA); if(await sui())await vues(p,D,'salon3',TA);
await p.getByRole('button',{name:/Lancer la partie/}).first().tap(); await p.waitForTimeout(1500);
const vus=new Set(); let fin=false; const etat=()=>p.evaluate(()=>{const g=document.querySelector('[data-testid=partie]');return {phase:g?.dataset.phase,barre:[...document.querySelectorAll('.barre-pouce button')].map(e=>e.innerText.replace(/\n/g,' ')+(e.disabled?' (off)':'')),consigne:document.querySelector('[data-zone=consigne]')?.innerText.slice(0,80)}});
let fait=0; while(!fin&&Date.now()-t0<MAXS*1000){ const e=await etat(); if(!e.phase){await p.waitForTimeout(500);continue}
 const cle=e.phase+'-'+e.barre.map(x=>x.replace(/\d+/g,'').slice(0,18)).join('_'); if(!vus.has(cle)&&vus.size<14){vus.add(cle);const n='p'+String(vus.size).padStart(2,'0')+'-'+e.phase; log(n,JSON.stringify(e)); await vues(p,D,n,TA);}
 if(e.phase=='fin'){fin=true;break}
 if(e.phase=='revelation'){ const h=p.locator('.barre-pouce .appui-long').first(); if(await h.count()){const bx=await h.boundingBox(); if(bx){await touche(p,'touchStart',bx.x+30,bx.y+24);for(let i=1;i<=5;i++){await touche(p,'touchMove',bx.x+30,bx.y+24-i*13);await p.waitForTimeout(30);if(i==3&&!vus.has('rev'))await p.screenshot({path:`${D}/levee-a.png`});}await p.waitForTimeout(1200);if(!vus.has('rev')){vus.add('rev');await p.screenshot({path:`${D}/revelee-a.png`});}await p.waitForTimeout(400);await touche(p,'touchEnd');await p.waitForTimeout(400);}}
  const s=p.getByRole('button',{name:/Je sais qui je suis/}); if(await s.count()&&await s.isEnabled())await s.tap().catch(()=>{}); await p.waitForTimeout(700);continue;}
 // un jeton puis l'action, deux touchers
 const j=p.locator('[data-testid=place] button:not([disabled]):not([aria-disabled=true])'); const nb=await j.count();
 if(nb&&fait<200){ await j.nth(Math.floor(Math.random()*nb)).tap({timeout:1500}).catch(()=>{}); await p.waitForTimeout(300); if(!vus.has('choix'+e.phase)){vus.add('choix'+e.phase);await vues(p,D,'choix-'+e.phase,TA);} 
  const a=p.locator('.barre-pouce .bouton-primaire:not([disabled]),.barre-pouce .bouton-danger:not([disabled])').first(); if(await a.count()){await a.tap({timeout:1500}).catch(()=>{});await p.waitForTimeout(350); if(!vus.has('arme'+e.phase)){vus.add('arme'+e.phase);await p.screenshot({path:`${D}/arme-${e.phase}-a.png`});} await a.tap({timeout:1500}).catch(()=>{}); fait++;} }
 if(e.phase=='jour'&&!vus.has('fil')){vus.add('fil'); const f=p.locator('.pli').first(); await f.tap().catch(()=>{}); await p.waitForTimeout(400); await vues(p,D,'fil-tiers',TA); const pl=p.getByRole('button',{name:'Fil en plein écran'}); if(await pl.count()){await pl.tap();await p.waitForTimeout(300);await vues(p,D,'fil-plein',TA);
   await p.setViewportSize({width:390,height:360}); await p.waitForTimeout(300); await p.screenshot({path:`${D}/fil-clavier.png`}); await p.setViewportSize({width:390,height:844}); /* Le vote peut finir pendant ce temps : le dépouillement referme alors le fil lui-même. */ const rf=p.getByRole('button',{name:'Refermer le fil'}); await rf.tap({timeout:5000}).catch(()=>{}); await p.waitForTimeout(400); if(await rf.count()&&!(await p.locator('[data-testid=depouillement]').count()))console.log('KO EXC le fil ne se referme pas');}}
 await p.waitForTimeout(700); }
log('fini',fin,'erreurs',p.err.join('|').slice(0,400)); if(fin){await p.waitForTimeout(1500);await vues(p,D,'fin2',TA);await p.evaluate(()=>{const s=[...document.querySelectorAll('*')].find(e=>e.scrollHeight>e.clientHeight+50&&/auto|scroll/.test(getComputedStyle(e).overflowY));s&&(s.scrollTop=99999)});await p.waitForTimeout(300);await vues(p,D,'fin3',TA);} 
r.stop(); await b.close(); process.exit(0);
