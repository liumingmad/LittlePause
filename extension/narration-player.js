import {narrationFor} from './companion-settings.js';
const voiceLoads=new WeakMap();
const voicePreferences={tingting:{names:['tingting','婷婷'],lang:'zh-cn'},eddy:{names:['eddy'],lang:'zh-cn'},flo:{names:['flo'],lang:'zh-cn'},sinji:{names:['sinji','善怡'],lang:'zh-hk'}};
export function chooseLocalVoice(voices,voiceId) {
  const available=voices.filter(v=>v.localService===true&&/^(zh|yue)(-|_|$)/i.test(v.lang));
  const preference=voicePreferences[voiceId]||voicePreferences.tingting;
  const language=v=>v.lang.toLowerCase().replaceAll('_','-').replace(/^yue-hk$/,'zh-hk');
  const exact=available.find(v=>language(v)===preference.lang&&preference.names.some(n=>v.name.toLowerCase().includes(n)));
  return exact||available.find(v=>language(v)===preference.lang)||available.find(v=>language(v).startsWith('zh'))||available[0]||null;
}
export async function localChineseVoices(synth=globalThis.speechSynthesis) {
  if(!synth)return [];
  const local=()=>synth.getVoices().filter(v=>v.localService===true&&/^(zh|yue)(-|_|$)/i.test(v.lang));
  const ready=local();if(ready.length)return ready;
  if(voiceLoads.has(synth))return voiceLoads.get(synth);
  const promise=new Promise(resolve=>{
    const finish=()=>{clearTimeout(timer);synth.removeEventListener('voiceschanged',changed);resolve(local());};
    const changed=()=>{if(local().length)finish();};
    const timer=setTimeout(finish,1500);synth.addEventListener('voiceschanged',changed);
  });
  voiceLoads.set(synth,promise);
  try{return await promise;}finally{voiceLoads.delete(synth);}
}
export function createNarrationPlayer(audio,{onState=()=>{},onError=()=>{},synth=globalThis.speechSynthesis,Utterance=globalThis.SpeechSynthesisUtterance}={}) {
  let token=0,utterance=null,cleanupAudio=()=>{},cancelPending=null;
  function state(value){audio.dataset.narrationState=value;onState(value);}
  function stop(){
    token++;cleanupAudio();cleanupAudio=()=>{};cancelPending?.();cancelPending=null;
    audio.pause();audio.currentTime=0;
    if(utterance){utterance.onstart=utterance.onend=utterance.onerror=null;utterance=null;synth?.cancel();}
    state('idle');
  }
  function setVolume(value){audio.volume=value;if(utterance)utterance.volume=value;}
  async function play(settings,{voiceId=settings.voiceId,automatic=false}={}) {
    stop();const attempt=token,narration=narrationFor(settings,voiceId);
    audio.dataset.narrationText=narration.text;audio.dataset.narrationMode=narration.custom?'speech':'recording';
    setVolume(settings.volume);
    if(narration.src)audio.src=narration.src;else audio.removeAttribute('src');
    if(automatic&&!settings.autoplay)return false;
    state('starting');
    try {
      if(!narration.custom){
        let started=false;
        const ended=()=>{if(attempt===token)state('ended');};
        const failed=()=>{if(attempt===token&&started){state('error');onError(new Error('语音加载失败，请重新加载扩展'),{automatic});}};
        audio.addEventListener('ended',ended);audio.addEventListener('error',failed);
        cleanupAudio=()=>{audio.removeEventListener('ended',ended);audio.removeEventListener('error',failed);};
        await audio.play();if(attempt!==token)return false;started=true;state('playing');return true;
      }
      if(!synth||!Utterance)throw new Error('此浏览器不支持本机朗读，请恢复默认台词或更换浏览器');
      const voice=chooseLocalVoice(await localChineseVoices(synth),voiceId);
      if(attempt!==token)return false;
      if(!voice)throw new Error('没有可用的本机中文语音，请在系统安装中文音色，或恢复默认台词');
      audio.dataset.narrationVoice=voice.name;
      const line=new Utterance(narration.text);line.voice=voice;line.lang=voice.lang;line.volume=settings.volume;line.rate=1;line.pitch=1;
      utterance=line;
      return await new Promise((resolve,reject)=>{
        let started=false;
        const timeout=setTimeout(()=>{
          if(attempt!==token)return;
          cancelPending=null;line.onstart=line.onend=line.onerror=null;utterance=null;synth.cancel();reject(new Error('语音未能开始播放，请点击播放按钮重试'));
        },8000);
        cancelPending=()=>{clearTimeout(timeout);resolve(false);};
        line.onstart=()=>{if(attempt!==token)return;clearTimeout(timeout);started=true;cancelPending=null;state('playing');resolve(true);};
        line.onend=()=>{if(attempt!==token)return;clearTimeout(timeout);utterance=null;cancelPending=null;state('ended');resolve(true);};
        line.onerror=event=>{
          if(attempt!==token)return;clearTimeout(timeout);utterance=null;cancelPending=null;
          const error=new Error(event.error==='not-allowed'?'浏览器需要手动播放，请点击播放按钮重试':'本机语音播放失败，请换一种音色或恢复默认台词');
          if(started){state('error');onError(error,{automatic});}else reject(error);
        };
        try{synth.speak(line);}catch(error){clearTimeout(timeout);cancelPending=null;utterance=null;reject(error);}
      });
    }catch(error){if(attempt!==token)return false;state('error');throw error;}
  }
  return {play,stop,setVolume};
}
