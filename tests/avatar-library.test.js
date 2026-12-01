import test from 'node:test';
import assert from 'node:assert/strict';
import {validateAvatar} from '../extension/companion-settings.js';
import {mergeAvatarLibrary} from '../extension/avatar-library.js';
import {validateUpload,uploadName} from '../extension/avatar-upload.js';
const local={name:'我的伙伴',dataUrl:'data:image/png;base64,aGVsbG8=',sourceProvider:'upload',sourceUrl:'',author:'本地上传',license:'仅保存在本机',title:'portrait.png',backgroundRemoved:true};
test('local uploads use their own metadata and cannot carry a misleading remote source',()=>{
  assert.deepEqual(validateAvatar(local),local);
  assert.throws(()=>validateAvatar({...local,sourceUrl:'https://example.com'}),/头像/);
  assert.throws(()=>validateAvatar({...local,dataUrl:'data:image/svg+xml;base64,aGVsbG8='}),/头像/);
});
test('the library retains every saved image and deduplicates content across renaming and restarts',async()=>{
  const remote={...local,name:'搜索伙伴',sourceProvider:'360',sourceUrl:'https://www.duitang.com/blog/?id=1',dataUrl:'data:image/png;base64,cGhvdG8='};
  let library=await mergeAvatarLibrary(null,[local,remote]);assert.equal(library.length,2);
  const id=library[0].id;library=await mergeAvatarLibrary(structuredClone(library),[{...local,name:'新的名字'}]);
  assert.equal(library.length,2);assert.equal(library[0].id,id);assert.equal(library[0].avatar.name,'新的名字');assert.equal(library[1].avatar.sourceProvider,'360');
  assert.deepEqual(await mergeAvatarLibrary([...library,{avatar:{bad:true}}]),library);
});
test('upload validation rejects unsupported, empty and oversized input before decoding',()=>{
  validateUpload({type:'image/png',size:100});
  for(const file of [{type:'image/svg+xml',size:100},{type:'image/jpeg',size:0},{type:'image/webp',size:11*1024*1024}])assert.throws(()=>validateUpload(file));
  assert.equal(uploadName('我的伙伴.JPG'),'我的伙伴');assert.equal(uploadName('.png'),'本地伙伴');assert.equal(uploadName('x'.repeat(80)+'.png').length,60);
});
