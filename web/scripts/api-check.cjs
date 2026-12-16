const http = require('node:http');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs/promises');

(async () => {
  const rootDir = path.resolve(__dirname, '..');
  let lastQuestion = '';
  let lastGeneration;
  const upstream = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    lastQuestion = data.messages.at(-1).content.split('用户问题：').at(-1);
    lastGeneration = data;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: lastQuestion === '返回空白' ? '  ' : '已收到：' + lastQuestion }, finish_reason: lastQuestion === '返回空白' ? 'length' : 'stop' }] }));
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  const reserve = http.createServer();
  await new Promise(resolve => reserve.listen(0, '127.0.0.1', resolve));
  const port = reserve.address().port;
  await new Promise(resolve => reserve.close(resolve));
  const app = spawn(process.execPath, ['server.mjs'], {
    cwd: rootDir, windowsHide: true,
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), MODEL_BASE_URL: `http://127.0.0.1:${upstream.address().port}/v1`, MODEL_NAME: 'MiniMax-M3.1-Flash', MODEL_API_KEY: 'audit-placeholder-key' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const results = [];
  const root = `http://127.0.0.1:${port}`;
  async function check(name, body, expectedStatus, headers = {}) {
    const response = await fetch(root + '/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body });
    const data = await response.json();
    const result = { name, expectedStatus, actualStatus: response.status, passed: response.status === expectedStatus, error: data.error };
    results.push(result); console.log(JSON.stringify(result));
  }
  try {
    await new Promise((resolve, reject) => { app.stdout.once('data', resolve); app.once('error', reject); app.once('exit', code => reject(Error('App exited ' + code))); });
    const catalog=JSON.parse(await fs.readFile(path.join(rootDir,'dist/data/catalog.json'),'utf8'));
    const sourcePlan=catalog.plans.find(p=>p.name==='财务管理');
    const targetPlan=catalog.plans.find(p=>p.name==='计算机科学与技术');
    assert(sourcePlan&&targetPlan,'示例专业应存在');
    await check('正常问题', JSON.stringify({ question: '根据第一学年课程差异，如何准备转专业', planIds:[], profile:{myMajor:sourcePlan.id,targetMajor:targetPlan.id} }), 200);
    const contextMessage=lastGeneration.messages.at(-1).content.split('\n用户问题：')[0];
    const briefs=JSON.parse(contextMessage.split('\n').at(-1));
    const coursesContext={name:'首页个人专业加载完整第一学年课程及建议学期',passed:briefs.length===2&&briefs[0].name===sourcePlan.name&&briefs[1].name===targetPlan.name&&briefs[1].role==='目标专业'&&briefs.every(p=>p.courses.length>0&&p.courses.every(c=>[1,2].includes(c.semester))&&p.courseCoverage.omitted===0)};
    results.push(coursesContext);console.log(JSON.stringify(coursesContext));
    const generation = { name: 'Flash保留正文额度并限制推理深度', passed: lastGeneration.reasoning_effort === 'low' && lastGeneration.max_completion_tokens === 4096 && !('max_tokens' in lastGeneration) };
    results.push(generation); console.log(JSON.stringify(generation));
    await check('上游空白正文不能冒充成功回答', JSON.stringify({ question: '返回空白' }), 502);
    await check('null 请求体应提示格式错误', 'null', 400);
    await check('数组请求体应提示格式错误', '[]', 400);
    await check('非法 JSON', '{', 400);
    await check('空白问题', JSON.stringify({ question: '  ' }), 400);
    await check('拒绝跨站来源', JSON.stringify({ question: '如何准备转专业' }), 403, { Origin: 'https://untrusted.example' });
    const history = Array.from({ length: 6 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: '课'.repeat(2100) }));
    await check('正常多轮长对话应能继续', JSON.stringify({ question: '继续说明', history }), 200);
    const question = '物理实验D可以替换AI吗？';
    const buffer = Buffer.from(JSON.stringify({ question }));
    const boundary = buffer.indexOf(Buffer.from('物')) + 1;
    await new Promise((resolve, reject) => {
      const req = http.request(root + '/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' } }, res => {
        res.resume(); res.on('end', resolve);
      });
      req.on('error', reject);
      req.write(buffer.subarray(0, boundary));
      setTimeout(() => req.end(buffer.subarray(boundary)), 40);
    });
    const chunked = { name: '中文跨网络分块保持完整', passed: lastQuestion === question, receivedQuestion: lastQuestion };
    results.push(chunked); console.log(JSON.stringify(chunked));
    await check('单条问题仍限制1200字', JSON.stringify({ question: '课'.repeat(1201) }), 400);
    await check('过大的总请求仍被拒绝', JSON.stringify({ question: '课程', extra: 'x'.repeat(70000) }), 413);
    await check('超出每分钟额度时限流', JSON.stringify({ question: '课程' }), 429);
    for (const target of ['/.env', '/%2e%2e%5c.env', '/server.mjs', '/%E0%A4%A']) {
      const response = await fetch(root + target);
      const result = { name: '不暴露配置或越界文件 ' + target, actualStatus: response.status, passed: [400, 403, 404].includes(response.status) };
      results.push(result); console.log(JSON.stringify(result));
    }
    const head = await fetch(root + '/files/physics-lab-transfer-2026.docx', { method: 'HEAD' });
    const headResult = { name: 'DOCX原文件可下载且HEAD没有正文', passed: head.ok && (await head.arrayBuffer()).byteLength === 0 && Number(head.headers.get('content-length')) > 100 };
    results.push(headResult); console.log(JSON.stringify(headResult));
    await fs.mkdir(path.join(rootDir, 'test-results'), { recursive: true });
    await fs.writeFile(path.join(rootDir, 'test-results/api-results.json'), JSON.stringify(results, null, 2));
    assert(results.every(result => result.passed), 'API regression checks failed');
    console.log('Passed ' + results.length + ' isolated API checks; no external model requests.');
  } finally {
    app.kill();
    upstream.closeAllConnections();
    await new Promise(resolve => upstream.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
