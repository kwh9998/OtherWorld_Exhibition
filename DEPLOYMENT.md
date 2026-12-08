# OtherWorld Exhibition deployment

Updated 2026-12-08. **Nothing uploaded or published.** Target repository: https://github.com/kwh9998/OtherWorld_Exhibition. Local project directory: `Web_Exhibition`. Local `origin` is connected to the supplied HTTPS URL. Explicit upload/publication approval and confirmation of the remaining non-MP3 asset rights are pending. The Unreal project and MCP configurations are unchanged.

## Final pre-publication review

The GitHub API reports the target as public and empty (size 0); `git ls-remote origin` returned no refs. No push or remote settings change has been performed. There are no local commits yet, so there is no committed MP3 history to upload. Known original audio blob fingerprints are also checked against the staged index and reachable history by the deployment guard. Old unreachable local object-cache copies from earlier staging are not part of a normal push.

The refreshed public build passes TypeScript, Vite and the deployment validator: **239,011,091 bytes, 801 files, 561 asset references**, no failures. The candidate Git snapshot contains **869 files / 231,856,673 bytes** before this report update; its largest file is **20,143,786 bytes**, and no file exceeds 100 MiB. Candidate path and credential-pattern scans found no private directories, MP3 files, environment/key files or apparent credentials. Pattern scanning cannot prove the absence of every possible secret. All seven private MP3s still match their original SHA-256 hashes.

Fresh Playwright MCP checks passed for both versions: all 16 ring records, all seven local tracks, unchanged Play button design, all 16 public Bandcamp links, all five plant video holds/releases, Entanglement video playback, camera switching and walking with 109 collision meshes, grounded and zero recoveries. The public browser created zero audio elements and requested zero MP3s. There were no browser/HTTP errors. Bandcamp test navigation was intercepted without requesting Bandcamp audio. A 390 x 844 mobile-emulation smoke test passed movement-pad pointer input, camera selection and popup layout with no horizontal overflow or browser/HTTP errors; this is not a physical-device certification.

Fresh local measurements: public plain-static preview transferred **25,842,464 bytes over 245 requests**, reaching model-ready in **10.95 seconds**; private compression-enabled preview transferred **9,677,727 bytes** and reached ready in **11.22 seconds**. These are local measurements only. Public CDN transfer, loading time, mobile behavior and live interactions remain to be measured after approved publication. Existing Vite large-chunk and plugin timing warnings remain; neither is a build failure.

Evidence: `artifacts/final-prepush-validation.json`, `final-prepush-browser-audio.json`, `final-prepush-browser-regression.json`, `final-prepush-mobile.json`, `final-prepush-mobile.png`, plus the refreshed build and audio-validation inventories. No visual or interaction code was changed during this final review. On this Windows shell use `npm.cmd` if PowerShell blocks `npm.ps1`; no execution-policy change is necessary.

## Two versions, one codebase

| | Local/private demonstration | Public website |
| --- | --- | --- |
| Vite mode | `local-demo` | `public` |
| Development | `npm run dev` (127.0.0.1:5173) | `npm run dev:public` (127.0.0.1:5174) |
| Production build | `npm run build:local` | `npm run build:public` or `npm run build` |
| Output | `dist-local/`, ignored by Git | `dist/`, the only deployment artifact |
| Preview | `npm run preview:local` (127.0.0.1:4176/) | `npm run preview` (127.0.0.1:4173/OtherWorld_Exhibition/) |
| Plain-static Pages simulation | Not a deployment target | `npm run preview:pages` (127.0.0.1:4174/OtherWorld_Exhibition/) |
| Existing Play audio button | Original MP3 playback | Opens https://traubeck.bandcamp.com/album/years in a new tab |
| Progress and timestamps | Original functional controls | Invisible, with layout space retained |

Vite reserves the exact mode name `local` for its environment-file convention, so the private mode is named `local-demo`. The default build is public, and unsupported modes fail rather than silently enabling audio. Query parameters cannot switch a public build to local audio. Both development and preview bind to loopback. Do not host or deploy the local build.

During verification, the plain public static server ran on port **4180** to avoid older review servers; it remains available at `http://127.0.0.1:4180/OtherWorld_Exhibition/`. The private production preview is available at `http://127.0.0.1:4176/`. `PORT` can override the plain-static server's default port, for example `$env:PORT='4180'` before `npm run preview:pages`.

The default public preview on 4173 and plain-static preview on 4174 have also been restarted with the current public mode/base path. The private development server is running on 5173.

## Original audio and Git exclusions

The seven original MP3s were **moved, not deleted**, from `public/assets/audio/` to **`private/audio/`**:

- Acer.mp3
- Alnus.mp3
- Fagus.mp3
- Fraxinus.mp3
- Juglans.mp3
- Picea.mp3
- Quercus.mp3

Their total size is 23,775,879 bytes. SHA-256 checks verify every original is byte-identical. `config/restricted-audio.json` contains only names, sizes and fingerprints, not recordings. Existing private backups remain on disk.

