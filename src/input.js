const JOYSTICK_DEAD_ZONE=.12;
const GP_DEAD_ZONE=.15;
const actionNames=['fire','rocket','boost','shield','climb','descend','flare','suppress','wingmateCmd'];
const emptyQueue=()=>({fire:false,rocket:false,shield:false,flare:false,suppress:false,wingmateCmd:false,wingmateDoctrine:false});
const releaseCapture=(element,id)=>{
  if(id==null)return;
  try{if(element?.hasPointerCapture?.(id))element.releasePointerCapture(id);}catch{/* A cancelled pointer may already have lost capture. */}
};

/** Pointer ownership prevents stuck or stolen controls across device changes. */
export class FlightInput {
  constructor(canvas, {onPause,onSound,onCamera,onVisor,onDoctrine,onInteraction,onModeChange}={}){
    this.canvas=canvas;this.keys=new Set();this.queued=emptyQueue();this.mouseQueued=emptyQueue();this.mouse={x:innerWidth*.65,y:innerHeight*.45,active:false,fire:false,rocket:false};this.touch={x:0,z:0,fire:false,rocket:false,shield:false,boost:false,climb:false,descend:false,flare:false,suppress:false,wingmateCmd:false};this.enabled=false;this.coarse=false;this.onInteraction=onInteraction;this.onModeChange=onModeChange;
    this._onPause=onPause;this._onCamera=onCamera;this._onVisor=onVisor;this._onDoctrine=onDoctrine;this._gpPrevButtons=new Set();
    this.stickId=null;this.mousePointerId=null;this.actionPointers=new Map(actionNames.map(key=>[key,new Set()]));this.actionButtons=new Map();this.queuedRadioChoice=null;
    this.touchQueued=new Map(['fire','rocket','shield','flare','suppress','wingmateCmd'].map(key=>[key,new Set()]));this.modeInitialized=false;this.modeNotificationPending=false;
    const blocked=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight','KeyQ','KeyE','KeyR','KeyF','KeyX','KeyV','KeyG','KeyN','KeyB','Digit1','Digit2']);
    window.addEventListener('keydown',e=>{
      if(['INPUT','SELECT','TEXTAREA'].includes(e.target?.tagName))return;
      this.setTouch(false);
      if(e.code==='Escape'||e.code==='KeyP'){if(!e.repeat)onPause?.();e.preventDefault();return;}
      if(e.code==='KeyM'&&!e.repeat)onSound?.();
      if(e.code==='KeyC'&&!e.repeat)onCamera?.();
      if(!this.enabled)return;
      if(blocked.has(e.code))e.preventDefault();if(!e.repeat){if(e.code==='KeyE')this.queued.rocket=true;if(e.code==='KeyQ')this.queued.shield=true;if(e.code==='KeyX')this.queued.flare=true;if(e.code==='KeyV')this.queued.suppress=true;if(e.code==='KeyG')this.queued.wingmateCmd=true;if(e.code==='KeyN')onVisor?.();if(e.code==='KeyB'){this.queued.wingmateDoctrine=true;onDoctrine?.();}if(e.code==='Space')this.queued.fire=true;if(e.code==='Digit1')this.queuedRadioChoice=0;if(e.code==='Digit2')this.queuedRadioChoice=1;this.keys.add(e.code);}
    });
    window.addEventListener('keyup',e=>this.keys.delete(e.code));
    window.addEventListener('blur',()=>this.reset());
    window.addEventListener('pointerdown',e=>{if(e.pointerType)this.setTouch(e.pointerType==='touch');});
    window.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.pointerType==='pen')this.setTouch(false);});
    const mouseButtons=e=>{
      const fire=this.enabled&&!!(e.buttons&1),rocket=this.enabled&&!!(e.buttons&2);
      // Additional mouse buttons may arrive as pointermove, without pointerdown.
      if(fire&&!this.mouse.fire)this.mouseQueued.fire=true;if(rocket&&!this.mouse.rocket)this.mouseQueued.rocket=true;
      this.mouse.fire=fire;this.mouse.rocket=rocket;
      if(!e.buttons)this.mousePointerId=null;
    };
    const mousePress=e=>{
      if(!this.enabled||e.sourceCapabilities?.firesTouchEvents)return;
      this.setTouch(false);this.mouse.x=e.clientX;this.mouse.y=e.clientY;this.mouse.active=true;mouseButtons(e);
      if(e.button===0)this.mouseQueued.fire=true;if(e.button===2)this.mouseQueued.rocket=true;
    };
    canvas.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;this.setTouch(false);this.mouse.x=e.clientX;this.mouse.y=e.clientY;this.mouse.active=true;if(this.enabled)mouseButtons(e);});
    canvas.addEventListener('pointerdown',e=>{
      if(!this.enabled)return;onInteraction?.();e.preventDefault();
      if(e.pointerType==='touch'){this.setTouch(true);return;}
      this.mousePointerId=e.pointerId;canvas.setPointerCapture(e.pointerId);mousePress(e);
    });
    window.addEventListener('pointerup',e=>{if(e.pointerType!=='touch')mouseButtons(e);});
    canvas.addEventListener('mousedown',mousePress);window.addEventListener('mouseup',e=>{if(!e.sourceCapabilities?.firesTouchEvents)mouseButtons(e);});
    const cancelMouse=e=>{if(e.pointerType==='touch'||e.pointerId!==this.mousePointerId)return;this.mousePointerId=null;this.mouse.fire=this.mouse.rocket=false;this.mouseQueued=emptyQueue();releaseCapture(canvas,e.pointerId);};
    canvas.addEventListener('pointercancel',cancelMouse);canvas.addEventListener('lostpointercapture',cancelMouse);
    canvas.addEventListener('contextmenu',e=>e.preventDefault());
    this.setTouch(matchMedia('(pointer:coarse)').matches);
    const stick=document.querySelector('#touch-stick'),knob=stick.firstElementChild;this.stick=stick;this.knob=knob;
    const move=e=>{
      const r=stick.getBoundingClientRect(),radius=Math.max(1,r.width*.36);
      let x=(e.clientX-r.left-r.width/2)/radius,z=(e.clientY-r.top-(r.height??r.width)/2)/radius;
      const length=Math.hypot(x,z),t=Math.max(0,(Math.min(1,length)-JOYSTICK_DEAD_ZONE)/(1-JOYSTICK_DEAD_ZONE));
      const strength=t*t*(3-2*t),scale=length?strength/length:0;x*=scale;z*=scale;
      this.touch.x=x;this.touch.z=z;knob.style.transform=`translate(${x*radius}px,${z*radius}px)`;
    };
    stick.addEventListener('pointerdown',e=>{if(!this.enabled)return;e.preventDefault();if(this.stickId!==null)return;onInteraction?.();this.setTouch(true);this.stickId=e.pointerId;stick.setPointerCapture(e.pointerId);move(e);});
    stick.addEventListener('pointermove',e=>{if(this.enabled&&e.pointerId===this.stickId){this.setTouch(true);move(e);}});
    const stop=e=>{if(e.pointerId!==this.stickId)return;this.stickId=null;this.touch.x=this.touch.z=0;knob.style.transform='';releaseCapture(stick,e.pointerId);};
    for(const event of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(event,stop);
    for(const key of actionNames){
      const b=document.querySelector(`#touch-${key}`);
      if(!b)continue;
      const pointers=this.actionPointers.get(key);this.actionButtons.set(key,b);
      b.addEventListener('pointerdown',e=>{if(!this.enabled)return;e.preventDefault();onInteraction?.();this.setTouch(true);pointers.add(e.pointerId);b.setPointerCapture(e.pointerId);this.touch[key]=true;this.touchQueued.get(key)?.add(e.pointerId);});
      const release=e=>{
        if(!pointers.delete(e.pointerId))return;
        // Normal taps survive until sampled. A cancellation removes only its
        // own pending tap, never another finger or a keyboard/mouse command.
        if(e.type!=='pointerup')this.touchQueued.get(key)?.delete(e.pointerId);
        this.touch[key]=pointers.size>0;releaseCapture(b,e.pointerId);
      };
      for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,release);
    }
  }
  setTouch(value){
    value=!!value;if(this.modeInitialized&&this.coarse===value)return;
    this.modeInitialized=true;this.coarse=value;document.body.classList.toggle('touch',value);
    if(this.modeNotificationPending)return;this.modeNotificationPending=true;
    // Never notify the owner before its constructor assignment has finished.
    queueMicrotask(()=>{this.modeNotificationPending=false;this.onModeChange?.(this.coarse);});
  }
  reset(){
    const captures=[[this.canvas,this.mousePointerId],[this.stick,this.stickId]];
    for(const [key,pointers] of this.actionPointers){for(const id of pointers)captures.push([this.actionButtons.get(key),id]);pointers.clear();}
    this.queued=emptyQueue();this.mouseQueued=emptyQueue();this.queuedRadioChoice=null;for(const pointers of this.touchQueued.values())pointers.clear();
    this.stickId=this.mousePointerId=null;this.keys.clear();this.mouse.fire=this.mouse.rocket=false;this._gpPrevButtons.clear();
    Object.assign(this.touch,{x:0,z:0,fire:false,rocket:false,shield:false,boost:false,climb:false,descend:false,flare:false,suppress:false,wingmateCmd:false});if(this.knob)this.knob.style.transform='';
    // Invalidate owners before release: lostpointercapture may fire immediately.
    for(const [element,id] of captures)releaseCapture(element,id);
  }
  setEnabled(value){this.enabled=value;if(!value)this.reset();}
  rumble(strong=0.35,weak=0.25,durationMs=120){
    try{
      const pads=globalThis.navigator?.getGamepads?.();
      if(!pads)return false;
      for(const pad of pads){
        const act=pad?.connected&&pad?.vibrationActuator;
        if(act&&typeof act.playEffect==='function'){
          act.playEffect('dual-rumble',{startDelay:0,duration:Math.max(20,Math.round(durationMs)),weakMagnitude:Math.max(0,Math.min(1,weak)),strongMagnitude:Math.max(0,Math.min(1,strong))}).catch?.(()=>{});
          return true;
        }
      }
    }catch{/* Gamepad haptics optional. */}
    return false;
  }
  _pollGamepad(){
    const out={moveX:0,moveZ:0,aimX:0,aimZ:0,aimActive:false,firing:false,rocket:false,shield:false,flare:false,suppress:false,boost:false,climb:false,descend:false,wingmateCmd:false,wingmateDoctrine:false};
    const pads=globalThis.navigator?.getGamepads?.();
    if(!pads){this._gpPrevButtons.clear();return out;}
    let activePad=null;
    for(const pad of pads){if(pad&&pad.connected){activePad=pad;break;}}
    if(!activePad){this._gpPrevButtons.clear();return out;}
    const dz=(v)=>{const n=Number(v)||0;return Math.abs(n)<GP_DEAD_ZONE?0:(n-Math.sign(n)*GP_DEAD_ZONE)/(1-GP_DEAD_ZONE);};
    out.moveX=dz(activePad.axes?.[0]);
    out.moveZ=dz(activePad.axes?.[1]);
    const rx=dz(activePad.axes?.[2]),rz=dz(activePad.axes?.[3]);
    if(Math.hypot(rx,rz)>0){out.aimX=rx;out.aimZ=rz;out.aimActive=true;}
    const pressed=i=>Boolean(activePad.buttons?.[i]?.pressed||(activePad.buttons?.[i]?.value??0)>0.35);
    const edge=i=>{const p=pressed(i),was=this._gpPrevButtons.has(i);return p&&!was;};
    out.firing=pressed(7)||pressed(5)||pressed(0);
    out.rocket=edge(6)||edge(4)||edge(2);
    out.rocketHold=pressed(6)||pressed(4)||pressed(2);
    out.shield=edge(1);
    out.flare=edge(3);
    out.boost=pressed(10)||pressed(11);
    out.wingmateCmd=edge(13);
    if(edge(14)){out.wingmateDoctrine=true;this._onDoctrine?.();}
    if(edge(15))this._onVisor?.();
    if(edge(12))this._onCamera?.();
    if(edge(9))this._onPause?.();
    this._gpPrevButtons.clear();
    const len=activePad.buttons?.length??0;
    for(let i=0;i<len;i++)if(pressed(i))this._gpPrevButtons.add(i);
    return out;
  }
  sample(aim){
    if(!this.enabled)return {};
    const k=this.keys,q=this.queued,gp=this._pollGamepad();
    for(const key of Object.keys(q))q[key]=q[key]||this.mouseQueued[key]||Boolean(this.touchQueued.get(key)?.size);
    const radioChoice=this.queuedRadioChoice;
    this.queued=emptyQueue();this.mouseQueued=emptyQueue();this.queuedRadioChoice=null;for(const pointers of this.touchQueued.values())pointers.clear();return {
      moveX:Math.max(-1,Math.min(1,(k.has('KeyD')||k.has('ArrowRight')?1:0)-(k.has('KeyA')||k.has('ArrowLeft')?1:0)+this.touch.x+gp.moveX)),
      moveZ:Math.max(-1,Math.min(1,(k.has('KeyS')||k.has('ArrowDown')?1:0)-(k.has('KeyW')||k.has('ArrowUp')?1:0)+this.touch.z+gp.moveZ)),
      vertical:Number(k.has('KeyR')||this.touch.climb||gp.climb)-Number(k.has('KeyF')||this.touch.descend||gp.descend),
      firing:q.fire||this.mouse.fire||k.has('Space')||this.touch.fire||gp.firing,
      rocket:q.rocket||this.mouse.rocket||k.has('KeyE')||this.touch.rocket||gp.rocket,
      rocketHold:Boolean(this.mouse.rocket||k.has('KeyE')||this.touch.rocket||gp.rocketHold),
      shield:q.shield||k.has('KeyQ')||this.touch.shield||gp.shield,
      flare:q.flare||k.has('KeyX')||this.touch.flare||gp.flare,
      suppress:q.suppress||k.has('KeyV')||this.touch.suppress||gp.suppress,
      wingmateCmd:q.wingmateCmd||k.has('KeyG')||this.touch.wingmateCmd||gp.wingmateCmd,
      wingmateDoctrine:q.wingmateDoctrine||gp.wingmateDoctrine,
      radioChoice,
      boost:k.has('ShiftLeft')||k.has('ShiftRight')||this.touch.boost||gp.boost,
      aimX:this.mouse.active&&!this.coarse?aim?.x:undefined,aimId:this.mouse.active&&!this.coarse?aim?.id:undefined,aimY:this.mouse.active&&!this.coarse?aim?.y:undefined,aimZ:this.mouse.active&&!this.coarse?aim?.z:undefined,
      aimActive:this.mouse.active&&!this.coarse,autoAim:k.has('Space')||this.coarse||gp.aimActive,
      gpAimX:gp.aimX,gpAimZ:gp.aimZ,gpAimActive:gp.aimActive
    };
  }
}
