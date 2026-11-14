import test from 'node:test';
import assert from 'node:assert/strict';
import {graphicsDiagnostics, requireCleanDiagnostics} from '../dev/verification-diagnostics.mjs';

const log = text => ({method: 'Log.entryAdded', params: {entry: {text}}});
const consoleWarning = text => ({method: 'Runtime.consoleAPICalled', params: {type: 'warning', args: [{value: text}]}});
const stale = 'WebGL: INVALID_OPERATION: delete: object does not belong to this context';
const vao = 'WebGL: INVALID_OPERATION: deleteVertexArray: object does not belong to this context';
const suppressed = 'WebGL: too many errors, no more errors will be reported to the console for this context.';

test('rejects the PR #2 GPU log even with zero JavaScript exceptions', () => {
  const events = [...Array(171).fill(log(stale)), ...Array(85).fill(log(vao)), log(suppressed)];
  assert.deepEqual(graphicsDiagnostics(events), {staleDeletes: 256, suppression: 1, otherGlErrors: 0, exceptions: 0, crashes: 0});
  assert.throws(() => requireCleanDiagnostics(events), /Graphics acceptance failed/);
});

test('a single stale delete, suppression, GL error, exception or renderer crash is fatal', () => {
  for (const event of [log(stale), consoleWarning(vao), log(suppressed), consoleWarning(suppressed),
    log('WebGL: INVALID_VALUE: drawElements'), {method: 'Runtime.exceptionThrown', params: {exceptionDetails: {text: 'Uncaught'}}},
    {method: 'Inspector.targetCrashed', params: {}}]) {
    assert.throws(() => requireCleanDiagnostics([event]));
  }
});

test('normal context lifecycle notices can coexist with a clean acceptance receipt', () => {
  assert.doesNotThrow(() => requireCleanDiagnostics([
    consoleWarning('THREE.WebGLRenderer: Context Lost.'), consoleWarning('THREE.WebGLRenderer: Context Restored.')
  ]));
});
