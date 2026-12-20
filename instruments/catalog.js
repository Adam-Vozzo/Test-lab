// trimDb matches each instrument's Play output to about -23 LUFS. The values
// come from tools/sound-census; re-measure after changing a voice or pattern.
export const INSTRUMENTS=[
  {id:'signal',name:'Signal',batch:0,description:'Filter galaxy · voice ring',colors:['#e83b77','#79d9ff'],href:'./index.html'},
  {id:'relay',trimDb:-1,name:'Relay / Resonator',description:'Plucked metal · modal resonance',colors:['#ff7249','#88b9c8'],load:()=>import('./relay.js')},
  {id:'cellular',trimDb:14,name:'Cellular / Automata',batch:1,description:'Contact assembly · cellular automaton',colors:['#85e4ee','#9d293c'],load:()=>import('./cellular.js')},
  {id:'census',trimDb:-4,name:'Cell Census',batch:1,description:'Scan routing · spectrum · EQ',colors:['#d8ff23','#ff568f'],load:()=>import('./census.js')},
  {id:'swarm',trimDb:13,name:'Machine / Swarm',batch:2,description:'Pitch lanes · gesture flow',colors:['#e6ce6a','#a29afa'],load:()=>import('./swarm.js')},
  {id:'graticule',trimDb:4,name:'Graticule / Lissajous',batch:2,description:'Sonar note map · oscillator phase',colors:['#f3a64c','#8eb9ff'],load:()=>import('./graticule.js')},
  {id:'waveform',trimDb:0,name:'Machine / Man',batch:2,description:'Touch transfer · sampled synthesis',colors:['#d96c64','#a2c0ae'],load:()=>import('./waveform.js')},
  {id:'geo',name:'GeoSynth',batch:3,description:'Note map · wavetable transfer',colors:['#f5cc37','#ed978e'],load:()=>import('./geo.js')},
  {id:'hand',trimDb:6,name:'Etching / Machine',batch:3,description:'Drafted ring · digital envelope',colors:['#dccbf0','#6982d7'],load:()=>import('./hand.js')},
  {id:'structure',trimDb:11,name:'Structural Score',batch:3,description:'Crossed synthesis lanes · strummed strings',colors:['#ae7cdd','#d6eab3'],load:()=>import('./structure.js')},
  {id:'granular',trimDb:0,name:'Past / Future',batch:3,description:'Buffer history · granular playback',colors:['#dfce57','#b4c6e3'],load:()=>import('./granular.js')},
  {id:'terrain',trimDb:-7,name:'Timbre Terrain',batch:4,description:'Preserved contour field · note map',colors:['#dfdf58','#c99870'],load:()=>import('./terrain.js')},
  {id:'phase-volume',trimDb:2,name:'Phase Volume',batch:4,description:'Delayed oscillator slices · point volume',colors:['#8eb9ff','#434b9c'],load:()=>import('./phase-volume.js')},
  {id:'milkdrop',trimDb:4,name:'MilkDrop',description:'Audio-reactive feedback · touch synthesis',colors:['#62efd9','#c180ff'],load:()=>import('./milkdrop.js')},
  {id:'receiver',trimDb:-1,name:'Receiver',description:'Signal tracking · detuned synthesis',colors:['#bccac8','#31444f'],load:()=>import('./receiver.js')},
  {id:'roses',name:'Roses',description:'ASCII petals · glass chimes',colors:['#e94c90','#a5c6a1'],load:()=>import('./roses.js')},
  {id:'rotor',trimDb:1,name:'Rotor',description:'Chromatic rotors · spectral synthesis',colors:['#ffb536','#ee4baa'],load:()=>import('./rotor.js')},
  {id:'vesicle',trimDb:6,name:'Vesicle',description:'Suspended creature · bubble resonance',colors:['#7ce8ef','#597bdd'],load:()=>import('./vesicle.js')},
  {id:'telemetry',trimDb:13,name:'Telemetry',description:'Pulse contacts · vector scope',colors:['#a9f7cd','#ffc978'],load:()=>import('./telemetry.js')},
  {id:'undercrypt',trimDb:10,name:'Undercrypt',description:'ASCII dungeon · encounter phrases',colors:['#edac67','#bdb1ff'],load:()=>import('./undercrypt.js')},
  {id:'crawl',trimDb:7,name:'Crawl',description:'Autonomous creatures · living circuitry',colors:['#d6ef62','#7273c8'],load:()=>import('./crawl.js')},
  {id:'grove',trimDb:5,name:'Grove',description:'Voxel island · wildlife ensemble',colors:['#7fb24a','#f2c45a'],load:()=>import('./grove.js')},
  {id:'roses-rain',name:'Roses / Rain',description:'Rainfall · glass petals',colors:['#fa318e','#73dcec'],load:()=>import('./roses-rain.js')},
];

// Old home-screen links select the replacement without importing its retired
// parameter schema or overwriting the user's archived Carrier session.
export const resolveInstrumentId=id=>id==='carrier'?'relay':id;
