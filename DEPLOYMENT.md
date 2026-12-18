# OtherWorld Exhibition deployment

## Public visual synchronization ? 2026-12-18

The owner requested publication of all current local changes while retaining the local version. Both builds now load the same visual scene, materials, lighting, irradiance, Intro reflections, cinematic opening, centered cloud room titles, natural passage, rounded signage, cylindrical pedestals, and current Relationship planting. The cleared screen bases and restored automatic Entanglement video are included. Visual runtime files are promoted from the local originals into committed `public/models/local-intro` and `public/models/local-updates`; local asset hashes are verified unchanged. Only the established tree-ring audio policy differs: public Bandcamp links, private local MP3 playback. The historical release notes below describe earlier deployments.

The production candidate passed TypeScript, the public build, 692 asset-reference checks, audio/history guards, all five chapter transitions, synchronized scene statistics (290 revised objects, including 139 current Relationship objects), six irradiance probes, and advancing original Entanglement video playback with no browser errors. All 101 local visual files retained their original SHA-256 hashes. Public output: 310,229,415 bytes / 955 files.


Updated 2026-12-08. Publication was explicitly approved by the owner after the final pre-publication review.

**Public website:** https://kwh9998.github.io/OtherWorld_Exhibition/
**Repository:** https://github.com/kwh9998/OtherWorld_Exhibition
**Validated application commit:** `9429b15`
**Successful initial workflow:** https://github.com/kwh9998/OtherWorld_Exhibition/actions/runs/48148010588

The Public Version is deployed through GitHub Actions and GitHub Pages. The Local Version and original MP3s remain private on the workstation. No Unreal project, MCP configuration, visual design, lighting, materials, geometry or interaction code was changed during deployment.

## Entrance camera alignment

The entrance viewpoint and walking reset are shifted 0.38 m to the viewer's right, preserving camera height and direction. The poster centre projects within 0.57 desktop pixels and 0.16 mobile pixels of screen centre after returning through the camera menu. Walking remains grounded with 109 colliders and zero recoveries. The loading preview was recaptured from the aligned entrance. Local/public builds and the restricted-audio guard pass.

## Entrance loading screen update

Both local-demo and public mode now show an immediate, full-screen entrance photograph captured from the actual exhibition. The preview is 128,165 bytes, with critical styles and an image preload in the initial HTML so it appears before the Three.js bundle. A circular indicator reports weighted completed loading stages (not a byte percentage or timer). It reaches 100% only after models, collision, lighting, reflections, texture refinement and final graphics preparation complete. The Enter exhibition button then appears; navigation remains blocked until it is clicked. On loading failure the preview remains with a Try again button instead of falsely displaying 100%.

The new public build is **239,146,513 bytes / 802 files**. Original scene assets, visuals and audio policy are unchanged. Playwright production-preview checks passed in both modes: immediate preview with delayed JavaScript, monotonic progress (73 observed steps), 100% readiness, keyboard blocking before entry, entry, local audio and the public Bandcamp button. Mobile touch entry and a simulated HTTP 503 failure/retry screen passed. The five plant video controls, projection video, camera switching and walking collision also passed in both modes, with zero browser/HTTP errors in successful loads. Evidence: artifacts/startup-screen-validation.json, startup-mobile-error-validation.json, startup-regression-validation.json and startup-*.png. The first test caught a readiness observer attribute mismatch, which was corrected before publication.

## Initial release live validation results

Playwright MCP tested the actual HTTPS website in fresh browser contexts.

| Check | Result |
| --- | --- |
| Public build marker | HTTP 200; mode public, localAudio false |
| Initial transfer, default entrance | **12,059,820 bytes (12.06 MB / 11.50 MiB)** |
| Encoded response bodies | 11,992,132 bytes |
| Requests through scene-ready | 246 including document |
| Scene-ready time | **24.36 seconds** |
| DOM content / load event | 1.10 / 1.10 seconds; these do not mean the 3D scene is ready |
| Five-second stationary sample | 59.02 average FPS; 95th percentile frame interval 17 ms |
| Tree artwork information | All 16 ring records opened |
| Public Play buttons | All 16 opened the exact Bandcamp album URL in a separate tab, with null opener |
| Public audio | Zero MP3 requests and zero audio elements |
| Plant interactions | All five plants played the video while held and paused on release, retaining playback position |
| Entanglement projection | Video decoded and played; 1464-pixel source width |
| Navigation | Camera switching, water view and WASD movement passed |
| Collision | Walking remained grounded with 109 collision meshes and zero recoveries |
| Errors | Zero browser errors, failed requests or HTTP errors in the initial-load test; zero browser/HTTP errors in successful interaction tests |
| Mobile emulation | 390 x 844; movement-pad pointer input, camera menu, popup layout, Play button touch and projection playback passed; no horizontal overflow, MP3 requests or browser/HTTP errors |

