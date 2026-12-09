/**
 * Runs before every build: brings Diego's posts from the database into the site.
 *
 * It writes src/data/trabajos.generado.json and downloads the photos into public/img/publicados/,
 * so the pages are plain HTML with their own images and a visitor never touches the database.
 *
 * If anything fails, it exits with an error and the build stops. A failed read must never
 * publish an empty section over the posts that are already live.
 */
import { mkdir, rm, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { BALDE, COMPARTIR, SUPABASE_CLAVE, SUPABASE_URL, archivoAvif, archivoCompartir, direccionFoto, medidasJpeg, prepararTrabajos } from "../src/data/trabajos.ts";

const ESPERA = 30_000;
const salidaDatos = new URL("../src/data/trabajos.generado.json", import.meta.url);
const salidaFotos = new URL("../public/img/publicados/", import.meta.url);

async function pedir(url, opciones = {}) {
  const respuesta = await fetch(url, { ...opciones, signal: AbortSignal.timeout(ESPERA) });
  if (!respuesta.ok) throw new Error(`${respuesta.status} ${respuesta.statusText} from ${url}`);
  return respuesta;
}

// Every column, so the build keeps working on a database that does not have the localidad column yet.
const filas = await (
  await pedir(`${SUPABASE_URL}/rest/v1/trabajos?select=*&order=creado.desc`, {
    headers: { apikey: SUPABASE_CLAVE, Accept: "application/json" },
  })
).json();
if (!Array.isArray(filas)) throw new Error("The database did not return a list of posts");

const pendientes = prepararTrabajos(filas);

// Start clean, so a deleted post takes its photos with it.
await rm(salidaFotos, { recursive: true, force: true });
await mkdir(salidaFotos, { recursive: true });

const trabajos = [];
for (const trabajo of pendientes) {
  const fotos = [];
  for (const { origen, archivo } of trabajo.fotos) {
    const bytes = new Uint8Array(await (await pedir(direccionFoto(origen))).arrayBuffer());
    const { ancho, alto } = medidasJpeg(bytes);
    await writeFile(new URL(archivo, salidaFotos), bytes);
    // An AVIF copy, about 60% lighter for the same look; pages serve it first and keep the JPG as fallback.
    await writeFile(new URL(archivoAvif(archivo), salidaFotos), await sharp(bytes).avif({ quality: 50 }).toBuffer());
    fotos.push({ archivo, ancho, alto });
    // WhatsApp skips a preview that is tall or heavy, so the first photo gets a wide, light copy:
    // the whole photo, never cropped, over a blurred and darkened copy of itself.
    if (fotos.length === 1) {
      const { ancho: w, alto: h } = COMPARTIR;
      const fondo = await sharp(bytes).resize(w, h, { fit: "cover" }).blur(40).modulate({ brightness: 0.55 }).toBuffer();
      const frente = await sharp(bytes).resize(w, h, { fit: "inside" }).toBuffer();
      const tarjeta = await sharp(fondo)
        .composite([{ input: frente, gravity: "center" }])
        .jpeg({ quality: 78, mozjpeg: true })
        .toBuffer();
      await writeFile(new URL(archivoCompartir(trabajo.slug), salidaFotos), tarjeta);
    }
  }
  trabajos.push({ ...trabajo, fotos });
}

await writeFile(salidaDatos, JSON.stringify({ trabajos }, null, 2) + "\n");
console.log(`[trabajos] ${trabajos.length} post(s), ${trabajos.reduce((n, t) => n + t.fotos.length, 0)} photo(s) from the "${BALDE}" bucket`);
