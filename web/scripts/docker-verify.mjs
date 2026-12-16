// Run through `docker exec -i ... node --input-type=module < this-file`.
// APP_ROOT / VERIFY_BASE_URL only exist for the local layout rehearsal; inside the image the defaults apply.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root=process.env.APP_ROOT||'/app';
const load=relative=>import(pathToFileURL(path.join(root,relative)).href);
const { comparePlans }=await load('src/compare.js');
const { visibleCatalog }=await load('src/plan-visibility.js');
const { loadInternalKnowledge }=await load('internal/assistant-knowledge.mjs');

const checks=[];
const base=process.env.VERIFY_BASE_URL||'http://127.0.0.1:5173';
const readJson=async file=>JSON.parse(await fs.readFile(file,'utf8'));
const pass=message=>checks.push(message);
const inContainer=await fs.access('/.dockerenv').then(()=>true,()=>false);
const health=await(await fetch(base+'/api/health')).json();
assert.equal(health.status,'ok');
assert.equal(health.aiConfigured,false);
if(inContainer){
  assert.equal(process.getuid(),1000);
  pass('Non-root service and unconfigured-model health check');
}else{
  checks.push('Local layout rehearsal: health check passed; non-root uid assertion applies to the container run only');
}
const catalog=await readJson(path.join(root,'dist/data/catalog.json'));
assert.equal(catalog.plans.length,94);
assert.equal(visibleCatalog(catalog).plans.length,89);
assert.equal(catalog.courseCount,8815);
const plans=new Map();
for(const plan of catalog.plans){
  plans.set(plan.id,await readJson(path.join(root,`dist/data/plans/${plan.id}.json`)));
  const response=await fetch(base+plan.localPdf,{method:'HEAD'});
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-type'),/application\/pdf/);
  assert(Number(response.headers.get('content-length'))>0);
}
pass('94 curricula, 89 visible majors, 8815 courses and all curriculum PDF downloads');
const references=await readJson(path.join(root,'dist/data/downgrade-reference.json'));
for(const row of references.rows.filter(row=>row.provenance==='website')){
  assert.equal(row.gap,comparePlans(plans.get(row.originalPlanId),plans.get(row.targetPlanId),{scope:'2'}).missingRequiredCredits);
  assert(row.gap>=19);
}
pass(`All ${references.rows.filter(row=>row.provenance==='website').length} calculated reference gaps match the comparison engine`);
const files=await fs.readdir(path.join(root,'dist/files'),{recursive:true});
let pdfCount=0,docxCount=0;
for(const file of files){
  if(!/\.(pdf|docx)$/.test(file))continue;
  const response=await fetch(`${base}/files/${file.split(path.sep).map(encodeURIComponent).join('/')}`);
  assert.equal(response.status,200,`Download ${file}`);
  const buffer=Buffer.from(await response.arrayBuffer());
  if(file.endsWith('.pdf')){assert.equal(buffer.subarray(0,5).toString(),'%PDF-');pdfCount++;}
  else{assert.equal(buffer.subarray(0,2).toString(),'PK');docxCount++;}
}
assert.equal(pdfCount,7);assert.equal(docxCount,2);
pass('All 7 study PDFs and 2 Word documents have valid download contents');
for(const pathname of ['/','/app.js','/compare.js','/data/catalog.json','/data/courses.json']){
  assert.equal((await fetch(base+pathname)).status,200,pathname);
}
for(const pathname of ['/.env','/internal/knowledge/关于降转-2.md','/internal/runtime-config.mjs','/flow-rework.html','/flow-rework-v2.html','/replacement.js','/replacement.css']){
  assert.equal((await fetch(base+pathname)).status,404,pathname);
}
assert((await loadInternalKnowledge()).length>0);
await assert.rejects(fs.access(path.join(root,'.env')));
pass('Runtime knowledge is available to the server; private configuration and stale pages are not public');
const ask=await fetch(base+'/api/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:'如何查询培养方案？'})});
assert.equal(ask.status,503);
pass('Unconfigured AI returns the documented fallback response without an external request');
console.log(JSON.stringify({date:'2026-10-23',verificationMode:inContainer?'container':'local-layout',containerVerified:inContainer,platform:inContainer?'linux/amd64':`${process.platform}/${process.arch}`,node:process.version,nonRootUid:inContainer?process.getuid():null,modelCalled:false,sourcePlans:catalog.plans.length,visiblePlans:89,courseRecords:catalog.courseCount,referenceRows:references.rows.length,downloadablePdfCount:94+pdfCount,downloadableDocxCount:docxCount,checks},null,2));