The startup measurement used a fresh Chromium context, default Auto/high quality and this workstation/network, without artificial throttling. Transfer size includes browser Resource Timing response bytes and header estimates through the model-loaded signal; it is not the full site size. Later on-demand media transfers are excluded. Hardware, browser and connection change loading time and FPS.

**The earlier under-10-MB initial-download target is not met on GitHub Pages:** the measured public transfer is 12.06 MB. Pages automatically compressed some text/model responses, but does not execute the custom local Brotli middleware. No visual quality was reduced to force a smaller number.

Bandcamp destination navigation was intercepted with a minimal test page to verify new-tab URL/opener behavior without downloading Bandcamp audio or embedding its player. This does not test Bandcamp's own player or service availability. Most ring records were selected through their existing list handlers after the initial native world click. The mobile movement test dispatched touch pointer events to the existing movement pad; physical iOS/Android devices have not been certified.

The first live plant-video test exceeded its local-only five-second media wait. Repeating with a 45-second network allowance passed all five holds/releases. No application change was required. GitHub also reported older action runtime deprecation warnings, and Vite reports a large JavaScript chunk. Neither blocked the successful deployment.

Evidence is stored locally in ignored `artifacts/`:
- `live-startup-validation.json`, `live-audio-validation.json`, `live-interactions-validation.json`, `live-mobile-validation.json`.
- `live-entrance.png`, `live-audio-mode-public.png`, `live-plants.png`, `live-projection.png`, `live-mobile-popup.png`, `live-mobile-projection.png`.
- `final-prepush-validation.json`, `public-audio-validation.json`, `deployment-inventory.json`.

## Two versions, one codebase

| | Local/private demonstration | Public website |
| --- | --- | --- |
| Vite mode | local-demo | public |
| Development | npm run dev; http://127.0.0.1:5173/ | npm run dev:public; http://127.0.0.1:5174/ |
| Build | npm run build:local | npm run build:public or npm run build |
| Output | dist-local/; ignored by Git | dist/; only deployment artifact |
| Preview | npm run preview:local; port 4176 | npm run preview; port 4173 with repository base |
| Plain-static simulation | Not for deployment | npm run preview:pages; port 4174 with repository base |
| Existing Play audio button | Original MP3 playback | Opens https://traubeck.bandcamp.com/album/years in a new tab |
| Progress/timestamps | Original functional controls | Hidden with layout space preserved |

The private/local version is one version, not two separate applications. Its preferred dev URL is **http://otherworld.localhost:5173/** in Chrome/Edge. This .localhost name resolves to this computer without a hosts-file change; the original http://127.0.0.1:5173/ URL remains available. Servers bind to loopback. Never publish dist-local or expose the private server publicly. On this Windows shell use `npm.cmd` if PowerShell blocks npm.ps1; no execution-policy change is necessary.

Vite reserves the exact name local, so the private mode is local-demo. Unsupported modes fail; query parameters cannot enable private audio in a public build. The production base is /OtherWorld_Exhibition/. Actions derives it from the repository name, including capitalization. VITE_BASE_PATH can override it when deliberately deploying elsewhere.

## Original audio and Git safety

Seven original MP3s are preserved at `private/audio/`: Acer, Alnus, Fagus, Fraxinus, Juglans, Picea and Quercus. Their combined size is **23,775,879 bytes**. All original SHA-256 hashes matched the recorded fingerprints during pre-push verification. The private build copies those files to ignored dist-local; local dev serves only allowlisted names with byte-range support.

The public build creates no audio elements or MP3 copies, strips audioUrl from generated tree-record metadata and regenerates the Brotli sidecar. Source metadata remains available for local mode. Public development rejects MP3 routes. No Bandcamp player is embedded and no Bandcamp audio was downloaded.

