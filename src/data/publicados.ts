/**
 * Diego's posts as the pages use them. The file is written before every build by
 * scripts/traer-trabajos.mjs, from the database; it is not in the repository.
 */
import datos from "./trabajos.generado.json";
import { ZONAS } from "./contacto";
import { slugLocalidad, type Foto, type Localidad, type Trabajo } from "./trabajos";

export const trabajos = datos.trabajos as Trabajo<Foto>[];

/** The jobs section is public only once there is a job to show. */
export const hayTrabajos = trabajos.length > 0;

/** The jobs a service page shows, newest first: the repairs page its own trade, the painting page every other. */
export function trabajosDe(pagina: "pintura" | "arreglos"): Trabajo<Foto>[] {
  return trabajos.filter((trabajo) => (trabajo.tipo === "arreglos") === (pagina === "arreglos"));
}

/** The jobs done in a localidad, newest first. */
export function trabajosEn(localidad: Localidad): Trabajo<Foto>[] {
  return trabajos.filter((trabajo) => trabajo.localidad === localidad);
}

/**
 * The localidades that get a page: only those with a job, in the order of the list.
 * A localidad without jobs would be an empty page made only for search engines.
 */
export const localidadesConTrabajos: Localidad[] = ZONAS.filter((zona) => trabajosEn(zona).length > 0);

/** The address of a localidad's page, e.g. "/pintor-en-vicente-lopez/". */
export function rutaLocalidad(localidad: Localidad): `/${string}` {
  return `/pintor-en-${slugLocalidad(localidad)}/`;
}
