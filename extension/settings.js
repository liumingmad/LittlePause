import {COMPANIONS} from './companions.js';
import {VOICES,normalizeSettings} from './companion-settings.js';
import {searchAvatars,downloadAvatarImage,cropRect} from './avatar-search.js';
import {mountPet} from './pet-scene.js';
import {api,el,button,toast} from './ui.js';

const $=s=>document.querySelector(s);
let draft=normalizeSettings(),lastSaved='',selectedPhoto=null,bitmap=null,nextOffset=null,lastQuery='',searchController=null,imageController=null,searchVersion=0,imageVersion=0,playingId=null,playbackAttempt=0,previewSceneKey=null,saveBusy=false,loading=true;
const audio=$('#voice-preview-audio');
const canvas=$('#crop-canvas'),ctx=canvas.getContext('2d');

function markDirty() {
  if(!loading)$('#save-status').textContent=JSON.stringify(draft)===lastSaved?'设置已保存':'有未保存的修改';
}
function showStatus(text,error=false) {$('#search-status').textContent=text;$('#search-status').classList.toggle('error',error);}
function showSelectedAvatar() {
  const avatar=draft.avatar;
  $('#selected-avatar').hidden=!avatar;
  if(!avatar)return;
  $('#selected-avatar-image').src=avatar.dataUrl;
  $('#selected-avatar-name').textContent=`已选：${avatar.name}`;
  $('#selected-avatar-credit').textContent=`${avatar.author} · ${avatar.license}`;
  $('#selected-avatar-source').href=avatar.sourceUrl;
}
function renderPreview(avatarOverride=null) {
  const mode=draft.avatarMode;
  const id=avatarOverride||mode==='custom'&&draft.avatar?'custom':mode==='builtin'?draft.builtinId:'xiao-zhan';
  const avatar=avatarOverride||draft.avatar;
  const key=`${id}:${draft.voiceId}`;
  if(previewSceneKey!==key){mountPet($('#settings-pet-stage'),id,avatar,VOICES[draft.voiceId].bubble);previewSceneKey=key;}
  else if(id==='custom'){
    $('#settings-pet-stage .pet-portrait').setAttribute('href',avatar.dataUrl);
    $('#settings-pet-stage .pet-scene-heading strong').textContent=avatar.name;
  }
  $('#settings-pet-stage .pet-scene-heading>span:last-child').textContent=mode==='random'?'随机模式':'已自选';
  $('#preview-voice-name').textContent=VOICES[draft.voiceId].name;
}
function renderControls() {
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===draft.avatarMode)));
  document.querySelectorAll('[data-builtin]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.builtin===draft.builtinId)));
  $('#random-note').hidden=draft.avatarMode!=='random';
  $('#builtin-choices').hidden=draft.avatarMode!=='builtin';
  $('#avatar-search-panel').hidden=draft.avatarMode!=='custom';
  document.querySelectorAll('input[name=voice]').forEach(input=>{input.checked=input.value===draft.voiceId;input.closest('.voice-option').classList.toggle('selected',input.checked);});
  $('#voice-volume').value=draft.volume*100;$('#volume-value').textContent=`${Math.round(draft.volume*100)}%`;
  $('#voice-autoplay').checked=draft.autoplay;
  showSelectedAvatar();renderPreview(draft.avatarMode==='custom'&&selectedPhoto&&bitmap?croppedAvatar():null);markDirty();
}
function setPlaying(id) {
  playingId=id;
  document.querySelectorAll('[data-play-voice]').forEach(b=>{b.textContent=b.dataset.playVoice===id?'■':'▷';b.setAttribute('aria-label',`${b.dataset.playVoice===id?'停止':'试听'}${VOICES[b.dataset.playVoice].name}`);});
  $('#preview-voice').textContent=id?'停止试听 ■':'试听声音 ▷';
}
function stopAudio() {playbackAttempt++;audio.pause();audio.currentTime=0;setPlaying(null);}
async function playVoice(id) {
  if(playingId===id){stopAudio();return;}
  stopAudio();const attempt=++playbackAttempt;audio.src=VOICES[id].src;audio.volume=draft.volume;setPlaying(id);
  try {await audio.play();} catch {if(attempt===playbackAttempt){setPlaying(null);toast('语音播放失败，请再试一次');}}
}
audio.addEventListener('ended',()=>setPlaying(null));audio.addEventListener('error',()=>{setPlaying(null);toast('语音加载失败，请重新加载扩展');});

