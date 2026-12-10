-- A job's text can take up to 2000 characters (it was 600, and the form cut longer texts without notice).
--
-- Run it in the Supabase SQL editor BEFORE publishing the site version whose upload page allows
-- 2000 characters: until then, a text over 600 characters would be refused when publishing.
-- It only widens the check: no existing row changes. It is safe to run again.
-- The limit must match MAX_TEXTO in sitio/src/data/trabajos.ts (a test checks it).

alter table public.trabajos drop constraint if exists trabajos_texto_check;
alter table public.trabajos add constraint trabajos_texto_check check (char_length(texto) <= 2000);

-- Check: this must show "CHECK ((char_length(texto) <= 2000))".
select pg_get_constraintdef(oid) from pg_constraint where conname = 'trabajos_texto_check';
