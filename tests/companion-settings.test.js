import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_SETTINGS,VOICES,normalizeSettings,validateSettings,resolveCompanionId,validImageUrl,validSourceUrl} from '../extension/companion-settings.js';
import {cropRect,parseSearchResults,searchAvatars} from '../extension/avatar-search.js';

const avatar={name:'测试明星',dataUrl:'data:image/png;base64,aGVsbG8=',sourceUrl:'https://commons.wikimedia.org/wiki/File:Portrait.jpg',author:'Photo Author',license:'CC BY-SA 4.0',title:'Portrait.jpg'};
test('legacy installs get the same random companion and original offline voice',()=>{
  const settings=normalizeSettings();assert.equal(settings.avatarMode,'random');assert.equal(settings.voiceId,'tingting');assert.equal(settings.autoplay,true);
  assert.equal(resolveCompanionId(settings,'wang-yibo'),'wang-yibo');assert.equal(Object.keys(VOICES).length,4);
});
test('custom avatar and fixed companion selection preserve fallback and preview behavior',()=>{
  const settings=validateSettings({...DEFAULT_SETTINGS,avatarMode:'custom',avatar,voiceId:'eddy',volume:.35,autoplay:false});
  assert.deepEqual(settings.avatar,avatar);assert.equal(resolveCompanionId(settings,'wang-yibo'),'custom');assert.equal(resolveCompanionId(settings,'wang-yibo','xiao-zhan'),'xiao-zhan');
  assert.equal(resolveCompanionId({...settings,avatarMode:'builtin',builtinId:'wang-yibo'},'xiao-zhan'),'wang-yibo');
});
test('reject missing or unsafe avatars, unknown voices and invalid volume without accepting arbitrary URLs',()=>{
  assert.throws(()=>validateSettings({...DEFAULT_SETTINGS,avatarMode:'custom'}),/头像/);
  assert.throws(()=>validateSettings({...DEFAULT_SETTINGS,avatar:{...avatar,dataUrl:'https://example.com/face.png'}}),/头像/);
  assert.throws(()=>validateSettings({...DEFAULT_SETTINGS,avatar:{...avatar,sourceUrl:'javascript:alert(1)'}}),/头像/);
  assert.throws(()=>validateSettings({...DEFAULT_SETTINGS,avatar:{...avatar,dataUrl:'data:image/png;base64,'+'a'.repeat(1500000)}}),/头像/);
  for(const volume of [NaN,-.1,1.1,'0.5'])assert.throws(()=>validateSettings({...DEFAULT_SETTINGS,volume}),/音量/);
  assert.throws(()=>validateSettings({...DEFAULT_SETTINGS,voiceId:'untrusted'}),/语音/);
  assert.deepEqual(normalizeSettings({avatarMode:'custom',avatar:null}),DEFAULT_SETTINGS);
  assert.equal(validImageUrl('https://upload.wikimedia.org.evil.test/wikipedia/commons/a.jpg'),false);
  assert.equal(validImageUrl('https://evil@upload.wikimedia.org/wikipedia/commons/a.jpg'),false);
  assert.equal(validSourceUrl('https://commons.wikimedia.org/wiki/File:Good.jpg'),true);
});
test('square crop stays within tall and wide images at all supported positions and zoom levels',()=>{
  for(const [w,h]of [[800,1600],[1600,800],[1,1]])for(const zoom of [1,2,4])for(const x of [0,50,100])for(const y of [0,50,100]){
    const r=cropRect(w,h,{zoom,x,y});assert.ok(r.sx>=0&&r.sy>=0&&r.sx+r.size<=w&&r.sy+r.size<=h);
  }
});
const page=(index,override={})=>({pageid:index,index,title:'File:Portrait.jpg',imageinfo:[{mime:'image/jpeg',thumburl:'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/aa/Portrait.jpg/500px-Portrait.jpg',descriptionurl:avatar.sourceUrl,extmetadata:{Artist:{value:'<a href="javascript:bad">Alice &amp; Bob</a>'},LicenseShortName:{value:'CC BY 4.0'}}}],...override});
test('photo search retains attribution, strips metadata markup, filters non-images and untrusted origins, and sorts by relevance',()=>{
  const results=parseSearchResults({query:{pages:[page(2),page(1),page(3,{imageinfo:[{mime:'image/svg+xml'}]}),page(4,{imageinfo:[{mime:'image/png',thumburl:'https://evil.test/x.png',descriptionurl:avatar.sourceUrl}]})]}});
  assert.deepEqual(results.map(p=>p.id),['1','2']);assert.equal(results[0].author,'Alice & Bob');assert.equal(results[0].license,'CC BY 4.0');assert.equal(parseSearchResults({}).length,0);
});
test('international search probes the image CDN, omits credentials and preserves pagination',async()=>{
  const calls=[];
  const result=await searchAvatars('刘亦菲',{offset:12,fetcher:async(url,options)=>{
    calls.push({url:new URL(url),options});
    if(new URL(url).hostname==='commons.wikimedia.org')return new Response(JSON.stringify({query:{pages:[page(1)]},continue:{gsroffset:24}}));
    return new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'image/jpeg'}});
  }});
  assert.equal(calls[0].url.hostname,'commons.wikimedia.org');assert.equal(calls[0].url.searchParams.get('gsroffset'),'12');
  assert.equal(calls[1].url.hostname,'thumb.wikimedia.org');assert.ok(calls.every(c=>c.options.credentials==='omit'));
  assert.equal(result.nextOffset,24);assert.equal(result.photos.length,1);assert.equal(result.provider,'commons');
  await assert.rejects(searchAvatars(' ',{fetcher:()=>{throw Error('should not fetch')}}),/名字/);
});
