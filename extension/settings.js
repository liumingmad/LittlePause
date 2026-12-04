import {COMPANIONS} from './companions.js';
import {VOICES,normalizeSettings,narrationFor} from './companion-settings.js';
import {searchAvatars,downloadAvatarImage,cropRect,SEARCH_SOURCES} from './avatar-search.js';
import {decodeUpload,uploadName} from './avatar-upload.js';
import {mountPet,setPetSpeech} from './pet-scene.js';
import {createNarrationPlayer,localChineseVoices,chooseLocalVoice} from './narration-player.js';
import {removeHeadBackground,closeCutoutWorker} from './head-cutout.js';
import {api,el,icon,button,toast} from './ui.js';

const $=s=>document.querySelector(s);
let draft=normalizeSettings(),lastSaved='',selectedPhoto=null,bitmap=null,nextOffset=null,lastQuery='',searchController=null,imageController=null,searchVersion=0,imageVersion=0,playingId=null,playbackAttempt=0,previewSceneKey=null,saveBusy=false,loading=true;
const audio=$('#voice-preview-audio');
const narrator=createNarrationPlayer(audio,{onState:state=>{if(['idle','ended','error'].includes(state))setPlaying(null);},onError:error=>toast(error.message)});
let hintVersion=0;
const canvas=$('#crop-canvas'),ctx=canvas.getContext('2d');
const cropSource=document.createElement('canvas');cropSource.width=cropSource.height=512;
const sourceCtx=cropSource.getContext('2d');
let cutoutVersion=0,cutoutReadyVersion=-1,cutoutTimer=null,cutoutBusy=false,cutoutNeedsRun=false;
let lastProvider='auto';
let activeTab='random',avatarLibrary=[];

document.querySelectorAll('[data-icon]').forEach(n=>{n.innerHTML=icon(n.dataset.icon,14);});
$('#upload-symbol').innerHTML=icon('upload',20);
$('#replay-preview').innerHTML=icon('refresh',13);

function markDirty() {
  if(loading)return;
  const dirty=JSON.stringify(draft)!==lastSaved;
  $('#save-status').textContent=dirty?'有未保存的修改':'设置已保存';
  $('#settings-savebar').classList.toggle('is-dirty',dirty);
}

function showStatus(text,error=false) {
  $('#search-status').textContent=text;
  $('#search-status').classList.toggle('error',error);
}

function showSelectedAvatar() {
  const avatar=draft.avatar;
  $('#selected-avatar').hidden=!avatar||draft.avatarMode!=='custom';
  if(!avatar)return;
  $('#selected-avatar-image').src=avatar.dataUrl;
  $('#selected-avatar-name').textContent=`已选：${avatar.name}`;
  $('#selected-avatar-credit').textContent=`${avatar.author} · ${avatar.license}`;
  $('#selected-avatar-source').hidden=avatar.sourceProvider==='upload';
  if(avatar.sourceUrl)$('#selected-avatar-source').href=avatar.sourceUrl;else $('#selected-avatar-source').removeAttribute('href');
  $('#selected-avatar-source').textContent=avatar.sourceProvider==='360'?'查看图片来源 ↗':'查看原图与许可 ↗';
  $('#remove-saved-background').hidden=avatar.backgroundRemoved===true;
}

function renderPreview(avatarOverride=null) {
  const mode=draft.avatarMode;
  const id=avatarOverride||mode==='custom'&&draft.avatar?'custom':mode==='builtin'?draft.builtinId:'xiao-zhan';
  const avatar=avatarOverride||draft.avatar;
  const speech=narrationFor(draft).bubble;
  const key=`${id}:${draft.voiceId}:${avatar?.backgroundRemoved===true}`;
  if(previewSceneKey!==key){mountPet($('#settings-pet-stage'),id,avatar,speech);previewSceneKey=key;}
  else if(id==='custom'){
    $('#settings-pet-stage .pet-portrait').setAttribute('href',avatar.dataUrl);
    $('#settings-pet-stage .pet-scene-heading strong').textContent=avatar.name;
  }
  setPetSpeech($('#settings-pet-stage'),speech);
  $('#settings-pet-stage .pet-scene-heading>span:last-child').textContent=mode==='random'?'随机模式':'已自选';
  $('#preview-voice-name').textContent=VOICES[draft.voiceId].name;
}

