-- Each job knows its localidad, so the site can build a page per localidad with its real jobs.
--
-- Run it in the Supabase SQL editor BEFORE publishing the site version whose upload page asks
-- for the localidad: that page writes the column this file creates. It is safe to run again.


-- 1. The column. Empty means a place outside the list ("Otro lugar"), which gets no page of its own.
-- The list must match ZONAS in sitio/src/data/contacto.ts, accents included.

alter table public.trabajos add column if not exists localidad text;

alter table public.trabajos drop constraint if exists trabajos_localidad_check;
alter table public.trabajos add constraint trabajos_localidad_check check (
  localidad is null or localidad in (
    'Vicente López', 'San Isidro', 'San Fernando', 'Tigre', 'Nordelta', 'Benavídez', 'Malvinas Argentinas'
  )
);


-- 2. The jobs published before the column existed.
-- A job whose barrio is already one of the list takes it as its localidad.

update public.trabajos
set localidad = barrio
where localidad is null
  and barrio in ('Vicente López', 'San Isidro', 'San Fernando', 'Tigre', 'Nordelta', 'Benavídez', 'Malvinas Argentinas');

-- General Pacheco is part of the Tigre partido.

update public.trabajos
set localidad = 'Tigre'
where localidad is null
  and btrim(lower(barrio)) = 'general pacheco';

-- The rest were published from "Otro lugar". Look at them and, for each barrio inside the list,
-- write its localidad in place of LOCALIDAD (one of the list, exactly as written above). Example:
--
--   update public.trabajos set localidad = 'LOCALIDAD' where localidad is null and btrim(lower(barrio)) = 'el zorzal';

select id, creado, tipo, barrio, localidad
from public.trabajos
order by creado desc;
