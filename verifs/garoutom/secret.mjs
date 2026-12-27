// Hors ligne une fois chargé, rotation et page derrière pendant un secret, règles et réglages depuis le menu.
import { ouvrir, tel, touche, mesure, dit, T } from './lib.mjs';
const b=await ouvrir(); const p=await tel(b,T.a); const ROLES=/Voyante|Sorcière|Chasseur|Loup-garou|Villageois/i; const NOMS=['Léa','Tom','Maxime','Inès','Zoé','Karim'];
const bt=t=>p.getByRole('button',{name:t}).first(); const tap=async l=>{const r=await l.boundingBox();await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);await p.waitForTimeout(250)};
const poser=async l=>{const r=await l.boundingBox();await touche(p,'touchStart',r.x+r.width/2,r.y+r.height/2);await p.waitForTimeout(800)};
const lire=async q=>{const x=await p.locator('.local').innerText(); console.log(q,'→',await p.locator('[data-ecran]').first().getAttribute('data-ecran'),ROLES.test(x)?'ROLE ÉCRIT : '+x.match(ROLES)[0]:'aucun rôle écrit',await p.locator('[data-secret],[data-levee]').count()?'SECRET OUVERT':'fermé')};
await p.waitForTimeout(3000); await p.context().setOffline(true); console.log('réseau coupé');
await tap(bt(/Un seul téléphone/)); for(let i=0;i<6;i++)await p.locator('.local-noms input').nth(i).fill(NOMS[i]); await p.evaluate(()=>document.activeElement.blur()); await tap(bt(/Distribuer 6/));
await poser(p.locator('.local-carte-geste button')); await lire('carte tenue'); await p.setViewportSize({width:844,height:390}); await p.evaluate(()=>dispatchEvent(new Event('orientationchange'))); await p.waitForTimeout(200); await lire('téléphone tourné, doigt encore posé'); await touche(p,'touchEnd'); await p.setViewportSize({width:390,height:844}); await p.waitForTimeout(200);
// deux doigts et glissé hors de la carte
await poser(p.locator('.local-carte-geste button')); await touche(p,'touchMove',200,60); await p.waitForTimeout(150); await touche(p,'touchEnd'); await p.waitForTimeout(150); await lire('doigt glissé puis levé');
await touche(p,'touchStart',200,500); await touche(p,'touchEnd'); await p.waitForTimeout(150); await lire('simple toucher');
// « Passer à » ne compte pas dans les 350 ms où il paraît : c'est voulu.
await p.waitForTimeout(450);
for(let i=0;i<6;i++){ if(!(await bt(/Passer à|Tout le monde a sa/).count())){await poser(p.locator('.local-carte-geste button'));await touche(p,'touchEnd');await p.waitForTimeout(450);} await tap(bt(/Passer à|Tout le monde a sa/)); }
await tap(bt('Tout le monde est prêt')); await p.waitForSelector('[data-ecran=appel]',{timeout:12000}); await p.waitForTimeout(300);
await poser(p.locator('.local-barre button').first()); await touche(p,'touchEnd'); console.log('ouvert :',await p.locator('[data-ecran]').first().getAttribute('data-ecran'));
await tap(p.locator('.local-jeton').nth(3)); await p.evaluate(()=>history.back()); await p.waitForTimeout(500); await lire('retour arrière pendant le choix');
await tap(bt('Règles')); await p.waitForTimeout(500); await p.screenshot({path:'apres/local/a-70-regles.png'}); console.log('règles',dit(await mesure(p)).slice(0,300)); await p.evaluate(()=>history.back()); await p.waitForTimeout(500);
await tap(bt('Réglages')); await p.waitForTimeout(500); await p.screenshot({path:'apres/local/a-71-reglages.png'}); console.log('réglages',dit(await mesure(p)).slice(0,300)); await p.evaluate(()=>history.back()); await p.waitForTimeout(500);
await tap(bt('Refermer')); await p.waitForTimeout(400); await lire('menu refermé');
await tap(bt('Menu')); await tap(bt(/Quitter/)); await p.waitForTimeout(400); console.log('accueil :',await p.locator('[data-testid=accueil]').count(), await p.locator('.accueil-local').innerText()); await p.screenshot({path:'apres/local/a-72-accueil-reprendre.png'});
await tap(p.locator('.accueil-local')); await lire('reprise depuis l’accueil'); await p.context().setOffline(false); console.log('console',[...new Set(p.err)].filter(x=>!/ERR_INTERNET|WebSocket/.test(x)).join(' / ')||'propre'); await b.close();
