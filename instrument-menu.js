import {INSTRUMENTS,resolveInstrumentId} from './instruments/catalog.js';

// Row in the bundled strip, independent of the catalogue's display order.
const gestures={
  signal:[0,'Play the beads around the ring'],
  relay:[1,'Pluck the metal reeds'],
  cellular:[2,'Paint a trail of red cells'],
  census:[3,'Draw a melody across the scans'],
  swarm:[4,'Sweep through the vortex'],
  graticule:[5,'Place stars in the radar sweep'],
  waveform:[6,'Draw a strand in the Emit field'],
  geo:[7,'Tap a tile and watch it travel'],
  hand:[8,'Trace the ring of beads'],
  structure:[9,'Strum across the strings'],
  granular:[10,'Drag through the grain cloud'],
  terrain:[11,'Play the coloured islands'],
  'phase-volume':[12,'Drag to bend the waveform'],
  milkdrop:[13,'Slide up to brighten the sound'],
  receiver:[14,'Drag a marker to tune in'],
  roses:[15,'Touch a petal to ring a chime'],
  rotor:[16,'Play the coloured sectors'],
  vesicle:[17,'Pop a floating bubble'],
  telemetry:[18,'Tap a beat on the paper trace'],
  undercrypt:[19,'Tap a path to a crystal'],
  crawl:[20,'Guide a creature to a dial'],
  grove:[21,'Drag the sun to dusk'],
  'roses-rain':[15,'Fill the flower with rain'],
};
// Editions can share a thumbnail without shifting the other atlas rows.
const tileCount=1+Math.max(...Object.values(gestures).map(([tile])=>tile));

export function instrumentEntries(signal=false){
  return INSTRUMENTS.map(({id,name,href,colors})=>{
    const [tile,prompt]=gestures[id]??[null,'Explore the instrument'];
    return {id,name,colors,tile,prompt,href:href||`${signal?'./collection.html':''}#${id}`};
  });
}

function artwork(item){
  const crop=document.createElement('i');
  crop.className=item.id==='roses-rain'?'swatch rain':'swatch';
  crop.setAttribute('aria-hidden','true');
  crop.style.backgroundColor=item.colors[0];
  if(item.study){
    crop.className='swatch';
    crop.style.backgroundImage='url("./instrument-studies.webp")';
    crop.style.backgroundSize=`100% ${item.tiles*100}%`;
    crop.style.backgroundPositionY=`${100*item.preview/(item.tiles-1)}%`;
  }else if(item.tile!==null){
    crop.style.backgroundImage='url("./instrument-menu.webp")';
    crop.style.backgroundSize=`100% ${tileCount*100}%`;
    crop.style.backgroundPositionY=`${100*item.tile/(tileCount-1)}%`;
  }
  return crop;
}

// Signal's portrait page can also scroll. Move only the list, never the page.
export function revealEntry(list,entry,center=false){
  const box=list.getBoundingClientRect(),row=entry.getBoundingClientRect();
  if(center)list.scrollTop+=(row.top+row.bottom-box.top-box.bottom)/2;
  else if(row.top<box.top)list.scrollTop+=Math.floor(row.top-box.top);
  else if(row.bottom>box.bottom)list.scrollTop+=Math.ceil(row.bottom-box.bottom);
}

