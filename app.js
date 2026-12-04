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
 let mosaic=null, mosaicTiles=[];
 const playPhoto=(tile,layer)=>{
   const {source,cell,photo,content,image,index}=tile;
   const ready=async()=>{
     try{await image.decode();}catch{if(!image.naturalWidth)return;}
     if(mosaic!==layer||layer.classList.contains('is-returning'))return;
     if(motionOff.matches||!photo.animate){photo.classList.add('is-settled');return;}
     const from=source.getBoundingClientRect(),to=cell.getBoundingClientRect(),bounds=layer.getBoundingClientRect();
     const onScreen=from.bottom>0&&from.top<bounds.height;
     // Offscreen photos enter from an individually staggered position near a viewport edge.
     const x=onScreen?from.x:bounds.width*(.13+((index*41)%73)/100);
     const y=onScreen?from.y:bounds.height*(from.bottom<=0?.10:.78+((index*13)%15)/100);
     const dx=x-to.x,dy=y-to.y;
     const sx=onScreen?from.width/to.width:.59+((index*7)%12)*.015;
     const sy=onScreen?from.height/to.height:sx;
     const sway=(index%2?-1:1)*(28+((index*19)%72));
     const rise=(index%3===0?1:-1)*(11+((index*11)%36));
     const point=(progress,nudgeX=0,nudgeY=0)=>`translate3d(${dx*(1-progress)+nudgeX}px,${dy*(1-progress)+nudgeY}px,0) scale(${1+(sx-1)*(1-progress)},${1+(sy-1)*(1-progress)})`;
     const delay=70+((index*73+19)%740)+index*17;
     const duration=1770+((index*137+59)%660);
     const frames=[
       {offset:0,transform:point(0),opacity:onScreen?1:0,easing:'ease-out'},
       {offset:.12,transform:point(.08,sway*.22,rise*.23),opacity:.92,easing:'ease-in-out'},
       {offset:.52,transform:point(.52,sway,rise),opacity:1,easing:'cubic-bezier(.39,.04,.32,1)'},
       {offset:1,transform:point(1),opacity:1}
     ];
     const ratio=(image.naturalWidth/image.naturalHeight)/(to.width/to.height);
     const crop=`scale(${Math.max(1,ratio)},${Math.max(1,1/ratio)})`;
     tile.delay=delay; tile.duration=duration; tile.frames=frames; tile.crop=crop;
     tile.animation=photo.animate(frames,{duration,delay,fill:'forwards'});
     tile.cropAnimation=content.animate([{transform:'scale(1)'},{transform:crop}],{
       duration,delay,fill:'both',easing:'ease-in-out'
     });
   };
   ready();
 };
 const reverseMosaic=()=>{
   if(!mosaic)return 0;
   // Read every on-screen position first. A quick close must never snap a travelling tile.
   const positions=mosaicTiles.map(tile=>{
     const {animation,delay,duration,photo,frames,content,image,crop}=tile;
     if(!animation)return {tile,progress:0};
     const progress=Math.min(1,Math.max(0,(Number(animation.currentTime)-delay)/duration));
     if(progress===0)return {tile,progress};
     const drift=getComputedStyle(image).transform;
     if(progress===1)return {tile,progress,transform:frames.at(-1).transform,opacity:1,crop,drift};
     const state=getComputedStyle(photo);
     return {tile,progress,transform:state.transform,opacity:Number(state.opacity),crop:getComputedStyle(content).transform,drift};
   });
   mosaic.classList.add('is-returning');
   let remaining=0;
   const layer=mosaic;
   for(const {tile,progress,transform,opacity,crop,drift} of positions){
     const {animation,frames,photo,content,image,index}=tile;
     if(!animation){landPhoto(tile,layer);continue;}
     animation.cancel();
     tile.cropAnimation?.cancel();
     if(!progress||opacity<=.01){landPhoto(tile,layer);continue;}
     // Keep the original route, but use one smooth timing curve rather than reversing
     // the opening's separate easing and stagger. The animation stays compositor-driven.
     const path=[{offset:0,transform,opacity}];
     for(const frame of frames.slice(0,-1).reverse()){
       if(frame.offset<progress){
         path.push({
           offset:1-frame.offset/progress,
           transform:frame.transform,
           opacity:Math.min(opacity,frame.opacity)
         });
       }
     }
     const duration=Math.round(230+progress*(230+((index*37)%233)));
     const timing={duration,easing:'cubic-bezier(.35,.03,.24,1)',fill:'both'};
     tile.animation=photo.animate(path,timing);
     tile.cropAnimation=content.animate([{transform:crop},{transform:'scale(1)'}],timing);
     // A stilling drift avoids a cropped frame at the exact moment the original reappears.
     tile.driftAnimation=image.animate([{transform:drift},{transform:'none'}],timing);
     tile.animation.finished.then(()=>landPhoto(tile,layer,true)).catch(()=>{});
     remaining=Math.max(remaining,duration);
   }
   return remaining;
 };
 const landPhoto=(tile,layer,restoreColor=false)=>{
   if(mosaic!==layer)return;
   const original=tile.source.querySelector('img');
   if(restoreColor&&!motionOff.matches&&original?.animate){
     original.animate([{filter:'grayscale(1)'},{filter:'grayscale(0)'}],{
       duration:360,easing:'cubic-bezier(.25,.55,.3,1)'
     });
   }
   // The original reappears in grayscale on the same frame the moving copy leaves.
   tile.source.classList.add('is-mosaic-returned');
   tile.photo.hidden=true;
 };
 const showMosaic=()=>{
   const sources=[...document.querySelectorAll('[data-gallery] .project-card')];
   if(!sources.length)return;
   mosaic=document.createElement('div');
   mosaic.className='modal-gallery-mosaic';
   mosaic.setAttribute('aria-hidden','true');
   const count=window.innerWidth<650?8:5;
   mosaic.style.setProperty('--mosaic-rows',String(count));
   mosaicTiles=[];
   const markup=document.createDocumentFragment();
   let index=0;
   for(let ri=0;ri<count;ri++){
     const row=document.createElement('div');
     row.className='mosaic-row';
     const length=Math.ceil((sources.length-index)/(count-ri));
     for(let ci=0;ci<length;ci++,index++){
       const source=sources[index],original=source.querySelector('img');
       if(!original)continue;
       const cell=document.createElement('div'),photo=document.createElement('div'),content=document.createElement('div');
       const image=document.createElement('img');
       cell.className='mosaic-cell';
       photo.className='mosaic-photo';
       content.className='mosaic-content';
       photo.style.setProperty('--mosaic-drift-delay',(3+(index%8)*.16)+'s');
       photo.style.setProperty('--mosaic-drift-time',(18+((index*31)%17)*.72)+'s');
       photo.style.setProperty('--mosaic-drift-x',(((index*23)%33-16)/8)+'%');
       photo.style.setProperty('--mosaic-drift-y',(((index*17+9)%29-14)/8)+'%');
       image.alt='';
       image.decoding='async';
       image.fetchPriority='low';
       image.src=original.currentSrc||original.src;
       content.append(image);
       photo.append(content);
       cell.append(photo);
       row.append(cell);
       mosaicTiles.push({source,cell,photo,content,image,index});
     }
     markup.append(row);
   }
   mosaic.append(markup);
   document.body.append(mosaic);
   document.body.classList.add('has-mosaic-gallery');
   const layer=mosaic;
   mosaicTiles.forEach(tile=>playPhoto(tile,layer));
 };
 const dismiss=(panel)=>{
   if(!panel.open||panel.classList.contains('is-closing'))return;
   if(motionOff.matches){panel.close();return;}
   const duration=Math.max(240,reverseMosaic()+20);
   panel.style.setProperty('--mosaic-return-time',duration+'ms');
   panel.classList.add('is-closing');
   window.setTimeout(()=>{if(panel.open)panel.close();},duration);
 };
 document.querySelectorAll('[data-info-open]').forEach(control=>{
   const panel=document.getElementById(control.dataset.infoOpen);
   if(!panel||typeof panel.showModal!=='function')return;
   control.addEventListener('click',()=>{
     if(panel.open)return;
     panel.showModal();
     document.body.classList.add('has-info-open');
     showMosaic();
     panel.querySelector('.info-close')?.focus({preventScroll:true});
   });
 });
 document.querySelectorAll('.info-panel').forEach(panel=>{
   panel.querySelector('.info-close')?.addEventListener('click',()=>dismiss(panel));
   panel.addEventListener('cancel',e=>{e.preventDefault();dismiss(panel);});
   panel.addEventListener('close',()=>{
     panel.classList.remove('is-closing');
     panel.style.removeProperty('--mosaic-return-time');
     if(!document.querySelector('.info-panel[open]')){
       document.body.classList.remove('has-info-open');
       document.body.classList.remove('has-mosaic-gallery');
       mosaicTiles.forEach(({animation,cropAnimation,driftAnimation,source})=>{
         animation?.cancel(); cropAnimation?.cancel(); driftAnimation?.cancel();
         source.classList.remove('is-mosaic-returned');
       });
       mosaic?.remove();
       mosaic=null;
       mosaicTiles=[];
     }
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
