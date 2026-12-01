import {createRequire} from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const{chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'/Users/mingliu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(import.meta.dirname,'..'),profile=await fs.mkdtemp('/private/tmp/pianke-library-');
const options={headless:true,executablePath:process.env.CHROMIUM_PATH||'/Users/mingliu/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',args:[`--disable-extensions-except=${root}/extension`,`--load-extension=${root}/extension`],viewport:{width:1100,height:1000},timezoneId:'Asia/Shanghai'};
let context=await chromium.launchPersistentContext(profile,options);
const errors=[],external=[];
function observe(){context.on('page',page=>{page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().startsWith('http'))external.push(r.url());});});}observe();
const photo=await fs.readFile(path.join(root,'extension/assets/pets/wang-yibo-photo.jpg'));
const read=async(worker,key)=>worker.evaluate(async key=>(await chrome.storage.local.get(key))[key],key);
const save=async page=>{await page.locator('#save-settings').click();await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='设置已保存');};
const fixed=page=>page.getByRole('button',{name:'固定伙伴',exact:true}).click();
try{
  await context.setOffline(true);
  let worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const base=`chrome-extension://${new URL(worker.url()).hostname}/`;
  const page=await context.newPage();await page.goto(base+'settings.html');await page.waitForSelector('#settings-pet-stage .pet-portrait');
  await page.evaluate(async()=>{
    const {DEFAULT_SETTINGS}=await import('./companion-settings.js');const image=await createImageBitmap(await(await fetch('assets/pets/xiao-zhan-photo.jpg')).blob());
    const c=document.createElement('canvas');c.width=c.height=512;c.getContext('2d').drawImage(image,350,8,460,590,0,0,512,512);image.close();
    const avatar={name:'旧版伙伴',dataUrl:c.toDataURL(),sourceUrl:'https://commons.wikimedia.org/wiki/File:Legacy.jpg',author:'Legacy Author',license:'CC BY 4.0',title:'Legacy'};
    await chrome.storage.local.set({companionSettings:{...DEFAULT_SETTINGS,avatarMode:'custom',avatar,voiceId:'flo',volume:.35,autoplay:false,narrationText:'记得喝水呀'}});await chrome.storage.local.remove('avatarLibrary');
  });
  await page.reload();await page.getByRole('button',{name:'选择固定伙伴：旧版伙伴',exact:true}).waitFor();
  assert.equal(await page.locator('[data-mode=builtin]').getAttribute('aria-pressed'),'true');
  const baseline=await read(worker,'state');
  await page.getByRole('button',{name:'王一博',exact:true}).click();await save(page);assert.equal((await read(worker,'avatarLibrary')).length,1);
  await page.getByRole('button',{name:'上传头像',exact:true}).click();
  const chooser=page.waitForEvent('filechooser');await page.getByRole('button',{name:'选择头像图片',exact:true}).click();assert.ok(await chooser);
  for(const [name,mimeType,buffer,message]of [['bad.svg','image/svg+xml',Buffer.from('<svg/>'),'请选择'],['bad.jpg','image/jpeg',Buffer.from('invalid'),'无法读取'],['large.png','image/png',Buffer.alloc(10*1024*1024+1),'10 MB']]){
    await page.locator('#avatar-file').setInputFiles({name,mimeType,buffer});await page.waitForFunction(message=>document.querySelector('#search-status').textContent.includes(message),message);
    assert.equal((await read(worker,'avatarLibrary')).length,1);
  }
  await page.locator('#avatar-file').setInputFiles({name:'本地照片.jpg',mimeType:'image/jpeg',buffer:photo});await page.waitForSelector('#crop-canvas[data-cutout=ready]',{timeout:45000});
  const alpha=await page.locator('#crop-canvas').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,512,512).data;let clear=0,solid=0;for(let i=3;i<d.length;i+=4){if(!d[i])clear++;if(d[i]>240)solid++;}return{clear,solid};});assert.ok(alpha.clear>20000&&alpha.solid>20000);
  await page.locator('#upload-name').fill('我的上传伙伴');await page.locator('#save-settings').click();assert.ok((await page.locator('#save-status').textContent()).includes('使用这张头像'));
  await page.locator('#use-avatar').click();assert.equal((await read(worker,'avatarLibrary')).length,1,'Applying without saving must not archive an image');await save(page);
  const uploaded=(await read(worker,'companionSettings')).avatar;assert.equal(uploaded.sourceProvider,'upload');assert.equal(uploaded.sourceUrl,'');assert.equal(uploaded.name,'我的上传伙伴');
  assert.equal(external.length,0,'Upload and cutout must work fully offline');
  await fixed(page);assert.equal(await page.locator('[data-saved-avatar]').count(),2);await save(page);assert.equal((await read(worker,'avatarLibrary')).length,2);
  const preview=await context.newPage();await preview.goto(base+'reminder.html?preview=water');await preview.waitForSelector('#pet-stage[data-companion=custom]');assert.equal(await preview.locator('.pet-portrait').getAttribute('href'),uploaded.dataUrl);assert.equal(await preview.locator('#avatar-source').isVisible(),false);
  console.log('PASS: old-avatar migration, real file chooser, validation, offline local cutout, custom name, explicit apply/save, no duplicate saves and local-avatar reminder.');
  await context.setOffline(false);
  await context.route('https://commons.wikimedia.org/w/api.php?*',route=>route.fulfill({json:{query:{pages:[{pageid:1,title:'File:Search.jpg',imageinfo:[{mime:'image/jpeg',thumburl:'https://upload.wikimedia.org/wikipedia/commons/search.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Search.jpg',extmetadata:{Artist:{value:'Search Author'},LicenseShortName:{value:'CC BY 4.0'}}}]}]}},headers:{'access-control-allow-origin':'*'}}));
  await context.route('https://upload.wikimedia.org/**',route=>route.fulfill({body:photo,contentType:'image/jpeg',headers:{'access-control-allow-origin':'*'}}));
  await page.getByRole('button',{name:'搜索明星头像',exact:true}).click();await page.locator('#star-name').fill('搜索伙伴');await page.locator('#search-avatars').click();await page.locator('.photo-choice').first().click();await page.waitForSelector('#crop-panel:not([hidden])');await page.locator('#crop-zoom').fill('2');await page.locator('#crop-y').fill('20');await page.waitForSelector('#crop-canvas[data-cutout=ready]',{timeout:45000});
  assert.equal((await read(worker,'avatarLibrary')).length,2);await page.locator('#use-avatar').click();await save(page);await fixed(page);assert.equal(await page.locator('[data-saved-avatar]').count(),3);
  for(const name of ['我的上传伙伴','旧版伙伴','搜索伙伴']){await page.getByRole('button',{name:`选择固定伙伴：${name}`,exact:true}).click();await save(page);assert.equal((await read(worker,'companionSettings')).avatar.name,name);}
  await preview.waitForFunction(()=>document.querySelector('.pet-scene-heading strong').textContent==='搜索伙伴');assert.equal(await preview.locator('#avatar-source').getAttribute('href'),'https://commons.wikimedia.org/wiki/File:Search.jpg');
  await page.emulateMedia({reducedMotion:'reduce'});await page.screenshot({path:path.join(root,'artifacts/saved-avatar-library.png'),fullPage:true});
  await page.setViewportSize({width:375,height:812});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:path.join(root,'output/playwright/avatar-library-mobile.png'),fullPage:true});
  await page.getByRole('button',{name:'上传头像',exact:true}).click();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:path.join(root,'output/playwright/avatar-upload-mobile.png'),fullPage:true});
  assert.deepEqual(await read(worker,'state'),baseline);
  const prefs=await read(worker,'companionSettings');assert.equal(prefs.voiceId,'flo');assert.equal(prefs.narrationText,'记得喝水呀');assert.equal(prefs.volume,.35);assert.equal(prefs.autoplay,false);
  await context.close();context=await chromium.launchPersistentContext(profile,options);observe();await context.setOffline(true);worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const restored=await context.newPage();await restored.goto(base+'settings.html');await restored.waitForSelector('[data-saved-avatar]');assert.equal(await restored.locator('[data-saved-avatar]').count(),3);
  await restored.getByRole('button',{name:'选择固定伙伴：我的上传伙伴',exact:true}).click();await save(restored);assert.equal((await read(worker,'avatarLibrary')).length,3);
  const offline=await context.newPage();await offline.goto(base+'reminder.html?preview=water');await offline.waitForSelector('#pet-stage[data-companion=custom]');assert.equal(await offline.locator('.pet-portrait').getAttribute('href'),uploaded.dataUrl);assert.equal(await offline.locator('#avatar-source').isVisible(),false);
  assert.deepEqual(await read(worker,'state'),baseline);assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS: searched and uploaded avatars coexist, choosing older heads, attribution, narrow layout, persisted library after browser restart, offline reuse, unchanged voice preferences and reminder records.');
}finally{await context.close();await fs.rm(profile,{recursive:true,force:true});}
