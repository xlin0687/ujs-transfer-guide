// User-confirmed planning rules, 2026-10-22. They are not a school approval.
export const foundationalReplacementPolicy = Object.freeze({
  id:'math-physics-hierarchy-20261022',
  mathOrder:['数学分析','工科数学分析','高等数学A','高等数学B','高等数学C','高等数学D','高等数学E'],
  physicsOrder:['大学物理A','大学物理B','大学物理C','大学物理D'],
  higherLevelOverridesCredits:true,
  sameLevelRequiresSufficientCredits:true,
  numberedPartsMustCorrespond:true,
  completeCourseRequiresBothVolumes:true,
  physicsDSecondVolumeException:true,
  physicsExperimentsIncluded:false,
});

const partNumbers={I:1,II:2,III:3,'1':1,'2':2,'3':3,'一':1,'二':2,'三':3,'上':1,'下':2};
const validCredits=course=>Number.isFinite(course.credits)&&course.credits>0;

export function foundationalCourse(course) {
  if(course.weeks!=null)return null;
  const name=String(course.name||'').normalize('NFKC').toUpperCase().replace(/\s/g,'').replace(/（/g,'(').replace(/）/g,')');
  const match=name.match(/^(工科数学分析|数学分析|高等数学|高数|大学物理)([A-E])?(?:\((I{1,3}|[1-3一二三上下])\)|(I{1,3}|[1-3一二三上下]))?$/);
  if(!match)return null;
  const [,base,grade,bracketed,bare]=match;
  const part=partNumbers[bracketed||bare]||null;
  if(base==='大学物理')return grade&&'ABCD'.includes(grade)?{family:'physics',tier:5-'ABCD'.indexOf(grade),series:`大学物理${grade}`,grade,part}:null;
  if(base==='数学分析'||base==='工科数学分析')return grade?null:{family:'math',tier:base==='数学分析'?8:7,series:base,part};
  return grade?{family:'math',tier:6-'ABCDE'.indexOf(grade),series:`高等数学${grade}`,grade,part}:null;
}

function levelRule(sources,target,from,to) {
  if(from.family!==to.family||sources.some(c=>!validCredits(c))||!validCredits(target))return null;
  const credits=sources.reduce((total,c)=>total+c.credits,0);
  if(from.tier<to.tier||from.tier===to.tier&&credits<target.credits)return null;
  const reason=from.tier>to.tier
    ? `${from.series}层级高于${to.series}，按已确认规则可替换${credits<target.credits?'（高层级允许学分较少）':''}`
    : `同层级，原课程${credits}学分不少于目标${target.credits}学分`;
  return {ruleId:from.tier>to.tier?'higher-level':'same-level-credits',reason,sourceTier:from.tier,targetTier:to.tier};
}

export function singleCourseReplacement(source,target) {
  const from=foundationalCourse(source),to=foundationalCourse(target);
  if(!from||!to||from.family!==to.family)return null;
  // The supplied theory-physics note explicitly allows D to replace the
  // second ABC volume; this exception must not become D -> first volume.
  if(from.family==='physics'&&from.grade==='D'&&from.part===null&&to.part===2&&'ABC'.includes(to.grade)&&validCredits(source)&&validCredits(target)&&source.credits>=target.credits){
    return {ruleId:'physics-d-second-volume',reason:'按已提供的大学物理替换说明：大学物理D可替换A/B/C的第二分册，且原学分不少于目标学分',sourceTier:from.tier,targetTier:to.tier};
  }
  if(from.part!==to.part)return null;
  return levelRule([source],target,from,to);
}

export function combinedCourseReplacement(available,target,used) {
  const to=foundationalCourse(target);
  if(!to||to.part!==null)return null;
  const candidates=[];
  for(const first of available){
    if(used.has(first.id))continue;
    const from=foundationalCourse(first);
    if(!from||from.part!==1||from.family!==to.family)continue;
    for(const second of available){
      if(second.id===first.id||used.has(second.id))continue;
      const next=foundationalCourse(second);
      if(!next||next.part!==2||next.series!==from.series)continue;
      const rule=levelRule([first,second],target,from,to);
      if(rule)candidates.push({sources:[first,second],...rule,ruleId:`combined-${rule.ruleId}`,reason:`${first.name}＋${second.name}组合替换；${rule.reason}`});
    }
  }
  return candidates.sort((a,b)=>a.sourceTier-b.sourceTier||a.sources.reduce((n,c)=>n+c.credits,0)-b.sources.reduce((n,c)=>n+c.credits,0))[0]||null;
}
