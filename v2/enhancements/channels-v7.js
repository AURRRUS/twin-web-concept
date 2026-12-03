/** Stable scroll geometry: mobile toolbar resize never rebuilds the track.
 * Native scrolling drives the pinned scene on every screen and touches are never
 * blocked. On phones one swipe moves exactly one state: when the finger lifts,
 * the page lands on the neighbouring state, and momentum that would carry the
 * page past a state is stopped on it. Taps and link navigation are left alone. */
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
 const paint=()=>{
  raf=0;if(!enabled||document.hidden)return;
  const p=Math.max(0,Math.min(1,-track.getBoundingClientRect().top/travel()));
  const index=stateAt(p);
  track.dataset.progress=p.toFixed(4);
  if(!buttons[index].hasAttribute('aria-current')){auto=true;buttons[index].click();auto=false;}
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
  track.dataset.mobilePin=String(phone&&enabled);track.dataset.pin=String(enabled);request();
 };

 // Phone swipes. touch: the gesture in progress; hold: the state the page must stay
 // on while momentum dies out; coastUntil: momentum after a swipe may still be
 // running, so entering the section stops on its first (or last) state.
 const SWIPE=10,HOLD_MS=700,COAST_MS=2500;
 let touch=null,hold=null,coastUntil=0,lastY=scrollY;
 const pinned=()=>phone&&enabled;
 const position=()=>(scrollY-trackTop())/(travel()/3);
 const settle=index=>{
  hold={y:stateTop(index),until:performance.now()+HOLD_MS,tries:0};
  if(Math.abs(scrollY-hold.y)>1)scrollTo({top:hold.y,behavior:'instant'});
  request();
 };
 addEventListener('touchstart',event=>{
  hold=null;
  if(!pinned()||event.touches.length!==1){touch=null;return;}
  const pos=position(),t=event.touches[0];
  touch={x:t.clientX,y:t.clientY,from:pos>-.05&&pos<3.05?Math.round(pos):null};
 },{passive:true});
 const release=event=>{
  if(!touch||event.touches.length)return;
  const t=event.changedTouches[0],dy=touch.y-t.clientY,dx=touch.x-t.clientX,from=touch.from;touch=null;
  const dir=Math.abs(dy)>=SWIPE&&Math.abs(dy)>Math.abs(dx)?Math.sign(dy):0;
  coastUntil=dir?performance.now()+COAST_MS:0;
  if(!pinned()||dir>0&&from===3||dir<0&&from===0)return; // leaving the section: native scroll
  const pos=position();
  if(pos<-.05||pos>3.05)return; // the finger already took the page out of the section
  let target;
  if(!dir)target=Math.round(pos);
  else if(from===null)target=dir>0?Math.floor(pos):Math.ceil(pos); // dragged in from outside
  else target=dir>0?Math.min(3,Math.max(from+1,Math.round(pos))):Math.max(0,Math.min(from-1,Math.round(pos)));
  if(dir||Math.abs(scrollY-stateTop(target))>1)settle(target);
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
  // Phones jump directly to the chosen state: no long smooth scroll under the finger.
  scrollTo({top:stateTop(index),behavior:phone?'instant':'smooth'});
  request();
 };
 document.addEventListener('click',event=>{
  const a=event.target.closest?.('a[href="#channels"]');if(!a)return;
  event.preventDefault();history.pushState(null,'','#channels');
  track.scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'});
 });
 buttons.forEach((button,index)=>button.addEventListener('click',()=>{if(!auto)jump(index);}));
 root.querySelectorAll('.r4-stack-card').forEach((button,index)=>button.addEventListener('click',()=>jump(index)));
 addEventListener('resize',()=>layout(false),{passive:true});
 reduced.addEventListener('change',()=>layout(true));
 document.fonts.ready.then(()=>layout(true));layout(true);
}
startChannels();