.gitignore excludes private/, dist-local/, backups/, MP3s, dependencies, build output, audit evidence, caches, environment files and key files. Original MP3s were once staged locally but were removed before the first commit. **No original MP3 is present in tracked files or reachable outgoing Git history.** Earlier unreachable local object-cache copies are not sent by a normal push. Do not upload a ZIP of the entire workstation directory or .git directory.

The reviewed candidate consisted of 869 files, approximately 231.86 MB before this report update. No private paths, keys, environment files or apparent credentials were found by the path/pattern scan. Pattern scanning cannot prove the absence of every possible secret. Git author identity was configured only for this repository as kwh9998 with its GitHub noreply address. Git Credential Manager completed device sign-in; no credentials were committed.

## Deployment guards and workflow

`npm run check:audio` runs tools/check-public-audio.mjs. It rejects:
- A missing/wrong public build marker.
- MP3 filenames, known recording hashes, ID3/MPEG signatures, including renamed files.
- Restricted audio URLs in generated JS/JSON/HTML/CSS and decompressed Brotli/gzip payloads.
- Known original Git blob IDs or MP3 filenames in the index or reachable history.
- MP3 files left in the public source directory.

`npm run check:deployment` additionally validates exact asset-path case, GLB headers and dependencies, authored asset references, file sizes and accidental private/development files. The public build runs it automatically and fails closed.

.github/workflows/pages.yml checks out full history, installs dependencies using npm ci on Node 24, derives the Pages base, runs the Public Version build and guards, then uploads only dist/. Deployment requires repository variables **PAGES_PUBLICATION_APPROVED=true** and **ASSET_RIGHTS_CONFIRMED=true**. Both were enabled following the owner's explicit approval. Settings > Pages > Source is **GitHub Actions**. Subsequent main pushes deploy while those gates remain enabled.

## Build size, limits and rights

- Public production output: **239,011,091 bytes / 801 files**.
- Validated authored asset references: **561**, no failures.
- Largest individual asset: Entanglement MP4, **20,143,786 bytes**.
- No file exceeds GitHub's 100 MiB ordinary Git file limit.
- The initial Pages workflow displayed a roughly 201 MB compressed artifact; this is distinct from the unpacked site size and initial browser transfer.
- The site is below the [1 GB published-site limit](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). Pages has a 100 GB/month soft bandwidth limit; videos can consume it quickly. [Git LFS is not supported for Pages](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-git-large-file-storage).

The owner's approval was given in response to the request to publish and confirm remaining non-MP3 redistribution rights. This records that authorization, not independent legal clearance. Supporting licenses for every artwork, model, branding element and video were not independently established. Software notices in public/licenses do not license exhibition content. Restricted MP3s remain excluded rather than licensed for distribution.

For a strict under-10-MB public startup budget or larger audience, investigate a separately tested asset/CDN delivery adapter or startup packaging improvement. No alternate hosting or visual degradation has been introduced.

## Updating and rollback

1. Keep private recordings outside public and Git.
2. Build and inspect the Public Version:

   npm ci
   npm run build:public
   npm run check:audio
   git ls-files '*.mp3'
   git status --short

   The MP3 listing must be empty. Review staged changes and never force-add ignored private/build/backup files.
3. Commit the intended changes and run the audio/history guard again, then push main to the configured origin.
4. Confirm the Actions build/deploy succeeds and test the actual public URL, not only local preview.
5. Record fresh-cache download, scene-ready time, errors and interaction results when runtime/assets change.

Rollback uses a known-good public-mode commit through the same guarded workflow. Disabling PAGES_PUBLICATION_APPROVED prevents future deployments but does not unpublish an existing site. Unpublishing requires Settings > Pages. A clone from GitHub deliberately contains no private MP3s; restore them separately only for authorized local demonstrations.






## Unreal nature update - 14 December 2026 (published)


The shared local/public code now loads `public/models/nature/manifest.json`:



- Four original floor actors receive the live Grass and Leaves dust layer, scanned normal/height relief, damp edges and irregular puddles. Surface masks exclude downward-facing undersides. Original floor geometry, tile UVs, materials outside the layer, baked irradiance and 109 collision meshes are retained.

