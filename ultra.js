/* BOO! 4.2 / optional enhancement layer; no dependencies. */
(()=>{'use strict';
 const root=document.documentElement,reduce=matchMedia('(prefers-reduced-motion: reduce)'),fine=matchMedia('(hover: hover) and (pointer: fine)');
 const all=(selector,scope=document)=>Array.from(scope.querySelectorAll(selector));
 // Wrap existing lines without modifying the text or the accent markup.
 for(const title of all('.hero h1,.heading-row h2')){
   const lines=[[]];for(const node of Array.from(title.childNodes)){if(node.nodeName==='BR')lines.push([]);else lines.at(-1).push(node);}
   title.setAttribute('aria-label',lines.map(nodes=>nodes.map(n=>n.textContent).join('')).join(' '));const fragment=document.createDocumentFragment();lines.forEach((nodes,i)=>{const outer=document.createElement('span'),inner=document.createElement('span');outer.className='motion-line';inner.className='motion-line-inner';inner.style.setProperty('--line-index',i);inner.append(...nodes);outer.append(inner);fragment.append(outer);});title.replaceChildren(fragment);
 }
 root.classList.add('ultra-ready');
 for(const el of all('.btn,.price-button,.nav-contact,.gallery-tab,.icon-btn'))el.addEventListener('pointerdown',e=>{if(reduce.matches||e.button!==0)return;el.querySelector('.ink-ripple')?.remove();const r=el.getBoundingClientRect();const ink=document.createElement('span');ink.className='ink-ripple';ink.setAttribute('aria-hidden','true');ink.style.setProperty('--ink-x',`${e.clientX-r.left}px`);ink.style.setProperty('--ink-y',`${e.clientY-r.top}px`);el.append(ink);const cleanup=()=>ink.remove();ink.addEventListener('animationend',cleanup,{once:true});setTimeout(cleanup,750);},{passive:true});
 // Animate gallery metadata only when its value actually changes.
 const label=document.querySelector('#gallery-label'),count=document.querySelector('#gallery-count');
 for(const [el,cls] of [[label,'gallery-label-change'],[count,'count-change']]){if(!el)continue;let last=el.textContent;new MutationObserver(()=>{if(last===el.textContent)return;last=el.textContent;if(reduce.matches)return;el.classList.remove(cls);requestAnimationFrame(()=>requestAnimationFrame(()=>el.classList.add(cls)));}).observe(el,{childList:true,characterData:true,subtree:true});}
 // Stop decorative animation in a hidden browser tab, even if the hero is onscreen.
 document.addEventListener('visibilitychange',()=>root.classList.toggle('tab-hidden',document.hidden));
})();
