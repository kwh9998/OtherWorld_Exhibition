# Web_Exhibition

A separate browser exhibition built with Vite, Three.js, TypeScript and Rapier collision. The current scene includes architecture, source-based lighting and materials, vegetation, interactive tree rings with audio, hold-to-play plant video, projected video and animated water.

## Local development

Use Node 24 LTS and npm:

```powershell
npm ci
npm run dev
```

Open **http://otherworld.localhost:5173/** for the private local exhibition. The .localhost address points back to this computer in Chrome and Edge; keep the development server running. The original http://127.0.0.1:5173/ address also works. Use WASD or the movement pad, drag to look, the camera menu to visit artworks, and click rings to read/listen. Hold pedestal plants to play video and release to pause at the current frame.

The private local mode also loads the saved Unreal passage and signage revisions from `private/local-updates/runtime`: upright branches with subtle bends, leaf clusters, muted moss, the circular Years plaque, three solid arched signs, and five 48 cm-wide cylinders at their original 100 cm height. The original artwork IDs and web interactions are retained. The public version now uses an identical, committed visual snapshot of these assets; local originals remain unchanged.

To refresh this scoped export from the open Unreal level, run `python tools/run_unreal_web_script.py export_local_updates.py`, wait for `artifacts/local-updates-export.json` to report success, then run `python tools/prepare_local_updates.py` and `npm run build:local`. Exporting reads the Unreal scene and makes transient mesh copies; it does not change the Unreal assets.

## Public/local visual parity (2026-12-18)

Both versions share the cinematic welcome, cloud room titles, forest Intro, rounded entrances and signs, wider cylindrical pedestals, natural passage, Relationship planting with cleared screen bases, and original automatic Relationship video. Public visual files in `public/models/local-intro` and `public/models/local-updates` are byte-identical snapshots of the current local files. Private MP3 audio remains local; public tree-ring Play opens Bandcamp as before.

## Production

```powershell
npm run build:public
npm run check:deployment
npm run preview:pages
```

Open http://127.0.0.1:4174/OtherWorld_Exhibition/. This plain-static preview tests repository paths without the local Vite compression middleware. Production defaults to `/OtherWorld_Exhibition/`; Actions calculates the actual repository name. Override `VITE_BASE_PATH` for another deployment prefix.

See [DEPLOYMENT.md](DEPLOYMENT.md) for validation evidence, hosting limits, asset-rights notes, publishing instructions and the approval-gated GitHub Actions workflow. The public exhibition is available at https://kwh9998.github.io/OtherWorld_Exhibition/. The original Unreal project and MCP configuration remain separate and unchanged.

Original asset backups, local export scripts, audit artifacts and downloaded development tools remain on disk but are excluded from Git. The deployment contains only `dist`. License notices for runtime software are in `public/licenses`; they do not grant redistribution rights for exhibition content.

## Private and public audio modes

`npm run dev` / `npm run build:local` use the `local-demo` Vite mode and original MP3s from ignored `private/audio/`. The local build is `dist-local/`; use `npm run preview:local` at http://127.0.0.1:4176/. Keep this mode private.

`npm run build` / `npm run build:public` use public mode. The unchanged Play audio button opens the official Bandcamp album in a new tab; no local MP3 is requested or shipped. GitHub Actions builds and deploys only this mode. The public build automatically validates its audio exclusions. See DEPLOYMENT.md for commands, tests and publication approval requirements.

### Local Unreal lighting synchronization

Both builds now load the same saved lighting and irradiance snapshot. Local development reads `private/local-updates/runtime/lighting.json`; public builds use its identical committed copy under `public/models/local-updates`. Run `python tools/run_unreal_web_script.py inspect_local_lighting.py`, then `python tools/prepare_local_lighting.py` to read the current editor lights without changing the Unreal scene. Source colours, intensity units, cones, transforms, ranges and enabled states are preserved, including the three passage lights. Intro emitters embedded in the slab are mounted just below it along the source direction.

Local indirect light uses six room-specific probes with neutral colour balance. To regenerate after lighting changes, open the local site with `?bakeIrradiance`, then save `{version:1,samples:window.__exhibitionNavigation.lighting.statistics.indirect.coefficients}` as `private/local-updates/runtime/irradiance.json`. This replaces stale warm room bounce; it approximates Unreal's GI rather than reproducing Lumen. Ceiling indirect visibility and Intro emission are calibrated to the supplied Unreal views. The synchronized public visual snapshot includes these lighting assets; the Unreal project is unchanged.

The Intro's floor and ceiling use two clipped planar reflection views packed into one mipmapped half-float atlas (`IntroReflections.ts`). A single sampler keeps the terrain material within the 16-texture hardware limit. Puddles preserve a sharper reflection and flatter water normals, while the ceiling uses a broad roughness blur; both fade out across the existing Intro boundary. Captures update at up to 10 Hz while moving and roughly once a second while still, and stop outside the Intro. The saved irradiance/diffuse light is unchanged. Screenshots and validation from the reflection experiment are in `artifacts/intro-reflections-validation.json` and the MCP project's `Saved/web-intro-planar-*.png`.
