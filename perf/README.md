# Performance checks (k6)

k6 scripts for NFR-01 (the map query for the visible area under 1 s at p95 with 5,000 published
projects), NFR-02 (search suggestions under 500 ms at p95) and NFR-03 (opening a project with 500
units under 1.5 s). P8.2 reuses them.

- `map.js`: the whole of Syria, Damascus, Damascus with every filter, 1280 × 800 px views at zoom 10 to 14
  around district centres, and the two count queries. Fails if any case has p95 ≥ 1000 ms.
- `search.js`: 2- and 3-character queries in English and Arabic, digits and longer queries.
  Fails if any case has p95 ≥ 500 ms.
- `project-card.js`: the project card (the opening, NFR-03), the units pages by each sort and the unit
  card, over the projects with exactly 500 units. Fails if any case has p95 ≥ 1500 ms.
- `lib.js`: the login, the request headers (session, language, the `Accept-Encoding` Chrome sends)
  and a seeded random generator, so two runs ask for the same views.

k6 is not a repository dependency. It runs from the official image, pinned by tag and digest:

```
grafana/k6:2.4.0@sha256:d41bb79cd8de5a7ad619b53570e3712633e8bff0937010a5c6c57a4747e7a276
```

The results and the measuring method are in docs/decisions.md (2026-12-06, P5.1c; 2026-12-13,
P6.1d).

## 1. The load database

The load seed refuses any database whose name does not end in `_load`. The commands below set
`DATABASE_URL` for the current terminal only; `.env` is not changed. Use the URL from `.env` with
the database name `reih_load`.

```powershell
'CREATE DATABASE reih_load' | docker compose exec -T postgres sh -c 'psql -U $POSTGRES_USER -d $POSTGRES_DB'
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

A load database seeded before 2026-12-18 holds the areas, prices and currencies of the old market, and
the seeds do not change rows that exist: create and seed a new one before running these scripts. The
demo seed leaves the display currencies disabled, so for the `card_eur` case the Platform Admin
enables EUR first (Operations Dashboard, Currencies).

To give the broker of the k6 scripts (broker1@sandline.reih-demo.test) another password later, set
`DEMO_USER_PASSWORD` as above and run this in the same terminal, with `DATABASE_URL` on the load
database. The password is read from the environment only and is not printed; the command refuses a
database whose name does not end with `_load`:

```powershell
pnpm db:seed:load-password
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

`project-card.js` needs the ids of the 50 projects with 500 units:

```powershell
$env:PROJECT_IDS = 'SELECT string_agg(id::text, chr(44)) FROM (SELECT p.id FROM projects p JOIN units u ON u.project_id = p.id WHERE p.published_at IS NOT NULL GROUP BY p.id HAVING count(*) = 500) t' | docker compose exec -T postgres sh -c 'psql -U $POSTGRES_USER -d reih_load -At'
```

```powershell
docker run --rm --add-host app.localhost:host-gateway -e DEMO_USER_PASSWORD -e PROJECT_IDS -v "${PWD}\perf:/perf:ro" grafana/k6:2.4.0@sha256:d41bb79cd8de5a7ad619b53570e3712633e8bff0937010a5c6c57a4747e7a276 run /perf/project-card.js
```

Options, each passed with `-e NAME=value`: `ITERATIONS` (map 300, search 400, card 400), `VUS` (1),
`LANG_CODE` (en), `PERF_EMAIL` (broker1@sandline.reih-demo.test), `BASE_URL`
(https://app.localhost). The requests go through Caddy, like the browser's; Caddy's local
certificate is not checked.

## 4. Payload sizes

`map.js` reports `body_bytes`, the JSON body after decompression. To see the bytes on the wire,
copy the `reih_session` cookie from the browser's developer tools into this terminal only:

```powershell
curl.exe -sk -o NUL -w "%{size_download}`n" -H "Cookie: reih_session=$env:REIH_SESSION" "https://app.localhost/api/v1/map/projects?bbox=35.5,32.2,42.5,37.4"
```

```powershell
curl.exe -sk --compressed -o NUL -w "%{size_download}`n" -H "Cookie: reih_session=$env:REIH_SESSION" "https://app.localhost/api/v1/map/projects?bbox=35.5,32.2,42.5,37.4"
```

The first prints the uncompressed size, the second the compressed size Caddy sends.
