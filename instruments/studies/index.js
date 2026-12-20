// Opt-in instruments. Source routes retain the collection's existing modules,
// sessions and preset names. Each study has its own score and export identity.
const studies = [
  {id:'cellular',prompt:'Paint red · lift a blue cell to tune',
    guide:'Drag the hub to move the lens, or pull its rim to resize it. Draw on the red field and press Play to hear new cells. Use two fingers on the field to travel.',
    load:()=>import('./cellular.js')},
  {id:'vesicle',prompt:'Sweep the bubbles · drag up to tune',
    guide:'Sweep all three in any order to teach the animal a phrase. Tap the shell to hear it again. Pull the window sideways for current or up for bloom. Lift the jellyfish for echo.',
    load:()=>import('./vesicle.js')},
  {id:'undercrypt',prompt:'Lift a rune · paint the stones below',
    guide:'Play the four gold seals and pull one up to tune it. Brush across the score to stamp that seal. Start on a matching stone to cut rests. The ghost answers four beats later.',
    load:()=>import('./undercrypt.js')},
  {id:'telemetry',prompt:'Pull the pens apart to delay the echo',
    guide:'Tap the paper to hear both pens. Lift the rust pen for pressure, the paper for ink and the filament for pitch. Tap the keys to change the beat.',
    load:()=>import('./telemetry.js')},
  {id:'receiver',prompt:'Tune the red light · pull the stops',
    guide:'Slide the red light to a station. Pull the ivory stops apart to mix stations. Lift the top, middle or bottom of the lit line to tune one note of its call.',
    load:()=>import('./receiver.js')},
  {id:'phase-volume',prompt:'Bend the pearl · pull the diamond',
    guide:'Drag the white pearl to change the voice. Pull the amber diamond away to separate the glass plates and delay the answering octave.',
    load:()=>import('./phase-volume.js')},
  {id:'granular',prompt:'Pin a window · pull it into the fold',
    guide:'Tap a window to pin it. Slide it across the recording or pull it into the fold. Move the knot to tune it. Spread two fingers to open the choir and paint beats on the three rows.',
    load:()=>import('./granular.js')},
  {id:'swarm',prompt:'Slide the ivory contacts to set pitch',
    guide:'Slide a contact along its wire to write a note. Tap a coil for a rest. Switch banks for the other eight steps. Play the flock with another finger. Gust changes only the motion.',
    load:()=>import('./swarm.js')},
  {id:'grove',prompt:'Move animals to tune and shift phrases',
    guide:'Carry an animal up for pitch or sideways for timing. Sweep the river for glass tones. Drag the sun to change the arrangement. Tap a silhouette below to mute its part.',
    load:()=>import('./grove.js')},
  {id:'roses-rain',prompt:'Play the petals · raise a bud to tune',
    guide:'Lift the water level for more rain. Pull a petal up for pitch and sideways for glass tone. Drag a leaf to change its sway. Tap the score to make a rest.',
    load:()=>import('./roses-rain.js')},
  {id:'relay',prompt:'Pull a reed tip to tune · tap a rim switch',
    guide:'Sweep the eight reeds. Pull a tip inward or outward to tune it, or all the way to the hub to damp it. Move the hub for damping. Tap the small rim switches to edit the score.',
    load:()=>import('./relay.js')},
];

export function studyLibrary(instruments, entries, includeOriginals=true) {
  const byId=new Map(instruments.map(entry=>[entry.id,entry]));
  const choices=new Map(entries.map(entry=>[entry.id,entry]));
  const list=studies.map(study=>({...byId.get(study.id),...study,study:true}));
  const menu=studies.map(({id,prompt},index)=>({
    ...choices.get(id),prompt,study:true,preview:index,tiles:studies.length,href:'#'+id
  }));
  if(!includeOriginals)return {list,menu};
  for(const original of instruments){
    const item=choices.get(original.id);
    if(!original.load){menu.push(item);continue;}
    const id=studies.some(s=>s.id===original.id)?'original-'+original.id:original.id;
    list.push({...original,id});
    menu.push({...item,id,href:'#'+id});
  }
  return {list,menu};
}
