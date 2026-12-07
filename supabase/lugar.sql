-- Each job knows its partido and its localidad, so the site can build a page per place with its real jobs.
--
-- Run it in the Supabase SQL editor BEFORE publishing the site version whose upload page asks
-- for them: that page writes the columns this file creates. It is safe to run again.


-- 1. The columns. Both empty means a place outside the list ("Otro lugar"), which gets no page.
-- The pairs must match PARTIDOS in sitio/src/data/lugares.ts, accents included (a test checks it).

alter table public.trabajos add column if not exists partido text;
alter table public.trabajos add column if not exists localidad text;

alter table public.trabajos drop constraint if exists trabajos_localidad_check;
alter table public.trabajos drop constraint if exists trabajos_lugar_check;
alter table public.trabajos add constraint trabajos_lugar_check check (
  (partido is null and localidad is null)
  or (localidad is null and partido in ('Vicente López', 'San Isidro', 'San Fernando', 'Tigre', 'Malvinas Argentinas'))
  -- Both present here, so the comparison is never NULL: a NULL would let any row through a check.
  or (partido is not null and localidad is not null and (partido, localidad) in (
    ('Vicente López', 'Carapachay'),
    ('Vicente López', 'Florida'),
    ('Vicente López', 'Florida Oeste'),
    ('Vicente López', 'La Lucila'),
    ('Vicente López', 'Munro'),
    ('Vicente López', 'Olivos'),
    ('Vicente López', 'Vicente López'),
    ('Vicente López', 'Villa Adelina'),
    ('Vicente López', 'Villa Martelli'),
    ('San Isidro', 'Acassuso'),
    ('San Isidro', 'Beccar'),
    ('San Isidro', 'Boulogne'),
    ('San Isidro', 'Martínez'),
    ('San Isidro', 'San Isidro'),
    ('San Isidro', 'Villa Adelina'),
    ('San Fernando', 'San Fernando'),
    ('San Fernando', 'Victoria'),
    ('San Fernando', 'Virreyes'),
    ('Tigre', 'Benavídez'),
    ('Tigre', 'Dique Luján'),
    ('Tigre', 'Don Torcuato'),
    ('Tigre', 'El Talar'),
    ('Tigre', 'General Pacheco'),
    ('Tigre', 'Nordelta'),
    ('Tigre', 'Ricardo Rojas'),
    ('Tigre', 'Rincón de Milberg'),
    ('Tigre', 'Tigre'),
    ('Tigre', 'Troncos del Talar'),
    ('Malvinas Argentinas', 'El Triángulo'),
    ('Malvinas Argentinas', 'Grand Bourg'),
    ('Malvinas Argentinas', 'Ingeniero Adolfo Sourdeaux'),
    ('Malvinas Argentinas', 'Ingeniero Pablo Nogués'),
    ('Malvinas Argentinas', 'Los Polvorines'),
    ('Malvinas Argentinas', 'Tierras Altas'),
    ('Malvinas Argentinas', 'Tortuguitas'),
    ('Malvinas Argentinas', 'Villa de Mayo')
  ))
);


-- 2. The jobs published before the columns existed.
-- The site already reads a barrio that names a partido or a localidad (Nordelta, General Pacheco…)
-- as that place, so only the barrios outside the list need a hand. For each one, write the pair:
--
--   update public.trabajos set partido = 'Tigre', localidad = 'General Pacheco'
--   where partido is null and btrim(lower(barrio)) = 'el zorzal';

select id, creado, tipo, barrio, partido, localidad
from public.trabajos
order by creado desc;
