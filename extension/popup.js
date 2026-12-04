import {TYPES,dayKey,scheduleLabel,formatNext} from './core.js';
import {icon,el,button,api,toast} from './ui.js';
const $=s=>document.querySelector(s);
let state,filter='all',editingId=null,selectedType='water',deletingId=null,splashTimer=null;
$('#brand-icon').innerHTML=icon('leaf',18);
$('#plus-icon').innerHTML=icon('plus',14);
$('#footer-leaf').innerHTML=icon('leaf',12);
$('.footer-version').textContent=`MADE FOR YOUR EVERYDAY · ${chrome.runtime.getManifest().version}`;
$('#cancel-editor').innerHTML=icon('close',16);
$('#delete-badge').innerHTML=icon('alert',22);
$('#today').textContent=new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'}).replace('星期',' / 星期');

async function run(action,extra,success) {
  try {
    state=await api(action,extra);
    render();
    if(success)toast(success);
    return true;
  } catch(e) {
    toast(e.message);
    return false;
  }
}

function syncPresets() {
  const intervalVal=String(Number($('#interval').value));
  document.querySelectorAll('#interval-presets [data-interval]').forEach(b=>{
    b.classList.toggle('is-active',b.dataset.interval===intervalVal);
  });
  const times=new Set($('#times').value.split(/[,，、]/).map(t=>t.trim()).filter(Boolean));
  document.querySelectorAll('#daily-presets [data-time]').forEach(b=>{
    b.classList.toggle('is-active',times.has(b.dataset.time));
  });
  const checked=[...document.querySelectorAll('#days input:checked')].map(n=>Number(n.value)).sort().join(',');
  document.querySelectorAll('[data-day-preset]').forEach(b=>{
    const active=(b.dataset.dayPreset==='everyday'&&checked==='0,1,2,3,4,5,6')||(b.dataset.dayPreset==='workdays'&&checked==='1,2,3,4,5');
    b.classList.toggle('is-active',active);
  });
}

function render() {
  if(!state)return;
  const ml=state.water.date===dayKey()?state.water.ml:0;
  $('#homepage-water-fill').style.transform=`translateY(${-76*Math.min(1,ml/2000)}px)`;
  $('#homepage-cup').setAttribute('aria-label',`今日饮水 ${ml} 毫升，目标 2000 毫升`);
  $('#water-ml').textContent=ml.toLocaleString();
  $('#water-cups').textContent=`${Math.floor(ml/250)} / 8 杯`;
  $('#water-progress').style.width=`${Math.min(100,ml/2000*100)}%`;
  $('#water-card').classList.toggle('is-goal-reached',ml>=2000);
  $('#total-count').textContent=state.reminders.length;
  const enabled=state.reminders.filter(r=>r.enabled).length;
  $('#list-summary').textContent=`${enabled} 个进行中 · 小小提醒，慢慢养成习惯`;
  $('#pending').hidden=!state.pending.length;
  $('#pending').textContent=`有 ${state.pending.length} 条待处理提醒，点击查看 →`;
  const list=$('#reminder-list');
  list.replaceChildren();
  if(filter==='history') {
    for(const h of state.history.slice(0,40)) {
      const row=el('article','history-row');
      const badge=el('span',`type-icon ${h.type}`);badge.innerHTML=icon(h.type,17);
      const copy=el('div','history-copy');
      copy.append(el('strong','',h.title),el('small','',new Date(h.finishedAt).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})));
      row.append(badge,copy,el('span',`history-status ${h.status==='complete'?'done':''}`,h.status==='complete'?'已完成':'已略过'));
      list.append(row);
    }
    if(!state.history.length)list.append(el('p','empty','还没有提醒记录，慢慢来就好。'));
    return;
  }
  const rows=state.reminders.filter(r=>filter==='all'||(filter==='active'?r.enabled:!r.enabled));
  for(const r of rows) {
    const row=el('article',`reminder-row ${r.enabled?'':'is-paused'}`);
    row.dataset.type=r.type;
    const header=el('div','row-main');
    const symbol=el('span',`type-icon ${r.type}`);symbol.innerHTML=icon(r.type,19);
    const copy=button('','row-copy',()=>openEditor(r));
    copy.append(el('strong','',r.title),el('span','',scheduleLabel(r)));
    const toggle=button('',`toggle ${r.enabled?'on':''}`,()=>run('toggle',{id:r.id}));
    toggle.setAttribute('role','switch');
    toggle.setAttribute('aria-checked',String(r.enabled));
    toggle.setAttribute('aria-label',`${r.enabled?'暂停':'启用'}${r.title}`);
    toggle.innerHTML='<span></span>';
    header.append(symbol,copy,toggle);
    const bottom=el('div','row-bottom');
    const next=el('span','next-time');next.innerHTML=icon('clock',11);
    next.append(document.createTextNode(r.enabled?`下次 ${formatNext(r.nextAt)}`:r.mode==='once'&&r.at<Date.now()?'已结束':'已暂停'));
    const actions=el('div','row-actions');
    const preview=button('预览','preview-button',()=>run('preview',{type:r.type,id:r.id}));preview.title='预览提醒弹窗';
    const edit=button('','mini-button',()=>openEditor(r));edit.innerHTML=icon('edit',13);edit.setAttribute('aria-label',`编辑${r.title}`);
    const remove=button('','mini-button',()=>{deletingId=r.id;$('#delete-dialog').showModal();});remove.innerHTML=icon('trash',13);remove.setAttribute('aria-label',`删除${r.title}`);
    actions.append(preview,edit,remove);
    bottom.append(next,actions);
    row.append(header,bottom);
    list.append(row);
  }
  if(!rows.length)list.append(el('p','empty',filter==='paused'?'还没有暂停的提醒。':'这里还空着，添加一个小小提醒吧。'));
}

