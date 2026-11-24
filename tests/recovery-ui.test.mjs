import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as config from '../src/config.js';
import * as progress from '../src/progress.js';
import { FlightGame } from '../src/game.js';
import { FlightView } from '../src/view.js';
import { createSaveStore } from '../src/save-store.js';
import { AdaptiveQuality } from '../src/adaptive-quality.js';

// Exercise main's registered handlers, actions and animation loop. Only the DOM,
// renderer, audio and input devices are doubles. No real player storage is used.
const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
  .replace(/^import[^\n]*\n/gm,'').replace(/import\.meta\.env\.DEV/g,'false')
  .replace(/\ninit\(\);\s*$/,'\n');

function flightDeck(){
  const frames=[],nodes=new Map(),listeners=new Map(),errors=[];
  let now=1000,active,deviceLost=false;
  function element(id,tagName='DIV'){
    const events=new Map();
    return {id,tagName,dataset:{},style:{setProperty(name,value){this[name]=value;}},classList:{add(){},remove(){},toggle(){}},
      children:[],hidden:id==='fatal'||id==='overlay',inert:false,
      setAttribute(){},addEventListener:(type,handler)=>events.set(type,handler),
      emit:(type,event)=>events.get(type)?.(event),
      click(){this.onclick?.();this.emit('click');},focus(){active=this;},
      replaceChildren(){this.children=[];},appendChild(child){this.children.push(child);},
      querySelectorAll(){return [];},
      querySelector(selector){return ['button','.selected'].includes(selector)?this.children[0]:{};},
    };
  }
  const node=id=>{
    if(!nodes.has(id))nodes.set(id,element(id,['launch','fatal-reload'].includes(id)?'BUTTON':'DIV'));
    return nodes.get(id);
  };
  const doc={getElementById:node,createElement:tag=>element('',tag.toUpperCase()),
    get activeElement(){return active;},body:node('body'),hidden:false,hasFocus:()=>true,
    querySelector:node,querySelectorAll:()=>[],addEventListener:(name,fn)=>listeners.set(name,fn)};
  const win={addEventListener:(name,fn)=>listeners.set(name,fn)};
  const gl={NO_ERROR:0,getError:()=>0,isContextLost:()=>deviceLost};
  const renderer={getContext:()=>gl,info:{render:{frame:0,calls:0}},resetState(){},
    render(){this.info.render.frame++;this.info.render.calls=7;}};
  class View{
    constructor(){this.renderer=renderer;this.scene={};this.camera={};}
    restoreGraphics=FlightView.prototype.restoreGraphics;
    prepareGraphicsRecovery(){return deviceLost;}
    update(){} setGame(){} setMenu(){} setQuality(){} aimAt(){} event(){}
  }
  class Audio{
    paused=false; unlocks=0; cues=[];
    setPaused(value){this.paused=value;} unlock(){this.unlocks++;}
    play(cue){this.cues.push(cue);}
    setMuted(){} setMusicEnabled(){} setAircraft(){} setWeather(){} setIntensity(){} setRotor(){} update(){}
  }
  class Input{
    constructor(canvas,handlers){this.enabled=false;this.handlers=handlers;this.mouse={};}
    reset(){} setEnabled(value){this.enabled=value;} sample(){return {};}
  }
  const context=vm.createContext({...config,...progress,FlightGame,FlightView:View,AudioEngine:Audio,
    FlightInput:Input,AdaptiveQuality,matchMedia:()=>({matches:false}),window:win,document:doc,
    performance:{now:()=>now},requestAnimationFrame:fn=>frames.push(fn),
    createSaveStore:()=>createSaveStore(()=>({getItem:()=>null,setItem(){}})),
    console:{error:(...args)=>errors.push(args.map(String).join(' '))}});
  vm.runInContext(main,context,{filename:'src/main.js'});
  const app=vm.runInContext(`
    buildMissionMenu=()=>{};syncMenu=()=>{};syncControlHints=()=>{};updateHUD=()=>{};
    init();
    ({get game(){return game;},get state(){return graphicsRecovery;},get transition(){return transition;},
      audio,input,view,startMission,beginFlying,beginNextMission,enterMission,resume,missionComplete})
  `,context);
  assert.deepEqual(errors,[]);
  const canvas=node('game-canvas');
  function key(type,code,repeat=false){
    let prevented=false;
    const target=active;
    listeners.get(type)({type,code,target,repeat,preventDefault(){prevented=true;},stopImmediatePropagation(){}});
    if(!prevented&&target?.tagName==='BUTTON'&&type==='keydown'&&code==='Enter')target.click();
    return prevented;
  }
  return {app,node,renderer,gl,errors,key,get active(){return active;},
    primary:()=>node('dialog-actions').children[0],
    frame(ms=16){now+=ms;for(const callback of frames.splice(0))callback(now);},
    visibility(hidden){doc.hidden=hidden;listeners.get('visibilitychange')();},
    lose(){deviceLost=true;canvas.emit('webglcontextlost',{preventDefault(){}});},
    restore(){deviceLost=false;canvas.emit('webglcontextrestored');}};
}

