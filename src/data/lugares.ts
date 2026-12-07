/**
 * The places of the service area: each zona with its partidos, each partido with its localidades.
 *
 * A job is tagged with a partido and a localidad of that partido, and each place with jobs
 * gets its own page. The zonas and localidades come from Wikipedia (the Zona Norte and Zona Sur
 * pages and each partido's), EcuRed and the Tigre municipality. Where sources disagree, or a
 * partido has no official localidades (San Martín, José C. Paz), the names people search for are
 * kept. A few localidades belong to two partidos (Villa Adelina, Gerli, San José, Canning, San
 * Francisco Solano); Malvinas Argentinas of Almirante Brown is left out because a partido has that
 * name. supabase/lugar.sql checks the same pairs.
 *
 * Pure on purpose: the build, the pages, the upload page and the tests all import it.
 */

export const PARTIDOS = {
  "Vicente López": ["Carapachay", "Florida", "Florida Oeste", "La Lucila", "Munro", "Olivos", "Vicente López", "Villa Adelina", "Villa Martelli"],
  "San Isidro": ["Acassuso", "Beccar", "Boulogne", "Martínez", "San Isidro", "Villa Adelina"],
  "San Fernando": ["San Fernando", "Victoria", "Virreyes"],
  Tigre: ["Benavídez", "Dique Luján", "Don Torcuato", "El Talar", "General Pacheco", "Nordelta", "Ricardo Rojas", "Rincón de Milberg", "Tigre", "Troncos del Talar"],
  "Malvinas Argentinas": ["El Triángulo", "Grand Bourg", "Ingeniero Adolfo Sourdeaux", "Ingeniero Pablo Nogués", "Los Polvorines", "Tierras Altas", "Tortuguitas", "Villa de Mayo"],
  Escobar: ["Belén de Escobar", "El Cazador", "Garín", "Ingeniero Maschwitz", "Loma Verde", "Maquinista Savio", "Matheu"],
  "José C. Paz": ["José C. Paz"],
  Pilar: ["Champagnat", "Del Viso", "Fátima", "La Lonja", "Luis Lagomarsino", "Manuel Alberti", "Manzanares", "Manzone", "Pilar", "Pilar Sur", "Presidente Derqui", "Villa Astolfi", "Villa Rosa", "Zelaya"],
  "San Martín": ["Billinghurst", "Ciudad Jardín El Libertador", "José León Suárez", "San Andrés", "San Martín", "Villa Ballester", "Villa Bonich", "Villa Chacabuco", "Villa Libertad", "Villa Lynch", "Villa Maipú", "Villa Monteagudo"],
  "San Miguel": ["Bella Vista", "Campo de Mayo", "Muñiz", "San Miguel", "Santa María"],
  "Almirante Brown": ["Adrogué", "Burzaco", "Claypole", "Don Orione", "Glew", "José Mármol", "Longchamps", "Ministro Rivadavia", "Rafael Calzada", "San Francisco de Asís", "San Francisco Solano", "San José"],
  Avellaneda: ["Avellaneda", "Dock Sud", "Gerli", "Piñeyro", "Sarandí", "Villa Domínico", "Wilde"],
  Berazategui: ["Berazategui", "El Pato", "Hudson", "Juan María Gutiérrez", "Pereyra", "Plátanos", "Ranelagh", "Sourigues", "Villa España"],
  "Esteban Echeverría": ["9 de Abril", "Canning", "El Jagüel", "Luis Guillón", "Monte Grande"],
  Ezeiza: ["Canning", "Carlos Spegazzini", "Ezeiza", "La Unión", "Tristán Suárez"],
  "Florencio Varela": ["Bosques", "Estanislao Zeballos", "Florencio Varela", "Gobernador Costa", "Ingeniero Allan", "La Capilla", "Villa Brown", "Villa San Luis", "Villa Santa Rosa", "Villa Vatteone"],
  Lanús: ["Gerli", "Lanús", "Lanús Este", "Lanús Oeste", "Monte Chingolo", "Remedios de Escalada", "Valentín Alsina"],
  "Lomas de Zamora": ["Banfield", "Ingeniero Budge", "Llavallol", "Lomas de Zamora", "Parque Barón", "San José", "Santa Catalina", "Santa Marta", "Temperley", "Turdera", "Villa Albertina", "Villa Centenario", "Villa Fiorito", "Villa Lamadrid"],
  "Presidente Perón": ["Guernica"],
  Quilmes: ["Bernal", "Bernal Oeste", "Don Bosco", "Ezpeleta", "Ezpeleta Oeste", "Quilmes", "Quilmes Oeste", "San Francisco Solano", "Villa La Florida"],
  "San Vicente": ["Alejandro Korn", "Domselaar", "San Vicente"],
} as const;

export type Partido = keyof typeof PARTIDOS;

/** The zonas of the Gran Buenos Aires and their partidos. A partido is in exactly one zona. */
export const PARTIDOS_POR_ZONA = {
  "Zona Norte": ["Escobar", "José C. Paz", "Malvinas Argentinas", "Pilar", "San Fernando", "San Isidro", "San Martín", "San Miguel", "Tigre", "Vicente López"],
  "Zona Sur": ["Almirante Brown", "Avellaneda", "Berazategui", "Esteban Echeverría", "Ezeiza", "Florencio Varela", "Lanús", "Lomas de Zamora", "Presidente Perón", "Quilmes", "San Vicente"],
} as const satisfies Record<string, readonly Partido[]>;

export type Zona = keyof typeof PARTIDOS_POR_ZONA;

export const NOMBRES_ZONAS = Object.keys(PARTIDOS_POR_ZONA) as Zona[];

/** The zona a partido is in. */
export function zonaDe(partido: Partido): Zona {
  const zona = NOMBRES_ZONAS.find((nombre) => (PARTIDOS_POR_ZONA[nombre] as readonly Partido[]).includes(partido));
  if (!zona) throw new Error(`Partido without zona: ${partido}`);
  return zona;
}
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