- The three active Unreal gathered-leaf meshes contribute 13,200 leaves and 272,916 rendered triangles. Repeated scanned leaves use `EXT_mesh_gpu_instancing` transport and three Three.js render batches. Exported GLBs shrink from 15,794,788 bytes to 3,974,396 bytes; HTTP Brotli payload totals 1,133,778 bytes. Original exports and full-resolution source textures remain under ignored `artifacts/nature-source/` locally; Unreal assets were not modified.

- Seven banners reproduce the live Unreal material wind settings (20 cm side-banner and 30 cm poster amplitudes), top attachment and phase variation. Visible geometry, sun shadows and persistent fabric spotlight shadows share the deformation. This is material-driven wind, not Chaos cloth. The original printed images and print scaling remain.

- New maps use progressive KTX2 previews and compressed detail. Normal, roughness/occlusion and height maps stay linear; base colours use sRGB. Bump does not alter collision or floor geometry. Texture detail streaming, including shader-uniform samplers, was exercised during navigation.



Validation: `npm run build:local`, `npm run build:public`, public deployment/audio guards and all three GLB validations pass. GLB validation reports zero errors/warnings; its informational messages note that it cannot validate the instancing extension itself. Browser instancing was verified. Position fitting error stays below 4.13 micrometres; maximum normal component deviation from packed source normals is 0.00946.



Playwright checked the local entrance, plant and projection views, local MP3 playback, tree popup, and plant hold-to-play/release behavior. The public production build was tested beneath `/OtherWorld_Exhibition/`: actual tree-ring click opens its popup; the unchanged Play audio button opens Bandcamp in a new tab; no audio elements or MP3 requests occur; plant video plays while held and pauses on release; WASD movement remains grounded. Final tested browser routes report no console errors, shader failures or missing assets. Evidence is in ignored `artifacts/nature-*.png` and `artifacts/nature-web-validation.json`.



Cold loading on the deliberately uncompressed local static server measured 26,447,349 transferred bytes, 250 requests and 19.81 seconds to scene-ready at the test desktop resolution. This is a local static-host measurement, not live GitHub Pages performance; it does not establish the earlier under-10-MB target. Server HTTP compression and caches affect real transfer. The new leaf GLBs also retain a losslessly compressed HTTP sidecar for compatible local hosting. A live public measurement remains pending deployment.



Published after the owner's explicit approval on 14 December 2026 using the existing public-only GitHub Actions workflow and audio guards. The local private recordings remain intact and excluded from tracked files, history and public artifacts.

## Shared UI and lighting update - 14 December 2026 (published)

The Public Version was rebuilt from the shared codebase with today's nature effects, banner wind, Liquid Glass navigation guide, transparent chapter cards, Intro chapter, revised Design Insights for Chapters 00?04, earlier Individuality/Relationship detection, the blinking plant hold prompt, entrance lighting adjustments and stronger local projection bounce. The latest Relationship ¡°Why this space?¡± copy is included. Global exposure, source architecture and artwork placement are preserved.

`npm run build:public`, `npm run check:audio` and Git whitespace validation passed. The public artifact contains 850 files / 255,584,288 bytes, with 595 validated asset references and no deployment failures. The seven private MP3s remain locally preserved; restricted audio checks found none in tracked files, reachable Git history or public output. The existing public-only GitHub Actions workflow is unchanged.

Playwright tested the production build at `http://127.0.0.1:4174/OtherWorld_Exhibition/`. All five viewpoint options selected the expected chapter; each Design Insights panel included Lighting & Atmosphere, and Relationship displayed the latest revised copy. No audio elements, MP3 requests, recorded browser errors or shader failures occurred. Screenshot: ignored `artifacts/public-today-update.png`. Local development testing also confirmed the brighter projection and continuing video playback.

The owner approved publication, and commit `d7de9309f348217d79589ea6d14b432cd89ade35` was pushed to main. GitHub Actions build and Pages deployment both succeeded: https://github.com/kwh9998/OtherWorld_Exhibition/actions/runs/49419514606.

### Live validation

Public website: https://kwh9998.github.io/OtherWorld_Exhibition/

