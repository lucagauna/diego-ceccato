import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { BASE, RAIZ, leer, existe, comoHtml } from "./entorno.mjs";

/** A page per localidad, built only while it has a job: what the build brought decides which. */
const { trabajos } = JSON.parse(await readFile(new URL("../src/data/trabajos.generado.json", import.meta.url), "utf8"));
const ZONAS = ["Vicente López", "San Isidro", "San Fernando", "Tigre", "Nordelta", "Benavídez", "Malvinas Argentinas"];

const slug = (texto) =>
  texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
const rutaDe = (localidad) => `pintor-en-${slug(localidad)}/`;
const deLocalidad = (localidad) => trabajos.filter((trabajo) => trabajo.localidad === localidad);
const conTrabajos = ZONAS.filter((zona) => deLocalidad(zona).length > 0);
const sinTrabajos = ZONAS.filter((zona) => deLocalidad(zona).length === 0);

const scripts = (html) => [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];

test("each localidad with a job has its own page, titled for the search, linking to its jobs and only those", async () => {
  for (const localidad of conTrabajos) {
    const ruta = rutaDe(localidad);
    assert.ok(await existe(ruta), `dist/${ruta}index.html is missing`);
    const html = await leer(ruta);
    assert.match(html, new RegExp(`<title>Pintor en ${comoHtml(localidad)} · Diego Ceccato</title>`));
    assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1);
    assert.ok(html.includes(`>Pintor en ${comoHtml(localidad)}</h1>`), `${ruta} h1 does not name the localidad`);
    assert.match(html, new RegExp(`<link rel="canonical" href="${RAIZ}/${ruta}"`));
    for (const trabajo of deLocalidad(localidad)) {
      assert.ok(html.includes(`href="${BASE}trabajos/${trabajo.slug}/"`), `${ruta} does not link to ${trabajo.slug}`);
      assert.ok(html.includes(comoHtml(trabajo.titulo)), `${ruta} does not name ${trabajo.slug}`);
    }
    for (const trabajo of trabajos.filter((t) => t.localidad !== localidad)) {
      assert.ok(!html.includes(`trabajos/${trabajo.slug}/`), `${ruta} shows ${trabajo.slug}, of another place`);
    }
    assert.match(html, /href="https:\/\/wa\.me\//, `${ruta} has no way to ask for a quote`);
    for (const [attrs] of scripts(html).map(([, a]) => [a])) assert.match(attrs, /type="application\/ld\+json"/, `unexpected script on ${ruta}`);
    const negocio = scripts(html).map(([, , cuerpo]) => JSON.parse(cuerpo)).find((d) => d["@type"] === "HousePainter");
    assert.ok(negocio, `${ruta} has no HousePainter data`);
  }
});

test("a localidad without jobs gets no page, so there is never an empty page made for the search", async () => {
  for (const localidad of sinTrabajos) assert.equal(await existe(rutaDe(localidad)), false, `${rutaDe(localidad)} was built without jobs`);
});

test("the sitemap and llms.txt list exactly the localidad pages that exist", async () => {
  const mapa = await leer("sitemap-0.xml");
  const llms = await leer("llms.txt");
  for (const localidad of conTrabajos) {
    assert.ok(mapa.includes(`<loc>${RAIZ}/${rutaDe(localidad)}</loc>`), `sitemap lacks ${rutaDe(localidad)}`);
    assert.ok(llms.includes(`${RAIZ}/${rutaDe(localidad)}`), `llms.txt lacks ${rutaDe(localidad)}`);
  }
  for (const localidad of sinTrabajos) {
    assert.ok(!mapa.includes(rutaDe(localidad)), `sitemap lists the empty ${rutaDe(localidad)}`);
    assert.ok(!llms.includes(rutaDe(localidad)), `llms.txt lists the empty ${rutaDe(localidad)}`);
  }
});

test("the painting page, the list of jobs and each job link to the localidad pages that exist", async () => {
  for (const pagina of ["pintura/", "trabajos/"]) {
    const html = await leer(pagina);
    for (const localidad of conTrabajos) assert.ok(html.includes(`href="${BASE}${rutaDe(localidad)}"`), `${pagina} does not link to ${rutaDe(localidad)}`);
    for (const localidad of sinTrabajos) assert.ok(!html.includes(rutaDe(localidad)), `${pagina} links to the empty ${rutaDe(localidad)}`);
  }
  for (const trabajo of trabajos) {
    const html = await leer(`trabajos/${trabajo.slug}/`);
    if (trabajo.localidad) assert.ok(html.includes(`href="${BASE}${rutaDe(trabajo.localidad)}"`), `${trabajo.slug} does not link to its localidad`);
    else assert.doesNotMatch(html, /href="[^"]*pintor-en-/, `${trabajo.slug} links to a localidad it does not have`);
  }
});
