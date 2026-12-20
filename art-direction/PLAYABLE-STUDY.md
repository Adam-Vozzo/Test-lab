# DUO · Brief for a playable instrument study

Copy the brief below into an instrument owner's task. Replace the bracketed text with the instrument, art reference, protected features and scope. The source for this collection is in `instruments/studies/`. See `instruments/contract.js` for the host API.

---

Build **[instrument]** as an original, live audiovisual instrument inside DUO. Use **[reference]** to identify the material, mood, silhouette, light and musical character. Preserve **[what the player already loves]**. Work in **[owned files]** and give this edition a separate save identity. Keep the original selectable.

### Start with the playable idea

1. Listen to one complete phrase and play the existing instrument with one finger. Identify what should stay instantly recognisable. Name the strongest object in the reference and describe what a musician should expect to hear when they touch it.
2. Sketch the interaction in three moments. At rest the object has a physical presence. On contact it sounds and yields at the point touched. After release the audible decay has a visible counterpart. Give one movement a lasting consequence that changes the next phrase.
3. Prove the hardest part in code first. For a creature, articulate the eyes, jaw, fins and spine. Let a sung note travel down the body. For a resonator, vary deflection by strike position, reflect light across the moving metal and let a hand damp the ringing. A concept still can guide the work. Keep every playable object and its response live.

### Build for the actual phone

Compose directly at 390 × 844, 844 × 390 and desktop. Reserve the shared footer and safe areas before sizing the scene. Fit circles by the shorter usable dimension including their full bevel and shadow. Extend a continuous environment past the viewport. Reuse identical coordinates for drawing, picking and sound. Give small marks comfortable hit areas without stealing a neighbouring control.

Choose an affordable material technique for each surface. Cache static masonry, paper grain or enamel at resize. Relight active surfaces using gradients, a small shader, localized reflections or moving caustics. Make water, a flock or a light source respond to a change in the instrument. Keep the main subject legible at rest. Avoid camera tricks on flattened concept art.

Budget for the iPhone PWA. Cap pixel density and particle count, reuse arrays and canvases, and update distant layers less often. Keep music on the audio clock. Reduce idle motion while retaining immediate touch feedback. Provide a painted fallback for a missing WebGL context. Pause work when hidden, dispose of resources when switched away and check for stuck notes.

### Let the objects teach the controls

Use DUO’s shared Play, tempo, key, picker, Sound and Appearance. Use the host transport and mixer. Set a musical opening tempo. Expose only performance controls that act on the voice. Give each common action an obvious physical gesture and retain a one-finger path.

- A touch should sound immediately. A sweep should honour crossing order even between sparse pointer events.
- Dragging a specific part should edit the score, tuning, timbre or time. Reflect it in the same parameter in Sound or Appearance and show the effect in the scene. Let edits survive playback, resize, switching and reload.
- Distinguish taps from drags with a small tolerance. Track contacts separately and roll back interrupted edits. Test two fingers, early release, lost capture and switching with a note held.
- Write a short cue with the name of the object and a verb. Supply a few sentences for the Sound guide. Let a first-time player discover the instrument with the panels closed.

### Decide by playing

Deliver an actual runnable prototype, its first gesture, its most rewarding edit, and a repeatable comparison. Record playback and a matching performance. Give separate reviewers the before and after recordings at matched loudness and the live views in all three sizes. Ask the listener which phrase they would keep, check attacks, gaps, tails and transitions, and report any genuine regression separately from recording artifacts. Ask the visual reviewer to find and edit a note with no explanation, check the silhouette and follow the contact through the sound.

Fix reproducible problems and recheck the same gestures. Preserve the preferred voice even when the entire visual design changes. Report measured results, subjective choices, and what still needs a physical phone. A screenshot alone is insufficient evidence of the interaction.
