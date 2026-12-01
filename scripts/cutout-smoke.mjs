import {createRequire} from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'/Users/mingliu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(import.meta.dirname,'..'),profile=await fs.mkdtemp('/private/tmp/pianke-cutout-');
const context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:process.env.CHROMIUM_PATH||'/Users/mingliu/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',args:[`--disable-extensions-except=${root}/extension`,`--load-extension=${root}/extension`],viewport:{width:1100,height:900},timezoneId:'Asia/Shanghai'});
const external=[],errors=[];
context.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url());});context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
try {
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const base=`chrome-extension://${new URL(worker.url()).hostname}/`;
  await context.setOffline(true);
  const page=await context.newPage();await page.goto(base+'settings.html');await page.waitForSelector('#settings-pet-stage .pet-portrait');
  const legacy=await page.evaluate(async()=>{
    const img=await createImageBitmap(await(await fetch('assets/pets/wang-yibo-photo.jpg')).blob());
    const c=document.createElement('canvas');c.width=c.height=512;c.getContext('2d').drawImage(img,173,40,500,500,0,0,512,512);img.close();
    const {api}=await import('./ui.js');const settings=await api('getCompanionSettings');
    const avatar={name:'王一博',dataUrl:c.toDataURL(),sourceUrl:'https://commons.wikimedia.org/wiki/File:王一博.jpg',author:'Aco',license:'CC BY 2.5',title:'王一博.jpg'};
    await api('saveCompanionSettings',{settings:{...settings,avatarMode:'custom',avatar,autoplay:false}});return avatar.dataUrl;
  });
  await page.reload();await page.getByRole('button',{name:'给已选头像去除背景',exact:true}).waitFor();
  const before=await worker.evaluate(async()=> (await chrome.storage.local.get('state')).state);
  await page.getByRole('button',{name:'给已选头像去除背景',exact:true}).click();await page.waitForSelector('#crop-canvas[data-cutout=ready]',{timeout:45000});
  const cutout=await page.locator('#crop-canvas').evaluate(c=>{const data=c.getContext('2d').getImageData(0,0,512,512).data;let transparent=0,opaque=0;for(let i=3;i<data.length;i+=4){if(data[i]===0)transparent++;if(data[i]>240)opaque++;}return{dataUrl:c.toDataURL(),transparent,opaque};});
  assert.ok(cutout.transparent>50000);assert.ok(cutout.opaque>50000);assert.notEqual(cutout.dataUrl,legacy);
  // Segmentation must not update the saved avatar or hydration until explicitly applied and saved.
  assert.equal(await worker.evaluate(async()=> (await chrome.storage.local.get('companionSettings')).companionSettings.avatar.dataUrl),legacy);
  await page.getByRole('button',{name:'保存设置',exact:true}).click();assert.ok((await page.locator('#save-status').textContent()).includes('先点击'));
  await page.getByRole('button',{name:'使用这张头像',exact:true}).click();await page.getByRole('button',{name:'保存设置',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='设置已保存');
  const saved=await worker.evaluate(async()=> (await chrome.storage.local.get('companionSettings')).companionSettings);
  assert.equal(saved.avatar.backgroundRemoved,true);assert.equal(saved.avatar.dataUrl,cutout.dataUrl);assert.equal(saved.avatar.author,'Aco');
  await fs.writeFile(path.join(root,'output/playwright/transparent-head.png'),Buffer.from(cutout.dataUrl.split(',')[1],'base64'));
  await page.emulateMedia({reducedMotion:'reduce'});await page.screenshot({path:path.join(root,'artifacts/transparent-avatar-settings.png'),fullPage:true});
  const preview=await context.newPage();await preview.setViewportSize({width:408,height:640});await preview.emulateMedia({reducedMotion:'reduce'});await preview.goto(base+'reminder.html?preview=water');await preview.waitForSelector('#pet-stage[data-companion=custom]');
  assert.equal(await preview.locator('.pet-portrait').getAttribute('href'),cutout.dataUrl);assert.equal(await preview.locator('#pet-head-outline path').getAttribute('d'),'M0 0H512V512H0Z');
  await preview.screenshot({path:path.join(root,'artifacts/transparent-companion.png'),fullPage:true});
  await page.reload();await page.waitForSelector('#selected-avatar:not([hidden])');assert.equal(await page.locator('#selected-avatar-image').getAttribute('src'),cutout.dataUrl);
  await assert.rejects(page.evaluate(async()=>{const{removeHeadBackground}=await import('./head-cutout.js');const c=document.createElement('canvas');c.width=c.height=512;const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,512,512);await removeHeadBackground(c);}),/没有识别/);
  // A rejected photo must not poison the worker for the next clear portrait.
  await page.evaluate(async()=>{const{removeHeadBackground}=await import('./head-cutout.js');const image=await createImageBitmap(await(await fetch('assets/pets/xiao-zhan-photo.jpg')).blob());const c=document.createElement('canvas');c.width=c.height=512;c.getContext('2d').drawImage(image,330,0,540,620,0,0,512,512);await removeHeadBackground(c);image.close();});
  assert.deepEqual(await worker.evaluate(async()=> (await chrome.storage.local.get('state')).state),before);
  assert.equal(external.length,0,external.join('\n'));assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS: real bundled model, offline cutout of a legacy avatar, PNG alpha, natural silhouette, explicit apply/save, restored settings, no-face rejection and recovery; no external requests or hydration changes.');
}finally{await context.close();await fs.rm(profile,{recursive:true,force:true});}
