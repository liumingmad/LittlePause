import {createRequire} from 'node:module';
import path from 'node:path';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH || '/Users/mingliu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(import.meta.dirname,'..');
const output=path.join(root,'output/playwright/reminder-layout');
await fs.mkdir(output,{recursive:true});
const profile=await fs.mkdtemp('/private/tmp/pianke-layout-');
const context=await chromium.launchPersistentContext(profile,{
  headless:true,
  executablePath:process.env.CHROMIUM_PATH || '/Users/mingliu/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
  args:[`--disable-extensions-except=${root}/extension`,`--load-extension=${root}/extension`],
  viewport:{width:440,height:480},timezoneId:'Asia/Shanghai'
});
const errors=[];
context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));

async function assertControls(page,label){
  const layout=await page.evaluate(()=>{
    const bounds=selector=>{
      const el=document.querySelector(selector),r=el.getBoundingClientRect();
      const visible=r.top>=0 && r.left>=0 && r.bottom<=innerHeight && r.right<=innerWidth;
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      return {top:r.top,bottom:r.bottom,visible,clickable:visible && (hit===el || el.contains(hit))};
    };
    return {height:innerHeight,width:innerWidth,scrollHeight:document.documentElement.scrollHeight,scrollWidth:document.documentElement.scrollWidth,
      complete:bounds('#complete'),snooze:bounds('#snooze'),close:bounds('#close-reminder')};
  });
  assert.ok(layout.scrollHeight<=layout.height,`${label}: page overflows vertically: ${JSON.stringify(layout)}`);
  assert.ok(layout.scrollWidth<=layout.width,`${label}: page overflows horizontally`);
  for(const name of ['complete','snooze','close'])assert.ok(layout[name].clickable,`${label}: ${name} must be visible and clickable without scrolling: ${JSON.stringify(layout)}`);
}

