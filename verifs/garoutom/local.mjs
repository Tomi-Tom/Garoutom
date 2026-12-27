// node local.mjs <a|b|c|d|e|pc|tab> <joueurs> [graine] : une partie entière au doigt, une capture par écran nouveau.
import { ouvrir, tel, touche, mesure, dit, T, U } from './lib.mjs';
const [,, k='a', nb='8', gr='1', opts=''] = process.argv; const N=+nb; let g=+gr*7919; const h=()=>{g=(g*1103515245+12345)&0x7fffffff;return g/0x7fffffff};
const NOMS=['Léa','Tom','Maxime','Inès','Jean-Baptiste','Zoé','Karim','Anne-Charlotte','Paul','Lou','Hugo','Manon','Yanis','Camille','Nora','Bastien','Élodie','Sacha'];
const ROLES=/Voyante|Sorcière|Chasseur|Cupidon|Salvateur|Loup-Garou|Villageois|Idiot/;
const b=await ouvrir(); let p;
if(k=='pc'||k=='tab'){const c=await b.newContext(k=='pc'?{viewport:{width:1440,height:900}}:{viewport:{width:820,height:1180},hasTouch:true,deviceScaleFactor:1});p=await c.newPage();p.err=[];p.on('pageerror',e=>p.err.push(e.message));p.on('console',m=>m.type()=='error'&&p.err.push(m.text()));p.cdp=await c.newCDPSession(p);await p.goto(U);} else p=await tel(b,T[k]);
const dos=`apres/local`; const vus=new Set(); const pb=[];
const cap=async n=>{ if(vus.has(n))return; vus.add(n); await p.waitForTimeout(200); await p.screenshot({path:`${dos}/${k}-${n}.png`}); const m=dit(await mesure(p)); console.log(`${k}-${n}`,m); };
const centre=async l=>{await l.scrollIntoViewIfNeeded(); const r=await l.boundingBox(); return [r.x+r.width/2,r.y+r.height/2]};
const tap=async l=>{const [x,y]=await centre(l); if(k=='pc')await p.mouse.click(x,y); else await p.touchscreen.tap(x,y); await p.waitForTimeout(120)};
const tenir=async(l,pendant)=>{const [x,y]=await centre(l); if(k=='pc'){await p.mouse.move(x,y);await p.mouse.down()}else await touche(p,'touchStart',x,y); await p.waitForTimeout(800); await pendant?.(); if(k=='pc')await p.mouse.up(); else await touche(p,'touchEnd'); await p.waitForTimeout(150)};
const bt=t=>p.getByRole('button',{name:t}).first(); const barre=()=>p.locator('.local-barre button').last();
const table=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('garoutom.local')).table);
const jeton=nom=>p.locator('.local-jeton').filter({has:p.locator('.local-nom',{hasText:new RegExp('^'+nom+'$')})});
await p.waitForSelector('[data-testid=accueil]'); await cap('00-accueil');
await tap(bt(/Un seul téléphone/)); await p.waitForSelector('[data-ecran=preparation]'); await cap('01-prenoms-vides');
await tap(bt(/Distribuer/)); await cap('02-il-manque');
for(let i=0;i<N;i++){ if(await p.locator('.local-noms input').count()<=i) await tap(bt('Ajouter un joueur')); await p.locator('.local-noms input').nth(i).fill(NOMS[i]); }
await p.evaluate(()=>document.activeElement?.blur()); await p.waitForTimeout(200); await cap('03-prenoms');
await tap(p.locator('.local-resume')); await p.waitForTimeout(300); await cap('04-reglages'); await p.locator('.local-meneur').scrollIntoViewIfNeeded(); await p.waitForTimeout(200); await cap('04-voix');
if(opts.includes('cupidon')){ await tap(p.locator('label',{hasText:'Rôles choisis par le jeu'})); for(const r of ['Cupidon','Salvateur','Chasseur','Idiot']){const l=p.locator('label',{has:p.locator(`span:text-matches("^(L[’']|Le |La )?${r}","i")`)}).first(); if(await l.count()&&!(await l.locator('input').isChecked()))await tap(l);} await cap('05-roles-main'); }
await tap(bt('Refermer')); await p.waitForTimeout(300);
await tap(bt(/Distribuer \d+/)); await p.waitForSelector('[data-ecran=carte]');
let ecran='',tours=0; const t0=Date.now(); let recharge=false, retour=false; const chrono=[];
while(Date.now()-t0<14*60e3){ tours++;
 const e=await p.locator('[data-ecran]').first().getAttribute('data-ecran').catch(()=>null); if(!e){await p.waitForTimeout(100);continue}
 if(e!=ecran){chrono.push(e);ecran=e}
 const t=await table(); const J=t.partie.players; const viv=J.filter(j=>j.alive); const nom=s=>t.noms[s];
 const txt=await p.locator('.local').innerText();
 if(['carte','lien'].includes(e)&&ROLES.test(txt.replace(/Cupidon a joué/,''))) pb.push(`${e} fermé montre : ${txt.match(ROLES)[0]}`);
 if(e=='carte'){ await cap('10-carte-fermee'); const s=t.etape.siege; await tenir(p.locator(s%2?'.local-barre button':'.local-carte-geste button').first(),async()=>{const x=await p.locator('.local').innerText(); if(!/ouvrez les yeux|gardez les yeux|yeux/.test(x))pb.push('carte levée sans texte'); await cap('11-carte-levee');});
  if(/ouvrez les yeux/.test(await p.locator('.local').innerText()))pb.push('carte non retombée'); await cap('12-carte-lue');
  if(s==1&&!recharge){recharge=true; await p.reload(); await p.waitForSelector('[data-ecran]'); const x=await p.locator('body').innerText(); console.log('après rechargement :',await p.locator('[data-ecran]').first().getAttribute('data-ecran'),ROLES.test(x)?'ROLE VISIBLE':'rien de visible'); await cap('13-pause'); await tap(bt('Reprendre')); continue;}
  if(s==2&&!retour&&k!='pc'&&k!='tab'){retour=true; await p.evaluate(()=>history.back()); await p.waitForTimeout(500); const x=await p.locator('body').innerText(); console.log('après retour :',/La partie/.test(x)?'menu ouvert':'PAS DE MENU',ROLES.test(x)?'ROLE VISIBLE':'rien de visible'); await cap('14-menu'); await p.evaluate(()=>history.back()); await p.waitForTimeout(500); console.log('second retour :',await p.locator('[data-testid=feuille-basse]').count()?'menu ENCORE là':'menu fermé'); }
  await p.waitForTimeout(400); if(await bt(/Passer à|Tout le monde a sa/).count()) await tap(bt(/Passer à|Tout le monde a sa/)); }
 else if(e=='lien'){ await cap('20-lien-ferme'); const lie=t.partie.night.lovers?.includes(t.etape.siege); await tenir(p.locator('.local-barre button').first(),()=>cap(lie?'21-lien-amoureux':'22-lien-non')); await p.waitForTimeout(400); await tap(bt(/Passer à|Tout le monde a lu/)); }
 else if(e=='endormir'){ if(await bt('Tout le monde est prêt').count()){await cap('30-endormir'); await tap(bt('Tout le monde est prêt')); await cap('31-fermez-les-yeux');} await p.waitForTimeout(300); }
 else if(e=='appel'){ const r=t.etape.role; await cap('32-appel-'+r); if(t.etape.fantomeMs===null&&h()>.1){ await tenir(p.locator('.local-barre button').first()); } else { await cap('33-appel-sans-reponse'); await p.waitForTimeout(500);} }
 else if(e=='jouer-cupidon'){ const c=viv.map(j=>j.seat).sort(()=>h()-.5).slice(0,2); for(const s of c)await tap(jeton(nom(s))); await cap('40-cupidon'); await tap(barre()); }
 else if(/jouer-(salvateur|voyante|loup)/.test(e)){ const r=e.slice(6); if(r=='loup'){const l=viv.find(j=>j.role=='loup'); await tap(jeton(nom(l.seat))); await cap('41-loup-refus');}
   const ok=viv.filter(j=>r=='loup'?j.role!='loup':r=='voyante'?j.role!='voyante':t.partie.lastProtected!==j.seat); const c=ok[Math.floor(h()*ok.length)]; await tap(jeton(nom(c.seat))); await cap('42-'+r); await tap(barre()); }
 else if(e=='jouer-sorciere'){ await cap('43-sorciere'); const s=bt(/^Sauver /); if(await s.count()&&h()>.6)await tap(s); else if(t.partie.potions.mort&&h()>.5)await tap(p.locator('.local-jeton').nth(Math.floor(h()*viv.length))); await cap('44-sorciere-choix'); await tap(barre()); }
 else if(e=='vision'){ await cap('45-vision'); await tap(barre()); }
 else if(e=='rendormir'){ await cap('46-rendormir'); await p.waitForTimeout(250); }
 else if(e=='aube'){ await cap('50-aube'); await tap(barre()); }
 else if(e=='annonce'){ await cap(t.etape.evenements.some(x=>x.type=='morts')?(t.etape.evenements.some(x=>x.type=='vote'||x.type=='depouillement')?'52-verdict':'51-morts'):'53-annonce-'+t.etape.evenements[0].type); await tap(barre()); }
 else if(e=='election'||e=='tir'||e=='succession'){ const s=viv[Math.floor(h()*viv.length)]; await tap(jeton(nom(s.seat))); await cap('54-'+e); await tap(barre()); }
 else if(e=='debat'){ await cap('60-debat'); if(!vus.has('relire')){vus.add('relire'); await tap(bt('Menu')); await p.waitForTimeout(300); await cap('61-menu-jour'); await tap(bt('Revoir sa carte')); await p.waitForTimeout(400); await cap('62-qui-revoit'); await tap(jeton(nom(viv[0].seat))); await tenir(p.locator('.local-carte-geste button'),()=>cap('63-carte-revue')); await p.waitForTimeout(400); await tap(bt('Rendre le téléphone')); await p.waitForTimeout(300);} await tap(bt('Passer au vote')); }
 else if(e=='vote-main-levee'){ if(await bt('Compter jusqu’à trois').count()){await cap('64-vote'); await tap(bt('Compter jusqu’à trois')); await cap('65-compte-a-rebours');} else if(await p.locator('.local-barre button:not(:disabled)').count()){await cap('66-pointez'); await tap(bt('Relever les voix'));} else await p.waitForTimeout(200); }
 else if(e=='vote-voix'){ /* Grande table : on vise les loups, sinon la partie dépasse les dix minutes accordées. */ const but=t.partie.day%2&&N<12?viv[viv.length-1].seat:(viv.find(j=>j.role=='loup')??viv[0]).seat; const q=await p.locator('.local-titre').innerText(); const v=t.etape.voix.length; if(v==3)await cap('67-releve'); let c=nom(but); if(q.startsWith(c+' '))c=nom(viv.find(j=>j.seat!=but).seat); if(h()<.1)await tap(bt('Personne')); else await tap(jeton(c)); }
 else if(e=='vote-compte'){ await cap('68-toutes-les-voix'); await tap(barre()); }
 else if(e=='pause'){ await tap(bt('Reprendre')); }
 else if(e=='fin'){ await p.waitForTimeout(700); await cap('90-fin'); await p.locator('.local-fin').evaluate(x=>x.scrollTo(0,x.clientHeight*.9)); await p.waitForTimeout(300); await cap('91-fin-suite'); const j=t.partie.day; console.log(`FIN en ${j} jour(s), ${Math.round((Date.now()-t0)/1000)} s`); await tap(bt('Rejouer')); await p.waitForTimeout(400); console.log('rejouer →',await p.locator('[data-ecran]').first().getAttribute('data-ecran')); break; }
 else { console.log('écran inconnu',e); await p.waitForTimeout(500); }
}
console.log('écrans vus',[...vus].length,'| problèmes',pb.length?[...new Set(pb)].join(' / '):'aucun','| console',p.err.length?[...new Set(p.err)].slice(0,4).join(' / '):'propre'); if(pb.length)console.log('KO EXC',[...new Set(pb)].join(' / ')); if(p.err.length)console.log('KO console',[...new Set(p.err)].slice(0,4).join(' / ')); if(!vus.has('90-fin'))console.log('KO EXC la partie ne va pas au bout'); await b.close();
