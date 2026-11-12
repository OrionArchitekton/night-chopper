// Behavioral tests of the collector's rejection and asynchronous-query paths.
// The game and WebGL stubs here supply no hardware or game-performance evidence.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const script = fs.readFileSync(path.join(__dirname, 'instrument.js'), 'utf8');

class DetailEvent extends Event {
  constructor(type, options={}) { super(type, options); this.detail = options.detail; }
}

function fixture({focused=true, visible=true, timer=true, disjoint=false, available=true,
    software=false, mode='smoke', holdQuery=false} = {}) {
  const window = new EventTarget();
  const document = new EventTarget();
  document.visibilityState = visible ? 'visible' : 'hidden';
  document.hasFocus = () => focused;
  const elements = new Map();
  function el(id) {
    if (!elements.has(id)) {
      const element = Object.assign(new EventTarget(), {id, hidden:false, click(){}, textContent:'',
        checked:false, classList:{contains:()=>false}});
      elements.set(id, element);
    }
    return elements.get(id);
  }
  const cb = [];
  let now=0;
  window.requestAnimationFrame = f => cb.push(f);
  window.NC_PACING_CONFIG = {build:'v6',runId:'unit',commit:'stub',mode,scenario:'harbor-high',
    quality:'high',warmupMs:50,captureMs:1000};
  document.getElementById = el;
  document.querySelector = el;
  document.querySelectorAll = () => [{src:'http://127.0.0.1/assets/fake.js'}];
  document.body = {classList:{contains:k=>k==='playing'}};
  for (const id of ['overlay','fatal','loading','boss-hud','flight-warning']) el(id).hidden=true;
  el('overlay').dataset={screen:'briefing'};
  el('selected-map-title').textContent='Harbor Lights';
  el('district-label').textContent='LEVEL 1 / HARBOR LIGHTS';
  el('aircraft-status').textContent='HELICOPTER · HOVER RESCUE';
  el('flight-timer').textContent='00:01';
  const canvas=el('game-canvas');
  canvas.width=800;
  canvas.height=600;
  canvas.toDataURL=()=> 'data:image/png;base64,stub';
  const ext={TIME_ELAPSED_EXT:6,GPU_DISJOINT_EXT:7};
  let active=null, allocated=0, deleted=0;
  const gl={getExtension(name) {
    if(name==='EXT_disjoint_timer_query_webgl2') return timer ? ext : null;
    return {UNMASKED_RENDERER_WEBGL:1,UNMASKED_VENDOR_WEBGL:2};
  },getParameter(key) {
    if(key===1) return software ? 'ANGLE SwiftShader' : 'Unit hardware';
    if(key===ext.GPU_DISJOINT_EXT) return disjoint;
    return 'test';
  }, getContextAttributes:()=>({antialias:true}),getQuery:()=>holdQuery || active,
  createQuery() {return {id:++allocated};},beginQuery(k,q){assert.equal(active,null);active=q;},
  endQuery(){assert.ok(active);active=null;},getQueryParameter(q,k) {
    if(k===this.QUERY_RESULT_AVAILABLE) return available;
    assert.equal(available,true,'must never wait for unavailable GPU results'); return 2.25e6;
  },deleteQuery(){deleted++;},QUERY_RESULT_AVAILABLE:8,QUERY_RESULT:9};
  canvas.getContext=()=>gl;
  const info={autoReset:true,render:{frame:0},memory:{geometries:13,textures:2},programs:['test program'],
    reset(){this.render.calls=0;this.render.triangles=0;}};
  const renderer={isWebGLRenderer:true,domElement:canvas,getContext:()=>gl,getPixelRatio:()=>1,
    shadowMap:{enabled:true},info,render(){info.render.frame++;info.render.calls=123; info.render.triangles=4567;}};
  const performance={now:()=>now,timeOrigin:1700000000000,getEntriesByType:()=>[]};
  const location=new URL('http://127.0.0.1:8888/');
  const ctx=vm.createContext({window,document,performance,location,screen:{width:800,height:600,colorDepth:24},
    innerWidth:800,innerHeight:600,devicePixelRatio:1,matchMedia:()=>({matches:false}),
    URL, navigator:{userAgent:'sample',webdriver:false},setTimeout:()=>42,clearTimeout(){},
    EventTarget,Event,CustomEvent:DetailEvent,KeyboardEvent:Event,PointerEvent:Event,localStorage:{
      getItem:()=>JSON.stringify({campaigns:{'helicopter:rookie':{}},pilot:'niko',aircraft:'helicopter',
        difficulty:'rookie',settings:{quality:'high',music:false,muted:true,reduceMotion:false,coach:true}})
    }});
  vm.runInContext(script,ctx);
  window.__THREE_DEVTOOLS__.dispatchEvent(new DetailEvent('observe',{detail:renderer}));
  const scene = {children:[]};
  function frame(t) {
    window.requestAnimationFrame(frame);
    el('damage-vignette'); el('crosshair');
    renderer.render(scene);
    now=t+2;
  }
  window.requestAnimationFrame(frame);
  function nextFrame() {now+=14;cb.shift()(now);}
  function complete() {
    window.NCPacing.start();
    for(let i=0; i<100 && !window.NCPacing.result();i++) nextFrame();
    return window.NCPacing.result();
  }
  return {window,document,info,nextFrame,complete,queryCounts:()=>[allocated,deleted]};
}

