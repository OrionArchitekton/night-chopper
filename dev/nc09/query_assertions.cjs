for (const arm of ['full','empty']) {
  test('NC-09 '+arm+' executes same draws and resolves the issuing row', () => {
    const f=fixture({queryArm:arm, zero:arm==='empty'});
    const trace=f.complete();
    assert.equal(trace.invalidReasons.length,0);
    const n=trace.gpu.attempted;
    assert.ok(n>1);
    assert.equal(trace.gpu.completed,n);
    assert.deepEqual(f.drawWhileQuery(),arm==='full'?n:0);
    assert.equal(trace.gpu.endedBeforeCallback,arm==='empty'?n:0);
    assert.equal(trace.gpu.endedAfterCallback,arm==='full'?n:0);
    assert.equal(trace.gpu.zeroSamples,arm==='empty'?n:0);
    trace.frames.forEach((row,index)=>{
      assert.equal(row.gpuMs,index%8===0?(arm==='empty'?0:2.25):null);
      assert.equal(row.triangles,4567);
    });
  });
}
test('NC-09 rejects unknown query arm',()=>{
  assert.throws(()=>fixture({queryArm:'bogus'}),/Invalid NC-09 arm/);
});
