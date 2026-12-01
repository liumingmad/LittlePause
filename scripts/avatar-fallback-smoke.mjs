import {createRequire} from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const{chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'/Users/mingliu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(import.meta.dirname,'..'),profile=await fs.mkdtemp('/private/tmp/pianke-fallback-');
const live=process.env.LIVE_AVATAR_SEARCH==='1';
const context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:process.env.CHROMIUM_PATH||'/Users/mingliu/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',args:[`--disable-extensions-except=${root}/extension`,`--load-extension=${root}/extension`],viewport:{width:1100,height:1100},timezoneId:'Asia/Shanghai'});
let mode='blocked-api',wikiCalls=0,domesticCalls=0;
const errors=[];context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
const photo=await fs.readFile(path.join(root,'extension/assets/pets/wang-yibo-photo.jpg'));
function wikiData(){return{query:{pages:[{pageid:1,index:1,title:'File:Portrait.jpg',imageinfo:[{mime:'image/jpeg',thumburl:`https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/${mode}.jpg/500px-${mode}.jpg`,descriptionurl:'https://commons.wikimedia.org/wiki/File:Portrait.jpg'}]}]}};}
try {
  await context.route('https://commons.wikimedia.org/w/api.php?*',async route=>{
    wikiCalls++;
    if(live||mode==='blocked-api'||mode==='both-down'){await route.abort('internetdisconnected');return;}
    if(mode==='slow-api'){await new Promise(r=>setTimeout(r,4500));await route.abort().catch(()=>{});return;}
    await route.fulfill({json:mode==='empty'?{batchcomplete:true,query:{pages:[]}}:wikiData(),headers:{'access-control-allow-origin':'*'}});
  });
  if(!live){
    await context.route('https://thumb.wikimedia.org/**',async route=>{
      if(mode==='blocked-images'){await route.abort('internetdisconnected');return;}
      await route.fulfill({body:photo,contentType:'image/jpeg',headers:{'access-control-allow-origin':'*'}});
    });
    await context.route('https://image.so.com/j?*',async route=>{
      domesticCalls++;
      if(mode==='both-down'){await route.fulfill({status:503,body:'unavailable'});return;}
      const offset=Number(new URL(route.request().url()).searchParams.get('sn'));
      const list=[0,1].map(i=>({id:`${mode}-${offset+i}`,title:`国内头像 ${offset+i}`,thumb:`https://p2.ssl.qhimgs1.com/${mode}-${offset+i}.jpg`,link:`https://www.duitang.com/blog/?id=${100+offset+i}`,site:'www.duitang.com'}));
      await route.fulfill({json:{list,end:offset>0}});
    });
    await context.route('https://*.qhimgs1.com/**',route=>route.fulfill({body:photo,contentType:'image/jpeg',headers:{'access-control-allow-origin':'*'}}));
  }
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker'),base=`chrome-extension://${new URL(worker.url()).hostname}/`;
  const page=await context.newPage();await page.emulateMedia({reducedMotion:'reduce'});await page.goto(base+'settings.html');await page.waitForSelector('#settings-pet-stage .pet-portrait');
  await page.getByRole('button',{name:'搜索明星头像',exact:true}).click();
  const baseline=await worker.evaluate(async()=> (await chrome.storage.local.get('state')).state);
  const search=async name=>{await page.locator('#star-name').fill(name);await page.locator('#search-avatars').click();await page.waitForFunction(()=>!document.querySelector('#search-avatars').disabled,null,{timeout:25000});};
  if(!live){
    for(const scenario of ['blocked-api','blocked-images','slow-api']){
      mode=scenario;const start=Date.now();await search('测试明星');
      assert.equal(await page.locator('#search-source').getAttribute('data-provider'),'360');assert.equal(await page.locator('.photo-choice').count(),2);assert.ok(Date.now()-start<10000,scenario);
    }
    const before=wikiCalls;await page.locator('#more-avatars').click();await page.waitForFunction(()=>!document.querySelector('#search-avatars').disabled);assert.equal(wikiCalls,before,'Domestic pagination must not re-query Wikimedia');
    mode='both-down';await search('不可用');assert.ok((await page.locator('#search-status').textContent()).includes('国内图片搜索也暂时不可用'));
    mode='empty';const domesticBefore=domesticCalls;await search('空白');assert.equal(domesticCalls,domesticBefore);assert.equal(await page.locator('#search-source').getAttribute('data-provider'),'commons');
    mode='normal';await search('恢复连接');assert.equal(await page.locator('#search-source').getAttribute('data-provider'),'commons');
    mode='blocked-api';await search('测试明星');
  }else await search('刘亦菲');
  assert.equal(await page.locator('#search-source').getAttribute('data-provider'),'360');assert.ok(await page.locator('.photo-choice').count()>0);
  console.log('Search source:',await page.locator('#search-source').textContent());
  await page.locator('.photo-choice').first().click();await page.waitForSelector('#crop-panel:not([hidden])',{timeout:20000});
  if(!live){await page.locator('#crop-zoom').fill('2');await page.locator('#crop-y').fill('20');}
  await page.waitForSelector('#crop-canvas[data-cutout=ready]',{timeout:45000});await page.locator('#use-avatar').click();await page.locator('#save-settings').click();await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='设置已保存');
  const saved=await worker.evaluate(async()=> (await chrome.storage.local.get('companionSettings')).companionSettings);
  assert.equal(saved.avatar.sourceProvider,'360');assert.equal(saved.avatar.backgroundRemoved,true);assert.equal(saved.avatar.license,'版权以原网站说明为准');assert.ok(saved.avatar.dataUrl.startsWith('data:image/png;base64,'));
  await page.screenshot({path:path.join(root,live?'artifacts/domestic-avatar-search.png':'output/playwright/avatar-fallback.png'),fullPage:true});
  await context.setOffline(true);
  const preview=await context.newPage();await preview.setViewportSize({width:408,height:640});await preview.emulateMedia({reducedMotion:'reduce'});await preview.goto(base+'reminder.html?preview=water');await preview.waitForSelector('#pet-stage[data-companion=custom]');
  assert.equal(await preview.locator('.pet-portrait').getAttribute('href'),saved.avatar.dataUrl);assert.equal(await preview.locator('#avatar-source').getAttribute('href'),saved.avatar.sourceUrl);
  assert.deepEqual(await worker.evaluate(async()=> (await chrome.storage.local.get('state')).state),baseline);assert.equal(errors.length,0,errors.join('\n'));
  console.log(live?'PASS: blocked international API → live 360 search → real CDN download → local transparent cutout → save and offline reminder.':'PASS: API block, image-CDN block, timeout, provider-stable pagination, dual failure, empty results, recovery, domestic attribution, cutout, save, offline display and unchanged hydration.');
}finally{await context.close();await fs.rm(profile,{recursive:true,force:true});}