test('reports game callback wall time, render workload and attributed available timer values',()=>{
  const f=fixture();
  const trace=f.complete();
  assert.equal(trace.invalidReasons.length,0);
  assert.equal(trace.physicalEligible,false);
  assert.ok(trace.frames.length>40);
  assert.ok(trace.frames.every(r=>r.dt===16 && r.cpu===2 && r.drawCalls===123 && r.triangles===4567 &&
    r.geometries===13 && r.textures===2 && r.programs===1 && r.visible && r.focused));
  assert.ok(trace.frames.some(r=>r.gpuMs===null));
  assert.equal(trace.frames.filter(r=>r.gpuMs===2.25).length,trace.gpu.attempted);
  assert.equal(trace.gpu.completed,trace.gpu.attempted);
  assert.equal(f.info.autoReset,true);
  assert.ok(trace.canvasPng.startsWith('data:image/png'));
});
for(const [reason,options] of Object.entries({disjoint:{disjoint:true},lostOrUnready:{available:false}})) {
  test('drops '+reason+' queries and releases all pending queries without waiting',()=>{
    const f=fixture(options);
    const t=f.complete();
    assert.ok(t.gpu.attempted>0);
    assert.equal(t.gpu[reason],t.gpu.attempted);
    assert.equal(t.gpu.completed,0);
    assert.ok(t.frames.every(r=>r.gpuMs===null));
    assert.deepEqual(f.queryCounts(),[t.gpu.attempted,t.gpu.attempted]);
  });
}
test('unsupported or externally busy timer yields no fabricated GPU samples',()=>{
  for(const opts of [{timer:false},{holdQuery:true}]) {
    const t=fixture(opts).complete();
    assert.ok(t.frames.every(f=>f.gpuMs===null));
    assert.equal(t.gpu.attempted,0);
    assert.equal(t.gpu.supported,!!opts.holdQuery);
  }
});
test('rejects hidden or unfocused start',()=>{
  for(const opts of [{focused:false},{visible:false}]) {
    const f=fixture(opts);
    assert.throws(()=>f.window.NCPacing.start(),/Focus/);
    assert.equal(f.window.NCPacing.result().frames.length,0);
    assert.equal(f.window.NCPacing.result().physicalEligible,false);
  }
});
test('blur during capture immediately invalidates the run',()=>{
  const f=fixture({mode:'physical'});
  f.window.NCPacing.start();
  for(let i=0;i<20;i++) f.nextFrame();
  f.window.dispatchEvent(new Event('blur'));
  const t=f.window.NCPacing.result();
  assert.ok(t.invalidReasons.some(s=>s.includes('interrupted')));
  assert.equal(t.physicalEligible,false);
});
test('physical path rejects a software renderer',()=>{
  const f=fixture({software:true,mode:'physical'});
  assert.throws(()=>f.window.NCPacing.start(),/software/);
  assert.equal(f.window.NCPacing.result().physicalEligible,false);
});