for(const [type,info]of Object.entries(TYPES)) {
  const b=button('',`type-choice ${type}`,()=>chooseType(type,true));
  b.dataset.type=type;b.innerHTML=icon(type,18);b.append(el('span','',type==='work'?'打卡':info.label));
  $('#type-picker').append(b);
}
for(let i=0;i<7;i++){
  const day=(i+1)%7;
  const label=el('label','day-option');
  const input=el('input');input.type='checkbox';input.value=day;input.checked=true;
  input.addEventListener('change',syncPresets);
  label.append(input,el('span','','一二三四五六日'[i]));
  $('#days').append(label);
}

function chooseType(type,fill=false){
  selectedType=type;
  document.querySelectorAll('.type-choice').forEach(b=>{
    b.classList.toggle('selected',b.dataset.type===type);
    b.setAttribute('aria-pressed',String(b.dataset.type===type));
  });
  if(fill&&!editingId){
    $('#title').value=type==='custom'?'':type==='work'?'上 / 下班打卡':`提醒${TYPES[type].label}`;
    $('#message').value=TYPES[type].message;
    $('#mode').value=type==='meal'||type==='work'?'daily':'interval';
    $('#times').value=type==='work'?'09:00, 18:00':'11:40';
    $('#interval').value=type==='stretch'?45:60;
    document.querySelectorAll('#days input').forEach(i=>i.checked=type!=='work'||![0,6].includes(Number(i.value)));
    updateFields();
  }
}

function updateFields(){
  const mode=$('#mode').value;
  $('#interval-fields').hidden=mode!=='interval';
  $('#daily-fields').hidden=mode!=='daily';
  $('#once-fields').hidden=mode!=='once';
  $('#days-field').hidden=mode==='once';
  for(const id of ['interval-fields','daily-fields','once-fields','days-field']){
    $('#'+id).querySelectorAll('input').forEach(input=>input.disabled=$('#'+id).hidden);
  }
  syncPresets();
}

