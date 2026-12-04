import {createRequire} from 'node:module';
import path from 'node:path';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'/Users/mingliu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(import.meta.dirname,'..');
const temporary=await fs.mkdtemp('/private/tmp/pianke-settings-');
const options={headless:true,executablePath:process.env.CHROMIUM_PATH||'/Users/mingliu/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',args:[`--disable-extensions-except=${root}/extension`,`--load-extension=${root}/extension`],viewport:{width:1100,height:900},timezoneId:'Asia/Shanghai'};
let context=await chromium.launchPersistentContext(temporary,options);
const errors=[];
function observe(){context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));}
observe();
const photo=await fs.readFile(path.join(root,'extension/assets/pets/wang-yibo-photo.jpg'));
let requests=0;
const samplePage=(id,name)=>({pageid:id,index:id,title:`File:${name}.jpg`,imageinfo:[{mime:'image/jpeg',thumburl:`https://upload.wikimedia.org/wikipedia/commons/${id}.jpg`,descriptionurl:`https://commons.wikimedia.org/wiki/File:${name}.jpg`,extmetadata:{Artist:{value:'<b>Fixture Author</b>'},LicenseShortName:{value:'CC BY 4.0'}}}]});
async function setupRoutes(){
  await context.route('https://image.so.com/j?*',route=>route.fulfill({status:503,body:'Unavailable'}));
  await context.route('https://commons.wikimedia.org/w/api.php?*',async route=>{
    requests++;
    const query=new URL(route.request().url()).searchParams.get('gsrsearch');
    if(query.includes('失败')){await route.fulfill({status:503,headers:{'access-control-allow-origin':'*'},body:'Unavailable'});return;}
    const data=query.includes('空白')?{query:{pages:[]}}:{query:{pages:[samplePage(1,'Portrait-One'),samplePage(2,'Portrait-Two')]},continue:{gsroffset:12}};
    await route.fulfill({json:data,headers:{'access-control-allow-origin':'*'}});
  });
  await context.route('https://upload.wikimedia.org/**',route=>route.fulfill({body:photo,contentType:'image/jpeg',headers:{'access-control-allow-origin':'*'}}));
}
async function waitSaved(page){await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='设置已保存');}
async function readState(worker){return worker.evaluate(async()=> (await chrome.storage.local.get('state')).state);}
try {
  await setupRoutes();
  let worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const id=new URL(worker.url()).hostname,base=`chrome-extension://${id}/`;
  const home=await context.newPage();await home.setViewportSize({width:400,height:600});await home.goto(base+'popup.html');await home.waitForSelector('.reminder-row');
  const next=context.waitForEvent('page');await home.getByRole('button',{name:'皮肤与伙伴设置'}).click();
  const page=await next;await page.waitForSelector('#settings-pet-stage .pet-portrait');
  const baseline=await readState(worker);assert.equal(requests,0,'Opening settings must not send a search');
  await page.screenshot({path:path.join(root,'artifacts/companion-settings.png'),fullPage:true,animations:'disabled'});
  for(const [voice,name]of [['tingting','温柔女声'],['eddy','清朗男声'],['flo','轻快女声'],['sinji','粤语女声']]) {
    await page.getByRole('button',{name:`试听${name}`,exact:true}).click();
    await page.waitForFunction(()=>{const a=document.querySelector('#voice-preview-audio');return a.duration>1&&!a.paused&&a.currentTime>0;});
    assert.equal(await page.locator(`#voice-${voice}`).count(),1);
    await page.getByRole('button',{name:`停止${name}`,exact:true}).click();
  }
  console.log('PASS: popup settings entry; no network before searching; all four real bundled voices play.');
  await page.getByRole('button',{name:'固定伙伴',exact:true}).click();await page.getByRole('button',{name:'王一博',exact:true}).click();
  await page.getByRole('radio',{name:'清朗男声',exact:true}).check();
  await page.locator('#voice-volume').fill('35');await page.locator('#voice-autoplay').uncheck();
  await page.getByRole('button',{name:'保存设置',exact:true}).click();await waitSaved(page);
  const preview=await context.newPage();await preview.setViewportSize({width:408,height:640});await preview.goto(base+'reminder.html?preview=water');await preview.waitForSelector('#pet-stage[data-companion="wang-yibo"]');
  await preview.waitForFunction(()=>document.querySelector('#pet-audio').duration>1);
  assert.equal(await preview.locator('#pet-audio').evaluate(a=>a.paused),true);assert.equal(await preview.locator('#pet-audio').evaluate(a=>a.volume),.35);
  assert.ok((await preview.locator('#pet-audio').getAttribute('src')).endsWith('voice-eddy.wav'));
  await preview.getByRole('button',{name:'播放旁白：忙了一会儿，喝杯水吧'}).click();await preview.waitForFunction(()=>!document.querySelector('#pet-audio').paused);
  assert.deepEqual(await readState(worker),baseline);
  console.log('PASS: fixed companion, chosen voice, volume and autoplay preference apply to actual reminder UI; manual playback works and never records water.');
  await page.getByRole('button',{name:'搜索明星头像',exact:true}).click();
  for(const [name,message]of [['空白','没有找到'],['失败','暂时不可用']]) {
    await page.locator('#star-name').fill(name);await page.locator('#search-avatars').click();await page.waitForFunction(()=>!document.querySelector('#search-avatars').disabled);
    assert.ok((await page.locator('#search-status').textContent()).includes(message));
  }
  await page.locator('#star-name').fill('测试明星');await page.locator('#search-avatars').click();await page.waitForSelector('.photo-choice');assert.equal(await page.locator('.photo-choice').count(),2);
  await page.locator('.photo-choice').nth(1).click();await page.waitForSelector('#crop-panel:not([hidden])');
  await page.locator('#crop-zoom').fill('2');await page.locator('#crop-x').fill('65');await page.locator('#crop-y').fill('20');
  await page.waitForSelector('#crop-canvas[data-cutout=ready]');
  const crop=await page.locator('#crop-canvas').evaluate(c=>c.toDataURL());assert.ok(crop.startsWith('data:image/png;base64,'));
  await page.getByRole('button',{name:'使用这张头像',exact:true}).click();
  await page.getByRole('button',{name:'保存设置',exact:true}).click();await waitSaved(page);
  await preview.waitForSelector('#pet-stage[data-companion="custom"]');
  assert.equal(await preview.locator('.pet-portrait').getAttribute('href'),crop);assert.ok((await preview.locator('#reminder-message').textContent()).includes('测试明星'));
  assert.equal(await preview.locator('#avatar-source').getAttribute('href'),'https://commons.wikimedia.org/wiki/File:Portrait-Two.jpg');
  assert.deepEqual(await readState(worker),baseline);
  await page.screenshot({path:path.join(root,'output/playwright/custom-avatar-settings.png'),fullPage:true,animations:'disabled'});
  await preview.emulateMedia({reducedMotion:'reduce'});await preview.screenshot({path:path.join(root,'output/playwright/custom-avatar-reminder.png'),fullPage:true});
  assert.equal(await preview.locator('.pet-serve-arm').evaluate(n=>getComputedStyle(n).opacity),'1');
  await page.setViewportSize({width:375,height:812});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:path.join(root,'output/playwright/settings-mobile.png'),fullPage:true});
  await preview.close();
  await context.close();context=await chromium.launchPersistentContext(temporary,options);observe();
  worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  await context.setOffline(true);
  const offline=await context.newPage();await offline.setViewportSize({width:408,height:640});await offline.goto(base+'reminder.html?preview=water');await offline.waitForSelector('#pet-stage[data-companion="custom"]');
  assert.equal(await offline.locator('.pet-portrait').getAttribute('href'),crop);await offline.getByRole('button',{name:'播放旁白：忙了一会儿，喝杯水吧'}).click();await offline.waitForFunction(()=>document.querySelector('#pet-audio').duration>1&&!document.querySelector('#pet-audio').paused);
  assert.deepEqual(await readState(worker),baseline);
  // Complete a real occurrence twice to protect manual hydration accounting with custom avatars.
  await worker.evaluate(async()=>{const {state}=await chrome.storage.local.get('state');state.pending.push({id:'configured-water',reminderId:'water',type:'water',title:'喝水',message:'',companion:'xiao-zhan',scheduledAt:Date.now(),createdAt:Date.now()});await chrome.storage.local.set({state});});
  const actual=await context.newPage();await actual.goto(base+'reminder.html');await actual.waitForSelector('#pet-stage[data-companion="custom"]');
  await offline.evaluate(async()=>{await Promise.all(Array.from({length:4},()=>chrome.runtime.sendMessage({action:'complete',id:'configured-water'})));});
  const completed=await readState(worker);assert.equal(completed.water.ml,baseline.water.ml+250);assert.equal(completed.history.filter(h=>h.id==='configured-water').length,1);
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS: search errors and retry, crop and cached avatar, live preference updates, attribution, narrow settings layout, browser restart, offline avatar/audio, and idempotent real completion.');
}finally {await context.close();await fs.rm(temporary,{recursive:true,force:true});}
