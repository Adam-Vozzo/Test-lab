import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {INSTRUMENTS} from '../instruments/catalog.js';
import {createInstrumentMenu,instrumentEntries,revealEntry} from '../instrument-menu.js';

test('both pickers follow the catalogue and preserve native shell and fragment links',()=>{
  const home=instrumentEntries(true),collection=instrumentEntries();
  assert.deepEqual(home.map(item=>item.id),INSTRUMENTS.map(item=>item.id));
  assert.deepEqual(collection.map(item=>item.name),INSTRUMENTS.map(item=>item.name));
  assert.equal(new Set(home.map(item=>item.prompt)).size,home.length);
  for(const [index,item] of INSTRUMENTS.entries()){
    assert.equal(home[index].href,item.href||`./collection.html#${item.id}`);
    assert.equal(collection[index].href,item.href||`#${item.id}`);
    assert.equal(home[index].prompt,collection[index].prompt);
    assert.notEqual(home[index].prompt,item.description);
    assert.ok(home[index].prompt.length<=34);
  }
});

test('each original has a distinct WebP crop and Rain shares the Roses crop',async()=>{
  const strip=await readFile(new URL('../instrument-menu.webp',import.meta.url));
  assert.equal(strip.toString('ascii',8,16),'WEBPVP8 ');
  const width=strip.readUInt16LE(26)&0x3fff,height=strip.readUInt16LE(28)&0x3fff;
  const entries=instrumentEntries();
  const tiles=entries.filter(item=>item.id!=='roses-rain').map(item=>item.tile).sort((a,b)=>a-b);
  assert.equal(entries.find(item=>item.id==='roses-rain').tile,entries.find(item=>item.id==='roses').tile);
  assert.equal(width,144);
  assert.equal(height,tiles.length*96);
  assert.deepEqual(tiles,tiles.map((_,i)=>i));
});

test('reveal only moves the picker scrollport, including after a smaller viewport settles',()=>{
  const list={scrollTop:12,getBoundingClientRect:()=>({top:61,bottom:321})};
  const row=top=>({getBoundingClientRect:()=>({top,bottom:top+54})});
  revealEntry(list,row(66));assert.equal(list.scrollTop,12);
  revealEntry(list,row(322));assert.equal(list.scrollTop,67);
  revealEntry(list,row(60.9));assert.equal(list.scrollTop,66);
  revealEntry(list,row(264),true);assert.equal(list.scrollTop,166);
});

test('late entries open in view, arrows wrap, and choosing the active item does not reload',t=>{
  const element=()=>({
    dataset:{},style:{},attrs:{},listeners:{},children:[],scrollTop:0,
    setAttribute(name,value){this.attrs[name]=value;},
    removeAttribute(name){delete this.attrs[name];},
    addEventListener(event,fn){this.listeners[event]=fn;},
    append(...children){this.children.push(...children);},
    replaceChildren(...children){this.children=children;},
    contains(child){return child===this||this.children.includes(child);},
    closest(){return this;},
    focus(options){assert.equal(options.preventScroll,true);document.activeElement=this;},
  });
  const previous={document:globalThis.document,window:globalThis.window};
  t.after(()=>{for(const [key,value] of Object.entries(previous))if(value===undefined)delete globalThis[key];else globalThis[key]=value;});
  globalThis.document={...element(),createElement:element};
  globalThis.window=element();
  const button=element(),list=element(),panel={...element(),hidden:true,querySelector:element,contains:node=>list.contains(node)};
  const menu=createInstrumentMenu({button,panel,list});
  list.getBoundingClientRect=()=>({top:20,bottom:320});
  list.children.forEach((link,i)=>link.getBoundingClientRect=()=>{
    const top=20+i*54-list.scrollTop;
    return {top,bottom:top+54};
  });
  const last=INSTRUMENTS.at(-1).id;
  menu.select(last);
  button.listeners.click();
  const selected=document.activeElement;
  assert.equal(selected.dataset.instrument,last);
  assert.equal(selected.attrs['aria-current'],'true');
  assert.ok(list.scrollTop>0);
  const press=key=>document.listeners.keydown({key,target:document.activeElement,preventDefault(){},stopImmediatePropagation(){}});
  press('ArrowDown');assert.equal(document.activeElement.dataset.instrument,'signal');
  press('ArrowUp');assert.equal(document.activeElement,selected);
  press('Home');assert.equal(document.activeElement,list.children[0]);
  press('End');assert.equal(document.activeElement,selected);
  let spaceBlocked=false;
  document.listeners.keydown({key:' ',target:selected,preventDefault(){spaceBlocked=true;},stopImmediatePropagation(){}});
  assert.ok(spaceBlocked);
  assert.equal(document.activeElement,selected);
  let prevented=0;
  const event={target:selected,preventDefault(){prevented++;}};
  list.listeners.click({...event,ctrlKey:true});
  assert.equal(prevented,0);assert.equal(panel.hidden,false);
  list.listeners.click(event);
  assert.equal(prevented,1);assert.equal(document.activeElement,button);
  button.listeners.click();
  document.listeners.focusin({target:selected});assert.equal(panel.hidden,false);
  document.listeners.focusin({target:element()});assert.equal(panel.hidden,true);
  button.listeners.click();press('Escape');
  assert.equal(panel.hidden,true);assert.equal(button.attrs['aria-expanded'],'false');
  assert.equal(document.activeElement,button);
});
