// Run with Node 22+ after npm run build. Uses the installed Chrome/Edge and a
// private, temporary browser profile. No dependency install or live site needed.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {open, readFile, access, mkdtemp, mkdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve, join, sep, extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';

const dist = fileURLToPath(new URL('../dist/',import.meta.url));
const evidence = process.env.NC_EVIDENCE_DIR ? resolve(process.env.NC_EVIDENCE_DIR)
  : await mkdtemp(join(tmpdir(),'nc01-evidence-'));
await mkdir(evidence,{recursive:true});
console.log('Review evidence directory:',evidence);
const profile = await mkdtemp(join(tmpdir(),'nc01-browser-'));
const log = await open(join(evidence,'browser.log'),'w');
const mime = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json',
  '.svg':'image/svg+xml','.glb':'model/gltf-binary','.ttf':'font/ttf','.webmanifest':'application/manifest+json'};
const server = createServer(async (req,res) => {
  try {
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file=resolve(dist,'.'+(pathname==='/'?'/index.html':pathname));
    if(!file.startsWith(resolve(dist)+sep))throw new Error('Invalid asset path');
    const bytes=await readFile(file);
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
  } catch {res.writeHead(404).end();}
});
async function findBrowser() {
  const roots=[process.env.PROGRAMFILES,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean);
  const candidates=process.env.NC_BROWSER ? [process.env.NC_BROWSER] : [
    ...roots.flatMap(root=>[join(root,'Google/Chrome/Application/chrome.exe'),join(root,'Microsoft/Edge/Application/msedge.exe')]),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser','/usr/bin/microsoft-edge'];
  for (const path of candidates) {
    try {await access(path);return path;} catch { /* Check the next installation. */ }
  }
  throw new Error('Set NC_BROWSER to the installed Chrome or Edge executable path');
}

let browser,driver;
try {
  await access(join(dist,'index.html'));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port+'/';
  browser=spawn(await findBrowser(),['--remote-debugging-port=0','--remote-debugging-address=127.0.0.1',
    '--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-sync','about:blank'],
  {stdio:['ignore',log.fd,log.fd]});
  await once(browser,'spawn');
  let cdp;
  for(let i=0;i<200;i++){
    if(browser.exitCode!==null || browser.signalCode)throw new Error('Browser exited before CDP startup; see browser.log');
    try {
      const [port,path]=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).trim().split(/\r?\n/);
      if(port && path){cdp='ws://127.0.0.1:'+port+path;break;}
    } catch { /* Chromium creates this file once its endpoint is ready. */ }
    await wait(100);
  }
  if(!cdp)throw new Error('Timed out waiting for disposable Chromium; see browser.log');
  driver=spawn(process.execPath,[fileURLToPath(new URL('verify-production.mjs',import.meta.url)),'--recovery'],{
    stdio:'inherit',env:{...process.env,NC_CDP:cdp,NC_URL:url,NC_EVIDENCE_DIR:evidence}});
  const deadline=setTimeout(()=>driver.kill(),300000);
  try {
    const [code,signal]=await once(driver,'exit');
    if(code!==0)throw new Error('Recovery verification failed ('+(signal||code)+'); inspect production.json and browser.log');
  } finally {clearTimeout(deadline);}
}catch(error){
  process.exitCode=1;
  console.error(error.message);
  await writeFile(join(evidence,'launcher-failure.json'),JSON.stringify({complete:false,error:error.message},null,2)+'\n');
}finally{
  driver?.kill();browser?.kill();
  if(browser && browser.exitCode===null && !browser.signalCode)await Promise.race([once(browser,'exit').catch(()=>{}),wait(3000)]);
  server.closeAllConnections();server.close();await log.close();
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