Playwright verified the deployed bundle `assets/index-DKcn6_pB.js`, matching the validated production build. A cache-disabled desktop visit transferred **12,670,561 bytes (12.67 MB)** across **251 requests** by entry readiness. Scene-ready was **35.02 seconds** and the Enter button was ready by **36.28 seconds**, measured from navigation. These are one connection/device sample, not a universal loading guarantee. Startup remains above the earlier 10 MB target. Deferred video and detail streaming are additional to this initial measurement.

- All five viewpoint options displayed the expected Intro, Self, Individuality, Relationship and Ecosystem chapters. Design Insights included Lighting & Atmosphere and the latest Relationship copy.
- An actual canvas click on a tree ring opened its information popup. Its unchanged Play audio button opened `https://traubeck.bandcamp.com/album/years` in a separate tab. No original MP3 requests or DOM audio elements were present.
- Holding a pedestal plant reported `playing`; releasing reported `idle` (paused), and the first-interaction prompt disappeared.
- Clicking the projected wall opened its controls. Video status switched from playing to paused and back through the existing controls. The brighter projection, floor effects, leaves and banners rendered successfully.
- WASD moved the camera while grounded; all 109 collision meshes remained loaded. This was a navigation smoke check, not an exhaustive collision traversal.
- At a 390 x 844 CSS-pixel viewport, the rounded Design Insights panel fit within the screen, scrolled to its last section, and produced no horizontal page overflow. This verifies responsive layout, not physical iOS/Android hardware or touch behavior.
- No recorded browser errors, HTTP resource errors or MP3 requests occurred during the completed live checks. No deployment-related code fixes were needed.

Screenshots are preserved locally in ignored `artifacts/live-public-years.png`, `artifacts/live-public-plant-held.png`, `artifacts/live-public-projection.png` and `artifacts/live-public-mobile.png`. Original private recordings are unchanged and excluded from this deployment.

## Unpublished local Intro revision ? 15 December 2026

The latest Unreal Intro treatment is enabled only in `local-demo` mode. Run `npm run dev` and open `http://127.0.0.1:5173/`; or run `npm run build:local` followed by `npm run preview:local` and open `http://127.0.0.1:4176/`. Nothing was pushed or published for this revision.

- Six existing hanging fabrics display the aligned forest panorama, retaining their wind and sheer material. The centre OtherWorld fabric is removed. Mirrored continuation beyond the original image edges prevents stretched streaks.
- The rounded entrance uses the UV-repaired Unreal mesh. The forest covers its entrance-facing wall; the other Boolean faces retain their existing materials.
- Two new entrance panels have gentle broad waves, a retained centre opening, and a curtain-only forest brightness multiplier of 0.68. The reverse cloth view is unchanged. Fabric remains non-blocking; walking collision uses the rounded wall.
- The green floor and ceiling-underface tint is restricted to Intro and fades toward the original Self surface between Unreal Y=430 and 140 cm. Existing dust, leaves, puddle detail, normal maps and roughness remain active.
- Only the six Intro banner lights receive the softer green-white treatment. The local loading image now shows the updated room.

`src/scene/LocalIntro.ts` applies this translation before render batching and collision preparation. It is dynamically imported only in local mode. Generated geometry, the original forest PNG and the local loading image are in ignored `private/local-intro/`, served only by the local-mode Vite middleware and copied only into `dist-local/models/local-intro/`. They are absent from `public/`, Git tracking and the existing public production build. Preserve that directory when moving this local project. `tools/build_local_intro.py` documents the conversion from saved source FBXs; it reads source assets without changing the Unreal project.

Validation: TypeScript and the local production build passed. All three generated GLBs passed glTF Validator with zero errors and warnings. Playwright MCP inspected the entrance and Self views, confirmed Intro/Self chapter detection, passed seven doorway ray checks, and moved the real swept-capsule walking controller through the entrance while grounded with zero recovery resets. The original Maple MP3 played; a held pedestal plant played its video and returned to idle on release; the Relationship projection video advanced. At 390 x 844, Intro Design Insights fit horizontally and scrolled. The production preview at port 4176 also loaded the new Intro successfully. The completed fresh local checks recorded no browser errors. An earlier media attempt during Vite's configuration restart was rerun successfully after the server stabilized.