for(const [id,c]of Object.entries(COMPANIONS)) {
  const b=button('','builtin-choice',()=>{draft.builtinId=id;renderControls();});b.dataset.builtin=id;b.setAttribute('aria-pressed','false');const initial=el('span','builtin-initial',c.name[0]);initial.setAttribute('aria-hidden','true');b.append(initial,el('span','',c.name));$('#builtin-choices').append(b);
}
for(const [id,v]of Object.entries(VOICES)) {
  const row=el('div','voice-option');
  const label=el('label','voice-copy-label');label.htmlFor=`voice-${id}`;
  const input=el('input');input.type='radio';input.name='voice';input.id=`voice-${id}`;input.value=id;input.setAttribute('aria-label',v.name);
  const copy=el('span','voice-copy');copy.append(el('strong','',v.name),el('small','',v.character));label.append(copy);
  const play=button('▷','voice-play',()=>playVoice(id));play.dataset.playVoice=id;play.setAttribute('aria-label',`试听${v.name}`);
  input.addEventListener('change',()=>{if(input.checked){draft.voiceId=id;stopAudio();renderControls();}});
  row.addEventListener('click',event=>{if(event.target.closest('button')||event.target.closest('label')||event.target===input)return;input.click();});
  row.append(input,label,play);$('#voice-options').append(row);
}
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{draft.avatarMode=b.dataset.mode;renderControls();}));
$('#voice-volume').addEventListener('input',()=>{draft.volume=Number($('#voice-volume').value)/100;audio.volume=draft.volume;$('#volume-value').textContent=`${Math.round(draft.volume*100)}%`;markDirty();});
$('#voice-autoplay').addEventListener('change',()=>{draft.autoplay=$('#voice-autoplay').checked;markDirty();});
$('#preview-voice').addEventListener('click',()=>playVoice(draft.voiceId));

function renderPhotos(photos) {
  const grid=$('#avatar-results');grid.replaceChildren();
  for(const photo of photos) {
    const b=button('','photo-choice',()=>selectPhoto(photo,b));b.setAttribute('aria-label',`选择照片：${photo.title}`);b.setAttribute('aria-pressed','false');
    const img=el('img');img.src=photo.imageUrl;img.alt=photo.title;img.loading='lazy';img.referrerPolicy='no-referrer';
    img.addEventListener('error',()=>{b.classList.add('is-unavailable');});
    b.append(img,el('span','',photo.title));grid.append(b);
  }
}
async function runSearch(offset=0) {
  const version=++searchVersion;
  searchController?.abort();searchController=new AbortController();
  const query=offset?lastQuery:$('#star-name').value.trim();
  $('#search-avatars').disabled=true;$('#more-avatars').hidden=true;showStatus('正在寻找合适的照片…');
  imageVersion++;imageController?.abort();selectedPhoto=null;$('#crop-panel').hidden=true;
  if(!offset){$('#avatar-results').replaceChildren();lastQuery=query;}
  try {
    const result=await searchAvatars(query,{signal:searchController.signal,offset});
    if(version!==searchVersion)return;
    renderPhotos(result.photos);nextOffset=result.nextOffset;
    $('#more-avatars').hidden=nextOffset===null;
    showStatus(result.photos.length?`找到 ${result.photos.length} 张候选照片，选择后可调整头像范围。`:'这次没有找到可用照片，试试英文名、其他写法，或查看下一批。');
  }catch(e){if(version===searchVersion){showStatus(e.name==='AbortError'||e.name==='TimeoutError'?'搜索超时，请检查网络后重试':e.message==='Failed to fetch'?'暂时连不上图片服务，请检查网络或稍后重试':e.message,true);}}
  finally{if(version===searchVersion)$('#search-avatars').disabled=false;}
}
$('#avatar-search-form').addEventListener('submit',event=>{event.preventDefault();const query=$('#star-name').value.trim();if(!query){showStatus('请输入明星名字',true);return;}void runSearch(0);});
$('#more-avatars').addEventListener('click',()=>{if(nextOffset!==null)void runSearch(nextOffset);});

