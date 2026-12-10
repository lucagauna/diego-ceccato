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
/**
 * A place gets a page only with enough jobs of its own to be worth more than its parent's page:
 * pages that repeat each other with another place name are what search engines treat as thin.
 */
export const MINIMO_TRABAJOS_LUGAR = 3;
const conTrabajos = (pagina: PaginaLugar) => pagina.trabajos.length > 0;
const suficientes = (pagina: PaginaLugar) => pagina.trabajos.length >= MINIMO_TRABAJOS_LUGAR;
// A zona whose jobs all come from one partido would repeat that partido's page.
const variosPartidos = (pagina: PaginaLugar) => new Set(pagina.trabajos.map((trabajo) => trabajo.partido)).size > 1;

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

// A localidad holding every job of its partido would repeat the partido's page, which is the wider search.
const menosQueSuPartido = (pagina: PaginaLugar) => trabajos.some((trabajo) => trabajo.partido === pagina.partido && trabajo.localidad !== pagina.nombre);
const conPagina = (pagina: PaginaLugar) =>
  suficientes(pagina) && { zona: variosPartidos, partido: () => true, localidad: menosQueSuPartido }[pagina.nivel](pagina);

/**
 * The places that get a page, each zona followed by its partidos, each partido by its localidades:
 * only places with enough jobs of their own. A partido or localidad is listed even when its zona has no page.
 */
export const paginasLugar: PaginaLugar[] = paginasZona.flatMap((zona) => [
  ...(conPagina(zona) ? [zona] : []),
  ...paginasPartido
    .filter((partido) => partido.zona === zona.nombre)
    .flatMap((partido) => [partido, ...paginasLocalidad.filter((pagina) => pagina.partido === partido.nombre)])
    .filter(conPagina),
]);

/**
 * A place with jobs but no page of its own sends its address to the page that shows its jobs:
 * its partido's or zona's, else the list of jobs. A page that comes and goes as jobs are
 * published never leaves a dead link behind.
 */
export const redireccionesLugar: { ruta: `/${string}`; destino: `/${string}` }[] = [...paginasZona, ...paginasPartido, ...paginasLocalidad]
  .filter((pagina) => !paginasLugar.includes(pagina))
  .map((pagina) => {
    const partidos = new Set(pagina.trabajos.map((trabajo) => trabajo.partido));
    const candidatos = [...(partidos.size === 1 ? [...partidos] : []), pagina.zona];
    const destino = candidatos.map((nombre) => paginasLugar.find((otra) => otra.nombre === nombre)).find(Boolean);
    return { ruta: pagina.ruta, destino: destino?.ruta ?? "/trabajos/" };
  });

const orden = { localidad: 0, partido: 1, zona: 2 };

/** The place pages a job appears on: its localidad's, then its partido's, then its zona's. */
export function paginasDe(trabajo: Trabajo<Foto>): PaginaLugar[] {
  return paginasLugar.filter((pagina) => pagina.trabajos.includes(trabajo)).sort((a, b) => orden[a.nivel] - orden[b.nivel]);
}