Public-mode isolation was also checked locally: it retained the original centre fabric and loading image, made no requests for local Intro assets, and returned HTTP 404 for the private forest image. The live public site and its deployment were not changed. Screenshots and media/navigation results are in ignored `artifacts/local-intro-*.png` and `artifacts/local-intro-validation.json`. This is a Three.js translation of the Unreal materials and gentle mesh folds, not a transfer of Unreal's renderer or a physical cloth simulation.

## Cinematic opening ? unpublished local validation

The shared opening now follows `loading -> welcome -> entering -> exploring`, exposed as `#viewport[data-opening-state]`. The existing loading preview remains until the fully prepared scene has rendered. The welcome then shows the actual live canvas behind a temporary 20 px CSS blur and dark translucent layer. It uses the supplied OtherWorlds title, subtitle and verbatim exhibition description. No visible text container, remote font, new image request or additional Three.js render pass was added for this welcome screen.

`src/app/WelcomeScreen.ts` and `welcome.css` isolate the opening behavior. The three-second entrance sequence animates an SVG turbulence/alpha mask, feathering, gentle displacement and diffusion on the title only. Description and button fade away, while the canvas blur and dark layer clear. Camera coordinates, projection, materials and lighting remain unchanged. The SVG, overlay and temporary filter styles are removed at completion. Reduced motion uses a short 240 ms fade with no background blur or mist filter; unsupported SVG filtering uses a simple fade. Repeated clicks are ignored. Automatic quality sampling ignores the temporary welcome blur.

The app stays inert and its interface hidden until the sequence ends. The existing `exhibition-entered` event is sent once afterward, preserving navigation tutorial session behavior and allowing Intro detection/introduction on the next exploration frame. Existing controls fade in without redesign. Moving between chapters never reopens the welcome. Loading errors retain the existing retry control.

Playwright MCP validation passed: welcome absent during loading; live canvas visible behind welcome; exact description retained; keyboard/mouse/wheel unable to move the camera before entry; camera stationary across sampled transition frames; animated organic mask; approximately 3,000 ms entering interval; exactly one entry event despite repeated clicks; tutorial/chapter deferred until exploration; no remaining welcome SVG, overlay, blur or transform; responsive 390 x 844 layout; reduced-motion path; deliberately disabled SVG-filter fallback; seen tutorial stays dismissed. The production local build was also checked with reduced motion. Walking remained grounded with zero recovery resets, original MP3 playback advanced, plant hold video played, the projection video advanced, and Relationship Design Insights opened. Completed checks recorded no browser errors; pre-existing texture serialization warnings remain. This is a desktop browser/mobile-viewport check, not physical mobile hardware testing.

`npm run build:local` and TypeScript passed. The opening adds approximately 5 KB of application JavaScript and 3 KB of CSS before transfer compression. No permanent post-processing or animation resource remains during exploration. Screenshots: `artifacts/opening-welcome.png`, `opening-midpoint.png`, `opening-final.png`, and `opening-mobile.png`. Results: `artifacts/cinematic-opening-validation.json`. Run `npm run preview:local` after restarting the computer, then open `http://127.0.0.1:4176/`. Nothing was pushed or published; the live website was not changed. Source backups are in ignored `backups/cinematic-opening-*`.

### Loading blur and welcome arrival refinement

The loading preview now has a 20 px blur in critical inline CSS, so it is blurred before application JavaScript starts. Once the live scene is ready, the welcome title emerges through the reversed mist mask over 1.8 seconds. The description softly fades into focus and the button follows. The Enter button becomes available when that reveal completes, preventing competing arrival/entry animations. Reduced motion uses a 180 ms reveal; unsupported SVG filtering uses a soft opacity/blur reveal. The existing three-second entry dissolve, supplied description, interface, camera and environment are unchanged. The updated local production build passes TypeScript and Vite. Nothing was published.

Production-preview checks passed in headless Chrome through Playwright for the normal, reduced-motion and deliberately unsupported-SVG paths: loading image blurred; title and description progressed to full visibility; camera remained stationary; controls stayed inert during arrival; entry removed the overlay and canvas blur. No recorded page errors or HTTP failures occurred. The MCP browser transport was disconnected in this session, so the existing installed Playwright package was used directly. Screenshots: `artifacts/arrival-loading.png`, `arrival-midpoint.png`, `arrival-welcome.png`; results: `artifacts/welcome-arrival-validation.json`. The repeatable check is `tools/verify-welcome-arrival.mjs` (uses installed `playwright`, or an import URL supplied through `PLAYWRIGHT_MODULE`).

