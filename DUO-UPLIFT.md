# DUO · performance guide

The collection now pairs twenty-three instruments with an illustrated selector. Open the grid, browse with the arrow keys and press Enter. Escape returns to the launcher. Choose the current row again to keep the performance going. Signal remembers your return destination.

## Playing the instruments

| Instrument | Gesture and sound | Refinement |
| --- | --- | --- |
| [Signal](index.html) | Follow the lit scale markers across three octaves. Sweep between Warm and Glass to hear the new opening through a different filter. | Calibrated the pre-limiter gain. Clear drag, Hold and key state on a running context’s interruption. |
| [Relay / Resonator](collection.html#relay) | Strike the same reed near its tip and centre. Each ribbon shows its own decay. Slide a sequence cell sideways to save the attack. | Raised the revised opening 4 dB and recaptured the metallic attack. Kept the independent modal decays. |
| [Cellular / Automata](collection.html#cellular) | A pale nucleus identifies each birth you hear. Two fingers share a chord and steer its next voicing. | Interpolate crossed cells during fast drawing and erasing. Keep the note readout above the marker. |
| [Cell Census](collection.html#census) | Draw on the pink route, splice a phrase or add a rest. The paper trace and brighter attack follow edits across rotation. | Kept the drawing level below Play so it can sit over the scan. Shared switch fade applies. |
| [Machine / Swarm](collection.html#swarm) | The earlier 16-note saw phrase is back. Drag to write pitch, or tap a lit step to leave a rest. Enable Gusts in Sound for the alternate octave response. | Reproject held contacts after rotation. Match the cutoff caption to the sounding value and widen the rest target. |
| [Graticule / Lissajous](collection.html#graticule) | Land on a printed ratio and drift vertically until the locked figure starts beating. Radar strikes trace the active curve. | Roll back cancelled stars and move neighbouring labels clear of the selected star. |
| [Machine / Man](collection.html#waveform) | Swipe a card to change its carrier. The passing edge marks the point where continuous sound breaks into a sampled attack. | Calibrated the keyboard to touch, restored compact gesture hints and added contrast behind labels. |
| [GeoSynth](collection.html#geo) | Touch two colours at the same pitch, then slide within a tile. The dashed destination fills when the coloured wave arrives. | Aligned control endpoints and projected drag targets, clipped the solids to their panels and matched keyboard gain. |
| [Etching / Machine](collection.html#hand) | Tap a cut to cycle between accent, note and rest. Sweep across the paper and follow the same hatching in its electric twin. | Printed the ring and projected the correct source on the ellipse when WebGL is unavailable. |
| [Structural Score](collection.html#structure) | Strum brass ribs at the centre and tips. Crossing order, speed and contact point shape each attack in the two-bar phrase. | Bound scheduled direct attacks and honour a short gate after a fast lift. Force-cancel still discards unheard strings. |
| [Past / Future](collection.html#granular) | Pin a slice and watch the same dot pattern stay in the cloud while two other windows scan contrasting sources. | Raised contacts above the WebGL strip, separated the pan target, zeroed both onset gains and faded live grains on cancel. |
| [Timbre Terrain](collection.html#terrain) | Choose Paint route. Cross two pigment peaks, pause to pool notes, lift, choose Done and press Play. Undo restores the prior path. | Synchronized the footer to playback and rests, stabilized pitch boundaries and raised painted notes by 3.1 dB. |
| [Phase Volume](collection.html#phase-volume) | Hold one point and pull a second finger away. The glass planes separate and an amber octave shadow arrives late. | Preserved first-finger FM and the separate mouse handle. Rechecked transitions during note attacks. |
| [MilkDrop](collection.html#milkdrop) | Choose Orbital ink and enable Orbit chords. Circle the centre and move outward to widen the harmony. | Indicate pending mode during a morph. Use the active state only once Orbit accepts input and hide the conflicting XY hint. |
| [Receiver](collection.html#receiver) | Sweep into a beacon. Noise recedes, the sidebands narrow and the phosphor bracket resolves into a dot. | Bandwidth now preserves the exact rail note. The frequency readout moves out of the station marker’s way. |
| [Roses](collection.html#roses) | Press Play and follow numbered seeds to petals. Slide the reservoir vertically for rainfall and sideways for wind. | Buffered the bouquet and corrected the tap coordinates used for the three-note comparison. |
| [Rotor](collection.html#rotor) | Twist a collar from its grab point. Hold a memory cell and touch a sector to write a note under the resolving chord. | Tested relative turns in both directions and memory reload. The saved opening keeps its old timing. |
| [Vesicle](collection.html#vesicle) | Tap the egg three times, then sweep the bright bubbles. Larger films release lower notes and a refracted ripple. | The visible rim wins over padded vortex controls. The flat renderer no longer invites an invisible orbit. |
| [Telemetry](collection.html#telemetry) | Drag the rust-coloured return trace. The measured gap edits when the softer second beat answers the first. | Cancelled key presses now restore the original pattern. Reduced scope attack velocity to leave room for the return. |
| [Undercrypt](collection.html#undercrypt) | Walk a melody and the pale traveller answers four steps later. Drop runes into the score above the inventory. | Kept the small-screen separation of map, inventory and score. Checked rotation and refund on cancellation. |
| [Crawl](collection.html#crawl) | Choose Guide and lay three numbered stops for each creature. Only physical contact changes the circuits. | Added a brief third harmonic to low sine taps without changing autonomous bass or sustained notes. |
| [Grove](collection.html#grove) | Drag the sun to dusk or tap an animal silhouette for a one-bar solo. The ensemble keeps time in reduced motion. | Made Strum visible without animation, aligned the fallback terrain and kept trait controls clear of drop targets. |
| [Roses / Rain](collection.html#roses-rain) | Press Play, raise Rain, then tap a bud and plant it in a rest. Each fourth collected strike spills into a descending run. | This separate edition uses a fixed glyph print. Its score and looks stay independent of the original garden. |

## Integration

Addressed loading, focus escape, Space on links, interruption and held-note switching. Bundled the atlas and route module offline.
The direct strum and sequencer share the Web Audio clock. Future attacks are distinct from quiet release tails. A switch discards pending notes and fades active voices over eight milliseconds. A new delay line keeps an old echo out of the next patch.

### Roses / Rain verification

All 516 Node tests passed after adding the separate edition. The offline check verified 86 assets. The host check covered separate sessions, named looks and exports.

### Original 22-instrument review

Independent audio and visual reviews passed for all 22 instruments and the app after revisions. Across the 22 opening Play recordings, the loudness range narrowed from 9.24 to 2.54 LU. These are measured browser outputs at the original app levels. Live gestures still have a wider dynamic range.

All 511 Node tests and 48 first-touch cases passed. The stereo switch test covered 40 transitions without reproducing the hard cut or a returning echo. The offline check verified 85 cached assets. See the local review log for individual verdicts and retests.

Run `npm test` for the Node regressions. The browser checks use Python Playwright and Chrome. Run `python tests/collection-host.browser.py`, `python tests/instrument-first-touch.browser.py`, `python tests/menu-focus.browser.py` and `python tests/collection-offline.browser.py` for the key integration paths. Use `tools/sound-census` for recorded output. The working copy includes a local comparison index with listening clips, full-size stills and individual reviews. The media directory is ignored by Git.

### Scope

Chrome touch and viewport emulation does not measure native iOS audio interruptions, speaker response, stylus feel or hardware frame pacing. Verify those on a physical phone and tablet before release. The [roadmap](DUO-ROADMAP.md) keeps future ideas separate.
