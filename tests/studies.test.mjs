import assert from 'node:assert/strict';
import test from 'node:test';
import {INSTRUMENTS} from '../instruments/catalog.js';
import {instrumentEntries} from '../instrument-menu.js';
import {studyLibrary} from '../instruments/studies/index.js';
import {layout} from '../instruments/studies/telemetry-mechanics.js';

test('each study has a separate route, a playable cue and its own atlas row',()=>{
  const {list,menu}=studyLibrary(INSTRUMENTS,instrumentEntries());
  const studies=list.filter(i=>i.study);
  assert.equal(studies.length,11);
  assert.equal(menu.length,INSTRUMENTS.length+studies.length);
  assert.equal(new Set(menu.map(i=>i.id)).size,menu.length);
  for(const [index,entry] of studies.entries()){
    const row=menu[index];
    assert.equal(row.preview,index);
    assert.equal(row.tiles,studies.length);
    assert.equal(row.id,entry.id);
    assert.equal(row.href,'#'+entry.id);
    assert.equal(row.prompt,entry.prompt);
    assert.ok(entry.guide&&entry.prompt);
    const original=INSTRUMENTS.find(i=>i.id===entry.id);
    assert.equal(list.find(i=>i.id==='original-'+entry.id)?.load,original.load);
    assert.notEqual(entry.load,original.load);
  }
  for(const id of ['roses','crawl']){
    assert.equal(list.find(i=>i.id===id).load,INSTRUMENTS.find(i=>i.id===id).load);
  }
  assert.equal(menu.find(i=>i.id==='signal').href,'./index.html');
  const compact=studyLibrary(INSTRUMENTS,instrumentEntries(),false);
  assert.deepEqual(compact.list,studies);
  assert.deepEqual(compact.menu,menu.slice(0,studies.length));
  assert.ok(!instrumentEntries().some(i=>i.study));
});

test('the complete Telemetry lamp bezel stays inside the scene in both orientations',()=>{
  for(const [w,h] of [[816,327],[375,748],[1252,720],[680,410],[1100,440]]){
    const {lamp:{x,y,a,b},tall,end}=layout(w,h);
    const rim=291/250;
    assert.ok(x-rim*a>0&&x+rim*a<w&&y-rim*b>0&&y+rim*b<h);
    if(!tall){assert.equal(a,b);assert.ok(x-rim*a>end);}
  }
});
