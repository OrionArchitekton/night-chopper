"""Record matched input-driven city approaches in an extracted production build.

python3 dev/nc17-flight-review.py dist output --level 2 --quality high
Requires the Playwright Python package and Chromium. The shared GPU probe
advances the game at 60 simulation ticks per second with controlled input.
"""
import argparse
import functools
import http.server
import importlib.util
import json
import pathlib
import shutil
import threading
from playwright.sync_api import sync_playwright

DEV = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('harbor', DEV / 'nc12-flight-capture.py')
harbor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(harbor)

ROUTES = {
    2: ('NEON CROSSING', [(64,'w'),(113,'d'),(130,'')],
        {19:'avenue',54:'west-station',105:'canal-span',129:'canal-station'}),
    3: ('AFTERLIGHT', [(69,'w'),(88,'wd'),(95,''),(122,'d'),(143,'w')],
        {48:'offshore-approach',70:'turbine-hall',86:'switchyard',139:'feeder'}),
}

def run():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('dist', type=pathlib.Path)
    args.add_argument('out', type=pathlib.Path)
    args.add_argument('--level', type=int, choices=ROUTES, required=True)
    args.add_argument('--quality', choices=['high','low'], default='high')
    args.add_argument('--reduced', action='store_true')
    args.add_argument('--chromium', default=shutil.which('chromium'))
    options = args.parse_args()
    options.out.mkdir(parents=True, exist_ok=True)
    name, segments, views = ROUTES[options.level]
    handler=functools.partial(harbor.Handler,directory=str(options.dist.resolve()))
    with http.server.ThreadingHTTPServer(('127.0.0.1',0),handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=options.chromium,args=[
            '--no-sandbox','--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader',
            '--in-process-gpu','--single-process','--no-zygote','--disable-dev-shm-usage'])
        profile={'best':0,'pilot':'niko','aircraft':'helicopter','difficulty':'rookie',
                 'campaigns':{'helicopter:rookie':{'unlocked':9,'inProgress':False,'records':{},'loadouts':{}}},
                 'settings':{'quality':options.quality,'coach':False,'reduceMotion':options.reduced,'muted':True}}
        context=browser.new_context(viewport=harbor.VIEWPORT,device_scale_factor=1)
        context.add_init_script(path=harbor.PROBE)
        context.add_init_script("localStorage.setItem('night-chopper-afterlight-3d-v1',JSON.stringify("+json.dumps(profile)+"))")
        page=context.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('requestfailed',lambda r:errors.append(str(r.failure)))
        page.goto(f'http://127.0.0.1:{server.server_port}/',wait_until='networkidle')
        page.evaluate('document.fonts.ready')
        page.locator(f'[data-mission="{options.level-1}"]').evaluate('e=>e.click()')
        page.locator('#launch').evaluate('e=>e.click()')
        page.evaluate('nc12Probe.advance()')
        page.locator('#dialog-actions button').first.evaluate('e=>e.click()')
        page.wait_for_load_state('networkidle')
        cdp=context.new_cdp_session(page)
        held=set()
        previous=0
        positions=[]
        cameras=[]
        frames={}
        for step in sorted(set(views)|{t for t,_ in segments}):
            keys=set(next(k for t,k in segments if t>=step))
            for k in held-keys:page.keyboard.up(k)
            for k in keys-held:page.keyboard.down(k)
            held=keys
            samples=page.evaluate('''([count, draw])=>{
                let samples=[];
                for(let i=0;i<count;i++){
                    nc12Probe.advance(draw && i>=count-2);
                    samples.push([nc12Probe.position,nc12Probe.viewMatrix]);
                }return samples
            }''',[step-previous,step in views])
            for position,camera in samples:
                positions.append(position)
                cameras.append(camera)
            previous=step
            if step not in views:continue
            status=page.evaluate(harbor.STATUS)
            assert name in status['district'].upper() and status['flightVisible'] and status['glError']==0,status
            assert status['passes']['canvas']['triangles']>0 and status['quality']==options.quality,status
            frame=options.out/(views[step]+'.png')
            harbor.screenshot(cdp,frame,'png')
            status.update(seconds=step*.05,sha256=harbor.digest(frame))
            frames[views[step]]=status
            print(views[step],status['position'],status['passes'],flush=True)
        assert not errors, errors
        (options.out/'receipt.json').write_text(json.dumps(dict(positions=positions,cameras=cameras,frames=frames,
            errors=errors,browser=browser.version,quality=options.quality,reducedMotion=options.reduced)))
        context.close()
        browser.close()

if __name__=='__main__':
    run()
