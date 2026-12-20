// Headless Chrome, no server. Intercept only our own local files.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {studyLibrary} from '../instruments/studies/index.js';
import {INSTRUMENTS} from '../instruments/catalog.js';
import {instrumentEntries} from '../instrument-menu.js';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
const dir='qa/studies/integration';
fs.mkdirSync(dir,{recursive:true});
const ids=studyLibrary(INSTRUMENTS,instrumentEntries()).list.filter(e=>e.study).map(e=>e.id);
const scenes=process.env.SCENES?.split(',')||ids;
const errors=[], checks=[];
try {
  const p=await browser.newPage({viewport:{width:1152,height:720},serviceWorkers:'block',hasTouch:true});
  p.setDefaultTimeout(6000);
  p.on('pageerror',e=>errors.push(e.stack));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))});
  await p.route('**/*',route=>{
    const url=new URL(route.request().url());
    if (url.protocol==='file:') return route.continue();
    if (url.origin!=='https://duo.test')return route.abort();
    const file=path.resolve('.'+url.pathname);
    return file.startsWith(process.cwd()+path.sep)&&fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404});
  });
  await p.addInitScript(()=>{
    const orig=AudioNode.prototype.connect;
    window.peak=0;
    AudioNode.prototype.connect=function(dest,...args){
      const result=orig.call(this,dest,...args);
      if(dest===this.context.destination){
        const probe=this.context.createAnalyser();
        probe.fftSize=4096;
        const buf=new Float32Array(probe.fftSize);
        orig.call(this,probe);
        setInterval(()=>{
          probe.getFloatTimeDomainData(buf);
          let max=0;
          for(const v of buf)max=Math.max(max,Math.abs(v));
          window.peak=Math.max(window.peak,max);
        },35);
      }
      return result;
    };
  });
  const start=process.env.BUNDLE?pathToFileURL(path.resolve(process.env.BUNDLE)).href:'https://duo.test/collection.html?studies=1';
  const waitScene=id=>p.waitForFunction(id=>document.querySelector('#stage')?.dataset.instrument===id&&!document.querySelector('#play').disabled,id);
  if(!process.env.BUNDLE&&scenes[0]==='cellular'){
    await p.goto('https://duo.test/collection.html#roses');
    await waitScene('roses');
    await p.locator('#collection-toggle').click();
    await p.locator('.im-studies').click();
  }else await p.goto(start+'#'+scenes[0]);
  await waitScene(scenes[0]);
  for(const id of scenes){
    if(id!==scenes[0]){
      await p.locator('#collection-toggle').click();
      await p.locator('#collection-list a[data-instrument="'+id+'"]').click();await waitScene(id);
    }
    await p.waitForTimeout(130);
    await p.evaluate(()=>window.peak=0);
    await p.locator('#play').click();
    await p.waitForTimeout(1050);
    const metrics=await p.evaluate(()=>({name:document.title,peak:+window.peak.toFixed(4),edition:document.getElementById('stage').dataset.edition,canvas:document.querySelectorAll('#stage canvas').length}));
    await p.screenshot({path:dir+'/'+id+'.jpg',type:'jpeg',quality:91});
    await p.locator('#play').click();
    for(const kind of ['sound','appearance']){
      await p.locator('#'+kind+'-toggle').click();
      const selector=kind==='sound'?'#sound-popover':'#appearance';
      await p.locator(selector).waitFor({state:'visible'});
      if(kind==='sound')await p.locator('.study-guide summary').click();
      metrics[kind]=await p.locator(selector+' [data-key]').count();
      await p.keyboard.press('Escape');
    }
    checks.push({id,...metrics});
    console.log(id,JSON.stringify(metrics));
    if (id==='vesicle'){
      const point=await p.locator('.v-study .note').first().boundingBox();
      const x=point.x+point.width/2,y=point.y+point.height/2;
      await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y-65,{steps:4});await p.mouse.up();
      await p.waitForTimeout(270);
      const tune=await p.locator('.v-study .note').first().textContent();
      assert.notEqual(tune,'D3');
      await p.locator('#sound-toggle').click();
      const input=p.locator('[data-key=degree0]').first();
      assert.ok(await input.evaluate(el=>+el.value>0));
      await p.keyboard.press('Escape');
      await p.reload();await waitScene(id);
      assert.equal(await p.locator('.v-study .note').first().textContent(),tune);
      const stage=await p.locator('#stage').boundingBox();
      const drag=async(x,y,dx,dy)=>{
        await p.mouse.move(stage.x+stage.width*x,stage.y+stage.height*y);
        await p.mouse.down();await p.mouse.move(stage.x+stage.width*x+dx,stage.y+stage.height*y+dy,{steps:5});await p.mouse.up();
      };
      await drag(.628,.221,90,-60);
      await drag(.854,.58,0,-80);
      await p.waitForTimeout(300);
      const sound=await p.evaluate(()=>JSON.parse(localStorage['duo.instrument.study-vesicle.v1']).sound);
      assert.ok(sound.bloom>.4&&sound.current>.57&&sound.echo>.22,JSON.stringify(sound));
      const first=await p.locator('.v-study .note').first().boundingBox();
      await p.mouse.move(first.x+first.width/2,first.y+first.height/2);
      await p.mouse.down();
      await p.mouse.move(first.x+first.width/2,first.y-32,{steps:4});
      await p.keyboard.press('Escape');await p.mouse.up();
      assert.equal(await p.locator('.v-study .note').first().textContent(),tune);
    }
    if(id==='grove'){
      const s=await p.locator('#stage').boundingBox();
      await p.mouse.move(s.x+.295*s.width,s.y+.292*s.height);await p.mouse.down();
      await p.mouse.move(s.x+.56*s.width,s.y+.34*s.height,{steps:4});await p.mouse.up();
      await p.waitForTimeout(350);
      const sound=await p.evaluate(()=>JSON.parse(localStorage['duo.instrument.study-grove.v1']).sound);
      assert.ok(sound.FinchX>.5);
      await p.screenshot({path:dir+'/perch.jpg'});
    }
    if (process.env.QUICK)continue;
    for(const [w,h] of [[390,844],[844,390],[1152,720]]){
      await p.setViewportSize({width:w,height:h});await p.waitForTimeout(160);
      if(w!==1152)await p.screenshot({path:dir+'/'+id+'-'+w+'.jpg',type:'jpeg',quality:85});
    }
  }
  if(scenes.length===ids.length){
    for (const id of ['original-cellular','roses','original-roses-rain','original-swarm','crawl','cellular']) {
      await p.locator('#collection-toggle').click();
      await p.locator('#collection-list a[data-instrument="'+id+'"]').click();
      await waitScene(id);
      assert.equal(await p.locator('#stage').getAttribute('data-edition'),id==='cellular'?'study':'original');
    }
  }
  const atlas=async(w,h,cols,suffix,filename,format,trim)=>{
    const images=scenes.map(id=>'data:image/jpeg;base64,'+fs.readFileSync(dir+'/'+id+suffix+'.jpg').toString('base64'));
    const buffer=await p.evaluate(async({w,h,cols,images,format,trim})=>{
      const c=document.createElement('canvas');c.width=w*cols;c.height=h*Math.ceil(images.length/cols);
      const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';
      for(let i=0;i<images.length;i++){
        const img=new Image();img.src=images[i];await img.decode();
        const x=w*(i%cols), y=h*Math.floor(i/cols);
        const sw=img.width,sh=img.height*(trim?.89:1),scale=trim?Math.max(w/sw,h/sh):Math.min(w/sw,h/sh);
        ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.drawImage(img,x+(w-sw*scale)/2,y+(h-sh*scale)/2,sw*scale,img.height*scale);ctx.restore();
      }
      return c.toDataURL('image/'+format,.9).split(',')[1];
    },{w,h,cols,images,format,trim});
    fs.writeFileSync(filename,Buffer.from(buffer,'base64'));
  };
  if(scenes.length===ids.length){
    if(process.env.WRITE_ATLAS)await atlas(144,96,1,'','instrument-studies.webp','webp',true);
    await atlas(416,262,3,'',dir+'/sheet.jpg','jpeg',false);
    if(!process.env.QUICK){
      await atlas(204,446,6,'-390',dir+'/portrait.jpg','jpeg',false);
      await atlas(416,196,3,'-844',dir+'/landscape.jpg','jpeg',false);
    }
    await p.locator('#collection-toggle').click();
    await p.screenshot({path:dir+'/picker.jpg'});
  }
  fs.writeFileSync(dir+'/check.json',JSON.stringify({checks,errors},null,2));
  assert.ok(checks.every(m=>m.peak>.0001&&m.peak<=1&&m.sound&&m.appearance&&m.edition==='study'));
  assert.deepEqual(errors,[]);
}finally{
  if(errors.length)console.error(errors.slice(0,5));await browser.close();
}
