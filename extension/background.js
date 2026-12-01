import { defaults, validateReminder, nextTime, dayKey } from './core.js';
import {pickCompanion,isCompanion} from './companions.js';
import {normalizeSettings,validateSettings} from './companion-settings.js';
import {mergeAvatarLibrary} from './avatar-library.js';
const PREFIX='pianke:';
// All read/modify/write operations are serialized, including concurrent alarms and UI actions.
let tail=Promise.resolve();
function serial(job) { const result=tail.then(job); tail=result.catch(()=>{}); return result; }
async function read() {
  let {state}=await chrome.storage.local.get('state');
  if (!state) state=defaults();
  if(state.water.date!==dayKey()) state.water={date:dayKey(),ml:0};
  return state;
}
async function persist(state) {
  await chrome.storage.local.set({state});
  await chrome.action.setBadgeBackgroundColor({color:'#278879'});
  await chrome.action.setBadgeText({text:state.pending.length?String(state.pending.length):''});
}
function addPending(state,r,scheduledAt,id) {
  if(state.pending.some(p=>p.id===id) || state.history.some(h=>h.id===id)) return;
  state.pending.push({id,reminderId:r.id,type:r.type,title:r.title,message:r.message,scheduledAt,createdAt:Date.now(),...(r.type==='water'?{companion:pickCompanion()}:{})});
  state.pending=state.pending.slice(-100);
}
async function showWindow() {
  const {reminderWindowId}=await chrome.storage.session.get('reminderWindowId');
  if (reminderWindowId) {
    try { await chrome.windows.update(reminderWindowId,{focused:true}); return; } catch { /* Window was closed. */ }
  }
  const win=await chrome.windows.create({url:chrome.runtime.getURL('reminder.html'),type:'popup',width:440,height:660,focused:true});
  await chrome.storage.session.set({reminderWindowId:win.id});
}
async function syncAlarms(state) {
  const desired=new Map();
  for (const r of state.reminders) if(r.enabled && r.nextAt) desired.set(PREFIX+r.id,r.nextAt);
  for (const s of state.snoozes) desired.set(PREFIX+'snooze:'+s.id,s.at);
  const existing=await chrome.alarms.getAll();
  for(const a of existing) if(a.name.startsWith(PREFIX) && !desired.has(a.name)) await chrome.alarms.clear(a.name);
  for(const [name,when] of desired) {
    const found=existing.find(a=>a.name===name);
    if(!found || found.scheduledTime!==when) await chrome.alarms.create(name,{when:Math.max(when,Date.now()+500)});
  }
}
async function reconcile() {
  const state=await read(); const now=Date.now(); let caught=false;
  for(const pending of state.pending) if(pending.type==='water' && !isCompanion(pending.companion)) pending.companion=pickCompanion();
  for(const r of state.reminders) {
    if(!r.enabled) continue;
    if(r.nextAt && r.nextAt<=now) {
      // Reopen at most one missed occurrence per reminder within the last 24 hours.
      if(now-r.nextAt<86400000) { addPending(state,r,r.nextAt,`${r.id}:${r.nextAt}`);caught=true; }
      if(r.mode==='once') {r.enabled=false;r.nextAt=null;}
      else r.nextAt=nextTime(r,now);
    } else if(!r.nextAt) r.nextAt=nextTime(r,now);
  }
  for(const s of state.snoozes.filter(s=>s.at<=now)) {
    const r=state.reminders.find(r=>r.id===s.reminderId && r.enabled);
    // One-time reminders are disabled after firing but their snoozes are still valid.
    const source=r || state.reminders.find(r=>r.id===s.reminderId && r.mode==='once');
    if(source && now-s.at<86400000) {addPending(state,source,s.at,`snooze:${s.id}`);caught=true;}
  }
  state.snoozes=state.snoozes.filter(s=>s.at>now);
  await persist(state); await syncAlarms(state);
  if(caught) {try {await showWindow();} catch(error) {console.error('无法打开提醒窗口',error);}}
  return state;
}
async function handle(message) {
  if(message.action==='getAvatarLibrary') {
    const {avatarLibrary,companionSettings}=await chrome.storage.local.get(['avatarLibrary','companionSettings']);
    return mergeAvatarLibrary(avatarLibrary,[normalizeSettings(companionSettings).avatar]);
  }
  if(message.action==='getCompanionSettings') {
    const {companionSettings}=await chrome.storage.local.get('companionSettings');
    return normalizeSettings(companionSettings);
  }
  if(message.action==='saveCompanionSettings') {
    const companionSettings=validateSettings(message.settings);
    const old=await chrome.storage.local.get(['avatarLibrary','companionSettings']);
    const avatarLibrary=await mergeAvatarLibrary(old.avatarLibrary,[normalizeSettings(old.companionSettings).avatar,companionSettings.avatar]);
    // One atomic write: a quota failure must not change the active avatar or discard saved heads.
    try{await chrome.storage.local.set({companionSettings,avatarLibrary});}
    catch(error){if(/quota/i.test(error.message))throw new Error('本机头像存储空间不足，请使用尺寸更小的图片后重试');throw error;}
    return companionSettings;
  }
  if(message.action==='get') return read();
  if(message.action==='openPending') {await showWindow();return read();}
  if(message.action==='preview') {
    const previewState=await read();
    const row=previewState.reminders.find(r=>r.id===message.id);
    const type=message.type;
    if(!['water','meal','stretch','work','custom'].includes(type)) throw new Error('无效的提醒类型');
    await chrome.windows.create({url:chrome.runtime.getURL(`reminder.html?preview=${type}${row?'&reminder='+encodeURIComponent(row.id):''}`),type:'popup',width:440,height:660,focused:true});
    return read();
  }
  const state=await read();
  switch(message.action) {
    case 'save': {
      const clean=validateReminder(message.reminder);
      const old=state.reminders.find(r=>r.id===message.id);
      if(message.id && !old) throw new Error('这条提醒已被删除，请刷新列表');
      if(!old && state.reminders.length>=100) throw new Error('最多保存 100 条提醒');
      const row={...clean,id:old?.id || crypto.randomUUID(),createdAt:old?.createdAt || Date.now()};
      row.nextAt=nextTime(row);
      state.reminders=old?state.reminders.map(r=>r.id===old.id?row:r):[...state.reminders,row];
      state.snoozes=state.snoozes.filter(s=>s.reminderId!==row.id);
      break;
    }
    case 'toggle': {
      const r=state.reminders.find(r=>r.id===message.id);if(!r) throw new Error('找不到这条提醒');
      if(!r.enabled && r.mode==='once' && r.at<=Date.now()) throw new Error('提醒时间已过，请编辑为未来时间');
      r.enabled=!r.enabled;r.nextAt=nextTime(r);
      if(!r.enabled) {state.snoozes=state.snoozes.filter(s=>s.reminderId!==r.id);state.pending=state.pending.filter(p=>p.reminderId!==r.id);}
      break;
    }
    case 'delete':
      state.reminders=state.reminders.filter(r=>r.id!==message.id);
      state.pending=state.pending.filter(p=>p.reminderId!==message.id);
      state.snoozes=state.snoozes.filter(s=>s.reminderId!==message.id);
      break;
    case 'water': state.water.ml=Math.min(20000,state.water.ml+250);break;
    case 'complete':
    case 'dismiss':
    case 'snooze': {
      const p=state.pending.find(p=>p.id===message.id);
      if(!p) return state; // Repeated clicks are idempotent.
      state.pending=state.pending.filter(item=>item.id!==p.id);
      if(message.action==='snooze') {
        const r=state.reminders.find(r=>r.id===p.reminderId);
        if(r) state.snoozes.push({id:crypto.randomUUID(),reminderId:p.reminderId,at:Date.now()+10*60000});
      } else {
        state.history.unshift({...p,status:message.action,finishedAt:Date.now()});state.history=state.history.slice(0,200);
        if(message.action==='complete' && p.type==='water') state.water.ml=Math.min(20000,state.water.ml+250);
      }
      break;
    }
    default: throw new Error('不支持的操作');
  }
  await persist(state);await syncAlarms(state);return state;
}
// Initialization runs on every worker start, repairing alarms Chrome may clear on restart.
const ready=serial(reconcile).catch(console.error);
chrome.runtime.onInstalled.addListener(()=>serial(reconcile));
chrome.runtime.onStartup.addListener(()=>serial(reconcile));
chrome.alarms.onAlarm.addListener(alarm=>{
  if(alarm.name.startsWith(PREFIX)) serial(reconcile);
});
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(sender.id!==chrome.runtime.id) return;
  ready.then(()=>serial(()=>handle(message))).then(state=>respond({ok:true,state}),error=>respond({ok:false,error:error.message}));
  return true;
});
chrome.windows.onRemoved.addListener(id=>serial(async()=>{
  const {reminderWindowId}=await chrome.storage.session.get('reminderWindowId');
  if(id===reminderWindowId) await chrome.storage.session.remove('reminderWindowId');
}));
