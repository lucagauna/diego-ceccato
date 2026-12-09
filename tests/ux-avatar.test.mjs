import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { leer } from "./entorno.mjs";
import { ZONAS, HORARIO } from "../src/data/contacto.ts";

const { trabajos } = JSON.parse(await readFile(new URL("../src/data/trabajos.generado.json", import.meta.url), "utf8"));
const carpeta = new URL("../dist/_astro/", import.meta.url);
const css = (await Promise.all((await readdir(carpeta)).filter((f) => f.endsWith(".css")).map((f) => readFile(new URL(f, carpeta), "utf8")))).join("\n");
/** The declarations of every built rule whose selector includes the given class. */
const reglas = (clase) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel]) => sel.includes(clase)).map(([, , cuerpo]) => cuerpo).join(";");

/** The call link, as a regex fragment: the "+" is escaped so it means a plus sign. */
const TEL = 'href="tel:\\+5491134883317"';

test("S2: the phone bar offers a call next to WhatsApp", async () => {
  for (const ruta of ["", "pintura/", "arreglos-del-hogar/"]) {
    const barra = (await leer(ruta)).match(/<div class="barra[^"]*"[^>]*data-barra-whatsapp[^>]*>[\s\S]*?<\/div>/)?.[0] ?? "";
    const llamar = barra.match(new RegExp(`<a[^>]*${TEL}[^>]*>[\\s\\S]*?</a>`))?.[0] ?? "";
    assert.match(llamar, /Llamar/, `${ruta || "home"}: no call button in the bar`);
    assert.match(barra, /wa\.me/, `${ruta || "home"}: the bar lost WhatsApp`);
  }
});

test("S3: each job card names its service and says how many photos it opens", { skip: trabajos.length === 0 }, async () => {
  const html = await leer("trabajos/");
  const tarjetas = [...html.matchAll(/<a class="obra"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => m[1]);
  assert.equal(tarjetas.length, trabajos.length);
  trabajos.forEach((trabajo, i) => {
    const servicio = trabajo.tipo === "arreglos" ? "Arreglos del hogar" : "Pintura";
    assert.match(tarjetas[i], new RegExp(`class="obra__servicio[^"]*"[^>]*>${servicio}<`));
    const n = trabajo.fotos.length;
    assert.match(tarjetas[i], new RegExp(n === 1 ? "Ver la foto →" : `Ver las ${n} fotos →`));
  });
});

test("S4: only the brand name is written in capitals", () => {
  const conMayusculas = [...css.matchAll(/([^{}]+)\{[^{}]*text-transform:\s*uppercase[^{}]*\}/g)].map((m) => m[1].trim());
  for (const selector of conMayusculas) {
    assert.match(selector, /cabecera__marca|portada h1|\.portada\[[^\]]*\] h1|h1\[|lienzo|herramienta|armar|publicar/, `capitals left on ${selector}`);
  }
});

test("S4: important text is dark; grey stays for dates and captions", () => {
  for (const clase of [".oficio__cabeza", ".duda", ".lugar__lead", ".obras__lead", ".ultimo__texto", ".hechos dd", ".pie{", ".pie[", ".tarjeta"]) {
    assert.doesNotMatch(reglas(clase), /tinta-suave/, `${clase} is still grey`);
  }
});

test("S4: the before/after labels and the footer's legal line are as large as the body text", () => {
  for (const clase of [".antes-despues__rotulo", ".pie__legal"]) {
    assert.doesNotMatch(reglas(clase), /font-size:\s*0?\.[0-9]+rem/, `${clase} is smaller than the body text`);
  }
});

test("S5: the home shows every service area in large, linking the ones with a page", async () => {
  const html = await leer("");
  const bloque = html.match(/<section[^>]*class="zonas[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.match(bloque, /<h2[^>]*>¿Trabajo en tu zona\?<\/h2>/);
  for (const zona of ZONAS) assert.match(bloque, new RegExp(`>${zona}<`), `${zona} is missing`);
  assert.match(bloque, /<a[^>]*href="\/pintor-en-tigre\/"[^>]*>Tigre</, "Tigre has a page and must link to it");
  assert.doesNotMatch(bloque, /href="\/pintor-en-nordelta\/"/, "no link to a page that does not exist");
});

test("S6: the home introduces Diego with his logo, four seals and both buttons", async () => {
  const portada = (await leer("")).match(/<section[^>]*class="portada[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.match(portada, /<img[^>]*isotipo-dc\.svg[^>]*>/);
  assert.match(portada, /Hola, soy Diego\.<\/strong> Pinto y arreglo casas en Tigre y Zona Norte hace 30 años\./);
  const sellos = [...(portada.match(/<ul[^>]*class="sellos[\s\S]*?<\/ul>/)?.[0] ?? "").matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[1].replace(/<[^>]+>/g, "").trim());
  assert.deepEqual(sellos, ["30 años de oficio", "Trabajo solo", "Zona Norte", HORARIO]);
  assert.match(portada, /wa\.me/);
  assert.match(portada, new RegExp(`<a[^>]*${TEL}[^>]*>[\\s\\S]*?Llamar al 11 3488 3317[\\s\\S]*?</a>`));
});
