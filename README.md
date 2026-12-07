# Sitio de Diego Ceccato

Static site for Diego Ceccato: house painting and repairs in Tigre and Zona Norte (Buenos Aires).

Built with [Astro](https://astro.build), hand-written CSS and no client-side JavaScript. All content lives in the HTML so search engines and AI crawlers can read it.

## Commands

```bash
npm install
npm run dev       # local dev server
npm run build     # static output in dist/
npm test          # checks the built HTML (run build first)
npm run verify    # build + test
```

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `PUBLIC_SITE_URL` | `https://diegoceccato.com.ar` | Public origin used for canonical URLs, sitemap, robots and structured data |
| `BASE_PATH` | `/` | Path prefix for internal links and assets (GitHub Pages project sites need `/<repo>/`) |
| `PUBLIC_PREVIEW` | unset | Set to `1` to add `noindex` and close `robots.txt` on provisional deployments |

`src/data/contacto.ts` is the single source of truth for phone, hours, service areas and the pre-filled WhatsApp message of every page.

## Deployment

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds, tests and publishes to GitHub Pages at the custom domain. The database starts the same workflow when Diego publishes or deletes a job.

## Diego's job posts

Diego publishes his finished jobs himself, and nobody reviews them.

| Piece | Where | What it does |
|---|---|---|
| Database | Supabase project `qfadhlmcuwlgpxjukanu`; schema and rules in `supabase/trabajos.sql`, the `partido` and `localidad` columns in `supabase/lugar.sql` | Table `trabajos`, public bucket `trabajos`, and the list of users who may publish |
| Upload page | `/publicar-trabajo/` (hidden: never indexed, out of the sitemap, linked from nowhere) | Sign in, pick photos, kind of job, partido grouped by zona (or "Otro lugar"), a localidad of that partido and an optional barrio, publish; also lists and deletes posts |
| Build step | `scripts/traer-trabajos.mjs`, run by `npm run build` and `npm run dev` | Reads the posts, downloads the photos into `public/img/publicados/` and writes `src/data/trabajos.generado.json` (both ignored by git) |
| Public pages | `/trabajos/`, `/trabajos/<post>/` and `/pintor-en-<zona, partido or localidad>/` | Plain HTML built from that file; no JavaScript, and nothing is loaded from the database on a visit |
| Rebuild trigger | `supabase/recompilar.sql`, run once in the SQL editor | A trigger on `trabajos` asks GitHub to run the deploy workflow when a job is published or deleted |

Things to know:

- **A post goes live on the next build**, a couple of minutes after publishing once the rebuild trigger is installed. To build by hand, run the workflow from the Actions tab.
- **The rebuild trigger needs a GitHub token**, kept encrypted in the Supabase Vault under the name `github_recompilar` and never in this repository. It is a fine-grained token for this one repository with the Actions permission only, valid for one year. It is pasted into the Vault screen (Integrations → Vault), never into the SQL editor, which keeps a history. When it expires, posts stop showing within minutes and wait for the scheduled build; replace it as step 2 of `supabase/recompilar.sql` says and check with step 6. Step 7 tells whether the trigger is installed at all.
- **A broken rebuild trigger sends an email.** On scheduled builds, the `vigilar` job of the deploy workflow fails when a job published more than 15 minutes ago started no build from the database, and GitHub emails whoever last changed the schedule in the workflow file. A build started by hand from the Actions tab counts as one started by the database, so it can hide a broken trigger until the next post. The deploy itself is not affected. The usual cause is the expired token above.
- **The schedule is only a fallback.** GitHub runs it late and skips most runs: about three a day, measured in November 2026, not one an hour.
- **The build fails if the database cannot be read.** That is on purpose: a failed read must never publish an empty section over the posts that are live. A free Supabase project pauses after a week with too little activity; restore it from the Supabase dashboard and run the workflow again.
- **GitHub switches the hourly schedule off after 60 days without activity in the repository.** Re-enable it from the Actions tab.
- **Who may publish** is a list of user ids in `private.autores`, a table the API cannot reach. Sign-ups are off in the dashboard. To add a person: create the user in Authentication → Users, then run step 5 of `supabase/trabajos.sql` with their email.
- **Only the publishable key is in the code** (`src/data/trabajos.ts`). The secret key and the database password never enter the repository.
- The jobs section is linked from the footer, listed in the sitemap and in `llms.txt` only once there is a post to show.
- **A place gets its page only while it has a job.** The zonas (Zona Norte, Zona Sur), their partidos and the localidades live in `src/data/lugares.ts`; the zona follows from the partido, so it is not stored. `/pintor-en-zona-norte/` and `/pintor-en-tigre/` show every job in the zona or partido, `/pintor-en-general-pacheco/` only that localidad's; a localidad named like its partido is covered by the partido's page. They are linked from `/pintura/`, `/trabajos/`, each job and each other, and listed in the sitemap and `llms.txt`. A page with nothing of its own would read as spam to search engines. A post from before the columns counts for a place when its barrio names it (accents and case ignored).
- **Run `supabase/lugar.sql` before publishing an upload page that asks for the partido**: that page writes the columns. The build reads every column, so it works with or without them. To add a partido or localidad, add it to `src/data/lugares.ts` (a new partido also to its zona in `PARTIDOS_POR_ZONA`) and to the check in `supabase/lugar.sql` (`tests/lugares.test.ts` fails until both match), then run the file again.
- **A post's address never changes**: it is built from the kind of job and the barrio only. The visible title adds the next bigger place ("… en El Zorzal, General Pacheco", "… en General Pacheco, Tigre").
