import {createRequire} from 'node:module';
import path from 'node:path';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH || '/Users/mingliu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(import.meta.dirname,'..');
const profile=await fs.mkdtemp('/private/tmp/pianke-pet-test-');
const context=await chromium.launchPersistentContext(profile,{
  headless:true,
  executablePath:process.env.CHROMIUM_PATH || '/Users/mingliu/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
  args:[`--disable-extensions-except=${root}/extension`,`--load-extension=${root}/extension`],
  viewport:{width:408,height:640},timezoneId:'Asia/Shanghai'
});
const errors=[];context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try {
  const worker=context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const id=new URL(worker.url()).hostname;
  const base=`chrome-extension://${id}/`;
  const home=await context.newPage();await home.goto(base+'popup.html');await home.waitForSelector('.reminder-row');
  const initial=await worker.evaluate(async()=> (await chrome.storage.local.get('state')).state.water.ml);
  const waterLevelBefore=await home.locator('#homepage-water-fill').getAttribute('style');
  for(const name of ['xiao-zhan','wang-yibo']) {
    const p=await context.newPage();await p.goto(base+`reminder.html?preview=water&companion=${name}`);
    await p.waitForSelector(`#pet-stage[data-companion="${name}"]`);
    assert.ok((await p.locator('.pet-portrait').getAttribute('href')).includes(name));
    const asset=await p.evaluate(async()=>{const response=await fetch(document.querySelector('.pet-portrait').getAttribute('href'));const image=await createImageBitmap(await response.blob());return {width:image.width,height:image.height};});
    assert.ok(asset.width>=512 && asset.height>=512);
    await p.waitForFunction(()=>document.querySelector('#pet-audio').duration>1);
    await p.getByRole('button',{name:'播放旁白：主人，请喝水'}).click();
    await p.waitForFunction(()=>!document.querySelector('#pet-audio').paused);
    // Freeze all storyboard animations at the actual pouring phase for visual QA.
    await p.evaluate(()=>document.querySelectorAll('.pet-stage *').forEach(el=>el.getAnimations().forEach(a=>{a.pause();a.currentTime=2450;})));
    const streamOpacity=await p.locator('.pet-stream').evaluate(n=>Number(getComputedStyle(n).opacity));
    assert.ok(streamOpacity>.4,'Pouring phase must show flowing water');
    await p.screenshot({path:path.join(root,`artifacts/pet-${name}-pour.png`),fullPage:true});
    await p.evaluate(()=>document.querySelectorAll('.pet-stage *').forEach(el=>el.getAnimations().forEach(a=>{a.pause();a.currentTime=7600;})));
    assert.ok(await p.locator('.pet-serve-arm').evaluate(n=>Number(getComputedStyle(n).opacity)>.9));
    assert.equal(await p.locator('.pet-stream').evaluate(n=>Number(getComputedStyle(n).opacity)),0);
    await p.screenshot({path:path.join(root,`artifacts/pet-${name}.png`),fullPage:true});
    const geometry=await p.evaluate(()=>({height:document.documentElement.scrollHeight,button:document.querySelector('#complete').getBoundingClientRect().bottom}));
    console.log('Theme geometry:',name,geometry);
    assert.ok(geometry.button<=640,'Confirmation must remain visible');
    await p.getByRole('button',{name:'换位伙伴'}).click();
    await p.waitForFunction(old=>document.querySelector('#pet-stage').dataset.companion!==old,name);
    // Neither the full animation nor swapping/replaying narration records water.
    assert.equal(await worker.evaluate(async()=> (await chrome.storage.local.get('state')).state.water.ml),initial);
    assert.equal(await home.locator('#homepage-water-fill').getAttribute('style'),waterLevelBefore);
    await Promise.all([p.waitForEvent('close'),p.locator('#complete').click()]);
    assert.equal(await worker.evaluate(async()=> (await chrome.storage.local.get('state')).state.water.ml),initial);
  }
  console.log('PASS: two heads load, pouring and handover frames, offline narration, preview has no hydration side effects');
  // Trigger an actual saved water rule through chrome.alarms, not a mock page.
  const due=context.waitForEvent('page',{predicate:p=>p.url().includes('/reminder.html'),timeout:45000});
  await worker.evaluate(async()=>{const {state}=await chrome.storage.local.get('state');state.reminders[0].nextAt=Date.now()+1200;await chrome.storage.local.set({state});await chrome.alarms.create('pianke:water',{when:state.reminders[0].nextAt});});
  const p=await due;await p.waitForSelector('#pet-stage:not([hidden])');
  let saved=await worker.evaluate(async()=> (await chrome.storage.local.get('state')).state);
  const occurrence=saved.pending.find(p=>p.type==='water');const companion=occurrence.companion;
  assert.ok(['xiao-zhan','wang-yibo'].includes(companion));
  await p.reload();await p.waitForSelector(`#pet-stage[data-companion="${companion}"]`);
  await sleep(8000);
  saved=await worker.evaluate(async()=> (await chrome.storage.local.get('state')).state);
  assert.equal(saved.water.ml,initial,'No automatic hydration after animation');
  // Simulate two extension views confirming the same occurrence concurrently.
  const twin=await context.newPage();await twin.goto(base+'reminder.html');await twin.waitForSelector('#pet-stage:not([hidden])');
  const closed=Promise.all([p.waitForEvent('close'),twin.waitForEvent('close')]);
  const confirmations=await Promise.allSettled([p.locator('#complete').click(),twin.locator('#complete').click()]);
  assert.ok(confirmations.some(r=>r.status==='fulfilled'));
  await closed;
  saved=await worker.evaluate(async()=> (await chrome.storage.local.get('state')).state);
  assert.equal(saved.water.ml,initial+250);assert.equal(saved.pending.length,0);
  assert.equal(saved.history.filter(h=>h.id===occurrence.id).length,1);
  await home.waitForFunction(()=>document.querySelector('#water-ml').textContent==='250');
  assert.notEqual(await home.locator('#homepage-water-fill').getAttribute('style'),waterLevelBefore);
  await home.screenshot({path:path.join(root,'artifacts/pet-home-confirmed.png'),animations:'disabled'});
  console.log('PASS: real alarm chooses a stable random companion; idle animation never adds water; two-view confirmation adds exactly 250ml and moves home cup');
  const reduced=await context.newPage();await reduced.emulateMedia({reducedMotion:'reduce'});await reduced.goto(base+'reminder.html?preview=water&companion=wang-yibo');await reduced.waitForSelector('#pet-stage:not([hidden])');
  assert.equal(await reduced.locator('.pet-stream').evaluate(n=>getComputedStyle(n).opacity),'0');
  assert.equal(await reduced.locator('.pet-serve-arm').evaluate(n=>getComputedStyle(n).opacity),'1');
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS: reduced motion serves a still cup; zero page runtime errors');
}finally {await context.close();await fs.rm(profile,{recursive:true,force:true});}
