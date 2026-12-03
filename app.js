/* Build full-width rows from the actual image ratios, without cropping or gaps. */
{
 const grid=document.querySelector('[data-gallery]');
 if(grid){
   const photos=Array.from(grid.querySelectorAll('.project-card')).map(card=>{
     const image=card.querySelector('img');
     return {card,ratio:Number(image.getAttribute('width'))/Number(image.getAttribute('height'))};
   });
   if(photos.length&&photos.every(photo=>Number.isFinite(photo.ratio)&&photo.ratio>0)){
     let lastWidth=0;
     const layout=()=>{
       const width=grid.clientWidth;
       if(width<1||width===lastWidth)return;
       lastWidth=width;
       const gap=parseFloat(getComputedStyle(grid).columnGap)||0;
       const target=Math.max(124,Math.min(274,width*.36));
       const best=new Array(photos.length+1).fill(Infinity);
       const choice=[];
       best[photos.length]=0;
       for(let start=photos.length-1;start>=0;start--){
         let ratio=0;
         for(let end=start;end<Math.min(start+5,photos.length);end++){
           ratio+=photos[end].ratio;
           const count=end-start+1;
           const height=(width-gap*(count-1))/ratio;
           const deviation=Math.log(height/target);
           const cost=deviation**2+(count===1&&width>420?.24:0)+best[end+1];
           if(cost<best[start]){
             best[start]=cost;
             choice[start]={end:end+1,height};
           }
         }
       }
       const rows=document.createDocumentFragment();
       for(let start=0;start<photos.length;){
         const {end,height}=choice[start];
         const row=document.createElement('div');
         row.className='project-row';
         row.style.setProperty('--row-height',height+'px');
         for(let i=start;i<end;i++){
           photos[i].card.style.setProperty('--photo-ratio',photos[i].ratio);
           row.append(photos[i].card);
         }
         rows.append(row);
         start=end;
       }
       grid.replaceChildren(rows);
     };
     grid.classList.add('is-justified');
     layout();
     if('ResizeObserver'in window) new ResizeObserver(layout).observe(grid);
     else window.addEventListener('resize',layout,{passive:true});
   }
 }
}

'use strict';

{
 const motionOff=window.matchMedia('(prefers-reduced-motion: reduce)');
 const dismiss=(panel)=>{
   if(!panel.open||panel.classList.contains('is-closing'))return;
   if(motionOff.matches){panel.close();return;}
   panel.classList.add('is-closing');
   window.setTimeout(()=>{if(panel.open)panel.close();},240);
 };
 document.querySelectorAll('[data-info-open]').forEach(control=>{
   const panel=document.getElementById(control.dataset.infoOpen);
   if(!panel||typeof panel.showModal!=='function')return;
   control.addEventListener('click',()=>{
     if(panel.open)return;
     panel.showModal();
     document.body.classList.add('has-info-open');
     panel.querySelector('.info-close')?.focus({preventScroll:true});
   });
 });
 document.querySelectorAll('.info-panel').forEach(panel=>{
   panel.querySelector('.info-close')?.addEventListener('click',()=>dismiss(panel));
   panel.addEventListener('cancel',e=>{e.preventDefault();dismiss(panel);});
   panel.addEventListener('close',()=>{
     panel.classList.remove('is-closing');
     if(!document.querySelector('.info-panel[open]'))document.body.classList.remove('has-info-open');
   });
   panel.addEventListener('click',e=>{
     if(e.target!==panel)return;
     const b=panel.getBoundingClientRect();
     if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dismiss(panel);
   });
 });
}

{
 const section=document.querySelector('[data-gallery]');
 const marker=document.querySelector('.gallery-progress');
 const down=document.querySelector('[data-gallery-step]');
 const up=document.querySelector('[data-gallery-top]');
 const motionOff=window.matchMedia('(prefers-reduced-motion: reduce)');
 if(section&&marker){
   let pending=false;
   const update=()=>{
     pending=false;
     const r=section.getBoundingClientRect();
     const view=window.innerHeight;
     const p=Math.max(0,Math.min(1,-r.top/Math.max(1,r.height-view)));
     marker.style.setProperty('--gallery-progress',String(p));
     marker.hidden=false;
     if(down){
       const endVisible=r.bottom<=view+24;
       if(endVisible&&document.activeElement===down)up?.focus({preventScroll:true});
       down.hidden=endVisible;
     }
   };
   const queue=()=>{if(!pending){pending=true;requestAnimationFrame(update);}};
   update();
   window.addEventListener('scroll',queue,{passive:true});
   window.addEventListener('resize',queue,{passive:true});
   window.addEventListener('pageshow',queue);
   down?.addEventListener('click',event=>{
     if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
     event.preventDefault();
     const rect=section.getBoundingClientRect(), view=window.innerHeight;
     const furthest=window.scrollY+Math.max(0,rect.bottom-view+24);
     const target=Math.min(furthest,window.scrollY+view*.76);
     window.scrollTo({top:target,behavior:motionOff.matches?'auto':'smooth'});
   });
   if('ResizeObserver' in window) new ResizeObserver(queue).observe(section);
   if('IntersectionObserver' in window&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
     const once=new IntersectionObserver((entries,observer)=>{
       entries.forEach(entry=>{
         if(entry.isIntersecting){
           observer.unobserve(entry.target);
           const image=entry.target.querySelector('img');
           const reveal=()=>{
             const media=entry.target;
             media.addEventListener('animationend',()=>media.classList.remove('is-revealing'),{once:true});
             media.classList.add('is-revealing');
           };
           if(image?.complete&&image.naturalWidth) reveal();
           else image?.addEventListener('load',reveal,{once:true});
         }
       });
     },{threshold:.18});
     section.querySelectorAll('.project-media').forEach(media=>once.observe(media));
   }
 }
}

{
 const grid=document.querySelector('[data-gallery]');
 const enabled=window.matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
 if(grid){
   let candidate=null, active=null, returning=null, timer=0;
   const enter=()=>{
     if(!returning&&candidate&&enabled.matches&&candidate.matches(':hover')){
       active=candidate;
       active.classList.add('is-lifted');
     }
   };
   const select=(next)=>{
     if(next===candidate)return;
     candidate=next;
     if(active&&active!==candidate){
       returning=active;
       returning.classList.replace('is-lifted','is-returning');
       active=null;
       timer=window.setTimeout(()=>{
         returning?.classList.remove('is-returning');
         returning=null;
         timer=0;
         enter();
       },205);
     } else if(!active) enter();
   };
   const clear=()=>{
     window.clearTimeout(timer);
     active?.classList.remove('is-lifted');
     returning?.classList.remove('is-returning');
     candidate=active=returning=null;
     timer=0;
   };
   grid.addEventListener('pointerover',e=>{
     if(e.pointerType==='mouse'&&enabled.matches) select(e.target.closest?.('.project-card')||null);
   },{passive:true});
   grid.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')select(null);},{passive:true});
   grid.addEventListener('pointercancel',clear,{passive:true});
   window.addEventListener('blur',clear);
   document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
   enabled.addEventListener?.('change',clear);
 }
}