async function selectPhoto(photo,element) {
  const name=lastQuery;
  const version=++imageVersion;imageController?.abort();imageController=new AbortController();
  $('#use-avatar').disabled=true;$('#crop-panel').hidden=true;showStatus('正在加载照片，请稍等…');
  document.querySelectorAll('.photo-choice').forEach(b=>b.setAttribute('aria-pressed',String(b===element)));
  try {
    const nextBitmap=await downloadAvatarImage(photo.imageUrl,{signal:imageController.signal});
    if(version!==imageVersion){nextBitmap.close();return;}
    bitmap?.close();bitmap=nextBitmap;selectedPhoto={...photo,name};
    $('#crop-zoom').value='1';$('#crop-x').value='50';$('#crop-y').value='35';
    $('#crop-panel').hidden=false;$('#use-avatar').disabled=false;
    const credit=$('#crop-credit');credit.replaceChildren(document.createTextNode(`${photo.author} · ${photo.license} · `));const link=el('a','','原图与许可 ↗');link.href=photo.sourceUrl;link.target='_blank';link.rel='noopener noreferrer';credit.append(link);
    drawCrop();showStatus('调整头像范围，再点击「使用这张头像」。');$('#crop-panel').scrollIntoView({behavior:'smooth',block:'nearest'});
  }catch(e){if(version===imageVersion){selectedPhoto=null;showStatus(e.name==='TimeoutError'?'照片下载超时，请换一张或重试':'照片加载失败，请换一张或检查网络',true);}}
}
function croppedAvatar() {
  return {name:selectedPhoto.name,title:selectedPhoto.title,author:selectedPhoto.author,license:selectedPhoto.license,sourceUrl:selectedPhoto.sourceUrl,dataUrl:canvas.toDataURL('image/png')};
}
function drawCrop() {
  if(!bitmap||!selectedPhoto)return;
  const zoom=Number($('#crop-zoom').value);
  const {sx,sy,size}=cropRect(bitmap.width,bitmap.height,{zoom,x:Number($('#crop-x').value),y:Number($('#crop-y').value)});
  ctx.clearRect(0,0,512,512);ctx.drawImage(bitmap,sx,sy,size,size,0,0,512,512);$('#zoom-value').textContent=`${zoom.toFixed(1)}×`;
  renderPreview(croppedAvatar());
  $('#save-status').textContent='头像预览未应用，请点击「使用这张头像」';
}
for(const id of ['crop-zoom','crop-x','crop-y'])$('#'+id).addEventListener('input',drawCrop);
$('#use-avatar').addEventListener('click',()=>{if(!selectedPhoto||!bitmap)return;const avatar=croppedAvatar();if(avatar.dataUrl.length>1500000){toast('头像太大，请缩小裁切范围后重试');return;}draft.avatar=avatar;draft.avatarMode='custom';showSelectedAvatar();markDirty();renderPreview();toast('头像已选好，保存设置后生效');});

async function save(preview=false) {
  if(saveBusy||loading)return;
  saveBusy=true;$('#save-settings').disabled=true;$('#save-preview').disabled=true;
  try {
    if(draft.avatarMode==='custom'&&selectedPhoto&&bitmap&&draft.avatar?.dataUrl!==canvas.toDataURL('image/png'))throw new Error('请先点击「使用这张头像」，再保存设置');
    const snapshot=structuredClone(draft),snapshotText=JSON.stringify(snapshot);
    const saved=await api('saveCompanionSettings',{settings:snapshot});lastSaved=JSON.stringify(saved);if(JSON.stringify(draft)===snapshotText)draft=saved;renderControls();markDirty();toast('喝水伙伴和语音已更新');
    if(preview)await api('preview',{type:'water'});
  }catch(e){$('#save-status').textContent=e.message;toast(e.message);}
  finally{saveBusy=false;$('#save-settings').disabled=false;$('#save-preview').disabled=false;}
}
$('#save-settings').addEventListener('click',()=>save());$('#save-preview').addEventListener('click',()=>save(true));
window.addEventListener('pagehide',()=>{stopAudio();searchController?.abort();imageController?.abort();bitmap?.close();});
window.addEventListener('beforeunload',event=>{if(!loading&&JSON.stringify(draft)!==lastSaved){event.preventDefault();event.returnValue='';}});
try {draft=await api('getCompanionSettings');lastSaved=JSON.stringify(draft);loading=false;renderControls();$('#save-status').textContent='设置保存在这台电脑上';}
catch(e){$('#save-status').textContent=e.message;toast(e.message);$('#save-settings').disabled=true;$('#save-preview').disabled=true;}