### Upright forest print and Intro ceiling fill

The forest projection uses top-origin image coordinates. Its shared `TextureLoader` texture now explicitly sets `flipY=false`, correcting the upside-down image across all six fabrics, both entrance curtains and the masked entrance wall. The original PNG, fixed-view alignment, mirrored edge continuation, transparency and curtain darkness are unchanged. The local loading preview was recaptured from the corrected live scene.

`LocalIntro.tint` adds a green-white diffuse irradiance contribution only to the downward-facing upper-floor slab in the Intro footprint, at world height -0.20 m. Following feedback that the initial fill was too dark, its strength was increased, then reduced by 50% following visual feedback. The current fill is four times the initial value (`vec3(2.20,2.80,2.40)`), retaining a visible green ceiling without the previous brightness. It uses the existing lateral and Intro-to-Self transition masks, plus a surface-height and downward-normal mask. This is a material-local indirect-light approximation, not a global GI/exposure change or an emitting ceiling. Floor surfaces, slab edges, the upstairs walking surface and other chapters receive no additional fill. No scene light, geometry, navigation or opening-sequence change was made.

TypeScript and browser shader compilation passed. Playwright in Chrome verified all six fabric maps have `flipY=false` and inspected the Intro and Self before/after views without recorded browser or HTTP errors. Fixed screenshot crops confirmed the Intro ceiling became visible, while floor RGB averages changed by less than 0.004 on a 0-255 scale and the Self ceiling remained effectively unchanged. Results: `artifacts/intro-orientation-validation.json`, `intro-ceiling-comparison.json`; screenshots: `intro-orientation-before.png`, `intro-orientation-after.png`, and `intro-orientation-self-before.png` / `-after.png`. These are sampled visual checks, not a claim of exact pixel identity in the animated scene. This update remains local and unpublished.

The stronger ceiling revision passed TypeScript, the local production build and a fresh Playwright Chrome comparison with no browser or HTTP errors. The ceiling crop increased from RGB averages (15,22,12) to (84,111,80), preserving its green tint and surface detail. Intro floor and Self ceiling/floor averages changed by less than 0.012 on the 0?255 scale. Evidence: `artifacts/intro-ceiling-bright-validation.json`, `intro-ceiling-bright-comparison.json` and corresponding before/after PNGs. The loading preview was recaptured and included in `dist-local`; the local preview responds with HTTP 200. Nothing was published.



The subsequent 50% reduction changes only that ceiling fill to `vec3(2.20,2.80,2.40)`. Playwright Chrome confirmed the darker result and checked Intro/Self without browser or HTTP errors (`artifacts/intro-ceiling-half-validation.json` and matching screenshots). The loading preview was refreshed to match.

### Centered room title arrivals

`RoomTitle.ts` replaces the persistent bottom-left card with centered chapter number, room name and introductory line for Intro and Chapters 01–04. Existing committed chapter transitions trigger a 1.7-second mist reveal, three-second hold and 1.9-second dissolve. Returning to a room replays its title; changing rooms cancels the previous animation. The SVG filter and frame loop affect only the title, with no background blur or scene changes. The loop stops when the title disappears and is canceled on disposal. Reduced motion uses short opacity fades without distortion; unsupported SVG filters use a soft blur fade.

The centered overlay does not capture input and hides while Design Insights is open. The bottom-left card and progress marks are removed; help, Insights content, chapter detection, the plant hold prompt, navigation, opening sequence and environment remain unchanged. TypeScript and the local production build pass. This update is local and unpublished.

Playwright in Chrome verified all five real viewpoint/chapter transitions, centered placement, visible hold and automatic dismissal, matching Design Insights, replay on return, cancellation during rapid transitions, and a 390 x 844 reduced-motion layout. No recorded browser errors occurred. Evidence: `artifacts/room-title-validation.json`, `room-title-{intro,self,individuality,relationship,ecosystem}.png`, `room-title-dissolve.png` and `room-title-mobile-reduced.png`. Repeat with `tools/verify-room-titles.mjs`. The rebuilt local preview responds with HTTP 200.