function renderControls() {
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===activeTab)));
  renderFixedChoices();
  $('#random-note').hidden=activeTab!=='random';
  $('#fixed-panel').hidden=activeTab!=='builtin';
  $('#avatar-search-panel').hidden=activeTab!=='custom';
  $('#avatar-upload-panel').hidden=activeTab!=='upload';
  $('#search-status').hidden=!['custom','upload'].includes(activeTab);
  document.querySelectorAll('input[name=voice]').forEach(input=>{
    input.checked=input.value===draft.voiceId;
    input.closest('.voice-option').classList.toggle('selected',input.checked);
  });
  $('#voice-volume').value=draft.volume*100;
  $('#volume-value').textContent=`${Math.round(draft.volume*100)}%`;
  $('#voice-autoplay').checked=draft.autoplay;
  $('#narration-text').value=draft.narrationText;
  $('#narration-text').placeholder=VOICES[draft.voiceId].text;
  updateNarrationHint();
  showSelectedAvatar();
  renderPreview(['custom','upload'].includes(activeTab)&&selectedPhoto&&bitmap&&cutoutReadyVersion===cutoutVersion?croppedAvatar():null);
  markDirty();
}

function setPlaying(id) {
  playingId=id;
  document.querySelectorAll('[data-play-voice]').forEach(b=>{
    const active=b.dataset.playVoice===id;
    b.textContent=active?'■':'▷';
    b.classList.toggle('is-playing',active);
    b.closest('.voice-option')?.classList.toggle('is-playing',active);
    b.setAttribute('aria-label',`${active?'停止':'试听'}${VOICES[b.dataset.playVoice].name}`);
  });
  const pv=$('#preview-voice');
  pv.textContent=id?'停止试听 ■':'试听声音 ▷';
  pv.classList.toggle('is-playing',Boolean(id));
}

function stopAudio() {playbackAttempt++;narrator.stop();setPlaying(null);}

async function playVoice(id) {
  if(playingId===id){stopAudio();return;}
  stopAudio();const attempt=++playbackAttempt;
  try {
    const started=narrator.play(draft,{voiceId:id});
    setPlaying(id);
    if(!await started&&attempt===playbackAttempt)setPlaying(null);
  } catch(e){
    if(attempt===playbackAttempt){setPlaying(null);toast(e.message);}
  }
}

async function updateNarrationHint(){
  const version=++hintVersion;$('#narration-count').textContent=`${draft.narrationText.length}/40`;
  if(!narrationFor(draft).custom){$('#narration-status').textContent='留空时使用所选声音的默认台词和离线录音。';return;}
  $('#narration-status').textContent='正在检查本机中文音色…';
  const voice=chooseLocalVoice(await localChineseVoices(),draft.voiceId);if(version!==hintVersion)return;
  $('#narration-status').textContent=voice?`自定义台词将由本机语音「${voice.name}」朗读，不上传文案。`:'当前没有可用的本机中文语音，请安装中文音色，或恢复默认台词。';
}

$('#narration-text').addEventListener('input',()=>{draft.narrationText=$('#narration-text').value;stopAudio();renderPreview();markDirty();updateNarrationHint();});
$('#reset-narration').addEventListener('click',()=>{draft.narrationText='';stopAudio();renderControls();});

function buildBuiltinThumb(id,c) {
  const wrap=el('span','builtin-thumb');wrap.setAttribute('aria-hidden','true');
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox',c.viewBox);
  svg.setAttribute('preserveAspectRatio','xMidYMid slice');
  svg.classList.add('builtin-thumb-svg');
  const defs=document.createElementNS(ns,'defs');
  const clip=document.createElementNS(ns,'clipPath');
  clip.id=`thumb-clip-${id}`;
  const path=document.createElementNS(ns,'path');
  path.setAttribute('d',c.outline);
  clip.append(path);
  defs.append(clip);
  const img=document.createElementNS(ns,'image');
  img.setAttribute('href',c.portrait);
  img.setAttribute('x','0');
  img.setAttribute('y','0');
  img.setAttribute('width',String(c.width));
  img.setAttribute('height',String(c.height));
  img.setAttribute('clip-path',`url(#thumb-clip-${id})`);
  svg.append(defs,img);
  wrap.append(svg);
  return wrap;
}

