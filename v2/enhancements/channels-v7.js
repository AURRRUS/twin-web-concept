/** Stable scroll geometry: mobile toolbar resize never rebuilds the track.
 * Native scrolling drives the pinned scene on every screen and touches are never
 * blocked. On phones one swipe moves exactly one state: when the finger lifts,
 * the page lands on the neighbouring state, and momentum that would carry the
 * page past a state is stopped on it. Taps and link navigation are left alone.
 * Phone motion: while the finger drags, the next card fades in after it; on
 * release the change finishes (or springs back), the incoming card covers the
 * outgoing one instead of both fading through the background, and the caption
 * fades in. A tab tap changes the state the same way. */
function startChannels(){
 const track=document.querySelector('.r4-channels-track');if(!track)return;
 const root=track.querySelector('.r4-channels'),buttons=[...root.querySelectorAll('.r4-channel-nav button')];
 if(buttons.length!==4||track.dataset.scrollOwner==='v7')return;track.dataset.scrollOwner='v7';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let enabled=false,phone=false,raf=0,auto=false,lastWidth=0,lastHeight=0;
 // Phones: four evenly spaced states, the state flips halfway between them.
 const anchor=index=>phone?index/3:index===0?0:index===3?1:(index+.5)/4;
 const stateAt=p=>phone?Math.round(p*3):Math.min(3,Math.floor(p*4));
 const travel=()=>Math.max(1,track.offsetHeight-root.offsetHeight);
 const trackTop=()=>track.getBoundingClientRect().top+scrollY;
 const stateTop=index=>trackTop()+Math.round(travel()*anchor(index));

 const MOTION_MS=450,EASE='cubic-bezier(.2,.7,.2,1)';
 const cards=[...root.querySelectorAll('.r4-stack-card')],caption=root.querySelector('.r4-channel-caption');
 const pin='.vis004 .r4-channels-track[data-mobile-pin=true]',card=`${pin} .r4-stack .r4-stack-card`;
 const css=document.createElement('style');
 // Phones show one card at a time and hide the rest with display:none, which leaves
 // nothing to fade. Here the cards share one spot: the active card and its
 // neighbours are rendered (hidden ones with visibility, so taps and screen readers
 // skip them), the far ones stay unrendered so their large images load only when
 // needed. The stack's dimming of inactive cards is dropped: it only ever showed
 // up as a flash mid-transition.
 css.textContent=`@media(max-width:767px){
${card}{position:absolute!important;transition:opacity ${MOTION_MS}ms ${EASE},translate ${MOTION_MS}ms ${EASE}!important}
${card}[data-near]{display:block!important}
${card}[data-active=false]{visibility:hidden;transition:opacity 0s linear ${MOTION_MS}ms,translate 0s linear ${MOTION_MS}ms,visibility 0s linear ${MOTION_MS}ms!important}
${card}[data-peek]{visibility:visible;opacity:var(--swipe,0)!important;translate:0 calc(var(--swipe-dir,0)*(1 - var(--swipe,0))*24px);z-index:6!important;transition:none!important}
${card}[data-active=false][data-unpeek]{z-index:5!important;transition:opacity .3s ease,translate .3s ease,visibility 0s linear .3s!important}
${card}::after{display:none!important}
${card} img{filter:none!important}
${pin} .r4-channel-caption{opacity:calc(1 - var(--swipe,0)*.7);translate:0 calc(var(--swipe-dir,0)*var(--swipe,0)*-10px)}
}`;
 document.head.append(css);
 const current=()=>buttons.findIndex(b=>b.hasAttribute('aria-current'));
 let nearTimer=0;
 const setNear=(...keep)=>{const a=current();cards.forEach((c,i)=>c.toggleAttribute('data-near',Math.abs(i-a)<=1||keep.includes(i)));};
 // Runs before the site switches the card: render the incoming one (a tab may be
 // several states away) and keep the outgoing one until the fade is over.
 const prepare=index=>{
  if(!pinned()||!cards[index])return;
  setNear(index,current());
  void cards[index].offsetWidth; // the fade starts from the rendered, still hidden card
  clearTimeout(nearTimer);nearTimer=setTimeout(()=>setNear(),MOTION_MS+100);
 };
 let peekIndex=-1;
 const peek=(index,f,dir)=>{
  if(index!==peekIndex){
   if(peekIndex>=0)cards[peekIndex]?.removeAttribute('data-peek');
   if(index>=0){cards[index]?.setAttribute('data-near','');cards[index]?.setAttribute('data-peek','');}
   peekIndex=index;
  }
  track.style.setProperty('--swipe-dir',String(dir));
  track.style.setProperty('--swipe',index>=0?f.toFixed(3):'0');
 };
 const clearPeek=back=>{
  if(peekIndex>=0){
   const c=cards[peekIndex];c?.removeAttribute('data-peek');
   if(back&&c){c.setAttribute('data-unpeek','');setTimeout(()=>c.removeAttribute('data-unpeek'),400);}
   // The caption has no CSS transition (it would override its fade-in), so ease it back here.
   if(back&&caption){const s=getComputedStyle(caption);caption.animate?.([{opacity:s.opacity,translate:s.translate},{opacity:1,translate:'0 0'}],{duration:300,easing:'ease'});}
  }
  peekIndex=-1;track.style.setProperty('--swipe','0');
 };
 const enter=(index,dir,peeked)=>{
  track.style.setProperty('--swipe-dir',String(dir));
  caption?.animate?.([{opacity:0,translate:`0 ${dir*12}px`},{opacity:1,translate:'0 0'}],{duration:MOTION_MS,easing:EASE});
  if(!peeked)cards[index]?.animate?.([{translate:`0 ${dir*24}px`},{translate:'0 0'}],{duration:MOTION_MS,easing:EASE});
  // Hand the peeked card over only once it is the active one, or it would blink.
  let frames=0;
  const handOver=()=>{if(cards[index]?.dataset.active==='true'||++frames>5)clearPeek(!peeked);else requestAnimationFrame(handOver);};
  requestAnimationFrame(handOver);
 };
 const paint=()=>{
  raf=0;if(!enabled||document.hidden)return;
  const p=Math.max(0,Math.min(1,-track.getBoundingClientRect().top/travel()));
  track.dataset.progress=p.toFixed(4);
  if(pinned()&&touch)return; // during a swipe the state is decided when the finger lifts
  const index=stateAt(p),was=current();
  // A tab tap already chose the state: don't flick through the ones the scroll passes.
  if(jumpTo>=0){if(index!==jumpTo&&performance.now()<jumpUntil)return;jumpTo=-1;}
  if(index===was)return;
  const peeked=index===peekIndex;
  auto=true;buttons[index].click();auto=false;
  if(pinned()&&was>=0)enter(index,Math.sign(index-was),peeked);
 };
 const request=()=>{if(!raf)raf=requestAnimationFrame(paint);};
 const layout=(force=false)=>{
  phone=innerWidth<=767;
  if(!force&&innerWidth===lastWidth&&(phone||innerHeight===lastHeight)){request();return;}
  lastWidth=innerWidth;lastHeight=innerHeight;
  // Reflow only on actual width/orientation changes, never Safari toolbar changes.
  track.dataset.mobilePin='false';track.dataset.pin='false';
  const smallHeight=Math.min(innerHeight,document.documentElement.clientHeight||innerHeight);
  const fits=phone&&smallHeight>=560;
  enabled=!reduced.matches&&((innerWidth>=1100&&innerHeight>=700)||fits);
  track.dataset.mobilePin=String(phone&&enabled);track.dataset.pin=String(enabled);setNear();request();
 };

 // Phone swipes. touch: the gesture in progress; hold: the state the page must stay
 // on while momentum dies out; coastUntil: momentum after a swipe may still be
 // running, so entering the section stops on its first (or last) state.
 const SWIPE=10,HOLD_MS=700,COAST_MS=2500;
 let touch=null,hold=null,coastUntil=0,lastY=scrollY,jumpTo=-1,jumpUntil=0;
 const pinned=()=>phone&&enabled;
 const position=()=>(scrollY-trackTop())/(travel()/3);
 const settle=index=>{
  hold={y:stateTop(index),until:performance.now()+HOLD_MS,tries:0};
  if(Math.abs(scrollY-hold.y)>1)scrollTo({top:hold.y,behavior:'instant'});
  request();
 };
 addEventListener('touchstart',event=>{
  hold=null;jumpTo=-1;
  if(!pinned()||event.touches.length!==1){touch=null;return;}
  const pos=position(),t=event.touches[0];
  touch={x:t.clientX,y:t.clientY,from:pos>-.05&&pos<3.05?Math.round(pos):null};
 },{passive:true});
 addEventListener('touchmove',event=>{
  if(!touch||touch.from===null||!pinned()||event.touches.length!==1)return;
  const t=event.touches[0],dy=touch.y-t.clientY,dx=touch.x-t.clientX;
  if(!touch.swiping){
   if(Math.abs(dy)<SWIPE||Math.abs(dy)<=Math.abs(dx))return;
   touch.swiping=true;
  }
  const dir=Math.sign(dy),next=touch.from+dir;
  // The neighbouring card follows the finger; none when the swipe leaves the section.
  peek(next>=0&&next<=3?next:-1,Math.min(1,(Math.abs(dy)-SWIPE)/(innerHeight*.3)),dir);
 },{passive:true});
 const release=event=>{
  if(!touch||event.touches.length)return;
  const t=event.changedTouches[0],dy=touch.y-t.clientY,dx=touch.x-t.clientX,from=touch.from,dragged=touch.swiping;touch=null;
  const dir=Math.abs(dy)>=SWIPE&&Math.abs(dy)>Math.abs(dx)?Math.sign(dy):0;
  coastUntil=dir?performance.now()+COAST_MS:0;
  let target;
  // Leaving the section, or the finger already took the page out of it: native scroll.
  if(pinned()&&!(dir>0&&from===3||dir<0&&from===0)){
   const pos=position();
   if(pos>=-.05&&pos<=3.05){
    if(!dir)target=Math.round(pos);
    else if(from===null)target=dir>0?Math.floor(pos):Math.ceil(pos); // dragged in from outside
    else target=Math.max(0,Math.min(3,from+dir));
   }
  }
  if(target===undefined||target!==peekIndex)clearPeek(true); // spring the peeked card back
  // A drag the finger brought back still leaves momentum behind: hold the page on its state.
  if(target!==undefined&&(dir||dragged||Math.abs(scrollY-stateTop(target))>1))settle(target);
  else request();
 };
 addEventListener('touchend',release,{passive:true});
 addEventListener('touchcancel',release,{passive:true});
 // A tap may start navigation (tabs, menu links): never pull that scroll back.
 addEventListener('click',()=>{if(!auto){hold=null;coastUntil=0;}},{capture:true,passive:true});
 addEventListener('scroll',()=>{
  const y=scrollY,prev=lastY;lastY=y;
  if(pinned()&&!touch){
   const now=performance.now();
   if(hold&&now<hold.until){
    // Momentum after the jump: stop it on the chosen state. Give up if something
    // keeps moving the page (a finger iOS did not report), never fight it.
    if(Math.abs(y-hold.y)>1){if(++hold.tries<=6)scrollTo({top:hold.y,behavior:'instant'});else hold=null;}
   }else if(now<coastUntil){
    hold=null;
    const first=stateTop(0),last=stateTop(3);
    if(prev<first&&y>=first)settle(0);
    else if(prev>last&&y<=last)settle(3);
   }
  }
  request();
 },{passive:true});

 const jump=index=>{
  if(!enabled)return;
  hold=null;coastUntil=0;
  // The scene is pinned, so this scroll is not seen. Phones still scroll smoothly:
  // after a long instant jump Safari leaves the pinned scene blank for a few frames.
  if(pinned()){jumpTo=index;jumpUntil=performance.now()+1500;}
  scrollTo({top:stateTop(index),behavior:'smooth'});
  request();
 };
 document.addEventListener('click',event=>{
  const a=event.target.closest?.('a[href="#channels"]');if(!a)return;
  event.preventDefault();history.pushState(null,'','#channels');
  track.scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'});
 });
 // This listener runs before the site's own (delegated) click handler switches the card.
 buttons.forEach((button,index)=>button.addEventListener('click',()=>{
  const was=current();prepare(index);if(auto)return;
  jump(index);
  if(pinned()&&was>=0&&was!==index)enter(index,Math.sign(index-was),false);
 }));
 root.querySelectorAll('.r4-stack-card').forEach((button,index)=>button.addEventListener('click',()=>jump(index)));
 addEventListener('resize',()=>layout(false),{passive:true});
 reduced.addEventListener('change',()=>layout(true));
 document.fonts.ready.then(()=>layout(true));layout(true);
}
startChannels();
