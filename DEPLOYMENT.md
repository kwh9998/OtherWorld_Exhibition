# OtherWorld Exhibition deployment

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

The Public Version was rebuilt from the shared codebase with today's nature effects, banner wind, Liquid Glass navigation guide, transparent chapter cards, Intro chapter, revised Design Insights for Chapters 00–04, earlier Individuality/Relationship detection, the blinking plant hold prompt, entrance lighting adjustments and stronger local projection bounce. The latest Relationship “Why this space?” copy is included. Global exposure, source architecture and artwork placement are preserved.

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
