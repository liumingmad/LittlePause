import test from 'node:test';
import assert from 'node:assert/strict';
import {COMPANIONS,companionFor,isCompanion} from '../extension/companions.js';
test('legacy companion fallback is stable; invalid ids cannot become asset URLs',()=>{
  const pending={id:'old-water-occurrence'};
  const id=companionFor(pending);
  assert.ok(isCompanion(id));assert.equal(companionFor(pending),id);
  assert.equal(companionFor({...pending,companion:'../../secret'}),id);
  assert.equal(companionFor({...pending,companion:'wang-yibo'}),'wang-yibo');
  assert.equal(Object.keys(COMPANIONS).length,2);
});
