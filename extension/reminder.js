import {TYPES,appearance,dayKey} from './core.js';
import {icon,api,toast} from './ui.js';
import {COMPANIONS,isCompanion,pickCompanion,companionFor} from './companions.js';
import {mountPet,setPetSpeech} from './pet-scene.js';
import {normalizeSettings,resolveCompanionId,narrationFor} from './companion-settings.js';
import {createNarrationPlayer} from './narration-player.js';

const $=selector=>document.querySelector(selector);
const query=new URLSearchParams(location.search);
const preview=query.get('preview');
const isPreview=Object.hasOwn(TYPES,preview||'');
const previewId=query.get('reminder');
let previewCompanion=isPreview && isCompanion(query.get('companion'))?query.get('companion'):null;
const previewFallback=pickCompanion();
let state,current,busy=false,activeSceneKey=null,activeVoice=null,activeAutoplay=null,narrationAttempt=0;
let settings=normalizeSettings();
const audio=$('#pet-audio');
const narrator=createNarrationPlayer(audio,{
  onState:state=>{const b=$('#play-narration');b.textContent=state==='playing'?'♪ 正在播放':state==='ended'?'▷ 再听一次':'▷ 播放旁白';b.classList.toggle('is-playing',state==='playing');},
  onError:(error,{automatic})=>{if(!automatic)toast(error.message);}
});
const tags={water:'HYDRATE & FEEL GOOD',meal:'SLOW DOWN & ENJOY',stretch:'MOVE A LITTLE, FEEL BETTER',work:'A GOOD DAY, WELL SPENT',custom:'MAKE TIME FOR YOURSELF'};
$('#close-reminder').innerHTML=icon('close',20);

async function narrate(automatic=false) {
  if(!current || current.type!=='water') return;
  const attempt=++narrationAttempt;
  try {
    await narrator.play(settings,{automatic});
  } catch (error) {
    // Browsers may require a click before playing sound. The same local recording
    // remains available via the visible narration button, without remote TTS.
    if(attempt===narrationAttempt){$('#play-narration').textContent='▷ 播放旁白';$('#play-narration').classList.remove('is-playing');if(!automatic) toast(error.message);}
  }
}
function stopNarration(){narrationAttempt++;narrator.stop();$('#play-narration').textContent='▷ 播放旁白';$('#play-narration').classList.remove('is-playing');}
$('#play-narration').addEventListener('click',()=>narrate());
$('#switch-pet').addEventListener('click',()=>{
  if(!isPreview) return;
  const choices=settings.avatar?['custom','xiao-zhan','wang-yibo']:Object.keys(COMPANIONS);
  const shown=resolveCompanionId(settings,previewFallback,previewCompanion);
  previewCompanion=choices[(choices.indexOf(shown)+1)%choices.length];
  render();
});

function renderPet(type,companion) {
  const water=type==='water';
  $('.scene').classList.toggle('has-pet',water);
  $('#scene-art').hidden=water;
  $('#pet-stage').hidden=!water;
  $('#pet-toolbar').hidden=!water;
  $('#pet-credits').hidden=!water;
  $('#pet-settings').hidden=!water;
  $('#avatar-source').hidden=!water||companion!=='custom'||settings.avatar?.sourceProvider==='upload';
  if(water&&companion==='custom'&&settings.avatar.sourceProvider!=='upload'){
    $('#avatar-source').href=settings.avatar.sourceUrl;
    $('#avatar-source').title=`${settings.avatar.author} · ${settings.avatar.license}`;
  }
  $('#confirmation-note').hidden=!water;
  $('#switch-pet').hidden=!isPreview;
  if(!water) {
    activeSceneKey=null;
    stopNarration();activeVoice=null;
    return;
  }
  const narration=narrationFor(settings),voiceKey=`${settings.voiceId}:${narration.text}:${narration.custom}`;
  const key=`${current.id}:${companion}:${companion==='custom'?settings.avatar.dataUrl:''}`;
  const changed=activeSceneKey!==key||activeVoice!==voiceKey;
  const turnedOffAutoplay=activeAutoplay===true&&!settings.autoplay;
  activeAutoplay=settings.autoplay;
  if(activeSceneKey!==key) {
    activeSceneKey=key;
    mountPet($('#pet-stage'),companion,settings.avatar,narration.bubble);
  }
  $('#pet-stage .pet-scene-heading>span:last-child').textContent=isPreview&&previewCompanion?'预览伙伴':settings.avatarMode==='random'?'随机登场':'我的选择';
  setPetSpeech($('#pet-stage'),narration.bubble);
  $('.pet-narration').textContent=`旁白：${narration.bubble}`;$('.pet-narration').title=narration.text;
  $('#play-narration').setAttribute('aria-label',`播放旁白：${narration.bubble}`);
  narrator.setVolume(settings.volume);
  if(changed){stopNarration();activeVoice=voiceKey;void narrate(true);}
  else if(turnedOffAutoplay)stopNarration();
}

