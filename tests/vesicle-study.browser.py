#!/usr/bin/env python3
"""Run python tests/vesicle-study.browser.py with Playwright and local Chrome.

CHROMIUM_PATH optionally selects a browser. No server, screenshots or audio
files are needed. The meter measures the browser's output before the speakers.
"""
import os
from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright


STUDY = (Path(__file__).resolve().parents[1] / 'art-direction/vesicle-study/index.html').as_uri()
CHROME = (os.getenv('CHROMIUM_PATH') or os.getenv('CHROME_PATH') or
          shutil.which('chromium') or shutil.which('google-chrome') or
          next((str(p) for root in ('ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA')
                if (p := Path(os.getenv(root, '')) / 'Google/Chrome/Application/chrome.exe').is_file()), None))

PROBES = """() => {
  const check = window.studyCheck = {starts: [], types: {}};
  addEventListener('pointerdown', e => check.pointer = e.pointerId, true);
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(dest, ...args) {
    if (dest === this.context.destination) {
      check.meter = this.context.createAnalyser();
      connect.call(this, check.meter);
    }
    return connect.call(this, dest, ...args);
  };
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function(when) {
    check.starts.push(when);
    return start.call(this, when);
  };
  const samples = new Float32Array(2048);
  check.peak = () => {
    check.meter.getFloatTimeDomainData(samples);
    return Math.max(...samples.map(Math.abs));
  };

  // Keep the last GL draw available between frames, even when reduced motion
  // puts the renderer to sleep. Compare each layer independently of the UI.
  const context = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(type, options) {
    if (type.includes('webgl')) options = {...options, preserveDrawingBuffer:true};
    const ctx = context.call(this, type, options);
    if (ctx && this.id) check.types[this.id] = type;
    return ctx;
  };
  const tile = document.createElement('canvas');
  tile.width = tile.height = 96;
  const pen = tile.getContext('2d', {willReadFrequently:true});
  check.frame = id => {
    pen.fillStyle = '#071923';
    pen.fillRect(0,0,96,96);
    pen.drawImage(document.getElementById(id),0,0,96,96);
    return pen.getImageData(0,0,96,96).data;
  };
  check.layers = ['shell', 'animal', 'water'];
  check.snapshot = () => {
    check.before = Object.fromEntries(check.layers.map(id => [id, check.frame(id)]));
  };
  check.waterReady = () => {
    const w = document.getElementById('water');
    // The first paint and a rotation both reset the bitmap. A blank canvas
    // becoming nonempty must not be mistaken for motion in the water.
    return w.width*w.height > 0 && (w.width > w.height) === (innerWidth > innerHeight) &&
        check.frame('water').some((v,i) => i%4 !== 3 && v > 40);
  };
  check.changed = id => {
    const old = check.before[id], next = check.frame(id);
    let count = 0;
    for (let i=0; i<next.length; i+=4) {
      const diff = Math.abs(next[i]-old[i]) + Math.abs(next[i+1]-old[i+1]) + Math.abs(next[i+2]-old[i+2]);
      if (diff > 6) count++;
    }
    return count >= 8;
  };
}"""


def quiet(page):
    page.wait_for_function("""() => studyCheck.peak() < .0001 &&
        document.querySelector('#play').getAttribute('aria-pressed') === 'false'""", polling=40)


def touch_checks(page):
    cdp = page.context.new_cdp_session(page)

    def touch(event, point=None):
        cdp.send('Input.dispatchTouchEvent', {'type': 'touch' + event, 'touchPoints': [point] if point else []})

    points = page.locator('.note').evaluate_all("""buttons => buttons.map(button => {
        const r = button.getBoundingClientRect();
        return {x:r.left+r.width/2, y:r.top+r.height/2};
    })""")
    assert len(points) == 3
    page.evaluate('studyCheck.snapshot()')
    touch('Start', points[0])
    page.wait_for_function("""() => studyCheck.meter && studyCheck.peak() > .001 &&
        studyCheck.changed('animal') && studyCheck.changed('shell')""", polling=50)
    touch('Cancel')
    # A queued move with a cancelled ID must not complete the sweep.
    assert page.evaluate("""point => {
        const n = studyCheck.starts.length;
        document.querySelector('main').dispatchEvent(new PointerEvent('pointermove', {
            pointerId:studyCheck.pointer, pointerType:'touch', clientX:point.x, clientY:point.y, bubbles:true
        }));
        return studyCheck.starts.length === n;
    }""", points[-1])
    page.keyboard.press('Escape')
    quiet(page)

    # A drag through the glass excites the shell on contact. A cancelled
    # drag must never sing the stored phrase, even after the release delay.
    egg = page.locator('#egg').bounding_box()
    before = page.evaluate('studyCheck.starts.length')
    touch('Start', {'x': egg['x'] + egg['width']*.28, 'y': egg['y'] + egg['height']*.42})
    page.evaluate('studyCheck.snapshot()')
    touch('Move', {'x': egg['x'] + egg['width']*.72, 'y': egg['y'] + egg['height']*.65})
    page.wait_for_function("() => studyCheck.changed('animal') && studyCheck.changed('shell')")
    touch('Cancel')
    assert page.evaluate('studyCheck.starts.length') == before

    # A single movement skips over the middle bubble. All three attacks and
    # the delayed answer must still be scheduled and produce audible output.
    page.evaluate('studyCheck.starts.length = 0')
    touch('Start', points[0])
    touch('Move', points[-1])
    touch('End')
    starts = page.evaluate('Array.from(new Set(studyCheck.starts))')
    assert len(starts) >= 4, starts
    page.wait_for_function("""last => studyCheck.meter.context.currentTime > last + .09 &&
        document.querySelector('#cue').textContent.includes('answers') && studyCheck.peak() > .001""",
                           arg=max(starts))
    page.keyboard.press('Escape')
    quiet(page)


