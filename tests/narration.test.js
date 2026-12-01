import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_SETTINGS,narrationFor,validateSettings,normalizeSettings} from '../extension/companion-settings.js';
import {chooseLocalVoice,createNarrationPlayer} from '../extension/narration-player.js';
import {speechLines} from '../extension/pet-scene.js';
const local={name:'婷婷',lang:'zh-CN',localService:true};
class Audio extends EventTarget{dataset={};paused=true;volume=1;currentTime=0;plays=0;src='';pause(){this.paused=true;}play(){this.plays++;this.paused=false;return Promise.resolve();}removeAttribute(name){if(name==='src')this.src='';}}
class Utterance{constructor(text){this.text=text;}}
class Synth extends EventTarget{voices=[local];calls=[];getVoices(){return this.voices;}speak(u){this.calls.push(u);queueMicrotask(()=>u.onstart?.());}cancel(){this.cancelled=true;}}

test('legacy voice-specific defaults are preserved, while custom text drives both speech and bubble',()=>{
  assert.equal(narrationFor(normalizeSettings({voiceId:'flo'})).text,'叮咚，补水时间到啦。');
  const s=validateSettings({...DEFAULT_SETTINGS,narrationText:'  小明，\n喝口水吧。  '});
  assert.equal(s.narrationText,'小明， 喝口水吧。');assert.equal(narrationFor(s).bubble,s.narrationText);assert.equal(narrationFor(s).text,s.narrationText);assert.equal(narrationFor(s).src,null);
  assert.equal(validateSettings({...DEFAULT_SETTINGS,narrationText:'   '}).narrationText,'');
  assert.throws(()=>validateSettings({...DEFAULT_SETTINGS,narrationText:'水'.repeat(41)}),/最多/);
  assert.throws(()=>validateSettings({...DEFAULT_SETTINGS,narrationText:{}}),/文字/);
});
test('local voice selection matches the chosen Cantonese voice and never selects a remote voice',()=>{
  const remote={name:'Eddy',lang:'zh-CN',localService:false},cantonese={name:'善怡',lang:'yue-HK',localService:true};
  assert.equal(chooseLocalVoice([remote,local,cantonese],'sinji'),cantonese);
  assert.equal(chooseLocalVoice([remote,local],'eddy'),local);assert.equal(chooseLocalVoice([remote],'eddy'),null);
});
test('long text wraps within the speech bubble without losing characters or interpreting markup',()=>{
  for(const text of ['水'.repeat(40),'小明，喝一杯水，给自己一点休息时间。','<b>小明</b>，喝水啦'])assert.equal(speechLines(text).join(''),text);
  assert.equal(speechLines('水'.repeat(40)).length,4);
});
test('default narration keeps bundled recordings; disabling autoplay prepares audio without playing',async()=>{
  const audio=new Audio(),synth=new Synth(),player=createNarrationPlayer(audio,{synth,Utterance});
  assert.equal(await player.play({...DEFAULT_SETTINGS,autoplay:false},{automatic:true}),false);assert.equal(audio.plays,0);
  await player.play(DEFAULT_SETTINGS);assert.equal(audio.plays,1);assert.equal(synth.calls.length,0);assert.equal(audio.dataset.narrationMode,'recording');player.stop();
});
test('custom narration speaks exactly the saved words with local voice and configured volume, never the preset recording',async()=>{
  const audio=new Audio(),synth=new Synth(),states=[],player=createNarrationPlayer(audio,{synth,Utterance,onState:s=>states.push(s)});
  await player.play({...DEFAULT_SETTINGS,narrationText:'小明，喝水啦。',volume:.35});
  assert.equal(audio.plays,0);assert.equal(synth.calls[0].text,'小明，喝水啦。');assert.equal(synth.calls[0].voice,local);assert.equal(synth.calls[0].volume,.35);assert.equal(audio.dataset.narrationMode,'speech');
  synth.calls[0].onend();assert.equal(states.at(-1),'ended');player.stop();
});
test('a stopped request waiting for voices cannot later speak stale text',async()=>{
  const audio=new Audio(),synth=new Synth();synth.voices=[];
  const player=createNarrationPlayer(audio,{synth,Utterance});const pending=player.play({...DEFAULT_SETTINGS,narrationText:'旧台词'});player.stop();
  synth.voices=[local];synth.dispatchEvent(new Event('voiceschanged'));
  assert.equal(await pending,false);assert.equal(synth.calls.length,0);assert.equal(audio.dataset.narrationState,'idle');
});
test('manual speech errors are actionable and never fall back to speaking an unrelated preset phrase',async()=>{
  const audio=new Audio(),synth=new Synth();synth.speak=u=>queueMicrotask(()=>u.onerror?.({error:'not-allowed'}));
  const player=createNarrationPlayer(audio,{synth,Utterance});
  await assert.rejects(player.play({...DEFAULT_SETTINGS,narrationText:'这是我的台词'}),/手动播放/);assert.equal(audio.plays,0);assert.equal(audio.dataset.narrationState,'error');player.stop();
});
