// Normalize diagnostics from Chrome's GPU log and application console without
// discarding repetitions. The full CDP events are retained in the raw receipt.
export function diagnosticText(event) {
  const {method, params} = event;
  if (method === 'Runtime.consoleAPICalled') {
    return params.args.map(arg => arg.value ?? arg.description ?? '').join(' ');
  }
  return params.entry?.text ?? params.exceptionDetails?.exception?.description
    ?? params.exceptionDetails?.text ?? method;
}

export function graphicsDiagnostics(events) {
  const totals = {staleDeletes: 0, suppression: 0, otherGlErrors: 0, exceptions: 0, crashes: 0};
  for (const event of events) {
    const text = diagnosticText(event);
    if (event.method === 'Runtime.exceptionThrown') totals.exceptions++;
    else if (event.method === 'Inspector.targetCrashed') totals.crashes++;
    else if (/too many (?:webgl )?errors|no more errors will be reported|further (?:webgl )?(?:errors|messages).*suppress/i.test(text)) totals.suppression++;
    else if (/delete(?:[a-z]+)?\b/i.test(text) && /invalid.operation|does not belong to this context|different context|stale/i.test(text)) totals.staleDeletes++;
    else if (/\b(?:INVALID_OPERATION|INVALID_VALUE|INVALID_ENUM|INVALID_FRAMEBUFFER_OPERATION|OUT_OF_MEMORY)\b/i.test(text)) totals.otherGlErrors++;
  }
  return totals;
}

export function requireCleanDiagnostics(events) {
  const totals = graphicsDiagnostics(events);
  if (Object.values(totals).some(count => count > 0)) {
    throw new Error('Graphics acceptance failed: ' + JSON.stringify(totals));
  }
  return totals;
}