function openEditor(r){
  editingId=r?.id||null;
  $('#reminder-form').reset();
  $('#form-error').hidden=true;
  $('#editor-title').textContent=r?'编辑提醒':'新增提醒';
  chooseType(r?.type||'water',!r);
  if(r){
    $('#title').value=r.title;$('#message').value=r.message;$('#mode').value=r.mode;
    $('#interval').value=r.interval||60;$('#start').value=r.start||'09:00';$('#end').value=r.end||'18:00';
    $('#times').value=(r.times||['11:40']).join(', ');
    if(r.at){const d=new Date(r.at);$('#at').value=`${dayKey(r.at)}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;}
    document.querySelectorAll('#days input').forEach(i=>i.checked=(r.days||[]).includes(Number(i.value)));
  }else{
    const d=new Date(Date.now()+5*60000);
    $('#at').value=`${dayKey(d.getTime())}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
  }
  updateFields();
  $('#editor').showModal();
}

$('#interval-presets').addEventListener('click',e=>{
  const b=e.target.closest('[data-interval]');if(!b)return;
  $('#interval').value=b.dataset.interval;syncPresets();
});
$('#daily-presets').addEventListener('click',e=>{
  const b=e.target.closest('[data-time]');if(!b)return;
  const t=b.dataset.time;
  const list=$('#times').value.split(/[,，、]/).map(s=>s.trim()).filter(Boolean);
  const next=list.includes(t)?list.filter(x=>x!==t):[...list,t];
  next.sort();
  $('#times').value=next.join(', ');
  syncPresets();
});
document.querySelectorAll('[data-day-preset]').forEach(b=>b.addEventListener('click',()=>{
  const workdays=b.dataset.dayPreset==='workdays';
  document.querySelectorAll('#days input').forEach(i=>i.checked=!workdays||![0,6].includes(Number(i.value)));
  syncPresets();
}));
$('#interval').addEventListener('input',syncPresets);
$('#times').addEventListener('input',syncPresets);
$('#mode').addEventListener('change',updateFields);
$('#cancel-editor').addEventListener('click',()=>$('#editor').close());
$('#add-reminder').addEventListener('click',()=>openEditor());
$('#open-settings').addEventListener('click',()=>chrome.tabs.create({url:chrome.runtime.getURL('settings.html')}));
$('#add-water').addEventListener('click',async()=>{
  if(await run('water',{},'已记录一杯水，慢慢喝。')){
    const card=$('#water-card');
    card.classList.remove('is-splashing');
    void card.offsetWidth;
    card.classList.add('is-splashing');
    clearTimeout(splashTimer);
    splashTimer=setTimeout(()=>card.classList.remove('is-splashing'),750);
  }
});
$('#pending').addEventListener('click',()=>run('openPending'));
$('#cancel-delete').addEventListener('click',()=>$('#delete-dialog').close());
$('#confirm-delete').addEventListener('click',async()=>{if(await run('delete',{id:deletingId},'提醒已删除'))$('#delete-dialog').close();});
document.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{
  filter=b.dataset.filter;
  document.querySelectorAll('[data-filter]').forEach(n=>{n.classList.toggle('selected',n===b);n.setAttribute('aria-pressed',String(n===b));});
  render();
}));
$('#reminder-form').addEventListener('submit',async event=>{
  event.preventDefault();$('#save-reminder').disabled=true;$('#form-error').hidden=true;
  const reminder={type:selectedType,title:$('#title').value,message:$('#message').value,mode:$('#mode').value,interval:Number($('#interval').value),start:$('#start').value,end:$('#end').value,times:$('#times').value.split(/[,，、]/).map(t=>t.trim()).filter(Boolean),days:[...document.querySelectorAll('#days input:checked')].map(n=>Number(n.value)),at:new Date($('#at').value).getTime(),enabled:editingId?state.reminders.find(r=>r.id===editingId)?.enabled:true};
  try{state=await api('save',{id:editingId,reminder});render();$('#editor').close();toast(editingId?'提醒已更新':'新的小小提醒，安排好了。');}
  catch(e){$('#form-error').textContent=e.message;$('#form-error').hidden=false;}
  finally{$('#save-reminder').disabled=false;}
});
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.state?.newValue){state=changes.state.newValue;render();}});
await run('get');
setInterval(()=>run('get'),60000);