function renderFixedChoices() {
  const grid=$('#builtin-choices');grid.replaceChildren();
  for(const [id,c]of Object.entries(COMPANIONS)) {
    const b=button('','builtin-choice',()=>{draft.avatarMode='builtin';draft.builtinId=id;resetEditor();renderControls();});
    b.dataset.builtin=id;b.setAttribute('aria-label',c.name);
    b.setAttribute('aria-pressed',String(draft.avatarMode==='builtin'&&draft.builtinId===id));
    const thumb=buildBuiltinThumb(id,c);
    const copy=el('span','fixed-copy');copy.append(el('strong','',c.name),el('small','','内置伙伴'));
    b.append(thumb,copy);grid.append(b);
  }
  for(const {id,avatar}of avatarLibrary){
    const b=button('','builtin-choice saved-choice',()=>{resetEditor();draft.avatar=structuredClone(avatar);draft.avatarMode='custom';renderControls();});
    b.dataset.savedAvatar=id;b.setAttribute('aria-label',`选择固定伙伴：${avatar.name}`);
    b.setAttribute('aria-pressed',String(draft.avatarMode==='custom'&&draft.avatar?.dataUrl===avatar.dataUrl));
    const img=el('img');img.src=avatar.dataUrl;img.alt='';
    const copy=el('span','fixed-copy');copy.append(el('strong','',avatar.name),el('small','',avatar.sourceProvider==='upload'?'本地上传':'搜索收藏'));
    b.append(img,copy);grid.append(b);
  }
  $('#saved-avatar-count').textContent=`${avatarLibrary.length} 位已保存`;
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

function resetEditor(){imageVersion++;imageController?.abort();cancelCutout();selectedPhoto=null;bitmap?.close();bitmap=null;$('#crop-panel').hidden=true;}

document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{
  activeTab=b.dataset.mode;resetEditor();searchVersion++;searchController?.abort();$('#search-avatars').disabled=false;
  if(activeTab==='random')draft.avatarMode='random';
  else if(activeTab==='builtin'){if(draft.avatarMode!=='custom'||!draft.avatar)draft.avatarMode='builtin';}
  if(activeTab==='upload')showStatus('选择一张本地照片，裁切后保存到固定伙伴。');
  if(activeTab==='custom')showStatus('输入名字，找一张喜欢的照片。');
  renderControls();
}));

$('#voice-volume').addEventListener('input',()=>{draft.volume=Number($('#voice-volume').value)/100;narrator.setVolume(draft.volume);$('#volume-value').textContent=`${Math.round(draft.volume*100)}%`;markDirty();});
$('#voice-autoplay').addEventListener('change',()=>{draft.autoplay=$('#voice-autoplay').checked;markDirty();});
$('#preview-voice').addEventListener('click',()=>playVoice(draft.voiceId));
$('#replay-preview').addEventListener('click',()=>{previewSceneKey=null;renderPreview(['custom','upload'].includes(activeTab)&&selectedPhoto&&bitmap&&cutoutReadyVersion===cutoutVersion?croppedAvatar():null);});

function renderPhotos(photos) {
  const grid=$('#avatar-results');grid.replaceChildren();
  for(const photo of photos) {
    const b=button('','photo-choice',()=>selectPhoto(photo,b));b.setAttribute('aria-label',`选择照片：${photo.title}`);b.setAttribute('aria-pressed','false');
    const img=el('img');img.crossOrigin='anonymous';img.src=photo.imageUrl;img.alt=photo.title;img.loading='lazy';img.referrerPolicy='no-referrer';
    img.addEventListener('error',()=>{b.classList.add('is-unavailable');});
    b.append(img,el('span','',photo.title));grid.append(b);
  }
}

