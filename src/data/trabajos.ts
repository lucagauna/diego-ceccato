/**
 * Diego's job posts: where they live and how a database row becomes a post on the site.
 *
 * Pure on purpose, with no Astro or browser API: the build script, the pages, the upload page
 * and the tests all import it.
 */

import { aSlug, esLocalidadDe, esPartido, lugarDe, type Localidad, type Partido } from "./lugares.ts";

/** The Supabase project. Both values are public by design; the database's own rules do the protecting. */
export const SUPABASE_URL = "https://qfadhlmcuwlgpxjukanu.supabase.co";
export const SUPABASE_CLAVE = "sb_publishable_7y7E_Muep0zEmFnc1JTOtA_xgYCSZW5";

/** The storage bucket with the photos. */
export const BALDE = "trabajos";

/** Longest side of an uploaded photo, in pixels. */
export const LADO_MAXIMO = 1600;

export const MAX_FOTOS = 10;

/** Size of the picture shown when a job is shared: the wide card WhatsApp and Facebook expect. */
export const COMPARTIR = { ancho: 1200, alto: 630 } as const;

/** File of a job's share picture, cut from its first photo at build time. */
export function archivoCompartir(slug: string): string {
  return `${slug}-compartir.jpg`;
}
export const MAX_TEXTO = 2000;

/** The lengths at which the upload form cut a text: the old limit of 600 and the current one. */
const LARGOS_CORTADOS = [600, MAX_TEXTO];

/**
 * A job's text without the unfinished sentence the form cut: a text exactly at a cut length that
 * does not end a sentence loses its last part. Any other text is kept whole.
 */
export function textoCompleto(texto: string): string {
  const cuerpo = texto.trim();
  if (!LARGOS_CORTADOS.includes(texto.length) || /[.!?…)]$/.test(cuerpo)) return cuerpo;
  const fin = Math.max(...[".", "!", "?", "…"].map((signo) => cuerpo.lastIndexOf(signo)));
  return fin > 0 ? cuerpo.slice(0, fin + 1) : cuerpo;
}

