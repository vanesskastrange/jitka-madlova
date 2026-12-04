'use strict';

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


{
 const motionOff=window.matchMedia('(prefers-reduced-motion: reduce)');
 const queuedScroll=new WeakMap();
 const dismiss=(panel,scroll=0)=>{
   if(!panel.open||panel.classList.contains('is-closing'))return;
   if(scroll)queuedScroll.set(panel,window.scrollY+scroll);
   if(motionOff.matches){panel.close();return;}
   panel.classList.add('is-closing');
   window.setTimeout(()=>{if(panel.open)panel.close();},240);
 };
 const outside=(panel,x,y)=>{
   const b=panel.getBoundingClientRect();
   return x<b.left||x>b.right||y<b.top||y>b.bottom;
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
     const scroll=queuedScroll.get(panel);
     queuedScroll.delete(panel);
     if(scroll)window.scrollTo({top:scroll,behavior:motionOff.matches?'instant':'smooth'});
   });
   panel.addEventListener('click',e=>{
     if(e.target===panel&&outside(panel,e.clientX,e.clientY))dismiss(panel);
   });

 });
 const activePanel=()=>document.querySelector('.info-panel[open]');
 const allowScroll=(panel,x,y)=>!outside(panel,x,y)&&panel.scrollHeight>panel.clientHeight+2;
 window.addEventListener('wheel',e=>{
   const panel=activePanel();
   if(!panel||e.deltaY<=0||e.ctrlKey||allowScroll(panel,e.clientX,e.clientY))return;
   e.preventDefault();
   const step=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?window.innerHeight:1);
   dismiss(panel,Math.max(28,Math.min(step,window.innerHeight*.65)));
 },{capture:true,passive:false});
 window.addEventListener('keydown',e=>{
   const panel=activePanel();
   if(!panel||e.defaultPrevented||!['PageDown','ArrowDown'].includes(e.key)||panel.scrollHeight>panel.clientHeight+2)return;
   e.preventDefault();
   dismiss(panel,e.key==='PageDown'?window.innerHeight*.65:55);
 });
 let swipe=null;
 window.addEventListener('touchstart',e=>{
   const panel=activePanel(),t=e.touches[0];
   swipe=panel&&t&&!allowScroll(panel,t.clientX,t.clientY)?t.clientY:null;
 },{capture:true,passive:true});
 window.addEventListener('touchmove',e=>{
   const panel=activePanel();
   if(!panel||swipe===null||!e.touches[0])return;
   const delta=swipe-e.touches[0].clientY;
   if(delta>32){e.preventDefault();swipe=null;dismiss(panel,delta);}
 },{capture:true,passive:false});
}

/* Leave the header in the page. Only the existing monogram sticks at the upper edge. */
{
 const mark=document.querySelector('.masthead .mark');
 if(mark){
   let originalTop=0,frame=0;
   const update=()=>{
     frame=0;
     mark.classList.toggle('is-docked',window.scrollY>originalTop-10);
   };
   const queue=()=>{if(!frame)frame=requestAnimationFrame(update);};
   const measure=()=>{
     mark.classList.remove('is-docked');
     const box=mark.getBoundingClientRect();
     originalTop=box.top+window.scrollY;
     mark.style.setProperty('--logo-dock-x',box.left+'px');
     update();
   };
   window.addEventListener('scroll',queue,{passive:true});
   window.addEventListener('resize',measure,{passive:true});
   document.fonts?.ready.then(measure);
   measure();
 }
}

