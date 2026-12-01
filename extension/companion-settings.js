import {isCompanion} from './companions.js';

export const VOICES = Object.freeze({
  tingting: {name:'温柔女声',character:'婷婷 · 普通话',text:'主人，请喝水。',bubble:'主人，请喝水',src:'assets/pets/please-drink.wav'},
  eddy: {name:'清朗男声',character:'Eddy · 普通话',text:'忙了一会儿，喝杯水吧。',bubble:'忙了一会儿，喝杯水吧',src:'assets/pets/voice-eddy.wav'},
  flo: {name:'轻快女声',character:'Flo · 普通话',text:'叮咚，补水时间到啦。',bubble:'叮咚，补水时间到啦',src:'assets/pets/voice-flo.wav'},
  sinji: {name:'粤语女声',character:'善怡 · 粤语',text:'主人，飲啖水，休息一下啦。',bubble:'飲啖水，休息一下啦',src:'assets/pets/voice-sinji.wav'}
});
export const DEFAULT_SETTINGS = Object.freeze({avatarMode:'random',builtinId:'xiao-zhan',avatar:null,voiceId:'tingting',volume:.8,autoplay:true,narrationText:''});
export function normalizeNarrationText(value='') {
  if(typeof value!=='string')throw new Error('提醒台词须为文字');
  const result=value.replace(/\s+/g,' ').trim();
  if(result.length>40)throw new Error('提醒台词最多 40 个字符');
  return result;
}
export function narrationFor(settings,voiceId=settings.voiceId) {
  const voice=VOICES[voiceId];
  const custom=normalizeNarrationText(settings.narrationText);
  return {text:custom||voice.text,bubble:custom||voice.bubble,custom:Boolean(custom),src:custom?null:voice.src};
}
export function validSourceUrl(value,provider='commons') {
  try {
    const u=new URL(value);
    if(u.protocol!=='https:'||u.username||u.password||u.port)return false;
    if(provider==='commons')return u.hostname==='commons.wikimedia.org'&&u.pathname.startsWith('/wiki/File:');
    if(provider!=='360')return false;
    return u.hostname.includes('.')&&!/^\[|^\d+(\.\d+){3}$|(^|\.)(localhost|local|internal|lan)$/.test(u.hostname);
  } catch {return false;}
}
export function validImageUrl(value) {
  try {
    const u=new URL(value);
    if(u.protocol!=='https:'||u.username||u.password||u.port)return false;
    return (['upload.wikimedia.org','thumb.wikimedia.org'].includes(u.hostname)&&u.pathname.startsWith('/wikipedia/commons/'))||/^p\d+\.ssl\.qhimgs\d\.com$/.test(u.hostname)||/^p\d+\.ssl\.qhimg\.com$/.test(u.hostname);
  } catch {return false;}
}
function text(value,max) {return typeof value==='string'?value.trim().slice(0,max):'';}
export function validateAvatar(a) {
  const uploaded=a?.sourceProvider==='upload';
  if(!a||!text(a.name,60)||typeof a.dataUrl!=='string'||a.dataUrl.length>1500000||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(a.dataUrl)||(uploaded?a.sourceUrl!=='':!validSourceUrl(a.sourceUrl,a.sourceProvider??'commons')))throw new Error('头像无效，请重新选择照片');
  return {name:text(a.name,60),dataUrl:a.dataUrl,sourceUrl:a.sourceUrl,author:uploaded?'本地上传':text(a.author,300),license:uploaded?'仅保存在本机':text(a.license,100),title:text(a.title,300),...(['360','upload'].includes(a.sourceProvider)?{sourceProvider:a.sourceProvider}:{}),...(a.backgroundRemoved===true?{backgroundRemoved:true}:{})};
}
export function validateSettings(input) {
  if(!input||!['random','builtin','custom'].includes(input.avatarMode)) throw new Error('请选择伙伴方式');
  if(!isCompanion(input.builtinId)) throw new Error('请选择有效的内置伙伴');
  if(!Object.hasOwn(VOICES,input.voiceId||'')) throw new Error('请选择有效的提醒语音');
  if(typeof input.volume!=='number'||!Number.isFinite(input.volume)||input.volume<0||input.volume>1) throw new Error('音量须在 0–100% 之间');
  if(typeof input.autoplay!=='boolean') throw new Error('请选择自动播放设置');
  let avatar=null;
  if(input.avatar) {
    avatar=validateAvatar(input.avatar);
  }
  if(input.avatarMode==='custom'&&!avatar) throw new Error('请先选择并裁切一张头像');
  return {avatarMode:input.avatarMode,builtinId:input.builtinId,avatar,voiceId:input.voiceId,volume:input.volume,autoplay:input.autoplay,narrationText:normalizeNarrationText(input.narrationText)};
}
export function normalizeSettings(input) {
  if(!input)return {...DEFAULT_SETTINGS};
  try {return validateSettings({...DEFAULT_SETTINGS,...input});} catch {return {...DEFAULT_SETTINGS};}
}
export function resolveCompanionId(settings, fallback, previewOverride=null) {
  if(previewOverride==='custom'&&settings.avatar)return 'custom';
  if(isCompanion(previewOverride))return previewOverride;
  if(settings.avatarMode==='custom'&&settings.avatar)return 'custom';
  if(settings.avatarMode==='builtin')return settings.builtinId;
  return fallback;
}
