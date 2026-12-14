# Web_Exhibition

A separate browser exhibition built with Vite, Three.js, TypeScript and Rapier collision. The current scene includes architecture, source-based lighting and materials, vegetation, interactive tree rings with audio, hold-to-play plant video, projected video and animated water.

## Local development

Use Node 24 LTS and npm:

```powershell
npm ci
npm run dev
```

Open **http://otherworld.localhost:5173/** for the private local exhibition. The .localhost address points back to this computer in Chrome and Edge; keep the development server running. The original http://127.0.0.1:5173/ address also works. Use WASD or the movement pad, drag to look, the camera menu to visit artworks, and click rings to read/listen. Hold pedestal plants to play video and release to pause at the current frame.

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
