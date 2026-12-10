import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { leer } from "./entorno.mjs";
import { PERFIL_GOOGLE } from "../src/data/contacto.ts";

const { trabajos } = JSON.parse(await readFile(new URL("../src/data/trabajos.generado.json", import.meta.url), "utf8"));
const home = await leer("");
const main = home.match(/<main[\s\S]*?<\/main>/)?.[0] ?? "";
const portada = main.match(/<section[^>]*class="portada[^"]*"[\s\S]*?<\/section>/)?.[0] ?? "";

test("the home's first screen says what Diego does without asking for a mouse", () => {
  assert.doesNotMatch(home, /Pasá el mouse/);
  assert.match(portada, /<h1[^>]*>Diego Ceccato <span[^>]*>Pintor en Tigre y Zona Norte<\/span><\/h1>/);
  assert.match(home, /<title>Diego Ceccato Pintor · Tigre y Zona Norte<\/title>/);
  // S6 of odd/tasks/ux-avatar.md moved the "30 años" sentence into Diego's introduction.
  assert.match(portada, /Mandame una foto por WhatsApp y te paso presupuesto\./);
});

test("the home's first screen has the quote button and a real photo of a finished job", () => {
  assert.match(portada, /class="pedir/, "no quote button in the first screen");
  const foto = portada.match(/<img[^>]*living-tigre[^>]*>/)?.[0];
  assert.ok(foto, "no job photo in the first screen");
  assert.match(foto, /width="\d+"/);
  assert.match(foto, /height="\d+"/);
  assert.match(foto, /alt="[^"]+"/);
  assert.doesNotMatch(foto, /loading="lazy"/, "the first screen's photo must not wait to load");
});

test("the home no longer lists the two services twice", () => {
  assert.doesNotMatch(main, /<nav class="chips"/);
  assert.equal((main.match(/class="servicio servicio--/g) ?? []).length, 2);
});

test("the home shows the three latest finished jobs and a way to see them all", { skip: trabajos.length === 0 }, () => {
  const bloque = main.match(/<section[^>]*class="recientes[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.match(bloque, /<h2[^>]*>Trabajos terminados<\/h2>/);
  const enlaces = [...bloque.matchAll(/href="\/trabajos\/([^"/]+)\/"/g)].map((m) => m[1]);
  assert.deepEqual(enlaces, trabajos.slice(0, 3).map((t) => t.slug));
  assert.match(bloque, /<a[^>]*href="\/trabajos\/"[^>]*>Ver todos los trabajos<\/a>/);
});

test("the home links to Diego's Google profile for client reviews, in a new tab", { skip: !PERFIL_GOOGLE }, () => {
  const desde = main.lastIndexOf("<a", main.indexOf(`href="${PERFIL_GOOGLE}"`));
  const enlace = desde === -1 ? "" : main.slice(desde, main.indexOf("</a>", desde) + 4);
  assert.match(enlace, />Ver opiniones de clientes en Google</);
  assert.match(enlace, /target="_blank"/);
  assert.match(enlace, /rel="noopener"/);
});

test("the painting page shows the before and after before the repair photos", async () => {
  const cuerpo = (await leer("pintura/")).split("<main")[1];
  const comparar = cuerpo.search(/class="comparar/);
  const proceso = cuerpo.search(/class="proceso/);
  assert.ok(comparar !== -1 && proceso !== -1 && comparar < proceso, `comparar ${comparar}, proceso ${proceso}`);
});

test("the hero facts give the hours as a short line that fits its column", async () => {
  for (const ruta of ["pintura/", "arreglos-del-hogar/"]) {
    const html = await leer(ruta);
    assert.match(html, /<dt[^>]*>De 8 a 17<\/dt><dd[^>]*>de lunes a viernes<\/dd>/, ruta);
  }
});