/* Scroll into and out of a narrower gallery without changing row layout or cropping a photo. */
{
 const grid=document.querySelector('[data-gallery]');
 const frame=grid?.closest('.gallery-frame');
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 const mobile=window.matchMedia('(max-width:710px)');
 if(grid&&frame){
   let raf=0,lastScroll=window.scrollY,lastEvent=performance.now(),lastDraw=lastEvent,strength=0,shown=0,velocity=0;
   const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
   const reset=()=>{
     strength=shown=velocity=0;
     grid.classList.remove('is-scroll-scaled');
     grid.style.removeProperty('--gallery-scroll-scale');
     grid.style.removeProperty('--gallery-scroll-pivot');
   };
   const render=(now)=>{
     raf=0;
     const dt=clamp(now-lastDraw,8,40)/1000;
     lastDraw=now;
     if(reduced.matches||document.body.classList.contains('has-info-open')){reset();return;}
     strength*=Math.exp(-dt/.145);
     // A smooth ramp protects the first rows; a damped spring removes abrupt jumps in size.
     const depth=clamp((window.scrollY-45)/295,0,1);
     const target=strength*depth*depth*(3-2*depth),omega=15;
     const delta=shown-target,kick=velocity+omega*delta,decay=Math.exp(-omega*dt);
     shown=clamp(target+(delta+kick*dt)*decay,0,1);
     velocity=(velocity-omega*kick*dt)*decay;
     if(shown<.002&&strength<.004){reset();return;}
     const rect=frame.getBoundingClientRect();
     const pivot=clamp(window.innerHeight*.52-rect.top,0,grid.offsetHeight);
     grid.style.setProperty('--gallery-scroll-pivot',pivot+'px');
     grid.style.setProperty('--gallery-scroll-scale',String(1-shown*(mobile.matches?.079:.112)));
     grid.classList.add('is-scroll-scaled');
     raf=requestAnimationFrame(render);
   };
   window.addEventListener('scroll',()=>{
     const now=performance.now(),y=window.scrollY;
     const speed=Math.abs(y-lastScroll)/Math.max(14,now-lastEvent);
     lastScroll=y;lastEvent=now;
     if(reduced.matches||document.body.classList.contains('has-info-open'))return;
     const motion=clamp((speed-.17)/2.05,0,1);
     if(motion>.015){
       strength=Math.max(strength,motion);
       if(!raf){lastDraw=now;raf=requestAnimationFrame(render);}
     }
   },{passive:true});
   reduced.addEventListener?.('change',()=>{cancelAnimationFrame(raf);raf=0;reset();});
 }
}

