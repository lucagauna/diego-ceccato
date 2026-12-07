/**
 * The places of the service area: each partido with its localidades.
 *
 * A job is tagged with a partido and a localidad of that partido, and each place with jobs
 * gets its own page. The localidades come from Wikipedia, EcuRed and the Tigre municipality;
 * sources disagree on a few (El Talar, Ricardo Rojas, Dique Luján, Nordelta), which are kept
 * because people search for them. supabase/lugar.sql checks the same pairs.
 *
 * Pure on purpose: the build, the pages, the upload page and the tests all import it.
 */

export const PARTIDOS = {
  "Vicente López": ["Carapachay", "Florida", "Florida Oeste", "La Lucila", "Munro", "Olivos", "Vicente López", "Villa Adelina", "Villa Martelli"],
  "San Isidro": ["Acassuso", "Beccar", "Boulogne", "Martínez", "San Isidro", "Villa Adelina"],
  "San Fernando": ["San Fernando", "Victoria", "Virreyes"],
  Tigre: ["Benavídez", "Dique Luján", "Don Torcuato", "El Talar", "General Pacheco", "Nordelta", "Ricardo Rojas", "Rincón de Milberg", "Tigre", "Troncos del Talar"],
  "Malvinas Argentinas": ["El Triángulo", "Grand Bourg", "Ingeniero Adolfo Sourdeaux", "Ingeniero Pablo Nogués", "Los Polvorines", "Tierras Altas", "Tortuguitas", "Villa de Mayo"],
} as const;

export type Partido = keyof typeof PARTIDOS;
export type Localidad = (typeof PARTIDOS)[Partido][number];

export const NOMBRES_PARTIDOS = Object.keys(PARTIDOS) as Partido[];

export interface Lugar {
  partido: Partido;
  /** Null only for an old post that named a partido with no localidad of the same name. */
  localidad: Localidad | null;
}

export function esPartido(texto: unknown): texto is Partido {
  return typeof texto === "string" && Object.hasOwn(PARTIDOS, texto);
}

export function esLocalidadDe(partido: Partido, texto: unknown): texto is Localidad {
  return (PARTIDOS[partido] as readonly unknown[]).includes(texto);
}

/** Lowercase words joined by hyphens, without accents: "Villa La Ñata" → "villa-la-nata". */
export function aSlug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** The part of a place's page address: "Vicente López" → "vicente-lopez". */
export const slugLugar = aSlug;

/**
 * The place a typed name refers to, ignoring case and accents: a partido (with its localidad of
 * the same name, if any) or a localidad that belongs to a single partido. Null when unknown or
 * ambiguous, like Villa Adelina, which is split between two partidos.
 */
export function lugarDe(texto: string): Lugar | null {
  const buscado = aSlug(texto);
  const partido = NOMBRES_PARTIDOS.find((nombre) => aSlug(nombre) === buscado);
  if (partido) return { partido, localidad: PARTIDOS[partido].find((nombre) => aSlug(nombre) === buscado) ?? null };
  const encontrados = NOMBRES_PARTIDOS.flatMap((p) => PARTIDOS[p].filter((nombre) => aSlug(nombre) === buscado).map((localidad) => ({ partido: p, localidad })));
  return encontrados.length === 1 ? encontrados[0] : null;
}
