import {createRequire} from 'node:module';
import path from 'node:path';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'/Users/mingliu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(import.meta.dirname,'..'),profile=await fs.mkdtemp('/private/tmp/pianke-narration-');
const options={headless:true,executablePath:process.env.CHROMIUM_PATH||'/Users/mingliu/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',args:[`--disable-extensions-except=${root}/extension`,`--load-extension=${root}/extension`],viewport:{width:1100,height:1000},timezoneId:'Asia/Shanghai'};
let context=await chromium.launchPersistentContext(profile,options);
const errors=[],external=[];
function observe(){context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));context.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url());});}
async function instrument(page){await page.evaluate(()=>{window.spoken=[];const original=speechSynthesis.speak.bind(speechSynthesis);speechSynthesis.speak=u=>{window.spoken.push({text:u.text,voice:u.voice?.name,local:u.voice?.localService,volume:u.volume,lang:u.lang});return original(u);};});}
async function waitSpeech(page,audioId){await page.waitForFunction(id=>document.querySelector(id).dataset.narrationState==='playing'&&speechSynthesis.speaking,audioId,{timeout:12000});}
observe();
try {
  let worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const base=`chrome-extension://${new URL(worker.url()).hostname}/`;
  await context.setOffline(true);
  const page=await context.newPage();await page.goto(base+'settings.html');await page.waitForSelector('#settings-pet-stage .pet-portrait');await instrument(page);
  const baseline=await worker.evaluate(async()=> (await chrome.storage.local.get('state')).state);
  assert.equal(await page.locator('#narration-text').inputValue(),'');
  const text='小明，喝口水，休息一下吧。';
  await page.locator('#narration-text').fill(text);await page.locator('#voice-volume').fill('35');await page.locator('#voice-autoplay').uncheck();
  assert.equal(await page.locator('#settings-pet-stage .pet-speech text').textContent(),text);
  for(const [name,match]of [['温柔女声',/婷婷|Tingting/i],['清朗男声',/Eddy/i],['轻快女声',/Flo/i],['粤语女声',/善怡|Sinji/i]]){
    await page.getByRole('button',{name:`试听${name}`,exact:true}).click();await waitSpeech(page,'#voice-preview-audio');
    const spoken=await page.evaluate(()=>window.spoken.at(-1));assert.equal(spoken.text,text);assert.equal(spoken.local,true);assert.ok(Math.abs(spoken.volume-.35)<.000001);assert.match(spoken.voice,match);
    assert.equal(await page.locator('#voice-preview-audio').evaluate(a=>a.paused),true,'Custom text must not play the preset recording');
    await page.getByRole('button',{name:`停止${name}`,exact:true}).click();
  }
  console.log('PASS: all four local system voices actually start speaking the custom text, with selected volume and no preset audio.');
  await page.getByRole('radio',{name:'清朗男声',exact:true}).check();await page.getByRole('button',{name:'保存设置',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='设置已保存');
  const preview=await context.newPage();await preview.setViewportSize({width:408,height:640});await preview.emulateMedia({reducedMotion:'reduce'});await preview.goto(base+'reminder.html?preview=water');await preview.waitForSelector('#pet-stage:not([hidden])');await instrument(preview);
  assert.equal(await preview.locator('.pet-speech text').textContent(),text);assert.equal(await preview.locator('#pet-audio').getAttribute('src'),null);assert.equal(await preview.locator('#pet-audio').evaluate(a=>a.dataset.narrationState),'idle');
  await preview.getByRole('button',{name:`播放旁白：${text}`,exact:true}).click();await waitSpeech(preview,'#pet-audio');assert.equal(await preview.evaluate(()=>window.spoken.at(-1).text),text);
  assert.match(await preview.evaluate(()=>window.spoken.at(-1).voice),/Eddy/i);
  const long='记得喝水也记得照顾自己'.repeat(4).slice(0,40);
  await page.locator('#narration-text').fill(long);await page.getByRole('button',{name:'保存设置',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='设置已保存');
  await preview.waitForFunction(line=>document.querySelector('.pet-speech text').textContent===line,long);
  assert.equal(await preview.evaluate(()=>speechSynthesis.speaking),false,'Saving new text with autoplay off must stop old speech');
  const bounds=await preview.locator('.pet-speech').evaluate(g=>{const rect=g.querySelector('rect').getBBox(),text=g.querySelector('text').getBBox();const plain=r=>({x:r.x,y:r.y,width:r.width,height:r.height});return{rect:plain(rect),text:plain(text)};});
  assert.ok(bounds.text.x>=bounds.rect.x&&bounds.text.x+bounds.text.width<=bounds.rect.x+bounds.rect.width+1);assert.ok(bounds.text.y>=bounds.rect.y&&bounds.text.y+bounds.text.height<=bounds.rect.y+bounds.rect.height+1);
  await preview.setViewportSize({width:320,height:568});assert.equal(await preview.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.ok(await preview.locator('#complete').evaluate(n=>n.getBoundingClientRect().bottom<=innerHeight));
  await preview.screenshot({path:path.join(root,'output/playwright/long-narration.png'),fullPage:true});
  await page.locator('#narration-text').fill(text);await page.getByRole('button',{name:'保存设置',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='设置已保存');
  await page.screenshot({path:path.join(root,'artifacts/narration-settings.png'),fullPage:true,animations:'disabled'});
  await preview.setViewportSize({width:408,height:640});await preview.waitForFunction(line=>document.querySelector('.pet-speech text').textContent===line,text);await preview.screenshot({path:path.join(root,'artifacts/custom-narration.png'),fullPage:true});
  assert.deepEqual(await worker.evaluate(async()=> (await chrome.storage.local.get('state')).state),baseline);
  await context.close();context=await chromium.launchPersistentContext(profile,options);observe();await context.setOffline(true);
  worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const restored=await context.newPage();await restored.goto(base+'settings.html');await restored.waitForSelector('#settings-pet-stage .pet-portrait');assert.equal(await restored.locator('#narration-text').inputValue(),text);
  await instrument(restored);await restored.locator('#preview-voice').click();await waitSpeech(restored,'#voice-preview-audio');assert.equal(await restored.evaluate(()=>window.spoken.at(-1).text),text);
  await restored.locator('#reset-narration').click();assert.equal(await restored.evaluate(()=>speechSynthesis.speaking),false);assert.equal(await restored.locator('#narration-text').inputValue(),'');
  await restored.locator('#save-settings').click();await restored.waitForFunction(()=>document.querySelector('#save-status').textContent==='设置已保存');
  const defaults=await context.newPage();await defaults.goto(base+'reminder.html?preview=water');await defaults.waitForSelector('#pet-stage:not([hidden])');
  assert.equal(await defaults.locator('.pet-speech text').textContent(),'忙了一会儿，喝杯水吧');await defaults.getByRole('button',{name:'播放旁白：忙了一会儿，喝杯水吧'}).click();await defaults.waitForFunction(()=>!document.querySelector('#pet-audio').paused&&document.querySelector('#pet-audio').duration>1);
  assert.equal(await defaults.locator('#pet-audio').evaluate(a=>a.dataset.narrationMode),'recording');
  assert.deepEqual(await worker.evaluate(async()=> (await chrome.storage.local.get('state')).state),baseline);assert.equal(errors.length,0,errors.join('\n'));assert.equal(external.length,0,external.join('\n'));
  console.log('PASS: persisted custom words match bubble and real reminder speech; 40-character layout, live text changes, offline restart, restore defaults, cancellation and hydration isolation. No external requests.');
}finally{await context.close();await fs.rm(profile,{recursive:true,force:true});}
