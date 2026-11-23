import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightInput } from '../src/input.js';

class Element extends EventTarget {
  constructor(){super();this.style={};this.firstElementChild={style:{}};this.captures=new Set();}
  setPointerCapture(id){this.captures.add(id);}
  hasPointerCapture(id){return this.captures.has(id);}
  releasePointerCapture(id){if(!this.captures.delete(id))return;const e=new Event('lostpointercapture');Object.assign(e,{pointerId:id});this.dispatchEvent(e);}
  getBoundingClientRect(){return {left:0,top:0,width:112,height:112};}
}
function setup({coarse=false,...callbacks}={}){
  const win=new EventTarget(),canvas=new Element(),nodes=new Map();
  for(const name of ['#touch-stick','#touch-fire','#touch-rocket','#touch-boost','#touch-shield','#touch-climb','#touch-descend'])nodes.set(name,new Element());
  nodes.set('#touch-stick>div',nodes.get('#touch-stick').firstElementChild);
  globalThis.window=win;globalThis.innerWidth=1280;globalThis.innerHeight=720;
  globalThis.matchMedia=()=>({matches:coarse});globalThis.document={body:{classList:{toggle(){}}},querySelector:s=>nodes.get(s)};
  const input=new FlightInput(canvas,callbacks);input.setEnabled(true);
  const event=(target,type,props={})=>{const e=new Event(type,{cancelable:true});Object.assign(e,{pointerType:'mouse',button:0,buttons:0,pointerId:1,clientX:50,clientY:50,...props});target.dispatchEvent(e);return e;};
  return {input,win,canvas,nodes,event};
}

test('holding fire, adding right-click rocket, and releasing each button preserves independent weapon states',()=>{
  const {input,canvas,win,event}=setup();
  event(canvas,'pointerdown',{buttons:1});assert.equal(input.sample().firing,true);
  // Real pointer events only emit pointerdown for the first mouse button. mousedown covers the second.
  event(canvas,'mousedown',{button:2,buttons:3});assert.equal(input.sample().rocket,true);assert.equal(input.sample().firing,true);
  event(win,'mouseup',{button:0,buttons:2});assert.equal(input.sample().firing,false);assert.equal(input.sample().rocket,true);
  event(win,'mouseup',{button:2,buttons:0});assert.equal(input.sample().rocket,false);
  // Pointer-only browsers report a quick chord through buttons on pointermove.
  event(canvas,'pointerdown',{buttons:1});input.sample();
  event(canvas,'pointermove',{buttons:3});event(canvas,'pointermove',{buttons:1});
  const chord=input.sample();assert.equal(chord.firing,true);assert.equal(chord.rocket,true);
  assert.equal(input.sample().rocket,false);event(win,'pointerup',{buttons:0});
});

test('a reset invalidates a previously captured joystick and its later moves cannot restart flight',()=>{
  const {input,nodes,event}=setup(),stick=nodes.get('#touch-stick');
  event(stick,'pointerdown',{pointerType:'touch',pointerId:42,clientX:96,clientY:56});assert.ok(input.sample().moveX>.5);
  input.setEnabled(false);event(stick,'pointermove',{pointerType:'touch',pointerId:42,clientX:110,clientY:56});
  input.setEnabled(true);assert.equal(input.sample().moveX,0);
  event(stick,'pointermove',{pointerType:'touch',pointerId:42,clientX:110,clientY:56});assert.equal(input.sample().moveX,0);
  event(stick,'pointerdown',{pointerType:'touch',pointerId:43,clientX:96,clientY:56});assert.ok(input.sample().moveX>.5);
});

test('focus loss clears held keyboard, mouse, boost and touch fire',()=>{
  const {input,win,canvas,nodes,event}=setup();
  event(win,'keydown',{code:'KeyW'});event(win,'keydown',{code:'ShiftLeft'});
  event(canvas,'pointerdown',{buttons:1});event(nodes.get('#touch-fire'),'pointerdown',{pointerType:'touch'});
  assert.equal(input.sample().moveZ,-1);assert.equal(input.sample().boost,true);
  event(win,'blur');const sample=input.sample();assert.equal(sample.moveZ,0);assert.equal(sample.boost,false);assert.equal(sample.firing,false);
});

test('pointer cancellation releases a touch action without waiting for pointerup',()=>{
  const {input,nodes,event}=setup(),rocket=nodes.get('#touch-rocket');
  event(rocket,'pointerdown',{pointerType:'touch'});assert.equal(input.sample().rocket,true);
  event(rocket,'pointercancel',{pointerType:'touch'});assert.equal(input.sample().rocket,false);
});

