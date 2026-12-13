/* BOO! 4.3 / SILK ENGINE. Event-driven, one shared spring loop. */
(()=>{'use strict';
 const root=document.documentElement;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const fine=matchMedia('(hover: hover) and (pointer: fine)');
 const all=(s,r=document)=>Array.from(r.querySelectorAll(s));
 const node=(name,cls)=>{const el=document.createElement(name);el.className=cls;el.setAttribute('aria-hidden','true');return el;};
 const hero=document.querySelector('.hero-visual');const identity=document.querySelector('.identity');
 const starPositions=[[12,27,3,5.5],[84,29,4,6.1],[18,82,2,4.7],[73,14,2,5.9],[92,73,3,6.8],[36,9,2,4.9],[58,90,3,7.2],[7,62,2,5.6]];
 for(const [scene,main] of [[hero,true],[identity,false]]){
   if(!scene)continue;const layer=node('div','silk-scene');layer.append(node('i','silk-orbit silk-loop'));
   if(main)layer.append(node('i','silk-orbit alt silk-loop'),node('i','silk-corner'),node('i','silk-corner end'),node('i','silk-scan silk-loop'));
   starPositions.slice(0,main?8:4).forEach(([x,y,size,duration],i)=>{const star=node('i','silk-star silk-loop');star.style.cssText=`--x:${x}%;--y:${y}%;--sz:${size}px;--duration:${duration}s;--delay:${-i*.83}s`;layer.append(star);});
   scene.prepend(layer);
 }
 document.querySelector('.gallery-main')?.append(node('i','silk-image-edge'));
 for(const group of ['.nav-item','.hero-actions .btn','.window-dots i'])all(group).forEach((el,i)=>el.style.setProperty('--silk-order',i));
 root.classList.add('silk-ready');
 root.classList.toggle('tab-hidden',document.hidden);
 const visible=new Set();
 if('IntersectionObserver' in window){const obs=new IntersectionObserver(entries=>entries.forEach(e=>{e.target.classList.toggle('silk-visible',e.isIntersecting);if(e.isIntersecting)visible.add(e.target);else visible.delete(e.target);}),{threshold:0});for(const el of [hero,identity])if(el)obs.observe(el);}
 else for(const el of [hero,identity])el?.classList.add('silk-visible');
 // Child reveals happen once, only after the parent begins its own reveal. No hidden content when JS fails.
 const activeAnimations=new Set();
 const track=a=>{activeAnimations.add(a);const done=()=>activeAnimations.delete(a);a.onfinish=done;a.oncancel=done;return a;};
 const revealGroups=[['.price',['.price-top','h3','p','.price-amount','.price-button']],['.identity',['.identity-top','.identity-art','.identity-bottom']],['.gallery',['.gallery-bar']],['.section-top',['.section-label','.section-aside']],['.support-grid>div:first-child',['h2','p','.contact-link']],['.faq',['.faq-heading','.faq-item']],['.footer-inner',['.logo',':scope>span','.back-top']]];
 if(!reduced.matches&&'IntersectionObserver' in window&&Element.prototype.animate){
   const groups=new Map();const io=new IntersectionObserver(entries=>{for(const e of entries){if(!e.isIntersecting)continue;io.unobserve(e.target);if(reduced.matches||document.hidden)continue;const children=groups.get(e.target)||[];children.forEach((el,i)=>{const delay=Number.parseFloat(getComputedStyle(e.target).getPropertyValue('--reveal-delay'))||0;track(el.animate([{opacity:.12,transform:'translateY(9px)'},{opacity:1,transform:'none'}],{duration:620,delay:Math.min(400,delay+80+i*55),easing:'cubic-bezier(.16,1,.3,1)',fill:'backwards'}));});}},{threshold:.08});
   for(const [selector,children] of revealGroups)for(const parent of all(selector)){groups.set(parent,children.flatMap(s=>all(s,parent)));io.observe(parent);}
 }
 // All pointer feedback shares one requestAnimationFrame. Geometry is read on entry, not every frame.
 const states=[];const pending=new Set();let raf=0,last=0;
 function canRun(){return !reduced.matches&&fine.matches&&!document.hidden;}
 function render(s){if(s.kind==='mag'){s.el.style.setProperty('--mag-x',`${s.x.toFixed(2)}px`);s.el.style.setProperty('--mag-y',`${s.y.toFixed(2)}px`);}else s.spot.style.transform=`translate3d(${(s.x-130).toFixed(1)}px,${(s.y-130).toFixed(1)}px,0)`;}
 function tick(t){raf=0;const dt=last?Math.min(32,t-last):16;last=t;const k=1-Math.exp(-dt/75);for(const s of pending){s.x+=(s.tx-s.x)*k;s.y+=(s.ty-s.y)*k;if(Math.abs(s.tx-s.x)+Math.abs(s.ty-s.y)<.06){s.x=s.tx;s.y=s.ty;pending.delete(s);}render(s);}if(pending.size&&canRun())raf=requestAnimationFrame(tick);else last=0;}
 function schedule(s){if(!canRun())return;pending.add(s);if(!raf)raf=requestAnimationFrame(tick);}
 function reset(s,immediate=false){s.el.classList.remove('silk-tracking','is-tracking');s.rect=null;if(s.kind==='mag'){s.tx=s.ty=0;if(immediate){s.x=s.y=0;render(s);}else schedule(s);}else{pending.delete(s);}}
 function attach(el,kind){const s={el,kind,x:0,y:0,tx:0,ty:0,rect:null,spot:null};states.push(s);if(kind==='mag')el.classList.add('magnetic');else{ s.spot=node('i','silk-spot');el.prepend(s.spot);}
   el.addEventListener('pointerenter',e=>{if(!canRun()||e.pointerType!=='mouse')return;s.rect=el.getBoundingClientRect();if(kind==='spot'){s.x=s.tx=e.clientX-s.rect.left;s.y=s.ty=e.clientY-s.rect.top;render(s);}el.classList.add('silk-tracking','is-tracking');},{passive:true});
   el.addEventListener('pointermove',e=>{if(!canRun()||e.pointerType!=='mouse')return;if(!s.rect)s.rect=el.getBoundingClientRect();const r=s.rect;const x=e.clientX-r.left,y=e.clientY-r.top;if(kind==='mag'){s.tx=Math.max(-1,Math.min(1,x/r.width*2-1))*5;s.ty=Math.max(-1,Math.min(1,y/r.height*2-1))*3.5;}else{s.tx=x;s.ty=y;}el.classList.add('silk-tracking','is-tracking');schedule(s);},{passive:true});
   el.addEventListener('pointerleave',()=>reset(s),{passive:true});el.addEventListener('blur',()=>reset(s));
 }
 for(const el of all('.hero-actions .btn,.nav-contact,.band-arrow,.icon-btn'))attach(el,'mag');
 for(const el of all('.price,.identity'))attach(el,'spot');
 function invalidate(){for(const s of states)s.rect=null;}
 window.addEventListener('scroll',invalidate,{passive:true});window.addEventListener('resize',invalidate,{passive:true});
 function stop(){cancelAnimationFrame(raf);raf=last=0;pending.clear();for(const s of states)reset(s,true);for(const a of activeAnimations)a.cancel();activeAnimations.clear();}
 reduced.addEventListener('change',()=>{if(reduced.matches)stop();});fine.addEventListener('change',()=>{if(!fine.matches)stop();});
 document.addEventListener('visibilitychange',()=>{root.classList.toggle('tab-hidden',document.hidden);if(document.hidden)stop();});
 // Gallery swaps: the original crossfade remains the only outgoing image animation.
 const image=document.querySelector('#gallery-image');let lastSource=image?.getAttribute('src');let incoming;
 if(image&&Element.prototype.animate)new MutationObserver(()=>{const src=image.getAttribute('src');if(src===lastSource)return;lastSource=src;incoming?.cancel();if(reduced.matches||document.hidden)return;incoming=track(image.animate([{scale:1.025},{scale:1}],{duration:650,easing:'cubic-bezier(.16,1,.3,1)'}));}).observe(image,{attributes:true,attributeFilter:['src']});
})();
