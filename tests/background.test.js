import test from 'node:test';
import assert from 'node:assert/strict';
import {isCompanion} from '../extension/companions.js';
import {DEFAULT_SETTINGS} from '../extension/companion-settings.js';
const event=()=>{const listeners=[];return {addListener:fn=>listeners.push(fn),emit:(...args)=>listeners.map(fn=>fn(...args)),listeners};};
const local={},session={},alarms=new Map(),windows=new Map();let windowSequence=1;
const area=store=>({get:async key=>structuredClone(typeof key==='string'?{[key]:store[key]}:store),set:async values=>{Object.assign(store,structuredClone(values));},remove:async key=>{delete store[key];}});
globalThis.chrome={storage:{local:area(local),session:area(session)},action:{setBadgeText:async()=>{},setBadgeBackgroundColor:async()=>{}},runtime:{id:'test',getURL:path=>'chrome-extension://test/'+path,onInstalled:event(),onStartup:event(),onMessage:event()},alarms:{getAll:async()=>[...alarms].map(([name,scheduledTime])=>({name,scheduledTime})),create:async(name,{when})=>alarms.set(name,when),clear:async name=>alarms.delete(name),onAlarm:event()},windows:{create:async data=>{const w={...data,id:windowSequence++};windows.set(w.id,w);return w;},update:async id=>{if(!windows.has(id))throw Error('closed');return windows.get(id);},onRemoved:event()}};
await import('../extension/background.js');
const send=message=>new Promise(resolve=>chrome.runtime.onMessage.listeners[0](message,{id:'test'},resolve));
async function state(){const r=await send({action:'get'});assert.equal(r.ok,true,r.error);return r.state;}
test('worker storage, alarms and reminder lifecycle',async t=>{
  await t.test('initialize defaults and repair cleared alarms',async()=>{assert.equal((await state()).reminders.length,4);assert.equal(alarms.size,4);alarms.clear();chrome.runtime.onStartup.emit();await state();assert.equal(alarms.size,4);});
  await t.test('save custom rule and reject invalid input without mutating state',async()=>{const reminder={type:'custom',title:'测试',message:'提示',mode:'interval',interval:1,start:'00:00',end:'23:59',days:[0,1,2,3,4,5,6],enabled:true};assert.equal((await send({action:'save',reminder})).ok,true);const before=(await state()).reminders.length;assert.equal((await send({action:'save',reminder:{...reminder,interval:0}})).ok,false);assert.equal((await state()).reminders.length,before);});
  await t.test('simultaneous due reminders share one window without losing queue entries',async()=>{for(const r of local.state.reminders.slice(0,2))r.nextAt=Date.now()-1000;chrome.alarms.onAlarm.emit({name:'pianke:water'});chrome.alarms.onAlarm.emit({name:'pianke:meal'});const s=await state();assert.equal(s.pending.length,2);assert.ok(isCompanion(s.pending.find(p=>p.type==='water').companion));assert.equal(windows.size,1);assert.ok(s.reminders[0].nextAt>Date.now());});
  await t.test('assigned companion survives reads and worker restart',async()=>{const first=(await state()).pending.find(p=>p.type==='water').companion;chrome.runtime.onStartup.emit();assert.equal((await state()).pending.find(p=>p.type==='water').companion,first);});
  await t.test('completing one keeps the other and repeated completion does not add water twice',async()=>{const s=await state(),p=s.pending.find(p=>p.type==='water');await Promise.all(Array.from({length:8},()=>send({action:'complete',id:p.id})));assert.equal((await state()).pending.length,1);assert.equal((await state()).water.ml,250);await send({action:'complete',id:p.id});assert.equal((await state()).water.ml,250);assert.equal((await state()).history.length,1);});
  await t.test('snooze is durable and leaves recurring time unchanged',async()=>{const s=await state(),p=s.pending[0],next=s.reminders.find(r=>r.id===p.reminderId).nextAt;await send({action:'snooze',id:p.id});let after=await state();assert.equal(after.pending.length,0);assert.equal(after.snoozes.length,1);assert.equal(after.reminders.find(r=>r.id===p.reminderId).nextAt,next);assert.ok([...alarms.keys()].some(k=>k.startsWith('pianke:snooze:')));local.state.snoozes[0].at=Date.now()-10;chrome.alarms.onAlarm.emit({name:'pianke:snooze:test'});after=await state();assert.equal(after.pending.length,1);assert.equal(after.snoozes.length,0);});
  await t.test('pause cancels pending, snoozed and recurring alarms',async()=>{const r=(await state()).reminders[1];await send({action:'toggle',id:r.id});const s=await state();assert.equal(s.pending.length,0);assert.equal(s.reminders[1].enabled,false);assert.equal(alarms.has('pianke:'+r.id),false);});
  await t.test('one-time reminders fire once and can still be snoozed',async()=>{const response=await send({action:'save',reminder:{type:'custom',title:'一次',message:'',mode:'once',at:Date.now()+60000,enabled:true}});assert.equal(response.ok,true);const r=local.state.reminders.at(-1);r.at=r.nextAt=Date.now()-100;chrome.alarms.onAlarm.emit({name:'pianke:'+r.id});let s=await state();assert.equal(s.reminders.at(-1).enabled,false);assert.equal(s.pending.length,1);await send({action:'snooze',id:s.pending[0].id});local.state.snoozes[0].at=Date.now()-10;chrome.runtime.onStartup.emit();s=await state();assert.equal(s.pending.length,1);assert.equal(s.reminders.at(-1).nextAt,null);});
  await t.test('delete removes dependent schedules and pending reminders',async()=>{const id=(await state()).reminders.at(-1).id;await send({action:'delete',id});const s=await state();assert.ok(!s.reminders.some(r=>r.id===id));assert.ok(!s.pending.some(p=>p.reminderId===id));assert.ok(!s.snoozes.some(p=>p.reminderId===id));});
  await t.test('restart skips stale reminders older than 24 hours',async()=>{local.state.reminders[0].nextAt=Date.now()-2*86400000;chrome.runtime.onStartup.emit();const s=await state();assert.equal(s.pending.length,0);assert.ok(s.reminders[0].nextAt>Date.now());});
  await t.test('upgrade gives an existing water occurrence a persisted companion',async()=>{local.state.pending=[{id:'legacy-water',reminderId:'water',type:'water',title:'旧版提醒',message:'',scheduledAt:Date.now(),createdAt:Date.now()}];chrome.runtime.onInstalled.emit();let s=await state();assert.ok(isCompanion(s.pending[0].companion));const chosen=s.pending[0].companion;chrome.runtime.onStartup.emit();assert.equal((await state()).pending[0].companion,chosen);await send({action:'dismiss',id:'legacy-water'});assert.equal((await state()).water.ml,250);});
  await t.test('daily water count resets at local midnight',async()=>{local.state.water={date:'2000-01-01',ml:1500};await send({action:'water'});assert.equal((await state()).water.ml,250);});
  await t.test('companion preferences migrate independently and save without altering reminders, hydration, alarms or history',async()=>{
    const before=structuredClone(await state()),scheduled=[...alarms];
    assert.deepEqual((await send({action:'getCompanionSettings'})).state,DEFAULT_SETTINGS);
    const settings={...DEFAULT_SETTINGS,avatarMode:'builtin',builtinId:'wang-yibo',voiceId:'flo',volume:.45,autoplay:false};
    assert.equal((await send({action:'saveCompanionSettings',settings})).ok,true);
    assert.deepEqual(await state(),before);assert.deepEqual([...alarms],scheduled);
    assert.equal((await send({action:'saveCompanionSettings',settings:{...settings,volume:2}})).ok,false);
    assert.deepEqual((await send({action:'getCompanionSettings'})).state,settings);
    chrome.runtime.onStartup.emit();
    assert.deepEqual((await send({action:'getCompanionSettings'})).state,settings);
  });
  await t.test('legacy and newly saved avatars are retained across switching, concurrent saves and quota errors',async()=>{
    const before=structuredClone(await state()),scheduled=[...alarms];
    const legacy={name:'旧头像',dataUrl:'data:image/png;base64,bGVnYWN5',sourceUrl:'https://commons.wikimedia.org/wiki/File:Legacy.jpg',author:'作者',license:'CC BY 4.0',title:'Legacy'};
    local.companionSettings={...DEFAULT_SETTINGS,avatarMode:'custom',avatar:legacy};delete local.avatarLibrary;
    assert.equal((await send({action:'getAvatarLibrary'})).state[0].avatar.name,'旧头像');
    const uploaded={name:'上传伙伴',dataUrl:'data:image/png;base64,dXBsb2Fk',sourceProvider:'upload',sourceUrl:'',author:'本地上传',license:'仅保存在本机',title:'Upload',backgroundRemoved:true};
    const searched={...legacy,name:'搜索伙伴',dataUrl:'data:image/png;base64,c2VhcmNo'};
    const settings=avatar=>({...DEFAULT_SETTINGS,avatarMode:'custom',avatar});
    const results=await Promise.all([send({action:'saveCompanionSettings',settings:settings(uploaded)}),send({action:'saveCompanionSettings',settings:settings(searched)})]);
    assert.ok(results.every(result=>result.ok));assert.equal(local.avatarLibrary.length,3);
    await send({action:'saveCompanionSettings',settings:{...settings(uploaded),avatarMode:'builtin'}});
    assert.equal(local.avatarLibrary.length,3);assert.deepEqual((await send({action:'getAvatarLibrary'})).state.map(e=>e.avatar.name),['旧头像','上传伙伴','搜索伙伴']);
    const stored=structuredClone(local),original=chrome.storage.local.set;
    chrome.storage.local.set=async()=>{throw new Error('QUOTA_BYTES exceeded');};
    try{const response=await send({action:'saveCompanionSettings',settings:settings({...uploaded,dataUrl:'data:image/png;base64,bmV3'})});assert.equal(response.ok,false);assert.match(response.error,/空间不足/);assert.deepEqual(local,stored);}finally{chrome.storage.local.set=original;}
    assert.deepEqual(await state(),before);assert.deepEqual([...alarms],scheduled);
  });
});
