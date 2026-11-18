import test from 'node:test';
import assert from 'node:assert/strict';
import { captureMissionBatch, validateCaptureReceipt } from '../dev/review-capture-batch.js';

const missions=Array.from({length:10},(_,stage)=>({name:`Mission ${stage+1}`,mapKind:`map-${stage}`}));
const session={id:'review-session',source:'a'.repeat(40),productionInputHash:'b'.repeat(64),
  fixture:'approach',aircraft:'helicopter',quality:'high',reduceMotion:false,
  viewport:{width:1050,height:917,dpr:1,canvasWidth:1050,canvasHeight:917},
  renderer:{name:'Observed software GPU',compatibility:false,softwareGL:true}};
function fixtureReceipt(stage) {
  return {source:session.source,sourceProvenance:{productionInputHash:session.productionInputHash,requestedSourceMatches:true},
    capturedAt:'2026-11-18T00:00:00.000Z',renderedFrame:stage*3+1,
    stage,mapKind:missions[stage].mapKind,mode:'fixture',fixture:{name:'approach',time:12},
    pose:{time:12,ticks:0,player:[stage,18,12]},aircraft:'helicopter',
    settings:{camera:'close',quality:'high',reduceMotion:false},viewport:{...session.viewport},visible:true,
    renderer:{...session.renderer,skyAsset:'ready',waterReflection:{failures:0}},
    atmosphere:{backdrop:{kind:missions[stage].mapKind,status:'ready'}},
    assetReadiness:{ready:true,failed:[]},errors:[]};
}
function fixtureFrame(stage) {
  return {image:new Blob([`actual-canvas-${stage}`],{type:'image/png'}),imageName:`mission-${stage}.png`,
    receiptName:`mission-${stage}.json`,receipt:fixtureReceipt(stage)};
}

test('all ten missions are prepared and saved sequentially with the receipt from their captured frame',async()=>{
  const operations=[];
  const manifest=await captureMissionBatch({missions,session,
    prepare:async stage=>{operations.push(`prepare-${stage}`);},
    capture:async stage=>{operations.push(`capture-${stage}`);return fixtureFrame(stage);},
    save:async(blob,name)=>{
      operations.push(name);
      if(name.endsWith('.json')) {
        const saved=JSON.parse(await blob.text());
        assert.equal(name,`mission-${saved.stage}.json`);
        assert.deepEqual(saved.pose.player,[saved.stage,18,12]);
      }
    }
  });
  assert.deepEqual(operations,missions.flatMap((_,stage)=>[`prepare-${stage}`,`capture-${stage}`,`mission-${stage}.png`,`mission-${stage}.json`]));
  assert.equal(manifest.status,'complete');assert.equal(manifest.completed,10);
  assert.ok(manifest.captures.every(item=>item.status==='complete'&&item.files.length===2));
  assert.equal(manifest.captures[9].renderedFrame,28);
});

test('a failed asset or wrong mission backdrop stops acceptance before uploading a screenshot',async()=>{
  for(const change of [
    receipt=>{receipt.assetReadiness={ready:false,failed:['sky failed']};},
    receipt=>{receipt.atmosphere.backdrop.kind='stale-map';},
    receipt=>{receipt.atmosphere.backdrop.status='loading';},
    receipt=>{receipt.errors=['Shader compile failed'];}
  ]) {
    let saves=0,prepares=0;
    const result=await captureMissionBatch({missions,session,prepare:async()=>{prepares++;},
      capture:async stage=>{const frame=fixtureFrame(stage);change(frame.receipt);return frame;},save:async()=>{saves++;}});
    assert.equal(result.status,'failed');assert.equal(result.completed,0);assert.equal(result.failure.stage,0);
    assert.equal(prepares,1);assert.equal(saves,0);
  }
});

test('Stop during PNG upload still saves its matching receipt and never loads the next mission',async()=>{
  let stopped=false,prepares=0;const names=[];
  const result=await captureMissionBatch({missions,session,isStopped:()=>stopped,
    prepare:async()=>{prepares++;},capture:async stage=>fixtureFrame(stage),
    save:async(blob,name)=>{names.push(name);stopped=true;}});
  assert.deepEqual(names,['mission-0.png','mission-0.json']);
  assert.equal(prepares,1);assert.equal(result.status,'stopped');assert.equal(result.completed,1);
});

test('a failed JSON upload records the orphan PNG and does not count an accepted pair',async()=>{
  const result=await captureMissionBatch({missions,session,prepare:async()=>{},capture:async stage=>fixtureFrame(stage),
    save:async(blob,name)=>{if(name.endsWith('.json'))throw Error('HTTP 500');}});
  assert.equal(result.status,'failed');assert.equal(result.completed,0);assert.equal(result.captures.length,1);
  assert.deepEqual(result.captures[0].files.map(file=>file.name),['mission-0.png']);
  assert.match(result.failure.message,/HTTP 500/);
});

test('provenance, dimensions and renderer checks preserve real software identity',()=>{
  assert.equal(validateCaptureReceipt(fixtureReceipt(0),session,0),true);
  for(const change of [
    receipt=>{receipt.source='working-tree';},
    receipt=>{receipt.sourceProvenance.productionInputHash=null;},
    receipt=>{receipt.sourceProvenance.requestedSourceMatches=false;},
    receipt=>{receipt.viewport.canvasWidth=1440;},
    receipt=>{receipt.renderer.softwareGL=false;},
    receipt=>{receipt.pose.time=12.1;},
    receipt=>{receipt.visible=false;}
  ]) {
    const receipt=fixtureReceipt(0);change(receipt);
    assert.throws(()=>validateCaptureReceipt(receipt,session,0));
  }
  const baseline=fixtureReceipt(0);baseline.atmosphere.backdrop=null;
  assert.equal(validateCaptureReceipt(baseline,session,0),true,'historical source has no new backdrop lifecycle');
});
