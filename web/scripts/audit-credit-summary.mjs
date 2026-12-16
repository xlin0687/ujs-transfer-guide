import { readFile, writeFile } from 'node:fs/promises';
import { calculateCreditSummary } from '../src/credit-summary.js';
import { reviewIssues } from '../src/issue-review.js';

const catalog=JSON.parse(await readFile(new URL('../public/data/catalog.json',import.meta.url),'utf8'));
const plans=[];
for(const entry of catalog.plans){
  const plan=JSON.parse(await readFile(new URL(`../public/data/plans/${entry.id}.json`,import.meta.url),'utf8'));
  const summary=calculateCreditSummary(plan);
  plans.push({id:plan.id,name:plan.name,file:plan.file,...summary,
    balanced:summary.total!==null&&summary.total===plan.statedCredits,
    resolvedAllocationRecords:reviewIssues(plan).filter(n=>n.resolution==='course-details'),
  });
}
const result={date:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),policy:'以课程明细为准；必修逐门求和，选修计课程明细表规定学分，互斥方向择一计算；分配表不参与计算。',
  planCount:plans.length,balancedCount:plans.filter(p=>p.balanced).length,
  resolvedAllocationCount:plans.reduce((n,p)=>n+p.resolvedAllocationRecords.length,0),
  unresolvedTotals:plans.filter(p=>!p.balanced).map(p=>p.name),
  confirmedRules:['交通运输两个10学分组选一','产品设计指定九门课程池选修11学分，其余两门无最低要求','信息管理与信息系统忽略G06未标注要求，缺失课程代码留空'],plans};
await writeFile(new URL('../../data/audit/course-detail-credit-totals.json',import.meta.url),JSON.stringify(result,null,2));
console.log(JSON.stringify({planCount:result.planCount,balancedCount:result.balancedCount,resolvedAllocationCount:result.resolvedAllocationCount,unresolvedTotals:result.unresolvedTotals}));
if(result.unresolvedTotals.length)process.exitCode=1;
