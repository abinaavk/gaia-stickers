# Gaia Stickers

A free, open-to-all sticker studio built with Flask, Jinja, vanilla ES modules and Fabric.js. No signup or payment is needed to create, edit or export. Nature colors, light/dark themes and an adaptive bottom toolbar make it comfortable on phones and desktops.

Repository: [abinaavk/gaia-stickers](https://github.com/abinaavk/gaia-stickers) (private).

## Run locally

Use Python 3.11+ (3.13 tested). On Ubuntu/Raspberry Pi OS:

```bash
sudo apt update
sudo apt install python3 python3-venv python3-pip nginx
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python3 -c 'import secrets; print(secrets.token_hex(32))'
# Put the generated value in SECRET_KEY in .env.
flask --app app init-db
flask --app app run --port 8000
```

Open http://127.0.0.1:8000. The committed `.flaskenv` also makes port 8000 the default for `flask --app app run`; Gunicorn uses the same port through `deploy/gunicorn.conf.py`. A random development key is used if none is set; set a stable key to preserve sessions across restarts. Production refuses to start with a missing/short key. Python dependencies are pinned in `requirements.txt`. The committed `static/vendor/` assets are sufficient to run without Node or a CDN during editor startup.

## Create a sticker

1. Upload, paste, take a photo, or choose a template.
2. Select a layer to adjust it. Remove its background, add a border, type curved text, add vector motifs/emoji, or draw.
3. Export PNG, WebP, SVG, a 300 DPI A4 PDF, WhatsApp WebP, or an editable JSON backup. Web Share sends a PNG to apps when supported.

The desktop right panel appears as a bottom sheet when selecting a layer on mobile. Tap another toolbar item to close it. The Layers tool opens layer ordering, lock, duplicate and delete controls. Crop takes an equal percentage off all image edges. Erase works on image pixels; rasterize text/vector layers first. Templates replace the canvas with undo support; sticker-sheet layout repeats the current design in a 3 × 4 A4 grid. Fonts (DM Sans and DM Serif Display from Google Fonts) and built-in vector artwork are served locally.

Keyboard: Ctrl/⌘ Z undo, Shift Z redo, D duplicate, S save; Delete removes a layer; arrows nudge by 1 pixel, Shift arrows by 10. Pinch zooms the canvas, and twisting two fingers rotates the selected layer. Center snap guides do not enter exports.

## Guest privacy and saving

Guest work is re-encoded and processed only in the browser. It never enters the project API, analytics or server logs. IndexedDB saves a draft keyed to the tab's `sessionStorage` session. Reloads and same-tab login preserve it; a new tab starts a new session. Closing a browser tab removes its session key; browser storage may retain the inaccessible draft until site data is cleared. Export JSON for a durable backup. Private browsing, storage quotas or browser eviction can affect local saves.

Email accounts use Werkzeug scrypt password hashes, Flask-Login sessions and CSRF-protected forms/API writes. Passwords are 10–128 characters. On login the editor offers to import the current guest project; keeping it local does not upload it. Account projects include embedded image data, Fabric JSON and a thumbnail. The gallery supports reopen, rename, duplicate and delete. Owned endpoints return 404 for another user's project. Saves use optimistic revisions so another tab cannot silently overwrite a newer project. A conflict preserves the local draft and offers a JSON backup download before reopening the cloud version.

Offline saves queue in IndexedDB and retry on reconnection, with Background Sync where available. Queues are bound to the user ID and never sent under a different account. Web Locks coordinate the page and service worker. Offline **guests** can reopen and edit immediately after a first online visit. Reopening account documents requires an online authenticated session; account/API pages are deliberately excluded from the offline cache. Export your draft before logging out if a cloud save is still pending.

## Background removal

`@imgly/background-removal` runs its small ISNet model in the browser through ONNX/WASM. The first use downloads model/runtime chunks from `https://staticimgly.com`; the photo stays local. The SDK caches model data in browser storage. Network access and enough device memory are required on first use; processing speed depends on the device. The editor remains available without this download. This is the open-source library, with no CE.SDK trial, watermark or paid API.

The app's source is offered under AGPL-3.0-or-later to match this dependency. See `LICENSE` and `static/vendor/NOTICE.txt`; include source availability when hosting a modified build. The footer's source link can point to your public GitHub repository using `SOURCE_URL` (see deployment below).

## Google OAuth

Email login works immediately. To enable Google:

1. Create a Web application OAuth client in Google Cloud Console and configure its consent screen.
2. Add `https://stickers.gaiasentinel.online/auth/google/callback` as an authorized redirect URI (for local development also add `http://127.0.0.1:8000/auth/google/callback`).
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`, then restart.

Authlib handles OIDC discovery, state, nonce and ID-token validation. Only verified Google emails are accepted. An existing email/password account is not automatically linked by email; sign in with its password. Live Google login needs your credentials and consent configuration and is not part of automated local tests. The app does not currently provide password reset/email verification; use Google accounts where recovery is essential.

## PWA

`manifest.json` contains standalone metadata, normal and maskable icons, shortcuts and an image Share Target. `sw.js` pre-caches the anonymous editor shell and local assets, excludes authenticated/API responses and supports queued cloud saves. Dynamic export/AI libraries cache after first use; AI model caching is managed by the SDK. Service workers require HTTPS or localhost. App-shell changes require incrementing the cache version in `sw.js`.

On supported Chromium browsers the Install button appears. On iOS use Safari's **Share → Add to Home Screen**. Share Target requires an installed, activated PWA on a supporting platform (commonly Android Chromium). The worker intercepts multipart image shares locally; it never forwards them to Flask. Keep the app installed and open it once before sharing into it. iOS file share targets and Background Sync are browser dependent. Web Share falls back to a download when file sharing is unavailable.

Modern Lighthouse no longer reports a separate PWA category. Check manifest/installability and the offline workflow alongside performance/accessibility/best practices/SEO audits. See `VERIFICATION.md` for measured results rather than an assumed PWA score.

## API

Obtain a session and CSRF token with `GET /api/session`. All mutations require `X-CSRFToken`, an authenticated same-origin session cookie and JSON. Responses are `Cache-Control: no-store`.

| Method | Path | Behavior |
|---|---|---|
| GET | `/api/projects` | Newest 200 owned gallery entries |
| POST | `/api/projects` | Create `{id?, name, data, thumb?}`; UUID `id` makes creation retry-safe |
| GET | `/api/projects/<id>` | Owned document, thumbnail and revision |
| PUT | `/api/projects/<id>` | Update `{rev, name, data?, thumb?}`; 409 on stale revision |
| DELETE | `/api/projects/<id>` | Delete owned document |
| POST | `/api/projects/<id>/duplicate` | Create owned copy |

Project data: `{schema:1,width:800,height:800,canvas:<Fabric JSON>}`. Bitmaps must be embedded PNG/JPEG/WebP data URLs, each ≤10 MB and ≤4096 pixels per edge; Pillow re-encodes them and thumbnails, removing metadata. Client uploads accept at most 10 MB and re-encode to a longest edge of 1600 pixels. Canvas sizes are 64–4096; requests are capped at 24 MB and accounts at 200 projects; documents allow at most 500 objects. These protect a small Pi and are free resource limits, not paid tiers. Project errors preserve local work.

WhatsApp output is a transparent 512 × 512 WebP with 16px padding and a verified size below 100,000 bytes. Complex images reduce quality/detail until they fit. Import it through a sticker-pack app; browsers cannot directly register a WhatsApp pack. The AI array-processing dependency requires generated JavaScript functions, so the CSP permits `unsafe-eval` alongside WASM and controlled blob modules. No remote scripts or user-authored JavaScript are executed. SVG keeps vector objects, embeds bitmaps and font data; rasterized effects remain bitmaps. PDF maps an A4 sheet to 2480 × 3508 pixels at 300 DPI; source photos still depend on their original resolution and no printer-specific bleed/cut contour is implied.

## Deploy on Ubuntu / Raspberry Pi OS

Use 64-bit Raspberry Pi OS with Python 3.11+ and at least 2 GB RAM. The backend does no AI inference. Serve via **Cloudflare Tunnel → loopback Nginx → loopback Gunicorn**.

1. Clone the private repository `https://github.com/abinaavk/gaia-stickers.git` to `/opt/gaia-stickers` using an account with repository access. The repository includes `static/vendor`, the downloadable `source.zip`, and a GitHub Actions check workflow. Local `.env` files, databases, virtual environments and `node_modules` are excluded.
2. Create the service user and install the runtime:

```bash
sudo useradd --system --user-group --home /opt/gaia-stickers --shell /usr/sbin/nologin gaia
sudo chown -R gaia:gaia /opt/gaia-stickers
cd /opt/gaia-stickers
sudo -u gaia python3 -m venv .venv
sudo -u gaia .venv/bin/pip install -r requirements.txt
sudo -u gaia cp .env.example .env
# Edit .env with a strong SECRET_KEY, APP_ENV=production, TRUST_PROXY=1,
# and optional Google credentials. Set SOURCE_URL to your public source repo.
sudo chmod 600 .env
sudo -u gaia .venv/bin/flask --app app init-db
sudo cp deploy/gaia-stickers.service /etc/systemd/system/
sudo cp deploy/nginx.conf /etc/nginx/sites-available/gaia-stickers
sudo ln -s /etc/nginx/sites-available/gaia-stickers /etc/nginx/sites-enabled/gaia-stickers
sudo nginx -t
sudo systemctl daemon-reload
sudo systemctl enable --now gaia-stickers
sudo systemctl reload nginx
```

3. Install `cloudflared` from Cloudflare's official package repository for your architecture. Authenticate, create a tunnel and map DNS:

```bash
cloudflared tunnel login
cloudflared tunnel create gaia-stickers
cloudflared tunnel route dns gaia-stickers stickers.gaiasentinel.online
```

Copy `deploy/cloudflared.yml` to `/etc/cloudflared/config.yml`, substitute the tunnel UUID, and put its credentials JSON at the specified path with restrictive permissions. Install/run its system service using Cloudflare's instructions. The configuration sends this hostname to `http://127.0.0.1:8080` and rejects unmatched hostnames. Do not expose 8000 or 8080 publicly. Verify the public HTTPS origin, `/health`, secure cookies, login callback, offline reload and an export before sharing the address. The source is stored in the private GitHub repository linked above; a live domain has not been provisioned.

`TRUST_PROXY=1` is safe only with that loopback topology. Nginx replaces forwarding headers. The supplied Nginx config trusts `CF-Connecting-IP` only from the loopback tunnel and replaces the forwarded address sent to Flask, allowing per-visitor limits. Keep this listener private; see [Cloudflare HTTP headers](https://developers.cloudflare.com/fundamentals/reference/http-headers/). The default single-worker in-memory rate limiter enforces shared process limits; restarting resets them. For multiple workers/hosts use a shared limiter backend (e.g. Redis plus `redis` package) and set `RATELIMIT_STORAGE_URI`. Never enable unrestricted ProxyFix trust on a public Gunicorn port.

Back up SQLite using its online backup API or `sqlite3 instance/gaia.db '.backup /path/to/backup.db'`; do not copy only the main database while WAL writes are active. Protect backups like account data. Updates: pull source, install pinned requirements, run tests, then restart `gaia-stickers`; bump service-worker cache version for static changes. Database schema currently has an initial `create_all` command; introduce migrations before changing an existing production schema.

## Rebuild and verify

Node 22.19+ (24 tested) is only needed to rebuild vendor assets or run browser checks:

```bash
npm ci --ignore-scripts
npm run vendor
python3 tools/icons.py
python3 -m unittest discover -s tests -v
npx playwright install --with-deps chromium
# Start Flask on port 8000 in a separate terminal, then:
npm run test:browser
node tests/images.mjs
# Optional real AI model check (downloads model chunks): TEST_AI=1 node tests/images.mjs
```

`tools/vendor.mjs` bundles Fabric, jsPDF and the AI loader, copies self-hosted fonts and license notices. Browser WASM/model chunks are loaded on demand by the SDK. Python runtime dependency auditing used `pip-audit`; inspect `VERIFICATION.md` for any known dependency limitations.

Primary references: [Fabric API](https://www.fabricjs.com/api/classes/canvas/), [IMG.LY open-source background removal](https://github.com/imgly/background-removal-js), [Authlib Flask OAuth](https://docs.authlib.org/en/stable/oauth2/client/web/flask.html), [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/).
