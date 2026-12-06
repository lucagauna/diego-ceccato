-- Rebuild the site as soon as Diego publishes or deletes a job.
--
-- The site is static: a post reaches it only when GitHub builds it again. The schedule in
-- .github/workflows/deploy.yml is not enough, because GitHub runs schedules late and skips most of
-- them (about three runs a day, measured in November 2026). So the database asks for the build itself.
--
-- Run once in the Supabase SQL editor, after trabajos.sql: not once per post. Safe to run again.
-- Step 2 is done in the dashboard, not here; step 7 tells whether everything was installed.
--
-- THIS REPOSITORY IS PUBLIC. The GitHub token never goes in this file, nor in the SQL editor, which
-- keeps a history of what it runs: it is pasted into the Vault screen in step 2 and lives encrypted there.


-- 1. The extension that lets the database call a web address. Its functions live in the schema "net".

create extension if not exists pg_net with schema extensions;


-- 2. (Nothing to run here. Done once in the dashboard.)
--
-- The token is a GitHub fine-grained personal access token with:
--   Repository access: only lucagauna/diego-ceccato
--   Repository permissions: Actions → Read and write (nothing else)
--   Expiration: one year, with a reminder in the calendar a week before it.
-- With that it can start, cancel and re-run builds of this one repository, switch a workflow off or
-- on, and delete runs, logs, build files and caches. It cannot read or change the code, the settings
-- or the secrets. Whoever held it could stop the site from updating, not alter what it says.
-- Once it expires the site falls back to the schedule, and the scheduled build fails its "vigilar"
-- job, which makes GitHub send an email (see scripts/vigilar-recompilacion.mjs).
--
-- Store it in Supabase: Integrations → Vault → Secrets → Add new secret.
--   Name: github_recompilar    Secret: the token
-- To replace it later (a new token, or the old one expired), edit that same secret on that screen.


-- 3. Ask GitHub to run the deploy workflow. Returns the number of the request, to look it up in step 6.
--
-- Security definer: the people who publish (role "authenticated") cannot read the vault, and must not.
-- Nobody but the owner may call it: it is not granted to anyone, and the schema "private" is not
-- reachable through the API.
--
-- The request leaves only after the transaction commits, so the build that follows already sees the
-- new post. While it waits (well under a second) the token sits in net.http_request_queue, a table
-- only a database login can read; the API does not expose the schema "net".

create or replace function private.pedir_recompilacion()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  token text;
begin
  select decrypted_secret into token from vault.decrypted_secrets where name = 'github_recompilar';
  if token is null then
    raise exception 'no secret named github_recompilar in the vault (see step 2 of recompilar.sql)';
  end if;

  return net.http_post(
    url := 'https://api.github.com/repos/lucagauna/diego-ceccato/actions/workflows/deploy.yml/dispatches',
    body := jsonb_build_object('ref', 'main'),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || token,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'Content-Type', 'application/json',
      -- GitHub rejects a request without a User-Agent.
      'User-Agent', 'diegoceccato-recompilar'
    ),
    timeout_milliseconds := 5000
  );
end;
$$;

revoke all on function private.pedir_recompilacion() from public;


-- 4. The trigger function. Publishing must never fail because the build could not be requested:
-- any error becomes a warning in the database log, and the scheduled build stays as the fallback.

create or replace function private.recompilar_sitio()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.pedir_recompilacion();
  return null;
exception
  when others then
    raise warning 'recompilar_sitio: the build was not requested: %', sqlerrm;
    return null;
end;
$$;

revoke all on function private.recompilar_sitio() from public;


-- 5. One request per job published, changed or deleted. A statement that touches no row asks for nothing.

drop trigger if exists recompilar_sitio on public.trabajos;

create trigger recompilar_sitio
after insert or update or delete on public.trabajos
for each row execute function private.recompilar_sitio();


-- 6. Check, without publishing anything: ask for a build by hand, wait a few seconds, read the answer.
--
--   select private.pedir_recompilacion();
--   select id, status_code, error_msg, created from net._http_response order by created desc limit 3;
--
-- status_code 200 or 204: GitHub accepted it; a run named "Deploy to GitHub Pages" appears in the Actions tab.
-- 401: the token is wrong or expired.    403: the token lacks the Actions permission.
-- 404: the token cannot see the repository.    422: the workflow lost its "workflow_dispatch" entry.
-- Answers are kept for six hours.


-- 7. Check that everything above is installed. It must return 1, 1, 2, 1. A 0 in "token" means step 2
-- is missing; any other 0 means this file was not run. It counts the secret, never shows it.

select
  (select count(*) from pg_extension where extname = 'pg_net') as pg_net,
  (select count(*) from vault.secrets where name = 'github_recompilar') as token,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'private' and p.proname in ('pedir_recompilacion', 'recompilar_sitio')) as funciones,
  (select count(*) from pg_trigger
     where tgrelid = 'public.trabajos'::regclass and tgname = 'recompilar_sitio') as disparador;
