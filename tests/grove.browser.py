#!/usr/bin/env python3
"""Grove in the real collection host: WebGL rendering, direct touch on the land,
carrying animals, traits, Lure and Bloom, autonomous wildlife under Play, night,
orbit and zoom, persistence, and a playable fallback without WebGL."""
import asyncio,functools,json,shutil,threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'qa'/'grove'
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
async def run(base):
 OUT.mkdir(parents=True,exist_ok=True);report={}
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path=shutil.which('chromium'),headless=True,args=['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--autoplay-policy=user-gesture-required'])
  context=await browser.new_context(viewport={'width':1280,'height':860},has_touch=True,service_workers='block');errors=[]
  async def host(route):await route.fulfill(content_type='text/javascript',body=(ROOT/'collection.js').read_text()+"\nObject.defineProperty(window,'__groveHost',{get:()=>({audio,state,controller,currentId})});")
  async def module(route):await route.fulfill(content_type='text/javascript',body=(ROOT/'instruments/grove.js').read_text().replace('const world=new GroveWorld(7);','const world=window.__groveWorld=new GroveWorld(7);window.__groveRenderer=renderer;'))
  await context.route('**/collection.js',host);await context.route('**/instruments/grove.js',module)
  page=await context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
  H='__groveHost';W='__groveWorld';R='__groveRenderer'
  try:
   await page.goto(base+'/collection.html#grove');await page.wait_for_function(f'window.{H}?.controller&&window.{W}&&window.{R}')
   assert await page.evaluate(f'{R}.ready'),'Three.js scene must render in SwiftShader'
   await page.wait_for_timeout(2500);await page.screenshot(path=str(OUT/'desktop.png'))
   canvas=page.locator('canvas.instrument-canvas');box=await canvas.bounding_box()
   async def screen(id):return await page.evaluate(f"id=>{{const a={W}.animals.find(a=>a.id===id),p={R}.project(a.x,a.y+.35,a.z);return [p.x,p.y]}}",id)
   async def free_land():
    # A land point well away from every animal, so the touch plays the ground.
    return await page.evaluate(f"""()=>{{const r={R};for(let ny=.62;ny<.95;ny+=.04)for(let nx=.3;nx<.8;nx+=.05){{const x=r.size.w*nx,y=r.size.h*ny,ray=r.ray(x,y),g={W}.pick(ray.origin,ray.dir);if(!g||g.water)continue;if({W}.animals.every(a=>{{const p=r.project(a.x,a.y+.35,a.z);return Math.hypot(p.x-x,p.y-y)>60}}))return [x,y];}}return null}}""")
   # The land itself is playable without Play.
   x,y=await free_land();await page.mouse.move(box['x']+x,box['y']+y);await page.mouse.down()
   await page.wait_for_function(f'{H}.audio.snapshot().rms>.0005');report['landTouchRms']=await page.evaluate(f'{H}.audio.snapshot().rms');assert not await page.evaluate(f'{H}.state.playing')
   await page.mouse.move(box['x']+x+60,box['y']+y,steps=6);await page.mouse.up();await page.wait_for_function(f'{H}.audio.sources.size===0')
   # Carry a hare to a new place: it sounds while held, lands where dropped and becomes selected.
   hare=await page.evaluate(f"{W}.animals.find(a=>a.species==='hare'&&{R}.project(a.x,a.y,a.z).visible&&{R}.project(a.x,a.y,a.z).x>80&&{R}.project(a.x,a.y,a.z).y>120).id")
   start=await page.evaluate(f"id=>{{const a={W}.animals.find(a=>a.id===id);return [a.x,a.z]}}",hare);sx,sy=await screen(hare)
   await page.mouse.move(box['x']+sx,box['y']+sy);await page.mouse.down();await page.wait_for_function(f'{H}.audio.sources.size===1')
   await page.mouse.move(box['x']+sx+90,box['y']+sy+40,steps=8);assert await page.evaluate(f"id=>{W}.animals.find(a=>a.id===id).carried",hare)
   await page.mouse.up();await page.wait_for_function(f'{H}.audio.sources.size===0')
   end=await page.evaluate(f"id=>{{const a={W}.animals.find(a=>a.id===id);return [a.x,a.z,a.carried]}}",hare)
   assert not end[2] and abs(end[0]-start[0])+abs(end[1]-start[1])>1,(start,end);report['carried']={'from':start,'to':end[:2]}
   assert await page.locator('.grove-card').is_visible();await page.screenshot(path=str(OUT/'selected.png'))
   # Traits are editable on the card and audition the animal.
   before=await page.evaluate(f"id=>{W}.animals.find(a=>a.id===id).traits.size",hare)
   await page.evaluate("()=>{const i=document.querySelector('.grove-card input[data-trait=size]');i.value='0.95';i.dispatchEvent(new Event('input',{bubbles:true}))}")
   after=await page.evaluate(f"id=>{W}.animals.find(a=>a.id===id).traits.size",hare);assert abs(after-.95)<1e-6 and after!=before;report['traitEdited']=True
   # Bloom plants a flower, Lure scatters seed.
   flowers=await page.evaluate(f'{W}.flowers.length');await page.locator('.grove-tools [data-tool=bloom]').click();x,y=await free_land();await page.mouse.click(box['x']+x,box['y']+y)
   assert await page.evaluate(f'{W}.flowers.length')==min(40,flowers+1);lures=await page.evaluate(f'{W}.lures.length')
   await page.locator('.grove-tools [data-tool=lure]').click();x,y=await free_land();await page.mouse.click(box['x']+x,box['y']+y);assert await page.evaluate(f'{W}.lures.length')==lures+1
   await page.locator('.grove-tools [data-tool=play]').click();await page.wait_for_function(f'{H}.audio.sources.size===0');report['bloomAndLure']=True
   # Under Play the wildlife composes by day.
   await page.evaluate(f'{W}.day=.42');await page.evaluate(f'{W}.events.length=0');await page.locator('#play').click();await page.wait_for_timeout(5000)
   day=await page.evaluate(f'[...new Set({W}.events.map(e=>e.kind))]');rms=await page.evaluate(f'{H}.audio.snapshot().rms');report['dayEvents']=day
   assert {'song','footfall'}&set(day) and rms>.0001,(day,rms);await page.screenshot(path=str(OUT/'day-playing.png'))
   # Night belongs to frogs and fireflies; finches and bees fall silent.
   await page.evaluate(f'{W}.day=.95');await page.evaluate(f'{W}.events.length=0');await page.wait_for_timeout(5000)
   night=await page.evaluate(f'[...new Set({W}.events.map(e=>e.kind))]');report['nightEvents']=night
   assert 'glint' in night and 'song' not in night and 'hum' not in night,night;await page.screenshot(path=str(OUT/'night.png'))
   await page.locator('#play').click();serial=await page.evaluate(f'{H}.audio._serial');await page.wait_for_timeout(1500)
   report['postPauseNewVoices']=await page.evaluate(f'{H}.audio._serial')-serial;assert report['postPauseNewVoices']==0
   await page.evaluate(f'{W}.day=.5')
   # Right-drag orbits, the wheel zooms.
   yaw=await page.evaluate(f'{R}.view.yaw');cx,cy=box['x']+box['width']*.5,box['y']+box['height']*.5
   await page.mouse.move(cx,cy);await page.mouse.down(button='right');await page.mouse.move(cx+120,cy,steps=5);await page.mouse.up(button='right');assert await page.evaluate(f'{R}.view.yaw')!=yaw
   zoom=await page.evaluate(f'{R}.view.zoom');await page.mouse.wheel(0,-400);await page.wait_for_timeout(100);assert await page.evaluate(f'{R}.view.zoom')>zoom;report['orbitZoom']=True
   # Saved data restores the same island state.
   data=await page.evaluate(f'{H}.controller.getData()');await page.evaluate(f'd=>{H}.controller.setData(d)',data);again=await page.evaluate(f'{H}.controller.getData()')
   same=lambda a,b:a['species']==b['species'] and a['traits']==b['traits'] and abs(a['x']-b['x'])+abs(a['z']-b['z'])<1.5
   assert len(again['animals'])==len(data['animals']) and all(same(a,b) for a,b in zip(again['animals'],data['animals'])) and again['flowers']==data['flowers'],(data['animals'],again['animals']);report['roundTrip']=True
   for w,h,name in [(390,844,'phone'),(844,390,'landscape')]:await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(700);await page.screenshot(path=str(OUT/f'{name}.png'))
   await page.goto(base+'/collection.html#crawl');await page.wait_for_function('document.querySelector("#stage").dataset.instrument==="crawl"');report['switchCleanup']=True
   await page.add_init_script("const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){return /webgl/.test(kind)?null:get.call(this,kind,...args)};")
   await page.set_viewport_size({'width':1280,'height':860});await page.goto(base+'/collection.html#grove');await page.reload();await page.wait_for_function(f'window.{R}&&window.{H}?.controller');assert not await page.evaluate(f'{R}.ready')
   box=await page.locator('canvas.instrument-canvas').bounding_box();await page.mouse.move(box['x']+box['width']*.5,box['y']+box['height']*.62);await page.mouse.down();await page.wait_for_function(f'{H}.audio.snapshot().rms>.0005');await page.mouse.up()
   await page.screenshot(path=str(OUT/'fallback.png'));report['playableWithoutWebGL']=True
   assert not errors,errors;report['passed']=True
  finally:report['errors']=errors;(OUT/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report));await context.close();await browser.close()
def main():
 server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT)));thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
 try:asyncio.run(asyncio.wait_for(run(f'http://127.0.0.1:{server.server_port}'),240))
 finally:server.shutdown();server.server_close();thread.join()
if __name__=='__main__':main()
