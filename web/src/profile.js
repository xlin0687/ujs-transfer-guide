import { esc, icon } from './ui.js';
function majorBanner(catalog,id,target=false){
  const p=catalog.plans.find(x=>x.id===id),label=target?'目标专业':'我的专业';
  return `<div class="${target?'target-major-banner':'my-major-banner'}"><span class="my-major-symbol">${icon(target?'arrow':'book',22)}</span><div><span class="my-major-caption">${label}</span><strong>${p?esc(p.name):'还没有设置'}</strong><small>${p?`${esc(p.college)} · ${esc(p.version)}`:target?'选择你决定转入的专业，之后比较会自动带入。':'设置一次，之后比较会自动带入原专业。'}</small></div><button class="btn small" type="button" ${target?'data-edit-target-major':'data-edit-major'}>${p?'更改':`设置${label}`}</button></div>`;
}
export function myMajorBanner(catalog,id,targetId){
  return `<div class="profile-major-pair">${majorBanner(catalog,id)}${majorBanner(catalog,targetId,true)}</div>`;
}
export function initProfile({catalog,get,set,target=false}){
  const query=selector=>document.querySelector(target?selector.replaceAll('my-major','target-major').replaceAll('profile-','target-profile-'):selector);
  const dialog=query('#my-major-dialog'),college=query('#profile-college'),plan=query('#profile-plan'),open=query('#my-major-open');
  const colleges=[...new Set(catalog.plans.map(p=>p.college))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
  college.innerHTML='<option value="">全部学院</option>'+colleges.map(c=>`<option>${esc(c)}</option>`).join('');
  function options(selected=''){plan.innerHTML='<option value="">请选择你的专业</option>'+catalog.plans.filter(p=>!college.value||p.college===college.value).map(p=>`<option value="${p.id}" ${p.id===selected?'selected':''}>${esc(p.name)} · ${esc(p.version)}</option>`).join('');}
  function refresh(){const p=catalog.plans.find(p=>p.id===get());open.disabled=false;open.title=p?`${target?'目标专业':'我的专业'}：${p.name} · ${p.version}`:(target?'设置目标专业':'设置我的专业');open.classList.toggle('has-major',!!p);open.querySelector('.my-major-indicator').textContent=p?'已设':'设置';}
  document.addEventListener('click',event=>{if(!event.target.closest(target?'[data-edit-target-major]':'[data-edit-major]'))return;const p=catalog.plans.find(p=>p.id===get());college.value=p?.college||'';options(p?.id||'');dialog.showModal();});
  college.onchange=()=>options(plan.value);
  query('#my-major-close').onclick=()=>dialog.close();
  query('#my-major-cancel').onclick=()=>dialog.close();
  query('#my-major-form').onsubmit=event=>{event.preventDefault();if(!catalog.plans.some(p=>p.id===plan.value))return;set(plan.value);refresh();dialog.close();};
  query('#my-major-clear').onclick=()=>{set(null);refresh();dialog.close();};
  dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();});
  refresh();return refresh;
}
