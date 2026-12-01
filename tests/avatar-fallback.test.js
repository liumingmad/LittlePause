import test from 'node:test';
import assert from 'node:assert/strict';
import {searchAvatars,parseDomesticResults} from '../extension/avatar-search.js';
import {DEFAULT_SETTINGS,validateSettings,validImageUrl,validSourceUrl} from '../extension/companion-settings.js';
let sequence=0;
const domestic=(suffix=++sequence)=>({list:[{id:`photo-${suffix}`,title:'<b>刘亦菲</b>头像',thumb:`https://p2.ssl.qhimgs1.com/portrait-${suffix}.jpg`,link:'https://www.duitang.com/blog/?id=123',site:'www.duitang.com'}],end:false});
const commons=()=>({query:{pages:[{pageid:++sequence,index:1,title:'File:Portrait.jpg',imageinfo:[{mime:'image/jpeg',thumburl:`https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/p-${sequence}.jpg/500px-p.jpg`,descriptionurl:'https://commons.wikimedia.org/wiki/File:Portrait.jpg'}]}]}});
const image=()=>new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'image/jpeg'}});
const json=data=>new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});

test('a blocked international API automatically uses domestic image search and its downloadable CDN',async()=>{
  const calls=[],statuses=[];
  const result=await searchAvatars('刘亦菲',{onProgress:e=>statuses.push(e),fetcher:async(url,options)=>{
    calls.push({url,options});const host=new URL(url).hostname;
    if(host==='commons.wikimedia.org')throw new TypeError('Failed to fetch');
    if(host==='image.so.com')return json(domestic());return image();
  }});
  assert.equal(result.provider,'360');assert.equal(result.fallback,true);assert.equal(result.photos.length,1);assert.equal(result.photos[0].sourceProvider,'360');
  assert.ok(calls[1].url.startsWith('https://image.so.com/j?'));assert.equal(new URL(calls[1].url).searchParams.get('sn'),'0');
  assert.ok(calls.every(c=>c.options.credentials==='omit'));assert.ok(statuses.some(s=>s.stage==='domestic'&&s.fallback));
});
test('an accessible API with blocked image downloads also falls back',async()=>{
  const result=await searchAvatars('明星',{fetcher:async url=>{
    const host=new URL(url).hostname;
    if(host==='commons.wikimedia.org')return json(commons());
    if(host==='thumb.wikimedia.org')throw new TypeError('CDN unavailable');
    return host==='image.so.com'?json(domestic()):image();
  }});
  assert.equal(result.provider,'360');assert.equal(result.fallback,true);
});
test('a timed-out query falls back promptly rather than waiting the old 20-second timeout',async()=>{
  const began=Date.now();
  const result=await searchAvatars('明星',{timeouts:{commons:20},fetcher:async(url,{signal})=>{
    if(new URL(url).hostname==='commons.wikimedia.org')return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
    return new URL(url).hostname==='image.so.com'?json(domestic()):image();
  }});
  assert.equal(result.provider,'360');assert.ok(Date.now()-began<1000);
});
test('explicit cancellation propagates and does not send the cancelled name to another provider',async()=>{
  const controller=new AbortController(),calls=[];
  const pending=searchAvatars('取消搜索',{signal:controller.signal,fetcher:async(url,{signal})=>{
    calls.push(url);return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
  }});
  controller.abort();await assert.rejects(pending,{name:'AbortError'});assert.equal(calls.length,1);
});
test('empty valid international results are not mistaken for a network block',async()=>{
  const calls=[];
  const result=await searchAvatars('没有照片',{fetcher:async url=>{calls.push(url);return json({batchcomplete:true,query:{pages:[]}});}});
  assert.equal(result.provider,'commons');assert.equal(result.photos.length,0);assert.equal(calls.length,1);
});
test('domestic pagination stays on the selected provider; malformed or unavailable domestic responses are actionable',async()=>{
  const calls=[];
  const result=await searchAvatars('明星',{provider:'360',offset:12,fetcher:async url=>{calls.push(url);return new URL(url).hostname==='image.so.com'?json(domestic()):image();}});
  assert.equal(new URL(calls[0]).searchParams.get('sn'),'12');assert.equal(result.nextOffset,24);assert.ok(calls.every(url=>!url.includes('wikimedia')));
  await assert.rejects(searchAvatars('明星',{fetcher:async()=>new Response('unavailable',{status:503})}),/国内图片搜索也暂时不可用/);
  await assert.rejects(searchAvatars('明星',{provider:'360',fetcher:async()=>json({challenge:true})}),/国内图片服务暂时不可用/);
});
test('domestic parsing keeps source attribution without inventing a free license or accepting arbitrary image hosts',()=>{
  const data=domestic();data.list.push({...data.list[0],thumb:'https://evil.example/photo.jpg'},{...data.list[0]});
  const photos=parseDomesticResults(data,'明星');assert.equal(photos.length,1);assert.equal(photos[0].title,'刘亦菲 头像');assert.equal(photos[0].license,'版权以原网站说明为准');
  assert.equal(validImageUrl('https://p2.ssl.qhimgs1.com/a.jpg'),true);assert.equal(validImageUrl('https://p2.ssl.qhimgs1.com.evil.test/a.jpg'),false);
  assert.equal(validSourceUrl('https://127.0.0.1/photo','360'),false);assert.equal(validSourceUrl('https://user:pass@example.com/photo','360'),false);
  const avatar={name:'明星',dataUrl:'data:image/png;base64,aGVsbG8=',sourceUrl:photos[0].sourceUrl,sourceProvider:'360',author:photos[0].author,license:photos[0].license,title:photos[0].title,backgroundRemoved:true};
  assert.deepEqual(validateSettings({...DEFAULT_SETTINGS,avatarMode:'custom',avatar}).avatar,avatar);
});