export function createInstrumentMenu({button,panel,list,signal=false,beforeOpen,entries}){
  const items=entries||instrumentEntries(signal);
  const links=items.map((item,index)=>{
    const link=document.createElement('a'),text=document.createElement('span');
    link.className=signal?'im-entry':'collection-entry';
    link.dataset.instrument=item.id;
    link.href=item.href;
    const name=document.createElement('b'),cue=document.createElement('small'),number=document.createElement('em');
    name.textContent=item.name;
    cue.textContent=item.prompt;
    number.textContent=String(index+1).padStart(2,'0');
    number.setAttribute('aria-hidden','true');
    text.append(name,cue);
    link.append(artwork(item),text,number);
    return link;
  });
  if(entries){
    panel.querySelector('.im-studies')?.remove();
    panel.querySelector('.im-heading span').textContent='Instrument studies';
    const divider=document.createElement('div');
    divider.className='im-section';
    divider.textContent='Original collection';
    const split=items.findIndex(item=>!item.study);
    if(split<0)list.replaceChildren(...links);
    else list.replaceChildren(...links.slice(0,split),divider,...links.slice(split));
  }else list.replaceChildren(...links);
  button.setAttribute('aria-haspopup','dialog');
  let current=null;
  function select(id){
    current=links.find(link=>link.dataset.instrument===id);
    for(const link of links){
      if(signal&&link!==current)link.removeAttribute('aria-current');
      else link.setAttribute('aria-current',link===current?(signal?'page':'true'):'false');
    }
    const item=items.find(item=>item.id===id);
    if(item){
      button.setAttribute('aria-description',`${item.name}. ${item.prompt}.`);
      button.title=`Choose instrument · ${item.name}`;
    }else{
      button.removeAttribute('aria-description');
      button.title='Choose instrument';
    }
    return item;
  }
  function close(focus=false){
    if(panel.hidden)return;
    panel.hidden=true;
    button.setAttribute('aria-expanded','false');
    if(focus)button.focus({preventScroll:true});
  }
  function focusRow(link,center=false){
    link.focus({preventScroll:true});
    revealEntry(list,link,center);
  }
  button.addEventListener('click',()=>{
    if(!panel.hidden)return close(true);
    beforeOpen?.();
    panel.hidden=false;
    button.setAttribute('aria-expanded','true');
    focusRow(current||links[0],true);
  });
  panel.querySelector('.im-close').addEventListener('click',()=>close(true));
  list.addEventListener('click',event=>{
    const link=event.target.closest('a');
    if(!link||event.defaultPrevented||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    // Re-selecting the current instrument should keep a performance running.
    if(link===current)event.preventDefault();
    close(true);
  });
  document.addEventListener('pointerdown',event=>{
    if(!panel.contains(event.target)&&!button.contains(event.target))close();
  },{capture:true});
  document.addEventListener('focusin',event=>{
    if(!panel.hidden&&!panel.contains(event.target)&&!button.contains(event.target))close();
  });
  document.addEventListener('keydown',event=>{
    if(panel.hidden)return;
    if(event.key==='Escape'){
      event.preventDefault();
      event.stopImmediatePropagation();
      close(true);
      return;
    }
    if(!panel.contains(event.target)||event.altKey||event.metaKey||event.ctrlKey)return;
    if(event.key===' '&&list.contains(event.target)){
      // Keep the current row in view. Enter follows its native link.
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const i=links.indexOf(document.activeElement);
    const next=event.key==='Home'?0:event.key==='End'?links.length-1:
      event.key==='ArrowUp'?(i<=0?links.length-1:i-1):(i+1)%links.length;
    focusRow(links[next]);
  },{capture:true});
  // Viewport fitting can finish several frames after the resize event.
  const keepFocusVisible=()=>{
    if(!panel.hidden&&list.contains(document.activeElement))revealEntry(list,document.activeElement);
  };
  if(typeof ResizeObserver==='function')new ResizeObserver(keepFocusVisible).observe(list);
  else window.addEventListener('resize',keepFocusVisible);
  return {select,close};
}

// A plain link uses the collection's existing last-instrument route, including
// its legacy alias handling. Keep the small footer free for performance controls.
function installReturnLink(button,panel){
  const recent=document.createElement('a'),label=document.createElement('span');
  recent.className='im-return';
  recent.href='./collection.html';
  const compact=matchMedia('(max-width: 640px)');
  function position(){
    if(compact.matches)panel.querySelector('.im-close').before(recent);
    else button.before(recent);
  }
  function refresh(){
    let id;
    try{id=resolveInstrumentId(localStorage.getItem('duo.collection.current'));}catch{}
    const item=instrumentEntries().find(item=>item.id===id&&id!=='signal');
    recent.hidden=!item;
    if(!item)return;
    label.textContent=`Return to ${item.name}`;
    recent.title=label.textContent;
    recent.setAttribute('aria-label',label.textContent);
    recent.replaceChildren(artwork(item),label);
  }
  position();
  refresh();
  compact.addEventListener('change',position);
  window.addEventListener('pageshow',refresh);
  window.addEventListener('storage',event=>{if(!event.key||event.key==='duo.collection.current')refresh();});
}

const footer=globalThis.document?.querySelector('#instrument .footer-tools');
if(footer){
  const button=document.createElement('button');
  button.id='collection-toggle';
  button.className='footer-tool';
  button.type='button';
  button.setAttribute('aria-label','Choose instrument');
  button.setAttribute('aria-expanded','false');
  button.setAttribute('aria-controls','instrument-menu');
  button.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3h5v5H3zM12 3h5v5h-5zM3 12h5v5H3zM12 12h5v5h-5z"/></svg>';
  footer.prepend(button);
  const panel=document.createElement('section');
  panel.id='instrument-menu';
  panel.className='collection-menu';
  panel.hidden=true;
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-label','Instrument collection');
  panel.innerHTML='<div class="im-heading"><span>Instruments</span><button class="im-close" aria-label="Close instrument collection">×</button></div><div class="im-list"></div>';
  document.body.append(panel);
  const menu=createInstrumentMenu({button,panel,list:panel.querySelector('.im-list'),signal:true});
  menu.select('signal');
  installReturnLink(button,panel);
}