function assertHeld(deck,game){
  const {app,node}=deck;
  assert.equal(app.game,game);
  assert.equal(app.game?.state,game?'paused':undefined);
  assert.equal(app.input.enabled,false);
  assert.equal(app.audio.paused,true);
  assert.equal(node('fatal').hidden,false);
  for(const id of ['game-canvas','menu','hud','overlay'])assert.equal(node(id).inert,true,id);
}

test('active flight remains paused through loss, Enter, blocked starts, first draw, and a held key',()=>{
  const deck=flightDeck(),{app,node,renderer}=deck;
  node('launch').click();deck.primary().click();deck.frame(40);
  const game=app.game,time=game.time;
  assert.ok(time>0);
  deck.lose();deck.frame(500);
  const back=deck.primary(),unlocks=app.audio.unlocks,cues=app.audio.cues.length;
  assert.match(back.textContent,/BACK TO THE SKY/);
  assert.equal(deck.active,node('fatal'),'deferred pause-dialog focus must not steal recovery focus');
  function blockedActions(){
    back.click();app.input.handlers.onPause();app.input.handlers.onSound();
    node('launch').click();app.startMission();app.enterMission(game,true);app.beginFlying();app.resume();
    assertHeld(deck,game);assert.equal(game.time,time);
    assert.equal(app.audio.unlocks,unlocks);assert.equal(app.audio.cues.length,cues);
  }
  blockedActions();
  assert.equal(deck.key('keydown','Enter'),true);
  deck.visibility(true);deck.visibility(false);
  const draw=renderer.render.bind(renderer);
  renderer.render=(scene,camera)=>{
    assert.equal(app.state,'drawing');assert.equal(scene,app.view.scene);assert.equal(camera,app.view.camera);
    blockedActions();draw();
  };
  deck.restore();deck.frame(500);
  assert.equal(app.state,'ready');assert.equal(node('fatal').hidden,true);assert.equal(deck.active,back);
  assert.equal(deck.key('keydown','Enter',true),true);
  assert.equal(deck.key('keyup','Space'),true);
  deck.visibility(true);deck.visibility(false);deck.frame(200);
  assert.equal(game.state,'paused');assert.equal(game.time,time);assert.equal(app.input.enabled,false);
  assert.equal(app.audio.paused,true);assert.equal(app.audio.unlocks,unlocks);
  deck.key('keyup','Enter');
  assert.equal(deck.key('keydown','Enter'),false);
  assert.equal(game.state,'playing');assert.equal(app.input.enabled,true);assert.equal(app.audio.paused,false);
});

