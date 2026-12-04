import {createRequire} from 'node:module';
import path from 'node:path';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {SKINS} from '../extension/themes.js';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'/Users/mingliu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(import.meta.dirname,'..');
const output=path.join(root,'output/playwright/skins');await fs.mkdir(output,{recursive:true});
const profile=await fs.mkdtemp('/private/tmp/pianke-skins-');
const options={headless:true,executablePath:process.env.CHROMIUM_PATH||'/Users/mingliu/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',args:[`--disable-extensions-except=${root}/extension`,`--load-extension=${root}/extension`],viewport:{width:1100,height:900},timezoneId:'Asia/Shanghai'};
let context;
const errors=[];
async function launch(){context=await chromium.launchPersistentContext(profile,options);context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));return context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');}
async function waitSkin(page,skin){await page.waitForFunction(skin=>document.documentElement.dataset.skin===skin,skin);}
async function assertReminder(page){
  const usable=await page.evaluate(()=>['#complete','#snooze','#close-reminder'].every(selector=>{
    const el=document.querySelector(selector),r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return r.width>0&&r.height>0&&r.top>=0&&r.bottom<=innerHeight&&(hit===el||el.contains(hit));
  }));assert.ok(usable,'Reminder controls must remain visible and clickable');
}
try {
  let worker=await launch();const id=new URL(worker.url()).host;
  const url=file=>`chrome-extension://${id}/${file}`;
  const popup=await context.newPage();await popup.setViewportSize({width:400,height:600});await popup.goto(url('popup.html'));
  await popup.waitForSelector('.reminder-row');
  const opened=context.waitForEvent('page');await popup.getByRole('button',{name:'皮肤与伙伴设置'}).click();
  const settings=await opened;await settings.waitForSelector('.skin-choice:not(:disabled)');
  await waitSkin(settings,'forest');
  const credits=await context.newPage();await credits.goto(url('credits.html'));
  const reminder=await context.newPage();await reminder.setViewportSize({width:440,height:600});
  await reminder.goto(url('reminder.html?preview=water'));await reminder.waitForSelector('#preview-tag:visible');
  await worker.evaluate(()=>chrome.storage.local.set({companionSettings:{avatarMode:'builtin',builtinId:'wang-yibo',voiceId:'eddy',volume:.5,autoplay:false,narrationText:''}}));
  const baseline=await worker.evaluate(()=>chrome.storage.local.get(['state','companionSettings','avatarLibrary']));
  const colors=new Set();
  for(const [skin,metadata]of Object.entries(SKINS)) {
    await settings.getByRole('button',{name:metadata.name,exact:true}).click();
    await settings.waitForSelector('.skin-choice:not(:disabled)');
    for(const page of [settings,popup,credits,reminder])await waitSkin(page,skin);
    assert.equal(await settings.locator('[aria-pressed="true"].skin-choice').count(),1);
    assert.equal(await settings.locator('.skin-choice[aria-pressed="true"]').getAttribute('data-skin-option'),skin);
    colors.add(await popup.locator('.water-card').evaluate(el=>getComputedStyle(el).backgroundImage));
    await assertReminder(reminder);
    await settings.screenshot({path:path.join(output,`${skin}-settings.png`),fullPage:true,animations:'disabled'});
    await popup.screenshot({path:path.join(output,`${skin}-popup.png`),animations:'disabled'});
    for(const type of ['water','meal','stretch','work','custom']) {
      await reminder.goto(url(`reminder.html?preview=${type}`));await waitSkin(reminder,skin);
      await reminder.waitForSelector('#preview-tag:visible');await assertReminder(reminder);
      if(type==='water'||type==='work')await reminder.screenshot({path:path.join(output,`${skin}-${type}.png`),animations:'disabled'});
    }
  }
  assert.equal(colors.size,5,'Every palette changes the hero color');
  await popup.locator('#add-reminder').click();
  await popup.locator('#title').fill('夜色皮肤输入检查');
  await popup.screenshot({path:path.join(output,'midnight-editor.png'),animations:'disabled'});
  await popup.keyboard.press('Escape');
  // A failed write restores the last saved skin and offers a retry.
  await settings.evaluate(()=>{window.originalSkinSet=chrome.storage.local.set;chrome.storage.local.set=async()=>{throw new Error('quota');};});
  await settings.getByRole('button',{name:'晴空海盐',exact:true}).click();
  await settings.waitForFunction(()=>document.querySelector('#skin-status').textContent.includes('保存失败'));
  await waitSkin(settings,'midnight');assert.equal(await worker.evaluate(async()=>(await chrome.storage.local.get('skin')).skin),'midnight');
  await settings.evaluate(()=>{chrome.storage.local.set=window.originalSkinSet;});
  await settings.setViewportSize({width:360,height:800});
  await settings.screenshot({path:path.join(output,'midnight-mobile.png'),fullPage:true,animations:'disabled'});
  assert.ok(await settings.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal overflow on mobile');
  await settings.getByRole('button',{name:'樱花手札',exact:true}).focus();await settings.keyboard.press('Enter');await waitSkin(settings,'sakura');
  await settings.waitForSelector('.skin-choice:not(:disabled)');
  assert.deepEqual(await worker.evaluate(()=>chrome.storage.local.get(['state','companionSettings','avatarLibrary'])),baseline,'Skin changes do not mutate reminders, voices or hydration');
  console.log('PASS: five skins, cross-page sync, all reminder types, editor, mobile, keyboard and write failure');
  await context.close();worker=await launch();await context.setOffline(true);
  const restored=await context.newPage();await restored.goto(url('settings.html'));await waitSkin(restored,'sakura');
  await restored.waitForSelector('.skin-choice:not(:disabled)');
  assert.equal(await restored.getByRole('button',{name:'樱花手札',exact:true}).getAttribute('aria-pressed'),'true');
  await worker.evaluate(()=>chrome.storage.local.set({skin:'unknown-skin'}));await waitSkin(restored,'forest');
  await restored.getByRole('button',{name:'静谧夜色',exact:true}).click();await waitSkin(restored,'midnight');
  await restored.waitForSelector('.skin-choice:not(:disabled)');
  await worker.evaluate(()=>chrome.storage.local.remove('skin'));await waitSkin(restored,'forest');
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS: browser restart, offline selection, invalid and removed preferences, no runtime errors');
} finally {await context?.close();await fs.rm(profile,{recursive:true,force:true});}
