# Verification · Gaia Stickers 1.0.0

Verified on 1 December 2026 with Python 3.13, Gunicorn 27, Node 24 and Chromium 141 on Linux. The runnable release includes the app, local vendor assets, setup/deploy files, source download and verification artifacts. No live domain or GitHub remote was created.

## Results

- **6 backend integration tests passed:** guest entry and CSRF, email login/logout, ownership-protected CRUD, revision conflicts, retry-safe creation, duplicate/delete, image normalization/rejection, manifest and app icons.
- **Browser workflow passed:** templates, layers, duplicate/delete, undo/redo, curved text, autosave/reload, six download formats, no guest project API mutations, registration and guest import, cloud/gallery reopen, save-conflict backup/reopen, offline queued account save and reconnect, offline guest editing and a 390px mobile layout.
- **Image workflow passed:** local upload and re-encoding, silhouette border/shadow, brightness/filter, crop, rotate/flip, brush, pixel eraser and local service-worker Share Target handling.
- **Real AI smoke test passed:** downloaded ISNet/WASM resources and ran background removal in Chromium. No uploaded image went to a project API or an AI server. Segmentation quality and latency depend on image/device; physical phone inference was not benchmarked.
- **Touch rotation check passed:** synthetic two-pointer gesture rotated a layer by 26.6°. Physical iOS/Android gesture behavior still merits device testing.
- **Mobile Lighthouse:** performance **97**, accessibility **100**, best practices **100**, SEO **100**. Initial canvas layout shift reduced to approximately 0.003. This is a local simulated mobile audit, not a production-origin measurement. Current Lighthouse has no separate PWA score. Manifest, service-worker activation, offline editor and Share Target behavior were tested separately.
- **WhatsApp:** inspected output is a transparent **512 × 512 WebP** below **100,000 bytes**. PNG, SVG, editable JSON and an A4 PDF also downloaded; the PDF signature was verified.
- **Python dependency audit:** no known vulnerabilities reported for the installed runtime dependencies at verification time.

## Known limits and operator setup

Google OAuth is implemented using Authlib OIDC but requires your Google client credentials and callback registration; live Google authentication was not exercised. Public TLS/DNS, Cloudflare Tunnel, Nginx and systemd configurations are supplied but were not installed on a remote Ubuntu/Pi server. Native install prompts, OS share sheets and WhatsApp pack import require the relevant platform and were not automated. Background Sync falls back to reconnect saves where unavailable. Account documents require an online authenticated session to reopen; offline guest editing is supported after the shell's first successful cache.

`npm audit` reports one upstream high-severity constrained-collection validation denial-of-service advisory in the Zod 3 dependency used by `@imgly/background-removal` (two affected package entries). Zod receives only application-defined AI configuration with scalar values and a progress function; uploaded photos and imported Fabric projects never enter that configuration validator. A scoped compatibility override keeps the SDK on its supported Zod 3 API; blindly replacing it with Zod 4 breaks the SDK. The advisory and dependency details are included in `verification/npm-audit.json`. Reassess when the upstream SDK offers a compatible fix. Browser test tooling uses its patched dependencies separately.

CSP permits generated functions required by the SDK's ndarray implementation, WASM and blob modules. User-authored scripts and remote script hosts are excluded. App-shell/assets are compressed; authentication and API responses are uncompressed and never cached. Resource limits and privacy details are documented in README.md.

## Reproduce

```bash
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
flask --app app init-db
python3 -m unittest discover -s tests -v
npm ci --ignore-scripts
npx playwright install --with-deps chromium
# Run Flask/Gunicorn on port 8000 in another terminal.
npm run test:browser
node tests/images.mjs
TEST_AI=1 node tests/images.mjs
```

The release's `verification/` folder contains test receipts, screenshots, audit data and the Lighthouse HTML report. `tools/package.py` creates the public `source.zip` and the runnable release while excluding `.env`, account databases, virtual environments and `node_modules`.
