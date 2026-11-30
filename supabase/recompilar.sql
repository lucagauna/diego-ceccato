-- Rebuild the site as soon as Diego publishes or deletes a job.
--
-- The site is static: a post reaches it only when GitHub builds it again. The schedule in
-- .github/workflows/deploy.yml is not enough, because GitHub runs schedules late and skips most of
-- them (about three runs a day, measured in November 2026). So the database asks for the build itself.
--
-- Run once in the Supabase SQL editor, after trabajos.sql. Safe to run again.
--
-- THIS REPOSITORY IS PUBLIC. The GitHub token never goes in this file: it is typed straight into the
-- SQL editor in step 2 and lives encrypted in the Supabase Vault.


-- 1. The extension that lets the database call a web address. Its functions live in the schema "net".

create extension if not exists pg_net with schema extensions;


-- 2. (Run by hand, once, with the real token in place of the placeholder. Do not save it anywhere else.)
--
-- The token is a GitHub fine-grained personal access token with:
--   Repository access: only lucagauna/diego-ceccato
--   Repository permissions: Actions → Read and write (nothing else)
-- With that it can start, cancel and re-run builds of this one repository, switch a workflow off or
-- on, and delete runs, logs, build files and caches. It cannot read or change the code, the settings
-- or the secrets. Whoever held it could stop the site from updating, not alter what it says.
-- Give it an expiry you will remember: once it expires the site quietly falls back to the schedule,
-- and the only trace is a 401 in step 6.
--
--   select vault.create_secret('PEGAR-EL-TOKEN-ACA', 'github_recompilar', 'Starts the deploy workflow of diegoceccato.com.ar');
--
-- To replace it later (a new token, or the old one expired):
--
--   select vault.update_secret((select id from vault.secrets where name = 'github_recompilar'), 'PEGAR-EL-TOKEN-NUEVO');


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
