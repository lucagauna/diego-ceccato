/**
 * Diego's posts as the pages use them. The file is written before every build by
 * scripts/traer-trabajos.mjs, from the database; it is not in the repository.
 */
import datos from "./trabajos.generado.json";
import { NOMBRES_PARTIDOS, PARTIDOS, slugLugar, type Partido } from "./lugares";
import type { Foto, Trabajo } from "./trabajos";

export const trabajos = datos.trabajos as Trabajo<Foto>[];

/** The jobs section is public only once there is a job to show. */
export const hayTrabajos = trabajos.length > 0;

/** The jobs a service page shows, newest first: the repairs page its own trade, the painting page every other. */
export function trabajosDe(pagina: "pintura" | "arreglos"): Trabajo<Foto>[] {
  return trabajos.filter((trabajo) => (trabajo.tipo === "arreglos") === (pagina === "arreglos"));
}

/** A page for one place: a partido, with every job in it, or a localidad, with its own jobs. */
export interface PaginaLugar {
  nombre: string;
  /** The partido of the page, or of the localidad's jobs. */
  partido: Partido;
  esPartido: boolean;
  ruta: `/${string}`;
  trabajos: Trabajo<Foto>[];
}

const rutaLugar = (nombre: string): `/${string}` => `/pintor-en-${slugLugar(nombre)}/`;
const nombresPartidos = new Set<string>(NOMBRES_PARTIDOS);

const paginasPartido: PaginaLugar[] = NOMBRES_PARTIDOS.map((partido) => ({
  nombre: partido,
  partido,
  esPartido: true,
  ruta: rutaLugar(partido),
  trabajos: trabajos.filter((trabajo) => trabajo.partido === partido),
})).filter((pagina) => pagina.trabajos.length > 0);

// A localidad named like its partido (Tigre, San Isidro…) is covered by the partido's page.
// Villa Adelina belongs to two partidos and still gets one page.
const nombresLocalidades = [...new Set(NOMBRES_PARTIDOS.flatMap((partido) => PARTIDOS[partido]))].filter((nombre) => !nombresPartidos.has(nombre));
const paginasLocalidad: PaginaLugar[] = nombresLocalidades.flatMap((nombre) => {
  const propios = trabajos.filter((trabajo) => trabajo.localidad === nombre);
  return propios.length ? [{ nombre, partido: propios[0].partido as Partido, esPartido: false, ruta: rutaLugar(nombre), trabajos: propios }] : [];
});

/**
 * The places that get a page, each partido followed by its localidades: only places with a job.
 * A place without jobs would be an empty page made only for search engines.
 */
export const paginasLugar: PaginaLugar[] = paginasPartido.flatMap((partido) => [partido, ...paginasLocalidad.filter((pagina) => pagina.partido === partido.nombre)]);

/** The place pages a job appears on: its localidad's, then its partido's. */
export function paginasDe(trabajo: Trabajo<Foto>): PaginaLugar[] {
  return paginasLugar.filter((pagina) => pagina.trabajos.includes(trabajo)).sort((a, b) => Number(a.esPartido) - Number(b.esPartido));
}
