# ANVYRITH interface audit

Scope covers the public landing page and the four research routes. The review used the [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) interaction, typography, contrast and responsive design guidance. It preserves the existing glass artwork, Geist and Instrument Serif typography, light theme, pointer styles and motion controls.

| Screen | Friction | Change |
| --- | --- | --- |
| Landing | A moving sample link was hard to target. Changing the theme took a trip through the menu. | The sample stays in place. Cycle through three actual questions and follow one into the matching passage. The theme switch is beside the account control. |
| Studio | Oversized headings pushed actions down. Starter questions gave little indication of what to expect. | Compact headings, six editable prompt starters with descriptions, a clear-draft action and visible focus and selection in the reader. |
| Library | Adding a document involved a second screen. Searching large mixed collections required knowing the name. | Direct selection or drop, inline validation, format labels and a type filter when multiple formats exist. Shared-index mode remains PDF only. |
| Discover | A fixed list of topics and no quick way to clear a search or recover from failure. | Two sets of illustrated topics, clear and retry controls, a loading indicator and a return path from the empty reading list. |
| History | Checking an answer required leaving the archive. | Review the saved turn and its source excerpts in a keyboard-dismissable dialog. Sort conversations by date and reopen the original thread. |

## Interaction and verification

Use Tab to reach the skip link. Press / on a workspace start screen to focus its search or question field. The shortcut ignores typing, modifier keys, composition and open dialogs. The motion toggle and cursor choices remain independent. In the absence of WebGL, the film replaces the poster. The animation does not carry information required to use the page.

From `frontend` run `npm test`, `npm run lint`, `npx tsc --noEmit --incremental false` and `npm run build`. Start the production server with `npm run start`. With Playwright Core and Chromium installed, run each browser script separately. Set `PLAYWRIGHT_CORE` to an absolute module path if installed outside the project.

```sh
node tests/browser/landing.mjs http://localhost:3000
node tests/browser/design.mjs http://localhost:3000
node tests/browser/study.mjs http://localhost:3000
node tests/browser/workspace.mjs http://localhost:3000
node tests/browser/direct.mjs http://localhost:3000
```

The design suite captures screenshots, checks overflow at 320, 375, 768, 960 and 1280 pixels and exercises the guest workflow with WebGL disabled. The workspace and direct suites exercise the actual shader and pointer interactions. The study suite uses a temporary two-page PDF and local text search. These checks do not validate a signed-in cloud account, external AI quality, native mobile browsers or WCAG conformance.
