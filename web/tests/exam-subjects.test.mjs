import test from 'node:test';
import assert from 'node:assert/strict';
import { examSubjects } from '../src/exam-subjects.js';

test('computing exams distinguish conditional mathematics from additional comprehensive exams',()=>{
  const computing=examSubjects({name:'计算机科学与技术'});
  assert.deepEqual(computing.map(r=>r.subject),['高等数学','专业基础综合']);
  assert.match(computing[0].scope,/Ⅰ类/);
  assert.match(computing[1].scope,/申请类型与志愿/);
  assert.deepEqual(examSubjects({name:'机械设计制造及其自动化'}).map(r=>r.subject),['高等数学']);
});

test('medical and teacher-training conditions are preserved without extending them to unrelated majors',()=>{
  assert.match(examSubjects({name:'临床医学'})[0].scope,/第一志愿/);
  assert.match(examSubjects({name:'口腔医学'})[0].scope,/Ⅰ类/);
  assert.equal(examSubjects({name:'汉语言文学(师范)'})[0].subject,'大学语文');
  assert.deepEqual(examSubjects({name:'汉语言文学'}),[]);
  assert.match(examSubjects({name:'思想政治教育（师范）'})[0].scope,/包括第二志愿/);
  assert.deepEqual(examSubjects({name:'车辆工程'}),[]);
});