/* Animate the real monogram artwork, not a copy that must be swapped at landing. */
{
 const root=document.documentElement;
 const curtain=document.querySelector('.intro-screen');
 const mark=document.querySelector('.masthead .mark');
 const art=mark?.querySelector('.mark-art');
 const bg=curtain?.querySelector('.intro-bg');
 let motion=null,observer=null,frame=0,ended=false;
 const finish=()=>{
   if(ended)return;
   ended=true;
   cancelAnimationFrame(frame);
   observer?.disconnect();
   root.classList.remove('has-studio-intro','intro-running');
   window.removeEventListener('resize',finish);
   window.removeEventListener('scroll',queue);
   curtain?.remove();
   motion?.cancel();
 };
 const keyframes=()=>{
   const b=mark.getBoundingClientRect(),screen=curtain.getBoundingClientRect();
   const x=screen.left+screen.width/2-(b.left+b.right)/2;
   const y=screen.top+screen.height/2-(b.top+b.bottom)/2;
   const scale=Math.max(70/b.width,1);
   return [
     {transform:`translate(${x}px,${y}px) scale(${scale})`,backgroundColor:'transparent'},
     {transform:'translate(0px,0px) scale(1)',backgroundColor:getComputedStyle(art).getPropertyValue('--ink').trim()}
   ];
 };
 const queue=()=>{
   if(ended||!motion?.effect?.setKeyframes||frame)return;
   frame=requestAnimationFrame(()=>{
     frame=0;
     if(!ended)motion.effect.setKeyframes(keyframes());
   });
 };
 if(root.classList.contains('has-studio-intro')&&mark&&art?.animate&&bg){
   root.classList.add('intro-running');
   motion=art.animate(keyframes(),{duration:1550,delay:1200,easing:'cubic-bezier(.38,.04,.22,1)',fill:'both'});
   bg.animate([{opacity:1},{opacity:0}],{duration:900,delay:1460,easing:'ease-in-out',fill:'both'});
   motion.finished.then(finish,finish);
   if('ResizeObserver'in window){
     observer=new ResizeObserver(queue);
     observer.observe(mark.closest('.masthead-inner'));
   }
   document.fonts?.ready.then(queue);
   window.addEventListener('scroll',queue,{passive:true});
   window.addEventListener('resize',finish,{once:true});
 }else finish();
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
     const r=(section.closest('.gallery-frame')||section).getBoundingClientRect();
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
   // A click is still half a screen; a deliberate mouse hold carries farther on release.
   let press=null, release=null;
   const clearPress=()=>{press=null;release=null;};
   down?.addEventListener('pointerdown',event=>{
     clearPress();
     if(event.pointerType==='mouse'&&event.button===0&&event.isPrimary){
       press={id:event.pointerId,at:event.timeStamp};
     }
   });
   down?.addEventListener('pointerup',event=>{
     if(press?.id===event.pointerId&&event.button===0){
       release={at:event.timeStamp,duration:Math.max(0,event.timeStamp-press.at)};
     }
     press=null;
   });
   for(const type of ['pointerleave','pointercancel','contextmenu','blur']){
     down?.addEventListener(type,clearPress);
   }
   window.addEventListener('blur',clearPress);
   down?.addEventListener('click',event=>{
     const held=event.detail>0&&release&&event.timeStamp-release.at<=250?release.duration:0;
     clearPress();
     if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
     event.preventDefault();
     const rect=(section.closest('.gallery-frame')||section).getBoundingClientRect(), view=window.innerHeight;
     const furthest=window.scrollY+Math.max(0,rect.bottom-view+24);
     const extra=Math.max(0,Math.min(1,(held-160)/760));
     const target=Math.min(furthest,window.scrollY+view*(.55+extra*1.50));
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


/* A tap is the narrow-screen equivalent of viewing the whole photo up close. */
{
 const grid=document.querySelector('[data-gallery]');
 const dialog=document.querySelector('.mobile-photo-dialog');
 const stage=dialog?.querySelector('.mobile-photo-stage');
 const touchView=matchMedia('(max-width:710px), (pointer:coarse) and (max-width:970px)');
 if(grid&&dialog&&stage&&typeof dialog.showModal==='function'){
   const cards=[...grid.querySelectorAll('.project-card')];
   let opener=null;
   const update=()=>{
     for(const card of cards){
       const existing=card.querySelector('.project-touch-open');
       if(!touchView.matches){existing?.remove();continue;}
       const source=card.querySelector('.project-media img');
       if(!source||existing)continue;
       const button=document.createElement('button');
       button.type='button';
       button.className='project-touch-open';
       button.setAttribute('aria-label','Zvětšit fotografii: '+source.alt);
       card.append(button);
     }
     if(!touchView.matches&&dialog.open)dialog.close();
   };
   grid.addEventListener('click',event=>{
     const button=event.target.closest('.project-touch-open');
     if(!touchView.matches||!button||dialog.open)return;
     const source=button.closest('.project-card')?.querySelector('.project-media img');
     if(!source)return;
     const image=document.createElement('img');
     image.alt=source.alt;
     image.src=source.currentSrc||source.src;
     stage.replaceChildren(image);
     opener=button;
     dialog.showModal();
     document.body.classList.add('has-photo-open');
     dialog.querySelector('.mobile-photo-close')?.focus({preventScroll:true});
   });
   dialog.querySelector('.mobile-photo-close')?.addEventListener('click',()=>dialog.close());
   dialog.addEventListener('click',event=>{if(event.target===dialog||event.target===stage||event.target.closest('.mobile-photo-stage img'))dialog.close();});
   dialog.addEventListener('close',()=>{
     stage.replaceChildren();
     document.body.classList.remove('has-photo-open');
     if(opener?.isConnected)opener.focus({preventScroll:true});
     opener=null;
   });
   touchView.addEventListener?.('change',update);
   update();
 }
}

/* The phone menu is a native modal; its options reuse the original info panels. */
{
 const menu=document.querySelector('.mobile-menu');
 const toggle=document.querySelector('.mobile-menu-toggle');
 const narrow=matchMedia('(max-width:710px)');
 if(menu&&toggle&&typeof menu.showModal==='function'){
   document.documentElement.classList.add('has-mobile-menu');
   const close=()=>{
     if(menu.open)menu.close();
     toggle.setAttribute('aria-expanded','false');
   };
   toggle.addEventListener('click',()=>{
     if(!narrow.matches||menu.open)return;
     menu.showModal();
     toggle.setAttribute('aria-expanded','true');
   });
   menu.querySelector('.mobile-menu-close')?.addEventListener('click',close);
   menu.addEventListener('close',()=>toggle.setAttribute('aria-expanded','false'));
   menu.addEventListener('click',event=>{
     if(event.target.closest('[data-info-open]'))close();
   },true);
   narrow.addEventListener?.('change',()=>{if(!narrow.matches)close();});
 }
}

/* Keep the phone's up arrow out of the way until the gallery is underway. */
{
 const button=document.querySelector('.mobile-back-top');
 const logo=document.querySelector('.masthead .mark');
 const phone=matchMedia('(max-width:710px)');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 if(button){
   let frame=0;
   const update=()=>{
     frame=0;
     const hide=!phone.matches||window.scrollY<Math.max(250,window.innerHeight*.55);
     if(hide&&!button.hidden&&document.activeElement===button)logo?.focus({preventScroll:true});
     button.hidden=hide;
   };
   const queue=()=>{if(!frame)frame=requestAnimationFrame(update);};
   window.addEventListener('scroll',queue,{passive:true});
   window.addEventListener('resize',queue,{passive:true});
   window.addEventListener('pageshow',queue);
   phone.addEventListener?.('change',queue);
   button.addEventListener('click',()=>window.scrollTo({top:0,behavior:reduced.matches?'instant':'smooth'}));
   update();
 }
}
