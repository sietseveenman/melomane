# melomane

Melomane (or mélomane) means a music lover. Someone with a deep passion or enthusiasm for music. It comes from French (combining the Greek melos for "song" and mania for "madness" or "compulsion")

A music player for the web, made to listen to your own music library. It's a client for a
[Navidrome](https://www.navidrome.org/) server (or any server that speaks the
[OpenSubsonic API](https://opensubsonic.netlify.app/)). You can install it as a PWA on phones, tablets
and laptops. And you can downoad albums, playlists and songs to keep listening when connection drops.

- **Works offline.** Pin albums, playlists or songs to download them to the device. The library
  stays browsable and searchable offline, and favorites you change offline are sent to the server
  once it's back.
- **One queue, every device.** The play queue is saved on the server. Press play on another device
  and it picks up where the last one stopped. The device you leave shows "Playing on …" with a
  _Take over_ button.
- **Personal or shared devices.** On a personal device the login and downloads stay until you log
  out. On a shared device they're kept for the browser session only.

## Features

- Browse and search albums, artists, playlists and favorites
- Edit your own playlists, add songs and albums to your favorites
- Queue with shuffle, repeat and reordering; _Keep playing_ adds similar songs when the queue runs
  out (Navidrome needs an agent such as Last.fm for similar songs; without one it picks by genre).
  A queue played from Downloads starts over instead, reshuffled
- Internet radio: the server's stations on a receiver with a tuning knob, with the song title and
  visualizer where the station allows it. Admins can add, test, edit and delete stations
- 8-band equaliser with presets, trim, mono and balance, for music and radio
- ReplayGain volume levelling (track or album)
- Stream and download quality per device (the server transcodes)
- Lock screen and media key controls (Media Session)
- Theming: Make it your own by customizing chassis tone, background, button, accent and display colours, film grain, relief and corner radius and more.
- Haptics (Android, iOS 18+) and synthesized UI sounds, both adjustable

## Using it

1. Open the app in a browser and sign in with the server address (such as `music.example.com`), your
   Navidrome username and your password. Tick **This is my device** on your own devices; leave it
   unticked on a shared or public computer.
2. Install it: _Add to Home Screen_ on iOS/Android, or the install button in the address bar of a
   desktop browser.
3. Pin what you want offline from an album's, playlist's or song's menu. **Downloads**
   (from the Library or Settings) plays everything on the device and is where you remove things.

The password itself is never stored. The app keeps the Subsonic token and salt, which work like a
password for the API: that's why shared devices keep it in `sessionStorage` only.

## Tech stack

- [Vue 3](https://vuejs.org/) with [Vue Router](https://router.vuejs.org/), in TypeScript. No UI
  library and no state library: the stores are plain Vue composables (`src/stores/`).
- [Vite+](https://viteplus.dev/) (`vp`) for the dev server, build, tests (Vitest), linting (Oxlint)
  and formatting
- [pnpm](https://pnpm.io/) for packages; Node.js version in `.node-version`
- Browser APIs instead of dependencies:
  - a hand-written **service worker** (`src/pwa/sw.js`) caches the app shell and cover art. A small
    Vite plugin in `vite.config.ts` adds the build's file list to it.
  - **OPFS** (the origin private file system) stores downloaded audio, with an IndexedDB fallback
    for browsers that can't write to it
  - **IndexedDB** holds the offline catalog, pins and the download index
  - **Web Audio** runs the equaliser, the scope and the synthesized UI sounds
  - **Media Session** handles the lock screen and media keys
- A typed OpenSubsonic client (`src/api/`) with token authentication

The core logic (queue, sync, offline actions, pins, favorites, history, catalog) lives in
framework-free modules with unit tests next to them (`*.test.ts`). The Vue stores do the I/O and
timing around them.

```
src/
  api/          OpenSubsonic client, login and session storage
  audio/        player engine, equaliser, ReplayGain, quality, scope tap
  catalog/      offline catalog
  offline/      downloaded audio (OPFS/IndexedDB), pins, pending server actions
  queue/        play queue model
  radio/        live stream engine, song titles, station checks
  sync/         cross-device play queue
  favorites/ history/ color/ theme/ feedback/
  stores/       reactive state around the modules above
  views/ components/ composables/
  pwa/sw.js     service worker
```

## Development

You'll need Node.js (see `.node-version`), pnpm, and a Navidrome server to sign in to.

```sh
pnpm install
pnpm dev          # dev server
pnpm dev:devices  # dev server, opening phone/tablet/desktop side by side (dev/devices.html)
pnpm test         # unit tests
pnpm check        # lint, format check and type check
pnpm build        # type check and production build into dist/
pnpm preview      # serve the production build
```

The service worker only registers in production builds, so use `pnpm build && pnpm preview` to
test offline behaviour.

Optional settings go in `.env.local` (gitignored):

| Variable                  | Used by | Purpose                                                                                             |
| ------------------------- | ------- | --------------------------------------------------------------------------------------------------- |
| `VITE_DEFAULT_SERVER_URL` | build   | Prefills the server field on the login screen, e.g. `https://music.example.com`                     |
| `NAVIDROME_URL`           | dev     | Proxies `/rest/` to this Navidrome server in `pnpm dev`, so you can test with an empty server field |
| `DEPLOY_TARGET`           | deploy  | rsync destination for `pnpm run deploy`, e.g. `me@homeserver:/srv/melomane`                         |

## Hosting

The build is a static site: `pnpm build` writes everything to `dist/`. Serve that folder from any
web server. It has no backend of its own; the browser talks to Navidrome directly.

What the web server needs to do:

- **HTTPS.** Service workers, OPFS and installing the app all need a secure context (`localhost`
  counts as secure during development). Navidrome must be on HTTPS too, or browsers will block the
  requests as mixed content.
- **SPA fallback.** Serve `index.html` for any path it doesn't know, so links like `/album/123`
  work when opened directly.
- **Don't cache `sw.js` or `index.html`**, so new deploys reach people. The other build files have
  hashed names and can be cached forever.

The app and Navidrome can live on different domains: Navidrome allows cross-origin requests. You
can also put them on one domain by proxying `/rest/` to Navidrome; people then leave the server
field empty when signing in.

### Example: Caddy

```caddyfile
music.example.com {
	root * /srv/melomane

	# Optional: Navidrome on the same domain (leave the server field empty when signing in)
	reverse_proxy /rest/* localhost:4533

	@nocache path /sw.js /index.html /
	header @nocache Cache-Control "no-cache"
	header /assets/* Cache-Control "public, max-age=31536000, immutable"

	try_files {path} /index.html
	file_server
}
```

### Example: nginx

```nginx
server {
    listen 443 ssl;
    server_name music.example.com;
    root /srv/melomane;

    # Optional: Navidrome on the same domain
    location /rest/ {
        proxy_pass http://localhost:4533;
    }

    location = /sw.js      { add_header Cache-Control "no-cache"; }
    location = /index.html { add_header Cache-Control "no-cache"; }
    location /assets/      { add_header Cache-Control "public, max-age=31536000, immutable"; }

    location / {
        try_files $uri /index.html;
    }
}
```

### Deploying with rsync

`pnpm run deploy` builds the app and copies `dist/` to `DEPLOY_TARGET` over SSH with rsync. It puts
the new files in place all at once at the end, then removes the old build's files, so nobody loads
a half-uploaded build.

Releases use [semantic versioning](https://semver.org): the version lives in `package.json`. Bump the
**major** version for changes that break things for users (stored data or settings migrated or
reset, dropped device support), **minor** for new features and **patch** for fixes:

```sh
echo 'DEPLOY_TARGET=me@homeserver:/srv/melomane' >> .env.local
pnpm version minor        # 1.3.0 → 1.4.0: bumps package.json, commits and tags v1.4.0
pnpm run deploy           # refuses uncommitted changes
```

Any other static host (a bucket behind a CDN, Netlify, Cloudflare Pages and the like) works too,
as long as you set up the SPA fallback and the cache headers described above.

## License

[0BSD](LICENSE): do what you like with it. The wood textures are scans by
[Poly Haven](https://polyhaven.com) (CC0).