def run(browser, webgl):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=3,
                            is_mobile=True, has_touch=True)
    page.set_default_timeout(5000)
    failures = []
    page.on('pageerror', lambda error: failures.append(str(error)))
    page.on('requestfailed', lambda request: failures.append(request.url))
    page.add_init_script(f'({PROBES})()')
    page.goto(STUDY)
    assert not failures, failures
    for layer in ('#shell', '#animal', 'canvas#water'):
        page.locator(layer).wait_for(state='visible')
    page.wait_for_function('studyCheck.waterReady')
    assert page.evaluate("""() => ['animal','shell','field','water'].every((id,i) => {
        const c = document.getElementById(id);
        return c.width*c.height <= [640*640,512*512,550000,1000000][i];
    })""")
    types = page.evaluate('studyCheck.types')
    assert types['shell'] in (('webgl', 'webgl2', 'experimental-webgl') if webgl else ('2d',)), types
    assert types['water'] == '2d', types
    page.evaluate('studyCheck.snapshot()')
    page.wait_for_function("() => studyCheck.layers.every(studyCheck.changed)", polling=100)
    touch_checks(page)

    page.emulate_media(reduced_motion='reduce')
    page.set_viewport_size({'width': 844, 'height': 390})
    page.wait_for_function("""() => matchMedia('(prefers-reduced-motion: reduce)').matches &&
        document.querySelector('#egg').getBoundingClientRect().right < innerWidth*.6""")
    # With idle motion suppressed, changes must come from the performance.
    # Wait for the rotated backing stores to receive a frame. ResizeObserver
    # may clear them after the first animation callback on the new viewport.
    page.wait_for_function("""() => studyCheck.waterReady() && ['shell','animal'].every(id =>
        studyCheck.frame(id).some((v,i) => i%4===0 && v>160))""")
    assert page.evaluate("() => {const w = document.getElementById('water'); return w.width*w.height <= 1000000}")
    page.evaluate('studyCheck.snapshot()')
    page.wait_for_timeout(220)
    assert not page.evaluate("studyCheck.layers.some(studyCheck.changed)")
    # A single bubble should still light the underwater scene even when
    # drift is disabled. Probe water independently of the glowing button.
    page.locator('.note').first.tap()
    page.wait_for_function("""() => studyCheck.peak() > .001 &&
        studyCheck.changed('water')""", polling=40)
    page.keyboard.press('Escape')
    quiet(page)
    page.wait_for_function("() => !studyCheck.changed('animal') && !studyCheck.changed('shell')")
    page.locator('#egg').click()
    page.wait_for_function("""() => studyCheck.peak() > .001 &&
        studyCheck.changed('animal') && studyCheck.changed('shell')""", polling=50)
    page.keyboard.press('Escape')
    quiet(page)
    play = page.locator('#play')
    play.tap()
    assert play.get_attribute('aria-pressed') == 'true'
    page.wait_for_function('() => studyCheck.peak() > .001')
    # Let the old contact expire while the rest of the phrase is still live.
    page.wait_for_function("() => document.querySelector('#cue').textContent.includes('answers')")
    page.wait_for_function("() => !document.querySelector('#cue').textContent.includes('answers')")
    play.tap()
    quiet(page)
    assert not page.evaluate("""performance.getEntriesByType('resource').some(r =>
        r.name.includes('specimen.webp') || r.name.includes('water.webp'))""")
    assert not failures, failures
    print('Vesicle passed', types)


if __name__ == '__main__':
    with sync_playwright() as playwright:
        for enabled in (True, False):
            flags = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] if enabled else ['--disable-webgl']
            chrome = playwright.chromium.launch(executable_path=CHROME, headless=True,
                args=flags + ['--disable-dev-shm-usage', '--autoplay-policy=user-gesture-required'])
            try:
                run(chrome, enabled)
            finally:
                chrome.close()