test('quick weapon taps between animation frames are delivered once instead of being lost',()=>{
  const {input,win,canvas,event}=setup();
  event(win,'keydown',{code:'KeyE'});event(win,'keyup',{code:'KeyE'});
  event(win,'keydown',{code:'KeyQ'});event(win,'keyup',{code:'KeyQ'});
  event(canvas,'pointerdown',{button:0,buttons:1});event(win,'pointerup',{button:0,buttons:0});
  const first=input.sample();assert.equal(first.rocket,true);assert.equal(first.shield,true);assert.equal(first.firing,true);
  const next=input.sample();assert.equal(next.rocket,false);assert.equal(next.shield,false);assert.equal(next.firing,false);
});

test('a second finger cannot steal or release the joystick owner',()=>{
  const {input,nodes,event}=setup(),stick=nodes.get('#touch-stick');
  event(stick,'pointerdown',{pointerType:'touch',pointerId:10,clientX:96,clientY:56});
  const held=input.sample().moveX;assert.ok(held>.5);
  event(stick,'pointerdown',{pointerType:'touch',pointerId:11,clientX:16,clientY:56});
  event(stick,'pointermove',{pointerType:'touch',pointerId:11,clientX:10,clientY:56});
  event(stick,'pointerup',{pointerType:'touch',pointerId:11});
  assert.equal(input.sample().moveX,held);assert.equal(stick.hasPointerCapture(11),false);
  event(stick,'pointermove',{pointerType:'touch',pointerId:10,clientX:56,clientY:96});
  assert.ok(input.sample().moveZ>.5);
  stick.releasePointerCapture(10);assert.equal(input.sample().moveZ,0);
  event(stick,'pointerdown',{pointerType:'touch',pointerId:12,clientX:16,clientY:56});
  assert.ok(input.sample().moveX<-.5,'a fresh touch may own the released stick');
});

test('held actions survive other fingers releasing and stop when their last owner leaves',()=>{
  for(const key of ['fire','rocket','boost','shield']){
    const {input,nodes,event}=setup(),button=nodes.get(`#touch-${key}`),field=key==='fire'?'firing':key;
    for(const pointerId of [21,22])event(button,'pointerdown',{pointerType:'touch',pointerId});
    assert.equal(input.sample()[field],true);
    event(button,'pointerup',{pointerType:'touch',pointerId:99});assert.equal(input.sample()[field],true);
    event(button,'pointerup',{pointerType:'touch',pointerId:21});assert.equal(input.sample()[field],true);
    event(button,'pointercancel',{pointerType:'touch',pointerId:22});assert.equal(input.sample()[field],false);
  }
});

test('joystick center jitter stays still, fine movement ramps continuously, and diagonals stay normalized',()=>{
  const {input,nodes,event}=setup(),stick=nodes.get('#touch-stick'),pointer={pointerType:'touch',pointerId:31};
  event(stick,'pointerdown',{...pointer,clientX:56,clientY:56});
  for(const [x,z] of [[3,0],[-3,2],[0,-4]]){
    event(stick,'pointermove',{...pointer,clientX:56+x,clientY:56+z});
    const command=input.sample();assert.equal(command.moveX,0);assert.equal(command.moveZ,0);
  }
  let previous=0;
  for(const offset of [5,6,10,20,32,41,80]){
    event(stick,'pointermove',{...pointer,clientX:56+offset,clientY:56});const command=input.sample();
    assert.ok(command.moveX>=previous&&command.moveX<=1);assert.equal(command.moveZ,0);
    if(offset===5)assert.ok(command.moveX>0&&command.moveX<.002,'the first movement must not jump to a hard minimum');
    previous=command.moveX;
  }
  assert.equal(previous,1);
  event(stick,'pointermove',{...pointer,clientX:136,clientY:136});const diagonal=input.sample();
  assert.ok(Math.abs(Math.hypot(diagonal.moveX,diagonal.moveZ)-1)<1e-10);assert.equal(diagonal.moveX,diagonal.moveZ);
  event(stick,'pointermove',{...pointer,clientX:56,clientY:56});assert.equal(input.sample().moveX,0);
});

