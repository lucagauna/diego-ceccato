/**
 * Diego's posts as the pages use them. The file is written before every build by
 * scripts/traer-trabajos.mjs, from the database; it is not in the repository.
 */
import datos from "./trabajos.generado.json";
import { NOMBRES_PARTIDOS, NOMBRES_ZONAS, PARTIDOS, PARTIDOS_POR_ZONA, slugLugar, zonaDe, type Partido, type Zona } from "./lugares";
import type { Foto, Trabajo } from "./trabajos";

export const trabajos = datos.trabajos as Trabajo<Foto>[];

/** The jobs section is public only once there is a job to show. */
export const hayTrabajos = trabajos.length > 0;

/** The jobs a service page shows, newest first: the repairs page its own trade, the painting page every other. */
export function trabajosDe(pagina: "pintura" | "arreglos"): Trabajo<Foto>[] {
  return trabajos.filter((trabajo) => (trabajo.tipo === "arreglos") === (pagina === "arreglos"));
}

/** A page for one place: a zona or a partido, with every job in it, or a localidad, with its own jobs. */
export interface PaginaLugar {
  nombre: string;
  nivel: "zona" | "partido" | "localidad";
  zona: Zona;
  /** The partido of the page, or of the localidad's jobs; null on a zona's page. */
  partido: Partido | null;
  ruta: `/${string}`;
  trabajos: Trabajo<Foto>[];
}

const rutaLugar = (nombre: string): `/${string}` => `/pintor-en-${slugLugar(nombre)}/`;
const nombresPartidos = new Set<string>(NOMBRES_PARTIDOS);
const conTrabajos = (pagina: PaginaLugar) => pagina.trabajos.length > 0;

const paginasZona: PaginaLugar[] = NOMBRES_ZONAS.map((zona) => {
  const suyos: readonly Partido[] = PARTIDOS_POR_ZONA[zona];
  return { nombre: zona, nivel: "zona" as const, zona, partido: null, ruta: rutaLugar(zona), trabajos: trabajos.filter((trabajo) => trabajo.partido !== null && suyos.includes(trabajo.partido)) };
}).filter(conTrabajos);

const paginasPartido: PaginaLugar[] = NOMBRES_PARTIDOS.map((partido) => ({
  nombre: partido,
  nivel: "partido" as const,
  zona: zonaDe(partido),
  partido,
  ruta: rutaLugar(partido),
  trabajos: trabajos.filter((trabajo) => trabajo.partido === partido),
})).filter(conTrabajos);

// A localidad named like its partido (Tigre, San Isidro…) is covered by the partido's page.
// A localidad of two partidos (Villa Adelina) still gets one page.
const nombresLocalidades = [...new Set(NOMBRES_PARTIDOS.flatMap((partido) => PARTIDOS[partido]))].filter((nombre) => !nombresPartidos.has(nombre));
const paginasLocalidad: PaginaLugar[] = nombresLocalidades.flatMap((nombre) => {
  const propios = trabajos.filter((trabajo) => trabajo.localidad === nombre);
  if (!propios.length) return [];
  const partido = propios[0].partido as Partido;
  return [{ nombre, nivel: "localidad" as const, zona: zonaDe(partido), partido, ruta: rutaLugar(nombre), trabajos: propios }];
});

/**
 * The places that get a page, each zona followed by its partidos, each partido by its localidades:
 * only places with a job. A place without jobs would be an empty page made only for search engines.
 */
export const paginasLugar: PaginaLugar[] = paginasZona.flatMap((zona) => [
  zona,
  ...paginasPartido.filter((partido) => partido.zona === zona.nombre).flatMap((partido) => [partido, ...paginasLocalidad.filter((pagina) => pagina.partido === partido.nombre)]),
]);

const orden = { localidad: 0, partido: 1, zona: 2 };

/** The place pages a job appears on: its localidad's, then its partido's, then its zona's. */
export function paginasDe(trabajo: Trabajo<Foto>): PaginaLugar[] {
  return paginasLugar.filter((pagina) => pagina.trabajos.includes(trabajo)).sort((a, b) => orden[a.nivel] - orden[b.nivel]);
}
