'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const reduced=matchMedia('(prefers-reduced-motion: reduce)'), fine=matchMedia('(hover: hover) and (pointer: fine)');
const root=document.documentElement;root.classList.add('motion-ready');
const menu=$('.menu-toggle'), nav=$('#navigation'), header=$('.header');
function closeMenu(){menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-label','Open menu');nav.classList.remove('open');}
menu.addEventListener('click',()=>{const open=menu.getAttribute('aria-expanded')!=='true';menu.setAttribute('aria-expanded',String(open));menu.setAttribute('aria-label',open?'Close menu':'Open menu');nav.classList.toggle('open',open);});
$$('.nav-item').forEach(a=>a.addEventListener('click',closeMenu));document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu();});
document.addEventListener('pointerdown',e=>{if(!header.contains(e.target))closeMenu();});
const links=$$('.nav-item'),sections=links.map(a=>$(a.hash)), indicator=$('.nav-indicator');let pending=false,activeLink=null;
function positionIndicator(){if(!activeLink)return;indicator.style.transform=`translateX(${activeLink.offsetLeft}px) scaleX(${activeLink.offsetWidth})`;}
function syncNav(){let id=sections[0].id;for(const s of sections){if(s.getBoundingClientRect().top<=150)id=s.id;}const max=Math.max(1,root.scrollHeight-window.innerHeight);if(window.scrollY>=max-4)id=sections.at(-1).id;const next=links.find(a=>a.hash==='#'+id);if(next!==activeLink){activeLink=next;links.forEach(a=>{const active=a===next;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');});positionIndicator();}header.classList.toggle('scrolled',window.scrollY>16);pending=false;}
function requestSync(){if(!pending){pending=true;requestAnimationFrame(syncNav);}}
window.addEventListener('scroll',requestSync,{passive:true});window.addEventListener('resize',()=>{positionIndicator();requestSync();if(window.innerWidth>760)closeMenu();},{passive:true});document.fonts?.ready.then(positionIndicator);syncNav();
const views=[{src:'assets/boo-hero.webp',alt:'ROB RUN gameplay preview',label:'01 / THE WORLD'},{src:'assets/boo-icon.png',alt:'Boo! purple ghost mascot',label:'02 / BRAND IDENTITY'}];
const galleryImage=$('#gallery-image'),galleryMain=$('#gallery-main'),previous=$('.gallery-previous'),tabs=$$('.gallery-tab');let selected=0,fade=null,revision=0;
const images=views.map(v=>{const image=new Image();image.src=v.src;return image;});
async function changeView(i){if(i===selected)return;const ticket=++revision;const target=views[i];try{await images[i].decode();}catch{}if(ticket!==revision)return;if(i===selected)return;fade?.cancel();previous.src=views[selected].src;previous.classList.toggle('was-brand',selected===1);selected=i;galleryImage.src=target.src;galleryImage.alt=target.alt;galleryMain.classList.toggle('brand',i===1);$('#gallery-label').textContent=target.label;$('#gallery-count').textContent=`0${i+1} — 02`;tabs.forEach((t,j)=>{t.classList.toggle('active',j===i);t.setAttribute('aria-pressed',String(j===i));});if(!reduced.matches&&previous.animate){fade=previous.animate([{opacity:1},{opacity:0}],{duration:420,easing:'cubic-bezier(.2,.7,.2,1)'});}}
tabs.forEach((tab,i)=>tab.addEventListener('click',()=>{if(i===selected){revision++;return;}changeView(i);}));
const imageDialog=$('#image-dialog'),planDialog=$('#plan-dialog');
function openDialog(d){if(d.open)return;d.classList.remove('closing');d.showModal();}
function closeDialog(d){if(!d.open||d.classList.contains('closing'))return;if(reduced.matches){d.close();return;}d.classList.add('closing');const finish=()=>{d.removeEventListener('animationend',onEnd);clearTimeout(timer);d.close();d.classList.remove('closing');};const onEnd=e=>{if(e.target===d&&e.animationName==='dialog-out')finish();};const timer=setTimeout(finish,300);d.addEventListener('animationend',onEnd);}
$('#expand').addEventListener('click',()=>{const img=$('#full-image');img.src=views[selected].src;img.alt=views[selected].alt;openDialog(imageDialog);});
const plans=[['1 Day','1 day of access','€3.50'],['3 Days','3 days of access','€5.00'],['7 Days','7 days of access','€10.00'],['1 Month','1 month of access','€20.00'],['3 Months','3 months of access','€35.00'],['Lifetime','Lifetime access · Permanent Spoofer included','€50.00']];
$$('[data-plan]').forEach(b=>b.addEventListener('click',()=>{const [name,duration,price]=plans[Number(b.dataset.plan)];$('#plan-title').textContent=name;$('#plan-duration').textContent=duration;$('#plan-price').textContent=price;openDialog(planDialog);}));
[imageDialog,planDialog].forEach(d=>{d.querySelector('.close').addEventListener('click',()=>closeDialog(d));d.addEventListener('click',e=>{if(e.target===d)closeDialog(d);});d.addEventListener('cancel',e=>{e.preventDefault();closeDialog(d);});});$('.close-plan').addEventListener('click',()=>closeDialog(planDialog));
// Accessible FAQ accordion with a controlled height animation (no native marker or layout jump).
const faqItems = $$('.faq-item');
function setFaqItem(item, open) {
  if (!item) return;
  const button = $('.faq-question', item);
  const panel = $('.faq-answer', item);
  const running = item._faqAnimation;
  const currentlyOpen = button.getAttribute('aria-expanded') === 'true';
  if (!running && currentlyOpen === open) return;
  running?.cancel();
  button.setAttribute('aria-expanded', String(open));
  item.classList.toggle('is-open', open);
  if (reduced.matches || typeof panel.animate !== 'function') {
    panel.hidden = !open;
    panel.style.height = '';
    item._faqAnimation = null;
    return;
  }
  if (open) {
    panel.hidden = false;
    panel.style.height = '0px';
    const targetHeight = panel.scrollHeight;
    const animation = panel.animate(
      [{ height: '0px', opacity: 0, transform: 'translateY(-5px)' }, { height: `${targetHeight}px`, opacity: 1, transform: 'translateY(0)' }],
      { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)' }
    );
    item._faqAnimation = animation;
    animation.onfinish = () => {
      if (item._faqAnimation !== animation) return;
      panel.style.height = 'auto';
      item._faqAnimation = null;
    };
  } else {
    const startHeight = panel.getBoundingClientRect().height;
    const animation = panel.animate(
      [{ height: `${startHeight}px`, opacity: 1, transform: 'translateY(0)' }, { height: '0px', opacity: 0, transform: 'translateY(-4px)' }],
      { duration: 300, easing: 'cubic-bezier(.4,0,.2,1)' }
    );
    item._faqAnimation = animation;
    animation.onfinish = () => {
      if (item._faqAnimation !== animation) return;
      panel.hidden = true;
      panel.style.height = '';
      item._faqAnimation = null;
    };
  }
}
faqItems.forEach(item => {
  const button = $('.faq-question', item);
  button?.addEventListener('click', () => {
    const shouldOpen = button.getAttribute('aria-expanded') !== 'true';
    if (shouldOpen) faqItems.filter(other => other !== item).forEach(other => setFaqItem(other, false));
    setFaqItem(item, shouldOpen);
  });
});

// Avatar paths are shared by the header owner chips and speech bubbles.
$$('.speaker-avatar img, .header-owner-photo').forEach(img => {
  const showFallback = () => {
    img.hidden = true;
    img.parentElement?.classList.add('avatar-fallback');
  };
  img.addEventListener('error', showFallback, { once: true });
  if (img.complete && img.naturalWidth === 0) showFallback();
});

// Reveal owner statements with a readable, scroll-triggered typewriter effect.
function typeOwnerMessage(paragraph) {
  if (!paragraph || paragraph.dataset.typed === 'true') return;
  const fullText = paragraph.textContent.trim();
  if (!fullText) return;
  paragraph.dataset.typed = 'true';
  paragraph.setAttribute('aria-label', fullText);
  if (reduced.matches || typeof IntersectionObserver === 'undefined') return;

  const output = document.createElement('span');
  output.className = 'typewriter-output';
  output.setAttribute('aria-hidden', 'true');
  const caret = document.createElement('span');
  caret.className = 'typewriter-caret';
  caret.setAttribute('aria-hidden', 'true');
  paragraph.replaceChildren(output, caret);
  paragraph.classList.add('is-typing');

  const characters = Array.from(fullText);
  let position = 0;
  const writeNext = () => {
    if (position >= characters.length) {
      paragraph.classList.add('typing-complete');
      caret.remove();
      return;
    }
    const character = characters[position++];
    output.textContent += character;
    const pause = /[.!?]/.test(character) ? 230 : /[,;:—]/.test(character) ? 135 : 27;
    window.setTimeout(writeNext, pause);
  };
  window.setTimeout(writeNext, 240);
}

const ownerTypewriterObserver = 'IntersectionObserver' in window && !reduced.matches
  ? new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) {
        ownerTypewriterObserver.unobserve(entry.target);
        typeOwnerMessage(entry.target);
      }
    }), { threshold: .42, rootMargin: '0px 0px -6% 0px' })
  : null;