test('cancelled unsampled touches are discarded but normal quick taps and other input sources survive',()=>{
  for(const key of ['fire','rocket','shield']){
    const {input,nodes,event}=setup(),button=nodes.get(`#touch-${key}`),field=key==='fire'?'firing':key;
    event(button,'pointerdown',{pointerType:'touch',pointerId:41});
    event(button,'pointercancel',{pointerType:'touch',pointerId:41});assert.equal(input.sample()[field],false);
    event(button,'pointerdown',{pointerType:'touch',pointerId:42});
    event(button,'pointerup',{pointerType:'touch',pointerId:42});
    assert.equal(input.sample()[field],true,'a valid tap survives the following lostpointercapture');
    assert.equal(input.sample()[field],false);
    event(button,'pointerdown',{pointerType:'touch',pointerId:43});button.releasePointerCapture(43);
    assert.equal(input.sample()[field],false);
  }
  const {input,canvas,win,nodes,event}=setup(),rocket=nodes.get('#touch-rocket');
  event(win,'keydown',{code:'KeyE'});event(win,'keyup',{code:'KeyE'});
  event(rocket,'pointerdown',{pointerType:'touch',pointerId:44});event(rocket,'pointercancel',{pointerType:'touch',pointerId:44});
  event(canvas,'pointerdown',{buttons:1,pointerId:45});event(canvas,'pointercancel',{pointerId:45});
  const command=input.sample();assert.equal(command.rocket,true);assert.equal(command.firing,false);
});

test('pause releases captures and stale events cannot cancel a fresh touch or restart old controls',()=>{
  const {input,canvas,win,nodes,event}=setup(),stick=nodes.get('#touch-stick'),fire=nodes.get('#touch-fire');
  event(stick,'pointerdown',{pointerType:'touch',pointerId:51,clientX:96,clientY:56});
  for(const pointerId of [52,53])event(fire,'pointerdown',{pointerType:'touch',pointerId});
  event(canvas,'pointerdown',{buttons:3,pointerId:54});event(win,'keydown',{code:'KeyQ'});
  input.setEnabled(false);
  for(const element of [canvas,stick,fire])assert.equal(element.captures.size,0);
  input.setEnabled(true);event(stick,'pointermove',{pointerType:'touch',pointerId:51,clientX:105,clientY:56});
  const stopped=input.sample();assert.equal(stopped.moveX,0);assert.equal(stopped.firing,false);assert.equal(stopped.rocket,false);assert.equal(stopped.shield,false);
  event(fire,'pointerdown',{pointerType:'touch',pointerId:55});
  event(fire,'pointerup',{pointerType:'touch',pointerId:52});event(fire,'lostpointercapture',{pointerType:'touch',pointerId:53});
  assert.equal(input.sample().firing,true);event(win,'blur');assert.equal(input.sample().firing,false);assert.equal(fire.captures.size,0);
});

test('mode notifications wait until construction finishes and follow keyboard, mouse and touch in menus too',async()=>{
  const modes=[];let assigned;
  const {input,win,canvas,nodes,event}=setup({coarse:true,onModeChange:value=>{assert.equal(assigned,input);modes.push(value);}});
  assigned=input;assert.deepEqual(modes,[]);await Promise.resolve();assert.deepEqual(modes,[true]);
  event(win,'keydown',{code:'KeyW'});assert.equal(input.coarse,false);await Promise.resolve();assert.deepEqual(modes,[true,false]);
  event(nodes.get('#touch-fire'),'pointerdown',{pointerType:'touch',pointerId:61});await Promise.resolve();assert.equal(modes.at(-1),true);
  event(canvas,'pointermove',{clientX:80,clientY:90});event(canvas,'pointermove',{clientX:81,clientY:90});
  await Promise.resolve();assert.deepEqual(modes,[true,false,true,false]);
  input.setEnabled(false);event(win,'pointerdown',{pointerType:'touch'});await Promise.resolve();assert.equal(modes.at(-1),true);
  event(win,'pointermove',{pointerType:'mouse'});await Promise.resolve();assert.equal(modes.at(-1),false);
});

test('compatibility mouse events from a canvas touch do not fire or switch back to mouse mode',()=>{
  const {input,canvas,win,event}=setup();
  const touch=event(canvas,'pointerdown',{pointerType:'touch',pointerId:71});assert.equal(touch.defaultPrevented,true);
  event(canvas,'mousedown',{buttons:1,sourceCapabilities:{firesTouchEvents:true}});
  event(win,'mouseup',{buttons:0,sourceCapabilities:{firesTouchEvents:true}});
  assert.equal(input.coarse,true);assert.equal(input.sample().firing,false);
});


