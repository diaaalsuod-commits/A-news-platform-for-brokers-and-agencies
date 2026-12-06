# Performance checks (k6)

k6 scripts for NFR-01 (the map query for the visible area under 1 s at p95 with 5,000 published
projects) and NFR-02 (search suggestions under 500 ms at p95). P8.2 reuses them.

- `map.js`: the whole UAE, Dubai, Dubai with every filter, 1280 × 800 px views at zoom 10 to 14
  around community centres, and the two count queries. Fails if any case has p95 ≥ 1000 ms.
- `search.js`: 2- and 3-character queries in English and Arabic, digits and longer queries.
  Fails if any case has p95 ≥ 500 ms.
- `lib.js`: the login, the request headers (session, language, the `Accept-Encoding` Chrome sends)
  and a seeded random generator, so two runs ask for the same views.

k6 is not a repository dependency. It runs from the official image, pinned by tag and digest:

```
grafana/k6:2.4.0@sha256:d41bb79cd8de5a7ad619b53570e3712633e8bff0937010a5c6c57a4747e7a276
```

The results and the measuring method are in docs/decisions.md (2026-12-06, P5.1c).

## 1. The load database

The load seed refuses any database whose name does not end in `_load`. The commands below set
`DATABASE_URL` for the current terminal only; `.env` is not changed. Use the URL from `.env` with
the database name `reih_load`.

```powershell
docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "CREATE DATABASE reih_load"'
```

```powershell
$env:DATABASE_URL = 'postgres://<user>:<password>@localhost:5432/reih_load'
```

```powershell
pnpm db:migrate
```

```powershell
pnpm db:seed:load
```

The demo seed adds the demo agencies' users, and k6 logs in as one of them. Both read the broker
password only from the environment variable `DEMO_USER_PASSWORD` (at least 10 characters). Set it
in the terminal you run them from; this asks for it without showing it:

```powershell
$env:DEMO_USER_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Broker password' -AsSecureString)).Password
```

Never write it into a file, a script or a command line, and never print it. It lasts until the
terminal closes; remove it sooner with:

```powershell
Remove-Item Env:DEMO_USER_PASSWORD
```

The seed uses ON CONFLICT DO NOTHING, so the password of users who already exist does not change.

```powershell
pnpm db:seed:demo
```

## 2. The API against the load database

From `apps/api`, in the same terminal (a `DATABASE_URL` in the environment wins over `.env`). The
web apps are not needed. Caddy must be running (`docker compose up -d`).

```powershell
node --env-file=../../.env dist/main.js
```

## 3. Run k6

Only when no other pnpm/turbo command and no Playwright run is active. From the repository root,
in a terminal where `DEMO_USER_PASSWORD` is set (`-e DEMO_USER_PASSWORD` passes it on by name, so
it is never on the command line):

```powershell
docker run --rm --add-host app.localhost:host-gateway -e DEMO_USER_PASSWORD -v "${PWD}\perf:/perf:ro" grafana/k6:2.4.0@sha256:d41bb79cd8de5a7ad619b53570e3712633e8bff0937010a5c6c57a4747e7a276 run /perf/map.js
```

```powershell
docker run --rm --add-host app.localhost:host-gateway -e DEMO_USER_PASSWORD -v "${PWD}\perf:/perf:ro" grafana/k6:2.4.0@sha256:d41bb79cd8de5a7ad619b53570e3712633e8bff0937010a5c6c57a4747e7a276 run /perf/search.js
```

Options, each passed with `-e NAME=value`: `ITERATIONS` (map 300, search 400), `VUS` (1),
`LANG_CODE` (en), `PERF_EMAIL` (broker1@sandline.reih-demo.test), `BASE_URL`
(https://app.localhost). The requests go through Caddy, like the browser's; Caddy's local
certificate is not checked.

## 4. Payload sizes

`map.js` reports `body_bytes`, the JSON body after decompression. To see the bytes on the wire,
copy the `reih_session` cookie from the browser's developer tools into this terminal only:

```powershell
curl.exe -sk -o NUL -w "%{size_download}`n" -H "Cookie: reih_session=$env:REIH_SESSION" "https://app.localhost/api/v1/map/projects?bbox=51.4,22.4,56.6,26.5"
```

```powershell
curl.exe -sk --compressed -o NUL -w "%{size_download}`n" -H "Cookie: reih_session=$env:REIH_SESSION" "https://app.localhost/api/v1/map/projects?bbox=51.4,22.4,56.6,26.5"
```

The first prints the uncompressed size, the second the compressed size Caddy sends.