test('sortie dialog and recovery dialog keep separate keyboard focus during a Harbor loss',()=>{
  const deck=flightDeck(),{node}=deck;
  node('launch').click();deck.primary().click();
  deck.lose();deck.frame();
  assert.equal(node('sortie-strip').hidden,false);
  assert.match(node('sortie-pilot').textContent,/Niko.*Sunbird/i);
  assert.equal(deck.active,node('fatal'));
  for(const shiftKey of [false,false,true]){
    let prevented=false;
    node('fatal').emit('keydown',{key:'Tab',shiftKey,preventDefault(){prevented=true;}});
    assert.equal(prevented,true);
    assert.equal(deck.active,node('fatal-reload'));
  }
  deck.restore();deck.frame();
  assert.equal(deck.active,deck.primary());
  assert.match(deck.active.textContent,/BACK TO THE SKY/);
  assert.equal(deck.app.game.state,'paused');
});

for(const failure of ['draw exception','empty draw','new context loss','GL error']){
  test(`first restored draw failure (${failure}) keeps reload available and blocks subsequent frames`,()=>{
    const deck=flightDeck(),{app,renderer,node}=deck;
    node('launch').click();deck.primary().click();deck.frame(34);node('pause').click();deck.lose();
    const game=app.game,time=game.time;
    if(failure==='draw exception')renderer.render=()=>{throw new Error('injected first-draw failure');};
    if(failure==='empty draw')renderer.render=()=>{};
    if(failure==='new context loss')renderer.render=()=>{renderer.info.render.frame++;renderer.info.render.calls=4;deck.gl.isContextLost=()=>true;};
    if(failure==='GL error')deck.gl.getError=()=>0x0502;
    deck.restore();deck.frame(500);deck.restore();
    assertHeld(deck,game);assert.equal(game.time,time);assert.equal(app.state,'failed');
    assert.equal(deck.active,node('fatal'));assert.equal(node('fatal-reload').inert,false);
    assert.match(node('fatal-message').textContent,/Reload/);assert.equal(deck.errors.length,1);
    deck.primary().click();app.resume();assertHeld(deck,game);
  });
}

test('recovery in the hangar permits mission launch only after a successful draw and fresh activation',()=>{
  const deck=flightDeck(),{app,node}=deck;
  node('launch').focus();deck.lose();node('launch').click();
  deck.key('keydown','Enter');assertHeld(deck,null);
  deck.restore();deck.visibility(true);deck.visibility(false);deck.frame(30);
  assert.equal(deck.active,node('launch'));assert.equal(app.audio.paused,true);
  deck.key('keydown','Enter',true);assert.equal(app.game,null);
  deck.key('keyup','Enter');deck.key('keydown','Enter');
  assert.equal(app.game.state,'briefing');assert.equal(app.input.enabled,false);
});


test('restoring a locked map preview focuses its enabled map card',()=>{
  const deck=flightDeck(),launch=deck.node('launch'),card=deck.node('locked-preview');
  launch.disabled=true;deck.node('mission-list').appendChild(card);
  deck.lose();deck.restore();
  assert.equal(deck.active,card);
});

test('loss holds an existing level countdown until the player chooses the next flight',()=>{
  const deck=flightDeck(),{app,node}=deck;
  node('launch').click();deck.primary().click();
  app.game.state='complete';app.missionComplete();
  const game=app.game,remaining=app.transition.remaining;
  deck.lose();app.beginNextMission();deck.frame(9000);
  assert.equal(app.game,game);assert.equal(app.transition.held,true);
  assert.equal(app.transition.deadline,null);
  assert.equal(node('hold-countdown').textContent,'RESUME COUNTDOWN');
  assert.equal(node('takeoff-label').textContent,'TAKEOFF ON HOLD · LEVEL 2');
  deck.restore();deck.visibility(true);deck.visibility(false);deck.frame(9000);
  assert.equal(app.game,game);assert.equal(app.transition.remaining,remaining);
  assert.equal(app.audio.paused,true);assert.equal(app.input.enabled,false);
  deck.primary().click();
  assert.equal(app.game.stage,1);assert.equal(app.game.state,'playing');
});