test('altitude, steering and fire have independent owners and stop cleanly across pause or blur', () => {
  const { input, win, nodes, event } = setup();
  const stick = nodes.get('#touch-stick'), fire = nodes.get('#touch-fire');
  const climb = nodes.get('#touch-climb'), descend = nodes.get('#touch-descend');
  const touch = (button, type, id) => event(button, type, { pointerType: 'touch', pointerId: id, clientX: 96, clientY: 56 });
  touch(stick, 'pointerdown', 1); touch(fire, 'pointerdown', 2);
  touch(climb, 'pointerdown', 3); touch(climb, 'pointerdown', 4);
  assert.equal(input.sample().vertical, 1);
  touch(climb, 'pointerup', 3);
  assert.equal(input.sample().vertical, 1);
  touch(descend, 'pointerdown', 5);
  assert.equal(input.sample().vertical, 0);
  touch(climb, 'pointercancel', 4);
  const descending = input.sample();
  assert.equal(descending.vertical, -1); assert.ok(descending.moveX > 0); assert.equal(descending.firing, true);
  touch(descend, 'lostpointercapture', 5);
  assert.equal(input.sample().vertical, 0);
  event(win, 'keydown', { code: 'KeyR' }); assert.equal(input.sample().vertical, 1);
  event(win, 'keydown', { code: 'KeyF' }); assert.equal(input.sample().vertical, 0);
  event(win, 'keyup', { code: 'KeyR' }); assert.equal(input.sample().vertical, -1);
  input.setEnabled(false); input.setEnabled(true);
  event(win, 'keydown', { code: 'KeyF', repeat: true });
  const resumed = input.sample();
  assert.equal(resumed.vertical, 0); assert.equal(resumed.moveX, 0); assert.equal(resumed.firing, false);
  touch(climb, 'pointerdown', 6); event(win, 'blur');
  assert.equal(input.sample().vertical, 0); assert.equal(climb.captures.size, 0);
});

test('mouse wheel altitude trim prevents scroll when enabled, generates impulse, decays cleanly, and disposes all listeners', () => {
  const wheelOptions = [];
  const { input, win, canvas, event } = setup();
  const spyCanvas = new Element();
  const origAdd = spyCanvas.addEventListener.bind(spyCanvas);
  spyCanvas.addEventListener = (type, fn, opts) => {
    if (type === 'wheel') wheelOptions.push(opts);
    return origAdd(type, fn, opts);
  };
  let keyCalls = 0;
  const trimInput = new FlightInput(spyCanvas, { onPause: () => { keyCalls++; } });
  assert.deepEqual(wheelOptions, [{ passive: false }]);

  // Disabled (menu/paused): wheel does not preventDefault or generate altitude trim
  const disabledWheel = event(spyCanvas, 'wheel', { deltaY: -120 });
  assert.equal(disabledWheel.defaultPrevented, false);
  assert.equal(trimInput.wheelTrimOffset, 0);

  // Enabled: wheel up generates positive altitude impulse and prevents page scroll
  trimInput.setEnabled(true);
  const upWheel = event(spyCanvas, 'wheel', { deltaY: -100 });
  assert.equal(upWheel.defaultPrevented, true);
  const s1 = trimInput.sample();
  assert.ok(s1.altitude > 0.5 && s1.vertical === s1.altitude);
  assert.ok(s1.wheelTrimDelta > 0.5);
  assert.ok(s1.wheelTrimOffset > 0.5);

  // readInput() matches sample() contract
  const downWheel = event(spyCanvas, 'wheel', { deltaY: 120 });
  assert.equal(downWheel.defaultPrevented, true);
  const s2 = trimInput.readInput();
  assert.ok(s2.wheelTrimDelta < -0.5);
  assert.ok(s2.altitude < 0);

  // Decay over subsequent frames clears wheelTrimDelta immediately and decays wheelTrimOffset to 0
  let decayed = s2;
  for (let i = 0; i < 60; i++) {
    decayed = trimInput.sample(undefined, 1 / 60);
    assert.equal(decayed.wheelTrimDelta, 0);
  }
  assert.equal(decayed.wheelTrimOffset, 0);
  assert.equal(decayed.altitude, 0);

  // dispose() detaches all listeners cleanly and is idempotent
  trimInput.dispose();
  trimInput.dispose();
  trimInput.setEnabled(true);
  const postDisposeWheel = event(spyCanvas, 'wheel', { deltaY: -120 });
  assert.equal(postDisposeWheel.defaultPrevented, false);
  assert.equal(trimInput.wheelTrimOffset, 0);
  const beforeKeyCalls = keyCalls;
  event(win, 'keydown', { code: 'KeyP' });
  // Only the setup() instance's onPause could remain; trimInput's listener must be removed
  assert.equal(keyCalls, beforeKeyCalls);
  input.dispose();
});
