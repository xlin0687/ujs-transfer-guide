// Explicit curriculum clarifications supplied by the user on 2026-10-19.
// Keep source files and stable course/group identifiers intact.
export function applyCurriculumCorrections(plan) {
  const resolve = (issue, detail, impact, kind = 'resolved', source = '用户确认') => {
    plan.ruleResolutions ||= [];
    plan.ruleResolutions.push({type:issue['类型'],description:issue['描述'],kind,detail,impact,
      source,date:'2026-10-19'});
  };
  const requireGroup = id => {
    const group=plan.groups.find(g=>g['组编号']===id);
    if(!group)throw new Error(`${plan.name}: clarification group ${id} not found`);
    return group;
  };
  if(plan.name==='车辆工程') {
    for(const issue of plan.issues.filter(i=>/课程代码重复/.test(i['类型']||'')))
      resolve(issue,'用户确认：重复代码表示同一门课程在不同模块中的重复列示。','保留全部课程记录及各自所属模块，不再列为待确认问题。','ignored');
  }
  const confirmedChoice = {
    '车辆工程': {ids:['G06','G08','G09'],credits:4.5,label:'三组三选一'},
    '软件工程': {ids:['G09','G10'],credits:4,module:'进阶研学·选修'},
  }[plan.name];
  if(confirmedChoice) {
    const {ids,credits,label='两组二选一',module='专业课程·选修'}=confirmedChoice;
    const branches=ids.map(requireGroup);
    if(branches.some(g=>g['最低学分']!==credits||g['所属模块']!==module))throw new Error(`${plan.name}: expected ${ids.length} ${credits}-credit groups in ${module}`);
    plan.electiveChoices=[{id:'X01',groupIds:ids,minimum:credits,label,
      rule:`${label}，在所选组内修满 ${credits} 学分；各组学分不混合计算。`,source:'用户确认',date:'2026-10-19'}];
    for(const issue of plan.issues.filter(i=>i['类型']==='选修组要求与小计不一致'&&i['描述'].includes(module)))
      resolve(issue,`${module}由 ${ids.join('、')} ${label}，每组要求 ${credits} 学分。`,`任选一组修满 ${credits} 学分即可，各组不累加，也不混合不同组的学分。`);
  }
  const confirmedPool = {
    '物流管理': {ids:['G07','G08'],credits:11},
    '英语': {ids:['G06','G07'],credits:12},
    '金属材料工程': {ids:['G07','G08'],credits:4},
    '高分子材料与工程': {ids:['G07','G08'],credits:14},
  }[plan.name];
  if(confirmedPool) {
    const {ids,credits}=confirmedPool;
    const branches=ids.map(requireGroup);
    if(branches.some(g=>g['最低学分']!==credits||g['所属模块']!=='专业课程·选修'))throw new Error(`${plan.name}: expected professional elective groups with ${credits}-credit requirements`);
    const members=plan.courses.filter(c=>branches.some(g=>g.memberIds.includes(c.id)));
    Object.assign(branches[0],{
      memberIds:members.map(c=>c.id),'成员记录ID':members.map(c=>c.recordId),'包含课程':members.map(c=>c.code),
      pages:[...new Set(members.map(c=>c.page))],'跨页':[...new Set(members.map(c=>c.page))],
      '最低学分':credits,'完整选择规则':`本组全部课程统一选修，合计至少 ${credits} 学分。`,
      '核对状态':`用户确认整体选修${credits}学分`,originalGroupIds:ids,
    });
    members.forEach(c=>c.group=ids[0]);
    plan.groups=plan.groups.filter(g=>!ids.slice(1).includes(g['组编号']));
    plan.electiveChoices=(plan.electiveChoices||[]).filter(c=>!c.groupIds.some(id=>ids.includes(id)));
    if(!plan.electiveChoices.length)delete plan.electiveChoices;
    for(const issue of plan.issues.filter(i=>(i['类型']==='选修组要求与小计不一致'&&i['描述'].includes('专业课程·选修'))||(i['类型']==='课程池容量小于最低要求'&&ids.some(id=>new RegExp(`组${id}(?![0-9])`).test(i['描述'])))))
      resolve(issue,`专业课程·选修的全部课程合并为一个课程池，整体要求 ${credits} 学分。`,`可从原 ${ids.join('、')} 的全部课程中累计修满 ${credits} 学分；取消二选一及原分组容量不足提示。`);
  }
  const noQuota={
    '工业设计':{id:'G07',courses:['产品设计模型制作','汽车油泥模型制作','服务设计与创新实践课程设计','服务与体验设计课程设计'],quotaGroup:'G08',quota:11},
    '新能源汽车工程':{id:'G05',courses:['车用动力清洁燃料','车用燃料电池技术','混合动力汽车能量管理技术','内燃动力零碳技术','汽车NVH控制技术'],quotaGroup:'G06',quota:4},
    '机器人工程':{id:'G07',courses:['DSP原理及工程应用','感知与人机交互'],quotaGroup:'G08',quota:4},
    '生物技术':{id:'G06',courses:['合成生物学','生物信息学(双语)','系统生物学(英语)'],quotaGroup:'G07',quota:10},
    '软件工程':{id:'G07',courses:['软件案例与分析','软件过程管理','软件质量工程'],quotaGroup:'G05',quota:11},
    '食品质量与安全':{id:'G07',courses:['食品标准与法规A','食品添加剂','食品安全风险评估'],quotaGroup:'G08',quota:6,extractedOnly:true},
  }[plan.name];
  if(noQuota){
    const group=requireGroup(noQuota.id),quotaGroup=requireGroup(noQuota.quotaGroup);
    const names=plan.courses.filter(c=>group.memberIds.includes(c.id)).map(c=>c.name);
    if(group['最低学分']!==null||names.length!==noQuota.courses.length||noQuota.courses.some(n=>!names.includes(n))||quotaGroup['最低学分']!==noQuota.quota)throw new Error(`${plan.name}: unmarked course context changed`);
    group.optional=true;
    group['完整选择规则']='无单独最低学分要求；不附加修读学分，不冲抵其他课程组的最低要求。';
    group['核对状态']='已按课程表上下文处理';
    group.requirementBasis={source:noQuota.extractedOnly?'课程表提取记录上下文推断':'PDF课程表上下文核对',pages:group.pages,quotaGroup:noQuota.quotaGroup,quota:noQuota.quota,date:'2026-10-19'};
    for(const issue of plan.issues.filter(i=>i['类型']==='选修组要求未标注'&&new RegExp(`组${noQuota.id}(?![0-9])`).test(i['描述'])))
      resolve(issue,`该课程块未标单独最低要求，按无单独要求处理；${noQuota.quotaGroup} 的 ${noQuota.quota} 学分要求仍独立保留。`,'不增加学分差额，也不把这批课程自动计入另一个有最低学分要求的课程池。','resolved',group.requirementBasis.source);
  }
  if(plan.name==='材料成型及控制工程'){
    const casting=requireGroup('G06'),original=requireGroup('G07');
    const expected=[
      ['铸造方向','G06',['材料成型工艺及设备(铸造)','铸造合金及制备','铸型及铸辅材料','铸造信息化','特种铸造与先进凝固技术']],
      ['锻压方向','G07',['材料成型工艺及设备(冲压)','锻造工艺及模具设计','塑料成型工艺及模具设计','特种与先进塑性成形技术','塑性成形信息化']],
      ['焊接方向','G07-W',['材料成型工艺及设备(焊接)','焊接结构与生产','先进连接方法','材料焊接性','焊接信息化']],
    ];
    const existing=new Set([...casting.memberIds,...original.memberIds]);
    const sources=expected.map(([label,id,names])=>{
      const members=plan.courses.filter(c=>existing.has(c.id)&&names.includes(c.name));
      if(members.length!==names.length||Math.abs(members.reduce((sum,c)=>sum+c.credits,0)-11)>0.001)throw new Error(`材料成型: ${label} pool changed`);
      return {label,id,members};
    });
    if(existing.size!==15||sources.flatMap(s=>s.members).length!==15)throw new Error('材料成型: expected three separate five-course modules');
    const template={...original};
    for(const {label,id,members} of sources){
      let group=plan.groups.find(g=>g['组编号']===id);
      if(!group){group={...template,'组编号':id};plan.groups.splice(plan.groups.indexOf(original)+1,0,group);}
      Object.assign(group,{label,memberIds:members.map(c=>c.id),'成员记录ID':members.map(c=>c.recordId),'包含课程':members.map(c=>c.code),pages:[...new Set(members.map(c=>c.page))],
        '最低学分':11,'完整选择规则':'选修11学分','子模块要求':null,children:[],'核对状态':'已依据三个方向选一的原文说明核对'});
      for(const c of members)c.group=id;
    }
    plan.electiveChoices=[{id:'X01',label:'三个方向选一',groupIds:['G06','G07','G07-W'],minimum:11,
      rule:'铸造、锻压、焊接三个方向选一个，在所选方向内修满11学分；不混合不同方向学分。',source:'PDF第2页培养方案说明第5条及第4—5页课程表',date:'2026-10-19'}];
    for(const issue of plan.issues.filter(i=>i['类型']==='选修组要求未标注'&&/组G06(?!\d)/.test(i['描述'])))
      resolve(issue,'原文要求铸造、锻压、焊接三个方向选一个，三个方向各有 5 门课程、合计 11 学分；空白不是无方向要求。','分别计算三个方向，任选一个完成 11 学分，不把方向课程混算。','resolved','PDF上下文核对');
  }
  if(plan.name==='机械电子工程') {
    const ids=['G07','G08','G09','G10'];
    const names=['机电模块','液压模块','机器人模块','医疗装备模块'];
    ids.forEach((id,index)=>{
      const group=requireGroup(id);
      const members=plan.courses.filter(c=>group.memberIds.includes(c.id));
      if(group['最低学分']!==4||group['所属模块']!=='专业课程·选修'||members.length!==5||members.some(c=>c.direction!==names[index]))throw new Error('机械电子工程: expected four four-credit professional elective blocks');
      group.displayName=names[index];
      group['完整选择规则']='在本组内选修至少 4 学分。';
    });
    for(const [id,name,credits] of [['G11','经济管理模块',1],['G12','学院共建专业选修平台',2]]) {
      const group=requireGroup(id);
      if(group['最低学分']!==credits||plan.courses.filter(c=>group.memberIds.includes(c.id)).some(c=>c.direction!==name))throw new Error('机械电子工程: required elective blocks do not match');
      group.displayName=name;
      group.requiredModule=true;
      group['完整选择规则']=`本组必选，须单独修满 ${credits} 学分，与四选一要求分别完成。`;
    }
    plan.electiveChoices=[{id:'X01',groupIds:ids,minimum:4,label:'四组选一',
      rule:'机电、液压、机器人、医疗装备四个模块中任选一组，在所选组内修满 4 学分；经济管理模块 1 学分、学院共建专业选修平台 2 学分均须另行完成，专业选修合计 7 学分。',source:'用户确认',date:'2026-10-19'}];
    for(const issue of plan.issues.filter(i=>i['类型']==='选修组要求与小计不一致'&&i['描述'].includes('专业课程·选修')))
      resolve(issue,'四个 4 学分专业模块选一组，另须完成经济管理模块 1 学分和学院共建专业选修平台 2 学分，合计 7 学分。','四个互选模块不累加，也不跨组混合学分；两个必选模块分别满足，专业课程选修按 7 学分核算。');
  }
  if(plan.name==='交通运输') {
    const branches=['G06','G07'].map(requireGroup);
    if(branches.some(g=>g['最低学分']!==10||g['所属模块']!=='专业课程·选修'))throw new Error('交通运输: expected two ten-credit professional elective groups');
    plan.electiveChoices=[{id:'X01',groupIds:['G06','G07'],minimum:10,
      rule:'两组二选一，在所选组内修满10学分；两组学分不混合计算。',source:'用户确认',date:'2026-10-19'}];
    for(const issue of plan.issues.filter(i=>i['类型']==='选修组要求与小计不一致'&&i['描述'].includes('专业课程·选修')))
      resolve(issue,'专业课程选修由 G06、G07 两组二选一，每组要求 10 学分。','任选一组修满 10 学分即可，不要求两组同时完成，也不混合两组学分。');
  }
  if(plan.name==='产品设计') {
    const required=requireGroup('G07'),optional=requireGroup('G09');
    const expected=['产品设计模型制作','汽车油泥模型制作','服务设计与创新实践课程设计','服务与体验设计课程设计','交通工具设计初步课程设计','交通工具设计课程设计(I)','文创产品设计课程设计','乡居产品系统设计课程设计','公共服务系统设计课程设计'];
    const actual=plan.courses.filter(c=>required.memberIds.includes(c.id)).map(c=>c.name);
    if(required['最低学分']!==11||actual.length!==expected.length||expected.some(n=>!actual.includes(n)))throw new Error('产品设计: clarified eleven-credit pool does not match source course list');
    const other=plan.courses.filter(c=>optional.memberIds.includes(c.id)).map(c=>c.name);
    if(other.length!==2||!other.includes('交通工具设计课程设计(II)')||!other.includes('可持续发展系统设计课程设计'))throw new Error('产品设计: optional course list changed');
    optional.optional=true;
    optional['完整选择规则']='无最低学分要求；这两门课程不属于前述11学分课程池。';
    optional['核对状态']='用户确认无最低学分要求';
    for(const issue of plan.issues.filter(i=>i['类型']==='选修组要求未标注'&&/组G09(?!\d)/.test(i['描述'])))
      resolve(issue,'9 门指定实践选修课属于 G07，要求 11 学分；G09 的两门课程无最低学分要求。','11 学分只在指定的 9 门课中计算，其余两门不增加要求，也不冲抵这 11 学分。');
  }
  if(plan.name==='信息管理与信息系统') {
    const optional=requireGroup('G06');
    optional.optional=true;
    optional['完整选择规则']='无单独最低学分要求。';
    optional['核对状态']='按用户要求忽略未标注要求';
    for(const issue of plan.issues) {
      if(issue['类型']==='课程代码缺失')resolve(issue,'缺失课程代码留空。','保留课程，不编造代码。','ignored');
      if(issue['类型']==='选修组要求未标注'&&/组G06(?!\d)/.test(issue['描述']))resolve(issue,'按用户要求忽略该组未标注要求。','不为这组附加最低学分或待确认提示。','ignored');
    }
  }
  return plan;
}
