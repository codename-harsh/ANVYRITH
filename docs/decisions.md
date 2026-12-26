# Decisions

## Landing film: Three.js only, state derived from scroll (December 2026)

- **Context:** The landing page should explain the product in one shot: 412 pages become one highlighted line.
- **Choice:** Three.js with one scene. Every position is a pure function of scroll progress (`frontend/components/pile/timeline.ts`), so scrolling up replays it backwards and the counter shows the sheets actually left in the scene.
- **Rejected:** GSAP ScrollTrigger and Lenis. They add two dependencies and take over scrolling for something about 150 lines cover. A video was rejected because its text would not be sharp or readable.
- **Cost:** We maintain the camera keyframes and easing by hand.

## Draw the pile from the top sheet down (December 2026)

- **Context:** The closed pile ran at 16 fps on Intel UHD graphics. Lowering the resolution did not help.
- **Choice:** Order the 411 instances front to back. The depth test then rejects hidden sheets before they are lit. The same section measured 57 fps at a higher resolution.
- **Rejected:** Fewer sheets, which would make the number 412 untrue.
- **Cost:** The order assumes a camera above the pile, which every shot respects.

## Stills when there is no hardware GPU (December 2026)

- **Context:** With a software renderer the page froze for 28 seconds and the upload button did not respond.
- **Choice:** Check the WebGL renderer name before building the scene and show rendered stills instead. The same stills serve "Stop motion" and the headers of the working pages.
- **Rejected:** `failIfMajorPerformanceCaveat`. Headless Chromium still returned a software context with it set.
- **Cost:** Changing the scene means rendering the 12 stills again.
