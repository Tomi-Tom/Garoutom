import { ouvrir, tel, robots, U, mesure, dit } from './lib.mjs'; const D=process.argv[2]||'tmp', N=+(process.argv[3]||3), sk=process.argv[4];
const b=await ouvrir(); const ctx=await b.newContext({viewport:{width:1440,height:900}}); const p=await ctx.newPage(); p.err=[]; p.on('pageerror',e=>p.err.push(e.message)); p.on('console',m=>m.type()=='error'&&p.err.push(m.text()));
await p.goto(U); await p.locator('#pseudo').fill('Tom'); await p.getByRole('button',{name:'Ouvrir une table'}).click(); await p.waitForURL(/table=/); const code=new URL(p.url()).searchParams.get('table');
await p.waitForTimeout(900); await p.screenshot({path:`${D}/salon-pc-seul.png`});
const r=N?robots(code,N):null; await p.waitForTimeout(N?6000:500); 
for(const [w,h] of [[1440,900],[1366,768],[1280,720],[1024,768]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(400);await p.screenshot({path:`${D}/salon-pc-${N}-${w}.png`});console.log(w,dit(await mesure(p)));}
await p.setViewportSize({width:1440,height:900});
for(const v of ['univers','donne','règles']){const l=p.getByRole('button',{name:new RegExp('^(L’univers|La donne|Les règles)')}).filter({hasText:new RegExp(v,'i')}).first(); if(await l.count()){await l.click();await p.waitForTimeout(300);await p.screenshot({path:`${D}/salon-pc-${v}.png`});console.log(v,dit(await mesure(p)));if(v=='donne'){await p.getByText('Composition automatique').click();await p.waitForTimeout(500);await p.screenshot({path:`${D}/salon-pc-donne-main.png`,fullPage:true});}}}
const g=await (await b.newContext({viewport:{width:1440,height:900}})).newPage(); await g.goto(U+'?table='+code); await g.locator('#pseudo').fill('Léa'); await g.getByRole('button',{name:'Rejoindre'}).click(); await g.waitForTimeout(1200); await g.screenshot({path:`${D}/salon-pc-${N}-invite.png`}); console.log('invité',dit(await mesure(g)));
console.log('err',p.err.join()); r?.stop(); await b.close(); process.exit(0);
