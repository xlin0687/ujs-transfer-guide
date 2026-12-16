import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeState } from '../src/state.js';
test('damaged fields cannot break otherwise valid personal records',()=>{
  const state=normalizeState({myMajor:'p1',favorites:null,completed:null,comparisons:[null],passed:{p1:null},extras:{p1:[null]}} ,new Set(['p1']));
  assert.equal(state.myMajor,'p1');assert.deepEqual(state.favorites,[]);assert.deepEqual(state.completed,[]);assert.deepEqual(state.comparisons,[]);assert.deepEqual(state.passed.p1,[]);assert.deepEqual(state.extras.p1,[]);
});
test('valid records survive while unknown plans and invalid values are discarded',()=>{
  const state=normalizeState({myMajor:'gone',stage:99,favorites:['p1','p1','gone'],completed:['0-0','9-9'],passed:{p1:['course','course',null],gone:['x']},extras:{p1:[{id:'e',name:'课程',credits:0,hours:null},{id:'bad',name:'错误',credits:-1}]},comparisons:[{title:'比较',hash:'#/compare?source=p1',date:'今天'},{title:'错误',hash:'https://example.com'}]},new Set(['p1']));
  assert.equal(state.myMajor,null);assert.equal(state.stage,0);assert.deepEqual(state.favorites,['p1']);assert.deepEqual(state.completed,['0-0']);assert.deepEqual(state.passed,{p1:['course']});assert.equal(state.extras.p1.length,1);assert.equal(state.extras.p1[0].credits,0);assert.equal(state.comparisons.length,1);
});
test('missing and legacy state get independent defaults',()=>{const a=normalizeState(null),b=normalizeState({});a.favorites.push('p1');assert.deepEqual(b.favorites,[]);assert.equal(b.myMajor,null);});

test('target major survives normalization independently and old records remain compatible',()=>{
  const ids=new Set(['source','target']);
  const state=normalizeState({myMajor:'source',targetMajor:'target',favorites:[]},ids);
  assert.equal(state.myMajor,'source');assert.equal(state.targetMajor,'target');assert.deepEqual(state.favorites,[]);
  assert.equal(normalizeState({myMajor:'source'},ids).targetMajor,null);
  for(const targetMajor of ['unknown',{},42,null])assert.equal(normalizeState({targetMajor},ids).targetMajor,null);
});
