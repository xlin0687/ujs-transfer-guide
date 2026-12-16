import { esc, icon, sourceLink, faqItem, formatAnswer } from './ui.js';
import { faqs } from './content.js';

export function initAssistant({ getContext, getPageLabel }) {
  const dialog=document.querySelector('#assistant');
  const launch=document.querySelector('#assistant-launch');
  const input=dialog.querySelector('#ask-input');
  const form=dialog.querySelector('#ask-form');
  const result=dialog.querySelector('#assistant-result');
  const scroll=dialog.querySelector('#assistant-scroll');
  const send=dialog.querySelector('button[type="submit"]');
  const stop=dialog.querySelector('#assistant-stop');
  let conversation=[];
  let active=null;
  let generation=0;
  const byline=()=>`<div class="answer-byline">${icon('book',14)}<span>AI助手</span></div>`;

  function updateInput() {
    input.style.height='auto';
    input.style.height=`${Math.min(144,Math.max(66,input.scrollHeight))}px`;
    dialog.querySelector('#assistant-character-count').textContent=`${input.value.length} / 1200`;
    send.disabled=Boolean(active)||!input.value.trim();
  }
  function scrollToAnswer() { scroll.scrollTo({top:scroll.scrollHeight,behavior:'instant'}); }
  function scrollToTurn(turn) {
    const top=scroll.scrollTop+turn.getBoundingClientRect().top-scroll.getBoundingClientRect().top-24;
    scroll.scrollTo({top:Math.max(0,top),behavior:'instant'});
  }
  function setBusy() {
    stop.hidden=!active;
    result.setAttribute('aria-busy',String(Boolean(active)));
    updateInput();
  }
  function reset() {
    generation++;
    active?.controller.abort();
    active=null;
    conversation=[];
    result.innerHTML='';
    dialog.classList.remove('has-conversation');
    input.value='';
    setBusy();
    scroll.scrollTop=0;
    input.focus({preventScroll:true});
  }
  launch.onclick=()=>{
    dialog.querySelector('#assistant-context').textContent=`当前页面：${getPageLabel()}`;
    dialog.showModal();
    launch.setAttribute('aria-expanded','true');
    updateInput();
    input.focus({preventScroll:true});
  };
  dialog.querySelector('#assistant-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    launch.setAttribute('aria-expanded','false');
    launch.focus({preventScroll:true});
  });
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog)return;
    const rect=dialog.getBoundingClientRect();
    if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();
  });
  dialog.querySelectorAll('[data-ask]').forEach(button=>button.onclick=()=>{
    input.value=button.dataset.ask;
    updateInput();
    input.focus();
  });
  dialog.querySelector('#assistant-reset').onclick=reset;
  stop.onclick=()=>{if(active){active.cancelled=true;active.controller.abort();}};
  input.oninput=updateInput;
  input.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing&&event.keyCode!==229){
      event.preventDefault();
      if(!send.disabled)form.requestSubmit();
    }
  });
  result.addEventListener('click',event=>{
    const retry=event.target.closest('.assistant-retry');
    if(retry&&!active){input.value=retry.closest('.chat-turn').querySelector('.chat-question').textContent;updateInput();form.requestSubmit();}
  });

  form.onsubmit=async event=>{
    event.preventDefault();
    const question=input.value.trim();
    if(active||!question||question.length>1200)return;
    const version=generation;
    const request={controller:new AbortController(),cancelled:false,timedOut:false};
    active=request;
    const turn=document.createElement('div');
    turn.className='chat-turn';
    turn.innerHTML=`<p class="chat-question">${esc(question)}</p><div class="chat-pending"><span class="assistant-pending-mark" aria-hidden="true"></span><span>正在整理回答…</span></div>`;
    result.append(turn);
    dialog.classList.add('has-conversation');
    input.value='';
    setBusy();
    scrollToAnswer();
    const pending=turn.querySelector('.chat-pending');
    // The server supports up to 120 seconds; allow five more for the response.
    const timer=setTimeout(()=>{request.timedOut=true;request.controller.abort();},125000);
    try{
      const response=await fetch('/api/ask',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({question,...getContext(),history:conversation.slice(-6)}),
        signal:request.controller.signal,
      });
      const data=response.headers.get('content-type')?.includes('application/json')?await response.json():null;
      if(version!==generation)return;
      if(!response.ok||!data||typeof data.answer!=='string'||!data.answer.trim())throw new Error(data?.error||'暂时未能获得回答，请稍后重试');
      const sources=Array.isArray(data.sources)?data.sources:[];
      pending.outerHTML=`<div class="assistant-answer">${byline()}<div class="answer-content">${formatAnswer(data.answer)}</div>${data.finishReason==='length'?'<p class="assistant-stopped">回答达到长度上限，你可以继续追问。</p>':''}${sources.length?`<details class="assistant-sources"><summary>${sources.some(s=>s.kind==='provided')?'相关资料':'官方资料'} ${sources.length} ${icon('down',13)}</summary><div>${sources.map(sourceLink).join('')}</div></details>`:''}</div>`;
      conversation.push({role:'user',content:question},{role:'assistant',content:data.answer});
    }catch(error){
      if(version!==generation)return;
      if(request.cancelled){
        pending.outerHTML=`<div class="assistant-answer">${byline()}<p class="assistant-stopped">已停止回答，可以继续提问。</p></div>`;
      }else{
        const related=faqs.filter(f=>question.includes('学分')?f.q.includes('学分'):question.includes('排名')?f.q.includes('排名'):f.category==='专业选择').slice(0,2);
        const message=request.timedOut?'回答用时较长，请重试。':error.message;
        pending.outerHTML=`<div class="assistant-answer">${byline()}<div class="assistant-fallback notice"><div>${esc(message)}<br>你也可以先查看下面的资料问答。<br><button type="button" class="assistant-retry">重新发送</button></div></div>${related.map(faqItem).join('')}</div>`;
      }
    }finally{
      clearTimeout(timer);
      if(version===generation){active=null;setBusy();scrollToTurn(turn);}
    }
  };
  updateInput();
}
