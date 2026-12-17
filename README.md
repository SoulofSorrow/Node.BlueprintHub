# BlueprintHub

Share Unreal Engine graphs: copy nodes in the editor, paste them on the site, send a link.
Star, fork, discuss and collect them, edit them together, and embed them in other pages.
Built on Node.js, with our own graph viewer and editor in `public/js/viewer/`. The older viewer in
`public/vendor/graph-render/` (`?viewer=old`) is MIT-licensed; keep its `LICENSE` file with it.

See [FEATURES.md](FEATURES.md) and [CHANGELOG.md](CHANGELOG.md).

## Run locally

Needs Node 24 or newer. No database server.

```powershell
npm install
```

```powershell
npm run dev
```

Open http://localhost:3000. Data is stored in `./data`.

To change settings, copy `.env.example` to `.env`.

## Make yourself a maintainer

Register on the site, then run this on the server:

```powershell
npm run admin:promote -- you@example.com
```

The **Admin** link then appears in the header.

## Link previews and embeds

Preview cards and embed code use `BASE_URL`, so set it to the public address. Discord cannot fetch a picture
from `localhost`. Uploaded blueprint images live in `DATA_DIR/media`; copy it together with your backups.

## Google sign-in

1. In Google Cloud Console create an OAuth client of type *Web application*.
2. Add the redirect URI `<BASE_URL>/auth/google/callback`.
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env` and restart.

## Docker

Set `SECRET` (32+ characters) and `BASE_URL` in `.env`, then:

```powershell
docker compose up -d --build
```

The Docker files have not been built or tested yet. See [deploy/README.md](deploy/README.md).

## Tests

```powershell
npm test
```

```powershell
npm run typecheck
```

```powershell
npm run test:load
```

## Docs

- [User guide](docs/USER_GUIDE.md)
- [Developer guide](docs/DEV_GUIDE.md)
- [Plan](docs/PLAN.md) and [improvement ideas](docs/IMPROVEMENTS.md)