test('briefing cannot start flight during loss or from a key held on the recovery control',()=>{
  const deck=flightDeck(),{app,node}=deck;
  node('launch').click();deck.frame();
  const game=app.game,fly=deck.primary();
  deck.lose();fly.click();app.beginFlying();
  assert.equal(game.state,'briefing');assert.equal(app.input.enabled,false);
  node('fatal-reload').focus();deck.key('keydown','Space');
  deck.restore();deck.frame();assert.equal(deck.active,fly);
  assert.equal(deck.key('keyup','Space'),true);
  assert.equal(game.state,'briefing');assert.equal(app.audio.paused,true);
  fly.click();assert.equal(game.state,'playing');assert.equal(app.audio.paused,false);
});

test('deferred FlightView init rebinds webglcontextrestored after Three.js listener',()=>{
  const events=new Map();
  const order=[];
  const canvas={
    id:'game-canvas',tagName:'DIV',dataset:{},style:{setProperty(n,v){this[n]=v;}},
    classList:{add(){},remove(){},toggle(){}},children:[],hidden:false,inert:false,
    setAttribute(){},
    addEventListener(type,fn){const list=events.get(type)||[];list.push(fn);events.set(type,list);},
    removeEventListener(type,fn){const list=events.get(type)||[];events.set(type,list.filter(f=>f!==fn));},
    emit(type,ev){for(const fn of [...(events.get(type)||[])])fn(ev);},
    focus(){},replaceChildren(){},appendChild(){},querySelectorAll:()=>[],querySelector:()=>null,
  };
  const nodes=new Map([['game-canvas',canvas]]);
  const node=id=>{
    if(!nodes.has(id))nodes.set(id,{id,tagName:'DIV',dataset:{},style:{setProperty(n,v){this[n]=v;}},classList:{add(){},remove(){},toggle(){}},children:[],hidden:id==='fatal'||id==='overlay',inert:false,setAttribute(){},addEventListener(){},focus(){},replaceChildren(){},appendChild(){},querySelectorAll:()=>[],querySelector:()=>({})});
    return nodes.get(id);
  };
  const win={addEventListener(){}};
  const doc={getElementById:node,createElement:()=>node('tmp'),activeElement:null,body:node('body'),hidden:false,hasFocus:()=>true,querySelector:node,querySelectorAll:()=>[],addEventListener(){}};
  let threeRestoredFirst=false;
  class DeferredView{
    constructor(el){
      this.renderer={getContext:()=>({NO_ERROR:0,getError:()=>0,isContextLost:()=>false})};
      el.addEventListener('webglcontextrestored',()=>{threeRestoredFirst=true;order.push('three');});
    }
    prepareGraphicsRecovery(){return true;}
    restoreGraphics(){order.push(threeRestoredFirst?'app_after_three':'app_before_three');return threeRestoredFirst;}
    setQuality(){} setMenu(){} setAircraft(){}
  }
  class Audio{setPaused(){} unlock(){} play(){} setMuted(){} setMusicEnabled(){} setAircraft(){} setWeather(){} setIntensity(){} setRotor(){} update(){}}
  class Input{constructor(){this.mouse={};} reset(){} setEnabled(){}}
  const ctx=vm.createContext({...config,...progress,FlightGame,FlightView:undefined,AudioEngine:Audio,FlightInput:Input,AdaptiveQuality,
    matchMedia:()=>({matches:false}),window:win,document:doc,performance:{now:()=>0},requestAnimationFrame:()=>{},setTimeout:()=>{},
    createSaveStore:()=>createSaveStore(()=>({getItem:()=>null,setItem(){}})),console:{error(){}}});
  vm.runInContext(main,ctx,{filename:'src/main.js'});
  vm.runInContext('buildMissionMenu=()=>{};syncMenu=()=>{};syncControlHints=()=>{};updateHUD=()=>{};init();',ctx);
  ctx.DeferredView=DeferredView;
  vm.runInContext('completeFlightViewInit(DeferredView);',ctx);
  canvas.emit('webglcontextlost',{preventDefault(){}});
  canvas.emit('webglcontextrestored');
  assert.deepEqual(order,['three','app_after_three']);
});