$$('[data-typewriter]').forEach(paragraph => {
  if (ownerTypewriterObserver) ownerTypewriterObserver.observe(paragraph);
  else paragraph.dataset.typed = 'true';
});
const visual=$('.hero-visual');
if('IntersectionObserver' in window){const visibility=new IntersectionObserver(es=>es.forEach(e=>e.target.classList.toggle('in-view',e.isIntersecting)));visibility.observe(visual);}else visual.classList.add('in-view');
// A damped motion loop runs only while the pointer is moving or settling.
let frame=0,px=0,py=0,cx=0,cy=0,last=0;
function applyParallax(t){frame=0;const dt=last?Math.min(48,t-last):16;last=t;const k=1-Math.exp(-dt/105);cx+=(px-cx)*k;cy+=(py-cy)*k;if(Math.abs(px-cx)+Math.abs(py-cy)<.002){cx=px;cy=py;}visual.style.setProperty('--mx',`${cx*16}px`);visual.style.setProperty('--my',`${cy*12}px`);visual.style.setProperty('--rx',`${-cy*5}deg`);visual.style.setProperty('--ry',`${cx*6}deg`);if(cx!==px||cy!==py)frame=requestAnimationFrame(applyParallax);else last=0;}
function scheduleParallax(){if(!frame)frame=requestAnimationFrame(applyParallax);}
function resetParallax(){px=py=0;scheduleParallax();}
visual.addEventListener('pointermove',e=>{if(reduced.matches||!fine.matches||e.pointerType!=='mouse')return;const r=visual.getBoundingClientRect();px=Math.max(-1,Math.min(1,(e.clientX-r.left)/r.width*2-1));py=Math.max(-1,Math.min(1,(e.clientY-r.top)/r.height*2-1));scheduleParallax();},{passive:true});visual.addEventListener('pointerleave',resetParallax);reduced.addEventListener('change',resetParallax);
if('IntersectionObserver' in window&&!reduced.matches){const groups=['.section-top','.heading-row h2','.heading-row p','.speaker-note','.gallery','.identity','.price','.price-foot','.support-grid>div:first-child','.faq','.faq-item','.footer-inner'];const observer=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('revealed');observer.unobserve(e.target);setTimeout(()=>e.target.classList.add('reveal-done'),1050);}}),{threshold:.08,rootMargin:'0px 0px 20px 0px'});groups.forEach(selector=>$$(selector).forEach((el,i)=>{el.classList.add('reveal');el.style.setProperty('--reveal-delay',`${Math.min(i*75,225)}ms`);observer.observe(el);}));}
