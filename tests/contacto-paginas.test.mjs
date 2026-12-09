import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { leer } from "./entorno.mjs";

const { trabajos } = JSON.parse(await readFile(new URL("../src/data/trabajos.generado.json", import.meta.url), "utf8"));
const conBoton = ["", "pintura/", "arreglos-del-hogar/", "cuanto-cuesta-pintar/", "pintor-en-tigre/", ...trabajos.slice(0, 1).map((t) => `trabajos/${t.slug}/`)];

const ETIQUETA = "Pedir presupuesto por WhatsApp";
const AYUDA = "Se abre WhatsApp con el mensaje listo.";

const botones = (html) => [...html.matchAll(/class="wa wa--lleno[^"]*"[^>]*>[\s\S]*?<\/svg>([^<]*)</g)].map((m) => m[1].trim());
const enlaces = (html) => html.match(/https:\/\/wa\.me\/5491134883317\?text=[^"']+/g) ?? [];

test("every WhatsApp button, the phone bar included, says the same thing", async () => {
  for (const ruta of conBoton) {
    const lista = botones(await leer(ruta));
    assert.ok(lista.length >= 2, `${ruta || "home"} should have a page button and the phone bar`);
    for (const texto of lista) assert.equal(texto, ETIQUETA, `${ruta || "home"}: "${texto}"`);
  }
});

test("each page button tells what happens when it is tapped", async () => {
  for (const ruta of conBoton) {
    const html = await leer(ruta);
    const enPagina = botones(html).length - 1; // the phone bar has no room for the help line
    const ayudas = html.split(AYUDA).length - 1;
    assert.equal(ayudas, enPagina, `${ruta || "home"}: ${ayudas} help lines for ${enPagina} page buttons`);
  }
});

test("the main button offers a phone call for people who do not use WhatsApp", async () => {
  for (const ruta of conBoton) {
    const html = await leer(ruta);
    const llamar = html.match(/¿No usás WhatsApp\? Llamá al <a[^>]*href="tel:\+5491134883317"[^>]*>11 3488 3317<\/a>/);
    assert.ok(llamar, `${ruta || "home"} has no call line under the button`);
  }
});

test("a place page's buttons, the phone bar included, name the place", async () => {
  const lista = enlaces(await leer("pintor-en-tigre/"));
  assert.ok(lista.length >= 2);
  for (const link of lista) assert.ok(link.endsWith("de%20pintura%20en%20Tigre"), `unexpected message in ${link}`);
});

test("a job page's buttons, the phone bar included, name the job", { skip: trabajos.length === 0 }, async () => {
  const [trabajo] = trabajos;
  const esperado = encodeURIComponent(`Hola Diego, vi tu trabajo "${trabajo.titulo}" y quiero pedirte un presupuesto`);
  const lista = enlaces(await leer(`trabajos/${trabajo.slug}/`));
  assert.ok(lista.length >= 2);
  for (const link of lista) assert.ok(link.endsWith(`?text=${esperado}`), `unexpected message in ${link}`);
});

test("on phones the hero hides its whole quote block, not just the button, so its help lines never float alone", async () => {
  const { readdir } = await import("node:fs/promises");
  const carpeta = new URL("../dist/_astro/", import.meta.url);
  const css = (await Promise.all((await readdir(carpeta)).filter((f) => f.endsWith(".css")).map((f) => readFile(new URL(f, carpeta), "utf8")))).join("\n");
  const telefono = [...css.matchAll(/@media\s*\((?:max-width:\s*719px|width\s*<=\s*719px)\)\s*\{([\s\S]*?)\}\s*\}/g)].map((m) => m[1]).join("\n");
  assert.match(telefono, /\.con-barra \.pedido \.pedir/, "the hero's .pedir block must hide on phones");
  assert.match(telefono, /\.con-barra \.hero \.pedir/, "the hero's .pedir block must hide on phones");
});
