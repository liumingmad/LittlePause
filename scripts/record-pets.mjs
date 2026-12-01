import {createRequire} from 'node:module';
import path from 'node:path';
import fs from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH || '/Users/mingliu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(import.meta.dirname,'..');
const temporary=await fs.mkdtemp('/private/tmp/pianke-pet-recording-');
const context=await chromium.launchPersistentContext(path.join(temporary,'profile'),{
 headless:true,executablePath:process.env.CHROMIUM_PATH || '/Users/mingliu/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
 args:[`--disable-extensions-except=${root}/extension`,`--load-extension=${root}/extension`],viewport:{width:408,height:640},recordVideo:{dir:path.join(temporary,'videos'),size:{width:408,height:640}},timezoneId:'Asia/Shanghai'
});
let video;
try{
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
 const id=new URL(worker.url()).hostname;
 const p=await context.newPage();video=p.video();
 await p.goto(`chrome-extension://${id}/reminder.html?preview=water&companion=xiao-zhan`);
 await p.waitForSelector('#pet-stage[data-companion="xiao-zhan"]');
 await new Promise(r=>setTimeout(r,8000));
 await p.getByRole('button',{name:'换位伙伴'}).click();
 await p.waitForSelector('#pet-stage[data-companion="wang-yibo"]');
 await new Promise(r=>setTimeout(r,8000));
 await p.close();
 await video.saveAs(path.join(root,'artifacts/pet-animation.webm'));
}finally{
 await context.close();
 await fs.rm(temporary,{recursive:true,force:true});
}
console.log('Recorded: artifacts/pet-animation.webm');