`.gitignore` excludes `private/`, `dist-local/`, `backups/`, all `*.mp3` and `*.mp3.*` files, dependencies, output, audit evidence, caches, keys and environment files. The MP3s had previously been staged locally, but **there are zero committed revisions, no remote and no prior upload**. They were removed from the Git index with `git rm --cached`; no committed history needs rewriting. Earlier staging can leave unreachable local Git object-cache copies; those are not reachable history and are not included by a normal Git push. Do not upload a ZIP of the entire workspace or its `.git` directory.

A clean clone deliberately has no private MP3s. Restore your private originals into `private/audio/` separately if you need the local mode. Public CI requires no private files. The local build fails if its originals are missing; it does not substitute silent audio or replacement music.

## Implementation and public safeguards

`src/assets/audioPolicy.ts` derives audio capability from the Vite mode. Shared scene, UI, geometry, materials, lighting, collision and video code remain the same.

`TreeNarration` retains the original button element, label **Play audio**, triangle icon, CSS, dimensions and position. In public mode it creates **no audio element**, assigns no MP3 source and never invokes local playback. The same button synchronously opens the exact Bandcamp album URL with `_blank` and `noopener,noreferrer`. It does not embed a Bandcamp player or download Bandcamp audio. The existing Stop audio button stays disabled. Progress/timestamp elements are invisible and inaccessible while retaining their layout space, so the Play button does not move. Local mode preserves its original play/pause/stop/seek behavior.

The local dev server serves only allowlisted private filenames at their original `/assets/audio/` URLs, with byte-range support. The local production build copies private audio into ignored `dist-local/assets/audio/`. Those copies are demonstration output, not the originals or a deployment artifact. Direct Vite filesystem access to private files, backups and local output is denied.

The public build copies no MP3s. It removes `audioUrl` from the generated tree-record metadata and regenerates its Brotli sidecar, avoiding stale audio URLs through the compressed route. Source tree records remain unchanged for the local version. All other 782 original public assets remain byte-identical; the seven moved recordings also retain their original bytes. No source CSS changed.

`npm run check:audio` and `npm run check:deployment` fail on:

- A missing or non-public build marker (`exhibition-build.json`).
- An MP3 filename, a known restricted recording even if renamed, or a recognizable MP3 payload in public output.
- Restricted MP3 URLs in generated text or decompressed Brotli/gzip metadata.
- Restricted audio filenames or known original Git blob IDs in Git's index or reachable branch/tag history.
- MP3 files left in the public source directory.

The normal deployment check additionally validates exact asset-path case, GLB headers/dependencies, source references, file sizes and accidental private/development files. The public build runs the validator automatically and exits unsuccessfully if it fails. The workflow cannot upload its artifact after that failure. No local-audio override is accepted by public mode.

## GitHub Actions and Pages

`.github/workflows/pages.yml` checks out full history so historical audio can be checked, uses Node 24 and `npm ci`, calculates the actual repository base path, runs **`npm run build:public`**, revalidates, and uploads **only `dist/`** using the Pages artifact action. It never builds or uploads `dist-local/` or `private/`.

The deploy job remains gated by both repository variables `PAGES_PUBLICATION_APPROVED=true` and `ASSET_RIGHTS_CONFIRMED=true`. It uses `actions/configure-pages@v5`, `actions/deploy-pages@v4`, the `github-pages` environment and scoped permissions. No GitHub settings, variables, remote repository, uploads or deployments have been changed remotely.

The default production base is `/OtherWorld_Exhibition/`. Actions derives it from the actual repository name, preserving capitalization. Account root sites use `/`. Override `VITE_BASE_PATH` before build/preview if necessary. The static simulation must use the same base. Runtime asset URLs, KTX2 decoder paths, baked irradiance/lighting data and both videos resolve under that base.

## Latest local verification

Both production builds pass TypeScript/Vite. The existing large-JS-chunk warning remains; no visual quality was reduced. The public validator checked **801 files / 561 authored asset references**, with no failures.

| Check | Result |
| --- | --- |
| Public build size | 239,011,091 bytes (239.01 MB) |
| Local build size | 262,787,741 bytes (262.79 MB), kept private |
| Original audio | All seven originals and local-build copies match recorded SHA-256 hashes |
| Git audio/history | Zero tracked MP3s; zero committed revisions; no remote |
| Public MP3s | Zero files, zero browser MP3 requests, zero audio elements |
| Local playback | All seven genus tracks actually played with advancing time |
| Artwork mapping | All 16 ring records opened in both modes |
| Public Play behavior | Native Play clicks for all 16 records opened the exact album URL in a separate tab; opener was null |
| Button appearance | Identical label, triangle icon, computed font, padding, border, color, dimensions and position in both versions |
| Measured Play bounds | x=618.021, y=625.979, width=128.646, height=48.667 CSS px at 1440 x 900 |
| Information UI | Maple facts/story matched between modes; original stylesheet is byte-identical |
| Public progress/timestamps | Hidden; local controls remain visible |
| Videos | All five plant holds/resumes/releases passed in both modes; projection video decoded and played in both modes |
| Navigation/collision | Camera menu, water view and WASD passed in both modes; 109 collision meshes, grounded, zero recoveries |
| Browser/HTTP errors | Zero in the successful mode and regression tests |
| Local dev private route | HTTP 206 for a 32-byte range, `audio/mpeg` |
| Public audio endpoints | MP3 requests return HTTP 404 on the public dev and plain-static preview servers |
| Negative guard tests | Rejected a renamed MP3, a local-build marker, and stale MP3 URLs in Brotli metadata |

