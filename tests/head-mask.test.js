import test from 'node:test';
import assert from 'node:assert/strict';
import {headAlpha,alphaBounds} from '../extension/head-mask.js';
import {DEFAULT_SETTINGS,validateSettings} from '../extension/companion-settings.js';

test('head mask removes background and detached hair noise, preserving the main face and soft hair edges',()=>{
  const width=20,height=20,p=new Float32Array(400),face=new Float32Array(400);
  for(let y=5;y<15;y++)for(let x=5;x<15;x++){p[y*width+x]=1;face[y*width+x]=.95;}
  p[5*width+4]=.5;p[0]=1;p[1]=1;
  const alpha=headAlpha(p,face,width,height);
  assert.equal(alpha[10*width+10],255);assert.equal(alpha[0],0);assert.equal(alpha[1],0);
  assert.ok(alpha[5*width+4]>0&&alpha[5*width+4]<255);
  assert.deepEqual(alphaBounds(alpha,width,height),{x:4,y:5,width:11,height:10});
});
test('a missing face or malformed model result fails instead of saving an empty or opaque fallback',()=>{
  const p=new Float32Array(400).fill(1),face=new Float32Array(400);
  assert.throws(()=>headAlpha(p,face,20,20),/没有识别/);
  assert.throws(()=>headAlpha(new Float32Array(1),face,20,20),/无效/);
  assert.equal(alphaBounds(new Uint8ClampedArray(400),20,20),null);
});
test('transparent avatar metadata survives persistence while legacy avatars remain compatible',()=>{
  const avatar={name:'头像',dataUrl:'data:image/png;base64,aGVsbG8=',sourceUrl:'https://commons.wikimedia.org/wiki/File:Portrait.jpg',author:'作者',license:'CC BY 4.0',title:'Portrait'};
  const settings={...DEFAULT_SETTINGS,avatarMode:'custom',avatar:{...avatar,backgroundRemoved:true}};
  assert.equal(validateSettings(settings).avatar.backgroundRemoved,true);
  assert.deepEqual(validateSettings({...settings,avatar}).avatar,avatar);
  assert.equal(validateSettings({...settings,avatar:{...avatar,backgroundRemoved:'true'}}).avatar.backgroundRemoved,undefined);
});