function render(){
  current=isPreview?{id:'preview',type:preview,title:preview==='custom'?'给自己一点时间':TYPES[preview].label,message:TYPES[preview].message,scheduledAt:Date.now()}:state.pending[0];
  if(isPreview && previewId){
    const saved=state.reminders.find(r=>r.id===previewId);
    if(saved) current={...current,...saved,scheduledAt:saved.nextAt||Date.now()};
  }
  if(!current){stopNarration();window.close();return;}
  const info=appearance(current);
  const type=current.type;
  const companion=resolveCompanionId(settings,isPreview?previewFallback:companionFor(current),isPreview?previewCompanion:null);
  document.body.className=`reminder-page theme-${type}`;
  $('#reminder-title').textContent=type==='water'?'叮咚，补水时刻到':info.title;
  const petMessage=`${companion==='custom'?settings.avatar.name:COMPANIONS[companion].name}把水杯递到你面前，由你手动确认加水。`;
  $('#reminder-message').textContent=type==='water'&&(!current.message||current.message===TYPES.water.message)?petMessage:info.message;
  $('#scene-art').src=`assets/${info.art}.svg`;
  $('#scene-art').alt=`${TYPES[type].label}主题插画`;
  $('#scene-tag').textContent=tags[type];
  $('#scene-icon').innerHTML=icon(type,18);
  $('#complete').replaceChildren(document.createTextNode(type==='water'?'确认喝水 · +250 ml':info.action));
  $('#complete').insertAdjacentHTML('beforeend',icon('check',18));
  $('#preview-tag').hidden=!isPreview;
  $('#confirmation-note').textContent=isPreview?'预览不会增加饮水量 · 正式提醒需手动确认':'本轮仅可确认一次 · 确认后首页水位才会上升';
  $('#queue-label').textContent=!isPreview&&state.pending.length>1?`还有 ${state.pending.length-1} 条提醒等着你`:'小小的照顾，刚刚好。';
  let label,value,note,progress;
  if(type==='water'){
    const ml=state.water.date===dayKey()?state.water.ml:0;
    label='今日饮水';value=`${ml.toLocaleString()} / 2,000 ml`;
    note='动画仅作陪伴，不会自动增加饮水记录';progress=Math.min(100,ml/2000*100);
  } else if(type==='meal'){label='好好吃饭';value='专心享用这一餐';note='暂时离开屏幕，尝尝生活的味道';progress=65;}
  else if(type==='stretch'){label='给身体放个小假';value='2 分钟的舒展';note='转转肩颈，走动一下，看看远处';progress=45;}
  else if(type==='work'){label='今天的工作，也要有仪式感';value=new Date(current.scheduledAt).getHours()<12?'从容开始，记得打卡':'收好工作，记得打卡';note='提醒完成后，请到公司的考勤系统打卡';progress=80;}
  else{label='属于你的片刻';value=current.title;note='把心放在眼前这件小事上';progress=50;}
  $('#detail-label').textContent=label;$('#detail-value').textContent=value;
  $('#detail-note').textContent=note;$('#detail-progress').style.width=`${progress}%`;
  renderPet(type,companion);
}
async function act(action){
  if(busy||!current)return;
  if(isPreview){stopNarration();window.close();return;}
  busy=true;
  document.querySelectorAll('.reminder-actions button').forEach(b=>b.disabled=true);
  try{state=await api(action,{id:current.id});render();}
  catch(e){toast(e.message);}
  finally{busy=false;document.querySelectorAll('.reminder-actions button').forEach(b=>b.disabled=false);}
}
$('#complete').addEventListener('click',()=>act('complete'));
$('#snooze').addEventListener('click',()=>act('snooze'));
$('#close-reminder').addEventListener('click',()=>act('dismiss'));
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area!=='local')return;
  if(changes.companionSettings)settings=normalizeSettings(changes.companionSettings.newValue);
  if(changes.state?.newValue)state=changes.state.newValue;
  if(state&&(changes.state||changes.companionSettings))render();
});
window.addEventListener('pagehide',stopNarration);
try{[state,settings]=await Promise.all([api('get'),api('getCompanionSettings')]);render();}
catch(e){$('#reminder-message').textContent=e.message;toast(e.message);}
