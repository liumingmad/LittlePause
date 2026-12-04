import {createRequire} from 'node:module';
import path from 'node:path';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH || '/Users/mingliu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(import.meta.dirname,'..');
const output=path.join(root,'output/playwright/pet');
await fs.mkdir(output,{recursive:true});
const profile=await fs.mkdtemp('/private/tmp/pianke-pet-test-');
const context=await chromium.launchPersistentContext(profile,{
  headless:true,
  executablePath:process.env.CHROMIUM_PATH || '/Users/mingliu/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
  args:[`--disable-extensions-except=${root}/extension`,`--load-extension=${root}/extension`],
  viewport:{width:408,height:640},timezoneId:'Asia/Shanghai'
});
const errors=[];context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));

function poseAt(page,time) {
  return page.locator('#pet-stage').evaluate((stage,time)=>{
    for(const animation of stage.getAnimations({subtree:true})){
      animation.pause();
      animation.currentTime=time;
    }
    const element=selector=>stage.querySelector(selector);
    const point=(selector,svgPoint=new DOMPoint())=>{
      const {x,y}=svgPoint.matrixTransform(element(selector).getCTM());
      return {x,y};
    };
    const jet=element('.pet-jet');
    return {
      x:point('.pet-arrival').x,
      stance:point('.pet-shoe-near'),
      swing:point('.pet-shoe-far'),
      spout:point('.pet-pitcher'),
      stream:point('.pet-jet',jet.getPointAtLength(0)),
      streamEnd:point('.pet-jet',jet.getPointAtLength(jet.getTotalLength())),
      streamOpacity:Number(getComputedStyle(element('.pet-stream')).opacity),
      cup:point('.pet-receive-cup'),
      waterY:point('.pet-scene-water').y,
    };
  },time);
}

try {
  const worker=context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const id=new URL(worker.url()).hostname;
  const base=`chrome-extension://${id}/`;
  const home=await context.newPage();await home.goto(base+'popup.html');await home.waitForSelector('.reminder-row');
  const initial=await worker.evaluate(async()=> (await chrome.storage.local.get('state')).state.water.ml);
  const waterLevelBefore=await home.locator('#homepage-water-fill').getAttribute('style');
  let held;
  for(const name of ['xiao-zhan','wang-yibo']) {
    const p=await context.newPage();await p.goto(base+`reminder.html?preview=water&companion=${name}`);
    await p.waitForSelector(`#pet-stage[data-companion="${name}"]`);
    assert.ok((await p.locator('.pet-portrait').getAttribute('href')).includes(name));
    const asset=await p.evaluate(async()=>{const response=await fetch(document.querySelector('.pet-portrait').getAttribute('href'));const image=await createImageBitmap(await response.blob());return {width:image.width,height:image.height};});
    assert.ok(asset.width>=512 && asset.height>=512);
    await p.waitForFunction(()=>document.querySelector('#pet-audio').duration>1);
    await p.getByRole('button',{name:'播放旁白：主人，请喝水'}).click();
    await p.waitForFunction(()=>!document.querySelector('#pet-audio').paused);
    const firstStep=await poseAt(p,100),midStep=await poseAt(p,208),landing=await poseAt(p,416);
    assert.ok(firstStep.x<midStep.x && midStep.x<landing.x,'The body advances during the step');
    assert.ok(Math.abs(firstStep.stance.x-landing.stance.x)<1,'The planted shoe stays in place');
    assert.ok(midStep.swing.y<firstStep.swing.y && midStep.swing.y<landing.swing.y,'The other shoe lifts and lands');
    await poseAt(p,620);
    await p.locator('#pet-stage').screenshot({path:path.join(output,`${name}-walk.png`)});
    const pour=await poseAt(p,2450);
    const filled=await poseAt(p,3150);
    assert.ok(pour.streamOpacity>.8,'The stream is visible while pouring');
    assert.ok(Math.hypot(pour.spout.x-pour.stream.x,pour.spout.y-pour.stream.y)<1,'Water leaves the pitcher spout');
    assert.deepEqual(filled.cup,pour.cup,'The glass stays on the table during the pour');
    assert.ok(filled.waterY<pour.waterY-6,'The water level rises as the glass fills');
    assert.ok(Math.hypot(filled.streamEnd.x-filled.cup.x,filled.streamEnd.y-filled.waterY)<3,'The stream meets the surface of the water');
    await poseAt(p,2750);
    await p.locator('#pet-stage').screenshot({path:path.join(output,`${name}-pour.png`)});
    held=await poseAt(p,5200);
    assert.equal(held.streamOpacity,0);
    assert.ok(held.cup.x<filled.cup.x && held.cup.y<filled.cup.y,'The filled glass is lifted off the table');
    await p.locator('#pet-stage').screenshot({path:path.join(output,`${name}-serve.png`)});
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
  await p.waitForFunction(()=>getComputedStyle(document.querySelector('.pet-speech')).opacity==='1');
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
  await home.screenshot({path:path.join(output,'home-confirmed.png'),animations:'disabled'});
  console.log('PASS: real alarm chooses a stable random companion; idle animation never adds water; two-view confirmation adds exactly 250ml and moves home cup');
  const reduced=await context.newPage();await reduced.emulateMedia({reducedMotion:'reduce'});await reduced.goto(base+'reminder.html?preview=water&companion=wang-yibo');await reduced.waitForSelector('#pet-stage:not([hidden])');
  const still=await poseAt(reduced,0);
  assert.equal(still.streamOpacity,0);
  assert.deepEqual(still.cup,held.cup,'The static scene shows the same glass in hand');
  assert.equal(still.waterY,held.waterY,'The glass is already filled in the static scene');
  assert.equal(await reduced.locator('#pet-stage').evaluate(n=>n.getAnimations({subtree:true}).length),0);
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS: reduced motion serves a still cup; zero page runtime errors');
}finally {await context.close();await fs.rm(profile,{recursive:true,force:true});}