/** A job's text as paragraphs to show, without a cut sentence. */
export function parrafosCompletos(texto: string): string[] {
  return textoCompleto(texto)
    .split(/\n\s*\n/)
    .map((parrafo) => parrafo.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** The kinds of job, as the database stores them, with the words that open a post's title. */
export const TIPOS = {
  interiores: "Pintura de interiores",
  exteriores: "Pintura de exteriores y frentes",
  "hierro-madera": "Pintura de hierro y madera",
  "grietas-humedad": "Reparación de grietas y humedad",
  arreglos: "Arreglos del hogar",
} as const;

export type Tipo = keyof typeof TIPOS;


/** A row of the `trabajos` table, as the database returns it. */
export interface Fila {
  id: string;
  creado: string;
  tipo: Tipo;
  barrio: string;
  /** One of PARTIDOS, or null for a place outside the list. Missing on rows from before the column existed. */
  partido?: string | null;
  /** A localidad of that partido. */
  localidad?: string | null;
  texto: string;
  /** Paths inside the bucket, in the order they are shown. */
  fotos: string[];
}

/** A photo of a post, before it is downloaded: where it comes from and the file it becomes on the site. */
export interface FotoPendiente {
  origen: string;
  archivo: string;
}

/** A post ready for the site, except for the size of its photos, which is only known once downloaded. */
export interface Trabajo<F = FotoPendiente> {
  id: string;
  slug: string;
  titulo: string;
  tipo: Tipo;
  barrio: string;
  partido: Partido | null;
  localidad: Localidad | null;
  texto: string;
  fecha: string;
  fechaLarga: string;
  fotos: F[];
}

/** A photo as the pages use it. */
/** The lighter AVIF copy of a job photo, next to its JPG. */
export function archivoAvif(archivo: string): string {
  return archivo.replace(/\.jpg$/, ".avif");
}

export interface Foto {
  archivo: string;
  ancho: number;
  alto: number;
}

/**
 * "Pintura de interiores en El Zorzal, General Pacheco", "… en General Pacheco, Tigre":
 * after the barrio comes the next bigger place that is not the same name.
 */
export function tituloDe(tipo: Tipo, barrio: string, partido: string | null = null, localidad: string | null = null): string {
  const siguiente = localidad && localidad !== barrio ? localidad : partido && partido !== barrio ? partido : null;
  return `${TIPOS[tipo]} en ${siguiente ? `${barrio}, ${siguiente}` : barrio}`;
}

/** Longest description search engines show whole. */
const LARGO_DESCRIPCION = 160;

/**
 * A job's description for search engines: its title (with the place), Diego's text or the date,
 * and the quote when it fits. A long text is cut on a word, so the place is never the part lost.
 */
export function descripcionDe(titulo: string, texto: string, fecha: string): string {
  const cuerpo = texto.replace(/\s+/g, " ").trim().replace(/[.\s]+$/, "") || `Fotos del trabajo terminado, ${fecha}`;
  const completa = `${titulo}. ${cuerpo}.`;
  const conPresupuesto = `${completa} Presupuesto por WhatsApp.`;
  if (conPresupuesto.length <= LARGO_DESCRIPCION) return conPresupuesto;
  if (completa.length <= LARGO_DESCRIPCION) return completa;
  const corte = completa.slice(0, LARGO_DESCRIPCION).replace(/[\s,.;:]+\S*$/, "");
  return `${corte}…`;
}

/**
 * The partido and localidad of a row: the ones Diego picked or, on a row from before he could
 * pick them, the place its barrio names. A pair the site does not know throws.
 */
function lugarDeFila(fila: Fila, barrio: string): { partido: Partido | null; localidad: Localidad | null } {
  if (fila.partido == null) {
    if (fila.localidad != null) throw new Error(`Localidad without partido in post ${fila.id}`);
    return lugarDe(barrio) ?? { partido: null, localidad: null };
  }
  if (!esPartido(fila.partido)) throw new Error(`Unknown partido in post ${fila.id}`);
  if (fila.localidad != null && !esLocalidadDe(fila.partido, fila.localidad)) throw new Error(`Unknown localidad in post ${fila.id}`);
  return { partido: fila.partido, localidad: fila.localidad ?? null };
}

export function limpiarBarrio(barrio: string): string {
  return barrio.trim().replace(/\s+/g, " ");
}

/** Only a place name. Digits are refused so a street number never gets published; the database checks the same. */
export function barrioValido(barrio: string): boolean {
  const limpio = limpiarBarrio(barrio);
  return limpio.length >= 2 && limpio.length <= 40 && !/[0-9]/.test(limpio);
}

const formatoFecha = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Argentina/Buenos_Aires" });

/** "18 de noviembre de 2026", on Diego's clock rather than the server's. */
export function fechaLarga(fecha: string): string {
  return formatoFecha.format(new Date(fecha));
}

/** The size a photo is shrunk to before upload: never enlarged, never reshaped. */
export function tamanoReducido(ancho: number, alto: number, ladoMaximo: number = LADO_MAXIMO): { ancho: number; alto: number } {
  const factor = Math.min(1, ladoMaximo / Math.max(ancho, alto));
  return { ancho: Math.round(ancho * factor), alto: Math.round(alto * factor) };
}

/** What a photo path looks like: <user id>/<photo id>.jpg. The database enforces the same shape. */
const RUTA_FOTO = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/;

/** The public address of a photo in the bucket. Anything that is not a photo path is refused, never fetched. */
export function direccionFoto(ruta: string): string {
  if (!RUTA_FOTO.test(ruta)) throw new Error(`Not a photo of the bucket: ${ruta}`);
  return `${SUPABASE_URL}/storage/v1/object/public/${BALDE}/${ruta}`;
}

/**
 * Turn the rows into posts, newest first. A row the site does not understand throws:
 * the build must stop rather than publish something broken.
 */
export function prepararTrabajos(filas: Fila[]): Trabajo[] {
  return [...filas]
    .sort((a, b) => b.creado.localeCompare(a.creado))
    .map((fila) => {
      if (!(fila.tipo in TIPOS)) throw new Error(`Unknown kind of job "${fila.tipo}" in post ${fila.id}`);
      if (!barrioValido(fila.barrio)) throw new Error(`Invalid neighbourhood in post ${fila.id}`);
      if (fila.fotos.length < 1 || fila.fotos.length > MAX_FOTOS) throw new Error(`Post ${fila.id} has ${fila.fotos.length} photos`);
      const barrio = limpiarBarrio(fila.barrio);
      const { partido, localidad } = lugarDeFila(fila, barrio);
      const titulo = tituloDe(fila.tipo, barrio, partido, localidad);
      // Built from the kind of job and the barrio only, so adding the localidad to the title
      // never moves a post that was already shared. The start of the id keeps it unique.
      const slug = `${aSlug(tituloDe(fila.tipo, barrio))}-${fila.id.slice(0, 8)}`;
      return {
        id: fila.id,
        slug,
        titulo,
        tipo: fila.tipo,
        barrio,
        partido,
        localidad,
        texto: textoCompleto(fila.texto),
        fecha: fila.creado,
        fechaLarga: fechaLarga(fila.creado),
        fotos: fila.fotos.map((origen, i) => {
          direccionFoto(origen);
          return { origen, archivo: `${slug}-${i + 1}.jpg` };
        }),
      };
    });
}

/** Width and height of a JPEG, read from its frame header. Throws if the bytes are not a JPEG. */
export function medidasJpeg(bytes: Uint8Array): { ancho: number; alto: number } {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error("Not a JPEG");
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) throw new Error("Broken JPEG");
    const marca = bytes[i + 1];
    const largo = (bytes[i + 2] << 8) | bytes[i + 3];
    // The frame headers (SOF0 to SOF15) carry the size; C4, C8 and CC are other tables in the same range.
    if (marca >= 0xc0 && marca <= 0xcf && marca !== 0xc4 && marca !== 0xc8 && marca !== 0xcc) {
      return { alto: (bytes[i + 5] << 8) | bytes[i + 6], ancho: (bytes[i + 7] << 8) | bytes[i + 8] };
    }
    i += 2 + largo;
  }
  throw new Error("JPEG without a frame header");
}