try{
  const worker=context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const base=`chrome-extension://${new URL(worker.url()).hostname}/`;
  const page=await context.newPage();
  await page.goto(base+'popup.html');await page.waitForSelector('.reminder-row');
  await worker.evaluate(async()=>{
    const {companionSettings}=await chrome.storage.local.get('companionSettings');
    await chrome.storage.local.set({companionSettings:{...companionSettings,autoplay:false}});
  });
  await page.goto(base+'reminder.html?preview=meal');
  await page.waitForSelector('#preview-tag:not([hidden])');
  await page.screenshot({path:path.join(output,'meal-440x480.png'),animations:'disabled'});
  await assertControls(page,'reported short window');
  // Browser zoom reduces the available CSS viewport; include 125%, 150% and
  // 200% equivalents, narrow windows and the old 700px layout breakpoint.
  const sizes=[[440,628],[440,480],[352,480],[294,390],[220,300],[320,360],[408,612],[440,699],[440,700],[520,800]];
  for(const type of ['water','meal','stretch','work','custom']){
    await page.goto(base+`reminder.html?preview=${type}`);
    await page.waitForSelector('#preview-tag:not([hidden])');
    for(const [width,height]of sizes){
      await page.setViewportSize({width,height});
      await assertControls(page,`${type} ${width}x${height}`);
      if(width>=352 && height>=480){
        const content=await page.locator('.reminder-content').evaluate(el=>({height:el.clientHeight,scroll:el.scrollHeight,children:[...el.children].filter(n=>n.getBoundingClientRect().height).map(n=>({class:n.className,height:n.getBoundingClientRect().height,margin:getComputedStyle(n).marginTop}))}));
        assert.ok(content.scroll<=content.height+1,`${type} ${width}x${height}: standard content must fit without scrolling: ${JSON.stringify(content)}`);
      }
      // Scrolling the content must never move or cover the actions.
      await page.locator('.reminder-content').evaluate(el=>el.scrollTop=el.scrollHeight);
      await assertControls(page,`${type} scrolled ${width}x${height}`);
      await page.locator('.reminder-content').evaluate(el=>el.scrollTop=0);
    }
    await page.setViewportSize({width:440,height:480});
    await page.screenshot({path:path.join(output,`${type}-440x480.png`),animations:'disabled'});
  }
  console.log('PASS: all five themes keep both actions and close visible, before and after content scrolling, across 10 viewport sizes.');
  await page.setViewportSize({width:440,height:628});
  for(const type of ['meal','water']){
    await page.goto(base+`reminder.html?preview=${type}`);
    await page.waitForSelector('#preview-tag:not([hidden])');
    for(const zoom of [1,1.25,1.5,2]){
      await page.evaluate(async factor=>{
        const tab=await chrome.tabs.getCurrent();await chrome.tabs.setZoom(tab.id,factor);
      },zoom);
      await page.waitForFunction(factor=>Math.abs(innerWidth-440/factor)<2,zoom);
      await assertControls(page,`${type} actual browser zoom ${zoom}`);
    }
    await page.evaluate(async()=>{const tab=await chrome.tabs.getCurrent();await chrome.tabs.setZoom(tab.id,1);});
    await page.waitForFunction(()=>innerWidth===440);
    await page.screenshot({path:path.join(output,`${type}-440x628.png`),animations:'disabled'});
  }
  console.log('PASS: actual Chrome page zoom at 100%, 125%, 150% and 200% keeps controls visible.');
  // Use saved content through the real renderer, including the longest allowed
  // custom title/message, rather than replacing DOM text after rendering.
  const saved=await page.evaluate(async()=>chrome.runtime.sendMessage({action:'save',reminder:{type:'custom',title:'很长的自定义提醒标题'.repeat(4),message:'多行提醒内容，需要完整保留。\n'.repeat(20).slice(0,160),mode:'interval',interval:30,start:'00:00',end:'23:59',days:[0,1,2,3,4,5,6],enabled:true}}));
  assert.equal(saved.ok,true,saved.error);
  const customId=await worker.evaluate(async()=> (await chrome.storage.local.get('state')).state.reminders.at(-1).id);
  await page.goto(base+`reminder.html?preview=custom&reminder=${customId}`);
  await page.waitForSelector('#preview-tag:not([hidden])');
  await page.setViewportSize({width:294,height:390});
  await assertControls(page,'long custom content');
  await page.screenshot({path:path.join(output,'long-custom.png'),animations:'disabled'});
  // Exercise actual extension windows and real action handlers, with small
  // client areas. Locator trial clicks must not have to auto-scroll anything.
  for(const [type,action]of [['meal','complete'],['meal','snooze'],['meal','dismiss'],['water','complete']]){
    const due=context.waitForEvent('page',{predicate:p=>p.url().includes('/reminder.html'),timeout:45000});
    await worker.evaluate(async type=>{
      const {state}=await chrome.storage.local.get('state');
      state.reminders.find(r=>r.id===type).nextAt=Date.now()+1200;
      await chrome.storage.local.set({state});
      await chrome.alarms.create('pianke:'+type,{when:state.reminders.find(r=>r.id===type).nextAt});
    },type);
    const actual=await due;
    assert.equal(await actual.evaluate(async()=> (await chrome.windows.getCurrent()).type),'popup','Actual reminders must open in an independent popup window');
    await actual.setViewportSize({width:352,height:400});
    await actual.waitForFunction(type=>document.querySelector('#reminder-title')?.textContent===(type==='meal'?'好好吃一顿饭':'叮咚，补水时刻到'),type);
    await assertControls(actual,`actual ${type} ${action}`);
    const button=actual.locator(action==='dismiss'?'#close-reminder':`#${action}`);
    await button.click({trial:true});
    assert.equal(await actual.evaluate(()=>document.scrollingElement.scrollTop),0);
    await Promise.all([actual.waitForEvent('close'),button.click()]);
    const stored=await worker.evaluate(async()=> (await chrome.storage.local.get('state')).state);
    assert.equal(stored.pending.length,0);
    if(action==='complete')assert.ok(stored.history.some(h=>h.type===type));
    if(type==='water')assert.equal(stored.water.ml,250);
    if(action==='snooze')assert.ok(stored.snoozes.some(s=>s.reminderId==='meal'));
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: long custom content; real alarm windows; complete, snooze and close work without page scrolling; no runtime errors.');
}finally{
  await context.close();await fs.rm(profile,{recursive:true,force:true});
}