Public Playwright testing intercepted the Bandcamp destination navigation with a minimal test page to verify the actual new-tab URL and opener isolation **without downloading any Bandcamp audio**. The source code opens the real album normally. This test does not assess Bandcamp's availability or its player.

Fresh-context startup measurements on this machine:

- Compression-enabled local preview: **9,677,727 bytes**, 245 requests, 15.61 seconds to ready.
- Plain-static public preview: **25,842,464 bytes**, 245 requests, 11.26 seconds to ready.

These are local measurements, not public website measurements or comparable speed benchmarks. The local preview has custom Brotli negotiation; plain Pages-style hosting does not run that middleware. The prior under-10-MB target remains unverified on GitHub Pages. Audio was already on demand, so removing MP3s reduces total deployed storage by about 23.78 MB but barely changes initial transfer.

Evidence: `artifacts/audio-modes-browser-validation.json`, `audio-mode-local.png`, `audio-mode-public.png`, `audio-modes-regression.json`, `audio-guard-tests.json`, `public-audio-validation.json`, and `deployment-inventory.json`. Reusable procedures: `tools/verify-audio-modes.playwright.js`, `verify-audio-modes-regression.playwright.js`, and `test-audio-guard.mjs`. The negative fixture test uses local private recordings and is not required by public CI.

Playwright initially stalled; only its verified browser process was restarted, without modifying MCP configuration. One regression attempt used outdated plant-click coordinates and timed out; recomputing visible targets from the unchanged scene resolved the test, and all five plants then passed in both modes. No application geometry, camera behavior or plant interactions were changed to accommodate the test.

## Hosting size and remaining rights

The public site fits GitHub Pages' [1 GB published-site limit and 100 GB/month soft bandwidth limit](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). Its largest file is the 20,143,786-byte Entanglement MP4, below Git's 100 MiB per-file limit. No asset exceeds the file limit. [Git LFS is not supported for Pages sites](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-git-large-file-storage).

The restricted MP3s are now excluded from the planned public release, not cleared for redistribution. No blanket rights clearance is claimed for other models, textures, graphics, branding or videos. Software licenses in `public/licenses/` do not license exhibition content. Confirm those remaining permissions before setting `ASSET_RIGHTS_CONFIRMED`. No apparent credentials were found in the previous candidate-source scan; ignored local files must remain excluded.

For a larger audience or strict under-10-MB transfer requirement, a configurable CDN/asset service would need a separately tested Brotli delivery adapter. Merely hosting `.br` sidecars on Pages does not enable the current local middleware. No alternative hosting has been configured.

## Publish only after approval

1. Review the public version at the local public preview above. Confirm redistribution rights for its remaining non-MP3 assets. Nothing will be uploaded until you approve the target repository and publication.
2. The supplied repository **kwh9998/OtherWorld_Exhibition** is already public and empty, and local `origin` is configured. Sign in directly in GitHub or Git Credential Manager when needed; do not share passwords, codes or tokens in chat. GitHub CLI is not currently installed, and no local Git author identity is configured; establish the intended author identity locally before the initial commit.
3. Recheck locally:

   ```powershell
   npm ci
   npm run build:public
   npm run check:audio
   git ls-files '*.mp3'
   git status --short
   ```

   The MP3 listing must be empty. Inspect `git diff --cached --stat` and the staged files; do not upload workspace backups, private files or local build output.
4. After explicit upload approval, commit the reviewed source and connect the chosen repository:

   ```powershell
   git add .
   git commit -m "Prepare public exhibition without restricted audio"
   git remote get-url origin
   git push -u origin main
   ```

   The remote must be `https://github.com/kwh9998/OtherWorld_Exhibition.git`. Use your normal Git credential manager. There is currently no commit. Re-run the audio/history guard after the initial commit and before pushing. The staged snapshot has been refreshed for the public/local audio split; the seven MP3s are not tracked.
5. Under GitHub **Settings > Pages > Source**, select **GitHub Actions**. After publication approval and the remaining rights review, set repository variables `PAGES_PUBLICATION_APPROVED` and `ASSET_RIGHTS_CONFIRMED` to `true`. Until both are true, the deployment job is skipped. Run **Build and deploy exhibition** on main. Later main pushes deploy while those gates remain enabled.
6. The intended URL is `https://kwh9998.github.io/OtherWorld_Exhibition/`. **It has not been deployed or verified.** After the approved deployment, use Playwright MCP against the actual URL to verify assets, navigation/collision, artwork popups, external Play links, both videos, zero MP3 requests, errors, fresh-cache transfer and loading time. Record those public results here; the measurements above must not be presented as public measurements.

Rollback uses a known-good **public-mode** commit through the same validated workflow. Do not roll back to the earlier audio-enabled preparation. Disabling the publication variable stops future deployments but does not unpublish an already live site.