async function runSearch(offset=0) {
  const version=++searchVersion;
  searchController?.abort();searchController=new AbortController();
  const query=offset?lastQuery:$('#star-name').value.trim();
  $('#search-avatars').disabled=true;$('#more-avatars').hidden=true;showStatus('正在寻找合适的照片…');
  $('#search-source').hidden=true;
  imageVersion++;imageController?.abort();cancelCutout();selectedPhoto=null;$('#crop-panel').hidden=true;
  if(!offset){$('#avatar-results').replaceChildren();lastQuery=query;}
  try {
    const result=await searchAvatars(query,{signal:searchController.signal,offset,provider:offset?lastProvider:'auto',onProgress:event=>{
      if(version!==searchVersion)return;
      showStatus(event.stage==='checking'?'正在检测国际图库连接并搜索…':event.stage==='checking-images'?'正在检查图片能否下载…':event.fallback?'国际图库暂时无法连接，正在切换国内图片搜索…':'正在从国内来源寻找照片…');
    }});
    if(version!==searchVersion)return;
    renderPhotos(result.photos);nextOffset=result.nextOffset;lastProvider=result.provider;
    $('#search-source').hidden=false;$('#search-source').dataset.provider=result.provider;
    $('#search-source').textContent=`来源：${SEARCH_SOURCES[result.provider]}${result.fallback?' · 已自动切换国内来源':''}`;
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
  cancelCutout();selectedPhoto=null;
  $('#use-avatar').disabled=true;$('#crop-panel').hidden=true;showStatus('正在加载照片，请稍等…');
  document.querySelectorAll('.photo-choice').forEach(b=>b.setAttribute('aria-pressed',String(b===element)));
  try {
    const nextBitmap=await downloadAvatarImage(photo.imageUrl,{signal:imageController.signal});
    if(version!==imageVersion){nextBitmap.close();return;}
    bitmap?.close();bitmap=nextBitmap;selectedPhoto={...photo,name};
    $('#crop-zoom').value='1';$('#crop-x').value='50';$('#crop-y').value='35';
    $('#crop-panel').hidden=false;
    const credit=$('#crop-credit');credit.replaceChildren(document.createTextNode(`${photo.author} · ${photo.license} · `));
    const link=el('a','',photo.sourceProvider==='360'?'图片来源 ↗':'原图与许可 ↗');link.href=photo.sourceUrl;link.target='_blank';link.rel='noopener noreferrer';credit.append(link);
    drawCrop();showStatus('调整头像范围，再点击「使用这张头像」。');$('#crop-panel').scrollIntoView({behavior:'smooth',block:'nearest'});
  }catch(e){if(version===imageVersion){selectedPhoto=null;showStatus(e.name==='TimeoutError'?'照片下载超时，请换一张或重试':'照片加载失败，请换一张或检查网络',true);}}
}

async function handleUploadFile(file) {
  if(!file)return;
  resetEditor();const version=imageVersion;
  showStatus('正在读取本地图片…');
  try {
    const next=await decodeUpload(file);if(version!==imageVersion){next.close();return;}
    bitmap=next;$('#upload-name').value=uploadName(file.name);
    selectedPhoto={name:$('#upload-name').value,title:file.name.slice(0,300),sourceProvider:'upload',sourceUrl:'',author:'本地上传',license:'仅保存在本机'};
    $('#crop-zoom').value='1';$('#crop-x').value='50';$('#crop-y').value='35';$('#crop-panel').hidden=false;
    $('#crop-credit').textContent='本地上传 · 照片仅在本机处理，不会上传到图片服务';
    drawCrop();showStatus('调整头像范围，再点击「使用这张头像」。');
  }catch(e){if(version===imageVersion)showStatus(e.message,true);}
}

$('#upload-avatar').addEventListener('click',()=>$('#avatar-file').click());
$('#avatar-file').addEventListener('change',async()=>{const file=$('#avatar-file').files?.[0];$('#avatar-file').value='';await handleUploadFile(file);});

const dropzone=$('#upload-dropzone');
['dragenter','dragover'].forEach(ev=>dropzone.addEventListener(ev,e=>{e.preventDefault();dropzone.classList.add('is-dragover');}));
['dragleave','drop'].forEach(ev=>dropzone.addEventListener(ev,e=>{e.preventDefault();dropzone.classList.remove('is-dragover');}));
dropzone.addEventListener('drop',async e=>{const file=e.dataTransfer?.files?.[0];if(file)await handleUploadFile(file);});

$('#upload-name').addEventListener('input',()=>{if(selectedPhoto?.sourceProvider==='upload'&&cutoutReadyVersion===cutoutVersion)renderPreview(croppedAvatar());});

function croppedAvatar() {
  if(cutoutReadyVersion!==cutoutVersion)throw new Error('请等待头像抠图完成');
  return {name:selectedPhoto.sourceProvider==='upload'?$('#upload-name').value.trim()||'本地伙伴':selectedPhoto.name,title:selectedPhoto.title,author:selectedPhoto.author,license:selectedPhoto.license,sourceUrl:selectedPhoto.sourceUrl,...(selectedPhoto.sourceProvider?{sourceProvider:selectedPhoto.sourceProvider}:{}),dataUrl:canvas.toDataURL('image/png'),backgroundRemoved:true};
}

function drawCrop() {
  if(!bitmap||!selectedPhoto)return;
  const zoom=Number($('#crop-zoom').value);
  const {sx,sy,size}=cropRect(bitmap.width,bitmap.height,{zoom,x:Number($('#crop-x').value),y:Number($('#crop-y').value)});
  sourceCtx.clearRect(0,0,512,512);sourceCtx.drawImage(bitmap,sx,sy,size,size,0,0,512,512);
  ctx.clearRect(0,0,512,512);ctx.drawImage(cropSource,0,0);$('#zoom-value').textContent=`${zoom.toFixed(1)}×`;
  cutoutVersion++;cutoutReadyVersion=-1;cutoutNeedsRun=true;
  $('#use-avatar').disabled=true;$('#crop-canvas').dataset.cutout='pending';$('#crop-view').dataset.cutout='pending';
  $('#cutout-status').textContent='正在准备透明头像…';$('#retry-cutout').disabled=true;
  clearTimeout(cutoutTimer);cutoutTimer=setTimeout(runCutout,250);
}

function cancelCutout(){clearTimeout(cutoutTimer);cutoutVersion++;cutoutReadyVersion=-1;cutoutNeedsRun=false;}

async function runCutout() {
  if(!bitmap||!selectedPhoto)return;
  if(cutoutBusy){cutoutNeedsRun=true;return;}
  cutoutBusy=true;cutoutNeedsRun=false;
  const version=cutoutVersion,selection=selectedPhoto;
  $('#retry-cutout').disabled=true;
  try {
    const result=await removeHeadBackground(cropSource,{onProgress:phase=>{if(version===cutoutVersion)$('#cutout-status').textContent=phase==='loading'?'正在加载本地抠图组件…':'正在识别头发和脸部…';}});
    if(version!==cutoutVersion||selectedPhoto!==selection)return;
    ctx.clearRect(0,0,512,512);ctx.drawImage(result,0,0);
    cutoutReadyVersion=version;$('#crop-canvas').dataset.cutout='ready';$('#crop-view').dataset.cutout='ready';$('#use-avatar').disabled=false;
    $('#cutout-status').textContent='背景已去除 · 棋盘格代表透明区域';$('#retry-cutout').disabled=false;
    if(['custom','upload'].includes(activeTab)){renderPreview(croppedAvatar());$('#save-status').textContent='透明头像未应用，请点击「使用这张头像」';}
  }catch(e){if(version===cutoutVersion){$('#crop-canvas').dataset.cutout='failed';$('#crop-view').dataset.cutout='failed';$('#cutout-status').textContent=e.message;$('#retry-cutout').disabled=false;}}
  finally{cutoutBusy=false;if(cutoutNeedsRun&&bitmap&&selectedPhoto)void runCutout();}
}

$('#reset-crop').addEventListener('click',()=>{if(!bitmap||!selectedPhoto)return;$('#crop-zoom').value='1';$('#crop-x').value='50';$('#crop-y').value='35';drawCrop();});
$('#retry-cutout').addEventListener('click',()=>{if(!bitmap||!selectedPhoto)return;drawCrop();});
$('#remove-saved-background').addEventListener('click',async()=>{
  const avatar=draft.avatar;if(!avatar)return;
  activeTab=avatar.sourceProvider==='upload'?'upload':'custom';if(avatar.sourceProvider==='upload')$('#upload-name').value=avatar.name;renderControls();
  const version=++imageVersion;imageController?.abort();cancelCutout();selectedPhoto=null;
  try {
    const next=await createImageBitmap(await(await fetch(avatar.dataUrl)).blob());
    if(version!==imageVersion){next.close();return;}
    bitmap?.close();bitmap=next;selectedPhoto={...avatar};
    $('#crop-zoom').value='1';$('#crop-x').value='50';$('#crop-y').value='50';$('#crop-panel').hidden=false;
    $('#crop-credit').textContent=`${avatar.author} · ${avatar.license} · 处理已保存在本机的头像`;
    drawCrop();$('#crop-panel').scrollIntoView({behavior:'smooth',block:'nearest'});
  }catch{showStatus('已选头像加载失败，请重新选择照片',true);}
});

for(const id of ['crop-zoom','crop-x','crop-y'])$('#'+id).addEventListener('input',drawCrop);
$('#use-avatar').addEventListener('click',()=>{if(!selectedPhoto||!bitmap||cutoutReadyVersion!==cutoutVersion)return;const avatar=croppedAvatar();if(avatar.dataUrl.length>1500000){toast('头像太大，请调整裁切范围后重试');return;}draft.avatar=avatar;draft.avatarMode='custom';showSelectedAvatar();markDirty();renderPreview();toast('透明头像已选好，保存设置后生效');});

async function save(preview=false) {
  if(saveBusy||loading)return;
  saveBusy=true;$('#save-settings').disabled=true;$('#save-preview').disabled=true;
  try {
    if(selectedPhoto&&bitmap){if(cutoutReadyVersion!==cutoutVersion)throw new Error('请等待头像抠图完成');const candidate=croppedAvatar();if(draft.avatar?.dataUrl!==candidate.dataUrl||draft.avatar?.name!==candidate.name)throw new Error('请先点击「使用这张头像」，再保存设置');}
    const snapshot=structuredClone(draft),snapshotText=JSON.stringify(snapshot);
    const saved=await api('saveCompanionSettings',{settings:snapshot});lastSaved=JSON.stringify(saved);if(JSON.stringify(draft)===snapshotText)draft=saved;
    avatarLibrary=await api('getAvatarLibrary');renderControls();markDirty();toast(saved.avatar?'设置已保存，头像已收进固定伙伴':'喝水伙伴和语音已更新');
    if(preview)await api('preview',{type:'water'});
  }catch(e){$('#save-status').textContent=e.message;toast(e.message);}
  finally{saveBusy=false;$('#save-settings').disabled=false;$('#save-preview').disabled=false;}
}

$('#save-settings').addEventListener('click',()=>save());
$('#save-preview').addEventListener('click',()=>save(true));
window.addEventListener('pagehide',()=>{stopAudio();searchController?.abort();imageController?.abort();cancelCutout();closeCutoutWorker();bitmap?.close();});
window.addEventListener('beforeunload',event=>{if(!loading&&JSON.stringify(draft)!==lastSaved){event.preventDefault();event.returnValue='';}});

try {
  [draft,avatarLibrary]=await Promise.all([api('getCompanionSettings'),api('getAvatarLibrary')]);
  activeTab=draft.avatarMode==='random'?'random':'builtin';
  lastSaved=JSON.stringify(draft);loading=false;renderControls();
  $('#save-status').textContent='设置保存在这台电脑上';
}catch(e){
  $('#save-status').textContent=e.message;toast(e.message);
  $('#save-settings').disabled=true;$('#save-preview').disabled=true;
}
