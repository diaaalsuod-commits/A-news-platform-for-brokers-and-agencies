# content

**Purpose.** Everything the Data Operator records about projects: developers, sales contacts, areas,
projects, units, payment plans and media, with publishing and verification (SRS 4.11: FR-DAT-01 to
FR-DAT-10, UC-05). Other modules read published projects through it.

## Tables it owns

| Table                                      | What a row is                                                       |
| ------------------------------------------ | ------------------------------------------------------------------- |
| `developers`, `areas`                      | A developer; an emirate or a community                              |
| `sales_contacts`, `project_sales_contacts` | A sales manager; the projects they are assigned to                  |
| `projects`, `project_amenities`            | A project; its amenities                                            |
| `project_verifications`                    | One recorded check of a project's data                              |
| `payment_plans`, `payment_plan_milestones` | A plan; its steps, which add up to 100% (BR-02)                     |
| `units`, `unit_tag_links`                  | A unit; its tags                                                    |
| `unit_history`                             | One change of a unit's price or status; rows are only added (BR-16) |
| `media_files`                              | An image, video or document, with its source and license (BR-14)    |

## Endpoints

All are for `data_operator` only. Content is global: it belongs to no agency.

| Path under `/api/v1/content`                                             | Methods                  | What it is for                         |
| ------------------------------------------------------------------------ | ------------------------ | -------------------------------------- |
| `/developers`, `/developers/:id`                                         | GET, POST, PATCH, DELETE | Developers                             |
| `/developers/:id/logo`                                                   | GET, PUT, DELETE         | A developer's logo                     |
| `/sales-contacts`, `/sales-contacts/:id`                                 | GET, POST, PATCH         | Sales contacts and their projects      |
| `/areas`, `/areas/:id`                                                   | GET, POST, PATCH, DELETE | Emirates and communities               |
| `/projects`, `/projects/:id`                                             | GET, POST, PATCH         | Projects; a new one is a draft         |
| `/projects/needs-verification`                                           | GET                      | Projects whose last check is too old   |
| `/projects/:id/verify`, `/publish`, `/unpublish`, `/archive`, `/restore` | POST                     | Verification and status                |
| `/projects/:projectId/units`, `…/units/:unitId`                          | GET, POST, PATCH, DELETE | Units and their history                |
| `/projects/:projectId/payment-plans`, `…/:planId`                        | GET, POST, PUT, DELETE   | Payment plans                          |
| `/projects/:projectId/payment-plans/:planId/default`                     | POST                     | Makes a plan the default               |
| `/projects/:projectId/media`, `…/media/:mediaId`                         | GET, POST, PATCH, DELETE | Media; POST uploads a file             |
| `/projects/:projectId/media/:mediaId/file`                               | GET                      | The file itself                        |
| `/reference/:kind`                                                       | GET                      | The options of the forms, from `admin` |

## Folders

| Folder                 | Files                                                                                                                                       | Role                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `controllers/`         | 8 `*.controller.ts` files, one per resource                                                                                                 | HTTP only                                                                 |
| `services/`            | `area`, `developer`, `sales-contact`, `project`, `project-publishing`, `unit`, `payment-plan`, `media`, `reference-options` (`.service.ts`) | The use cases                                                             |
|                        | `publish-gate.service.ts`                                                                                                                   | Collects what is missing before publishing (FR-DAT-05)                    |
|                        | `project-read-model.service.ts`, `sales-contact-reader.service.ts`                                                                          | The public services for other modules                                     |
|                        | `ports.ts`, `errors.ts`                                                                                                                     | What content needs from `identity`; shared errors                         |
| `models/rules/`        | `area`, `developer`, `floor`, `media`, `payment-plan`, `project`, `sales-contact`, `uae-bounds`, `unit` (`.rules.ts`), `issues.ts`          | The rules, in pure TypeScript; `issues.ts` is the type of a refused field |
| `models/schema/`       | `content.schema.ts`                                                                                                                         | The tables in Drizzle                                                     |
| `models/repositories/` | `area`, `developer`, `sales-contact`, `project`, `unit`, `payment-plan`, `media` (`.repository.ts`)                                         | The SQL of each resource                                                  |
|                        | `project-read.repository.ts`                                                                                                                | The SQL of `ProjectReadModel`: published projects only                    |
| `models/seeds/`        | `content.seed.ts`                                                                                                                           | Areas, demo content and load content (D-02)                               |

## What it calls in other modules

Only through their `index.ts`:

| Module  | Service               | Why                                                                     |
| ------- | --------------------- | ----------------------------------------------------------------------- |
| `admin` | `ReferenceDataReader` | Options of the forms; whether a chosen amenity, layout or tag is active |
| `admin` | `SettingsReader`      | The stale-data threshold                                                |

It may import only `admin`. The names of operators in the unit history come from `identity` through
`OperatorNamesPort` (`services/ports.ts`), bound in `src/content-ports.module.ts`.

`ProjectReadModel` is used by `explore` and `project-query`, and `SalesContactReader` by
`project-query` (no numbers) and `contact` (the reveal).

## One request through the files

A Data Operator publishes a project: `POST /api/v1/content/projects/:id/publish`.

1. `identity`'s global guards check the session, the CSRF token and the role.
2. `controllers/projects.controller.ts` validates the id and calls the service.
3. `services/project-publishing.service.ts` opens a transaction and locks the project through
   `models/repositories/project.repository.ts`. `models/rules/project.rules.ts` says whether its status
   allows publishing.
4. `services/publish-gate.service.ts` reads the developer's status and the number of licensed images,
   and `models/rules/project.rules.ts` (`publishBlockers`) lists what is missing. If anything is, the
   answer is 422 `PUBLISH_BLOCKED` with the list, and nothing changes.
5. The repository sets the status to published in `projects` (`models/schema/content.schema.ts`).
6. After the commit, the service publishes the event `ProjectPublished`.
7. The controller returns the project. Brokers now see it through `ProjectReadModel` (BR-08).

## Tests

- `models/rules/*.rules.test.ts` and `services/media.service.test.ts`: without a database.
- `apps/api/test/content-*.e2e.test.ts`: the endpoints, publishing, restoring and races.
- `apps/api/test/project-read-model*.e2e.test.ts`: what other modules may read.
