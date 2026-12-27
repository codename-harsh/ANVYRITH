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

## Glass break as a page change, not decoration (December 2026)

- **Context:** Leaving the landing page for the workspace should feel like one action.
- **Choice:** A 2D canvas draws the crack and the falling pieces over the page while the next one loads. It is skipped when motion is paused or reduced.
- **Rejected:** The browser's View Transitions API, which cannot break a page into pieces, and effects inside the workspace, which would interrupt reading.
- **Cost:** Leaving the landing page takes about a second longer than a plain link.

## Reading mode is its own page (December 2026)

- **Context:** Students revising from a PDF need the page itself, with help that waits until asked. The Studio shows one page at a time beside its tools, and text could not be selected on the PDF.
- **Choice:** `/read` shows continuous pages with pdf.js's text layer. Only pages near the reader are drawn, so a 400-page file keeps about four canvases. Selections and saved marks are matched to the indexed passages by ignoring whitespace (`frontend/lib/locate.ts`). It writes the same notebook, history and review schedule as the Studio.
- **Entry:** Files added on the landing page or in the Library open here. Tables, and files added inside the Studio, open in the Studio.
- **Rejected:** Another mode inside the Studio, a 2,400-line component that every reader would then download. Storing marks as page coordinates was rejected because they would not work in the text view or as citations.
- **Cost:** The question flow in `frontend/lib/ask.ts` repeats a small part of the Studio's. Marks need the CSS Custom Highlight API; older browsers save them but do not paint them. Scanned pages have no selectable text.

## Each document's position is its own record (December 2026)

- **Context:** The page a student reached was kept only in that browser, so a phone could not continue from the laptop.
- **Choice:** `frontend/lib/place.ts` stores `{page, at}` in the browser and, when signed in, as a small cloud record per document. The later time wins on opening. A write waits 1.5 seconds and is sent early when the page is hidden.
- **Rejected:** A field in the notebook. The Studio saves the whole notebook at once, so every page turn could overwrite a note made on another device.
- **Cost:** The order trusts each device's clock. A document left open elsewhere does not move by itself; it reads the position when it is opened again.

## Run server code beside the database (December 2026)

- **Context:** Signed in, each library request took about 2 seconds and saving a note took 4.5. The database is in Mumbai (`ap-south-1`), but Vercel ran the functions in its default US region, so every session check and query crossed the world.
- **Choice:** `frontend/vercel.json` pins the functions to `bom1` (Mumbai).
- **Rejected:** Caching library data in the browser, which adds stale-data cases without fixing the distance.
- **Cost:** Readers far from India wait longer for API calls. Static files still come from the nearest edge.
