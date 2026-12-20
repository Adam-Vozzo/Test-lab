/* Only DUO's explicit static shell is cached. Account and authentication routes
   are deliberately outside this worker's fetch handling. */
const CACHE_PREFIX = 'duo-ember-shell-';
const CACHE_NAME = `${CACHE_PREFIX}20261220-collection-v47`;
const BASE = new URL('./', self.location.href);
const ASSETS = [
  'index.html', 'style.css', 'app.js', 'audio.js', 'ring.js',
  'appearance.js', 'appearance.css', 'shell.css', 'floating-panels.js', 'touch-controls.js', 'tempo-control.js', 'visual-config.js', 'pwa.js', 'signal-field.js', 'galaxy.js', 'galaxy.css',
  'manifest.webmanifest', 'vendor/Tone.js', 'vendor/three.module.min.js',
  'collection.html', 'collection.css', 'collection.js', 'collection-audio.js',
  'instrument-layout.js', 'range-scrub.js', 'viewport-fit.js', 'render-performance.js', 'scene-postprocess.js', 'wavetable.js',
  'instrument-menu.js', 'instrument-menu.css', 'instrument-menu.webp', 'instruments/catalog.js', 'instruments/kit.js', 'instruments/appearance-migration.js',
  'instruments/relay.js', 'instruments/relay-renderer.js', 'relay-voice.js', 'instruments/cellular.js', 'instruments/census.js',
  'instruments/swarm.js', 'instruments/swarm-pcb.js', 'instruments/graticule.js', 'instruments/graticule-console.js', 'instruments/waveform.js',
  'instruments/geo.js', 'instruments/hand.js', 'instruments/structure.js', 'instruments/granular.js',
  'instruments/blob-volume.js', 'vendor/three-marching-cubes.js', 'instruments/terrain.js', 'instruments/terrain-route.js', 'instruments/phase-volume.js', 'instruments/phase-crystal.js',
  'instruments/milkdrop.js', 'instruments/milkdrop-renderer.js',
  'instruments/receiver.js', 'instruments/receiver-renderer.js', 'receiver-voice.js',
  'instruments/telemetry.js', 'instruments/undercrypt.js', 'instruments/rotor.js', 'instruments/vesicle.js', 'instruments/vesicle-renderer.js', 'instruments/vesicle-scenery.js', 'instruments/vesicle-world.js',
  'instruments/roses-overgrowth.js', 'instruments/roses-garden.js', 'instruments/roses-ascii.js', 'instruments/roses.js', 'instruments/roses-renderer.js', 'instruments/roses-geometry.js', 'roses-voice.js',
  'instruments/crawl.js', 'instruments/crawl-world.js', 'instruments/crawl-renderer.js', 'instruments/crawl-habitat.js', 'instruments/crawl-audio.js',
  'instruments/grove.js', 'instruments/grove-world.js', 'instruments/grove-renderer.js',
  'instruments/roses-rain.js',
  'instruments/studies/cellular-optics.js', 'instruments/studies/cellular.js', 'instruments/studies/granular-fold.js',
  'instruments/studies/granular-voice.js', 'instruments/studies/granular.js', 'instruments/studies/grove-valley.js',
  'instruments/studies/grove-wildlife.js', 'instruments/studies/grove.js', 'instruments/studies/index.js',
  'instruments/studies/phase-volume-glass.js', 'instruments/studies/phase-volume.js', 'instruments/studies/receiver-dial.js',
  'instruments/studies/receiver-field.js', 'instruments/studies/receiver.js', 'instruments/studies/relay-foundry.js',
  'instruments/studies/relay-steel.js', 'instruments/studies/relay.js', 'instruments/studies/roses-rain-print.js',
  'instruments/studies/roses-rain.js', 'instruments/studies/swarm-flight.js', 'instruments/studies/swarm-machine.js',
  'instruments/studies/swarm.js', 'instruments/studies/telemetry-chart.js', 'instruments/studies/telemetry-mechanics.js',
  'instruments/studies/telemetry.js', 'instruments/studies/undercrypt-cut.js', 'instruments/studies/undercrypt.js',
  'instruments/studies/vesicle.js', 'art-direction/vesicle-study/head.js', 'art-direction/vesicle-study/animal.js',
  'art-direction/vesicle-study/shell.js', 'art-direction/vesicle-study/caustic.js', 'art-direction/vesicle-study/medusa.js',
  'art-direction/vesicle-study/ocean.js', 'art-direction/vesicle-study/study.js', 'instrument-studies.webp',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'
].map(path => new URL(path, BASE).href);
const ASSET_SET = new Set(ASSETS);
const INDEX = new URL('index.html', BASE).href;
const COLLECTION = new URL('collection.html', BASE).href;

const validShellResponse = (response, expectedURL) => response && response.ok &&
  response.type !== 'opaque' && !response.redirected &&
  (!response.url || new URL(response.url).pathname === new URL(expectedURL).pathname);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Bound simultaneous downloads and store each response as it arrives, rather
    // than retaining every renderer/audio asset in memory during installation.
    let next=0;
    const results=await Promise.allSettled(Array.from({length:4},async()=>{
      while(next<ASSETS.length){
        const url=ASSETS[next++],response=await fetch(url,{cache:'reload',credentials:'same-origin'});
        if(!validShellResponse(response,url))throw new Error('Instrument shell unavailable');
        await cache.put(url,response);
      }
    }));
    if(results.some(result=>result.status==='rejected')){
      await caches.delete(CACHE_NAME);
      throw new Error('Instrument shell unavailable');
    }
    // Updates wait for an explicit message from an idle instrument.
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'ACTIVATE_IDLE_UPDATE') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // This opt-in changes the client-side catalogue only. Share the same shell.
  if (request.mode === 'navigate' && url.pathname === new URL(COLLECTION).pathname &&
      url.search === '?studies=1') url.search = '';
  if (url.origin !== BASE.origin || url.search) return;
  // Navigation Request URLs can retain the client-side instrument fragment.
  // It selects app state, not a different cached document or static asset.
  url.hash = '';
  const isInstrumentNavigation = request.mode === 'navigate' &&
    (url.pathname === BASE.pathname || url.href === INDEX || url.href === COLLECTION);

  if (isInstrumentNavigation) {
    event.respondWith((async () => {
      try {
        // Do not replace the offline shell with a sign-in or other redirect.
        return await fetch(request);
      } catch (error) {
        const cached = await caches.match(url.href === COLLECTION ? COLLECTION : INDEX, {cacheName: CACHE_NAME});
        if (cached) return cached;
        throw error;
      }
    })());
    return;
  }

  if (!ASSET_SET.has(url.href)) return;
  event.respondWith((async () => {
    const cached = await caches.match(url.href, {cacheName: CACHE_NAME});
    if (cached) return cached;
    return fetch(request);
  })());
});
