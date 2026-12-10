import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { BASE, RAIZ, leer, existe, comoHtml } from "./entorno.mjs";
import { PARTIDOS, PARTIDOS_POR_ZONA } from "../src/data/lugares.ts";

/** A page per zona, per partido and per localidad, built only while it has a job: what the build brought decides which. */
const { trabajos } = JSON.parse(await readFile(new URL("../src/data/trabajos.generado.json", import.meta.url), "utf8"));

const slug = (texto) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
const rutaDe = (nombre) => `pintor-en-${slug(nombre)}/`;

const partidos = Object.keys(PARTIDOS);
// A localidad named like its partido is covered by the partido's page.
const localidades = [...new Set(Object.values(PARTIDOS).flat())].filter((nombre) => !partidos.includes(nombre));

/** Every place that should have a page, with the jobs it must show. */
const esperadas = [
  ...Object.entries(PARTIDOS_POR_ZONA).map(([nombre, suyos]) => ({ nombre, propios: trabajos.filter((t) => suyos.includes(t.partido)) })),
  ...partidos.map((nombre) => ({ nombre, propios: trabajos.filter((t) => t.partido === nombre) })),
  ...localidades.map((nombre) => ({ nombre, propios: trabajos.filter((t) => t.localidad === nombre) })),
];
const conTrabajos = esperadas.filter((lugar) => lugar.propios.length > 0);
const sinTrabajos = esperadas.filter((lugar) => lugar.propios.length === 0);

const scripts = (html) => [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];

test("each place with a job has its own page, titled for the search, showing its jobs and only those", async () => {
  for (const { nombre, propios } of conTrabajos) {
    const ruta = rutaDe(nombre);
    assert.ok(await existe(ruta), `dist/${ruta}index.html is missing`);
    const html = await leer(ruta);
    assert.match(html, new RegExp(`<title>Pintor en ${comoHtml(nombre)} · Diego Ceccato Pintor</title>`));
    assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1);
    assert.match(html, new RegExp(`<h1[^>]*>Pintor en ${comoHtml(nombre)}</h1>`), `${ruta} h1 does not name the place`);
    assert.match(html, new RegExp(`<link rel="canonical" href="${RAIZ}/${ruta}"`));
    const lista = html.match(/<ul class="obras[\s\S]*?<\/ul>/)?.[0] ?? "";
    for (const trabajo of propios) {
      assert.ok(lista.includes(`href="${BASE}trabajos/${trabajo.slug}/"`), `${ruta} does not show ${trabajo.slug}`);
      assert.ok(lista.includes(comoHtml(trabajo.titulo)), `${ruta} does not name ${trabajo.slug}`);
    }
    for (const trabajo of trabajos.filter((t) => !propios.includes(t))) {
      assert.ok(!lista.includes(`trabajos/${trabajo.slug}/`), `${ruta} shows ${trabajo.slug}, of another place`);
    }
    assert.match(html, /href="https:\/\/wa\.me\//, `${ruta} has no way to ask for a quote`);
    for (const [, attrs] of scripts(html)) assert.match(attrs, /type="application\/ld\+json"/, `unexpected script on ${ruta}`);
    assert.ok(scripts(html).some(([, , cuerpo]) => JSON.parse(cuerpo)["@type"] === "HousePainter"), `${ruta} has no HousePainter data`);
  }
});

test("a localidad page links to its partido's page, and a partido page to its localidades", async () => {
  for (const { nombre, propios } of conTrabajos.filter((lugar) => localidades.includes(lugar.nombre))) {
    const html = await leer(rutaDe(nombre));
    assert.ok(html.includes(`href="${BASE}${rutaDe(propios[0].partido)}"`), `${rutaDe(nombre)} does not link to its partido`);
    const partido = await leer(rutaDe(propios[0].partido));
    assert.ok(partido.includes(`href="${BASE}${rutaDe(nombre)}"`), `${rutaDe(propios[0].partido)} does not link to ${nombre}`);
  }
});

test("a zona page names all its partidos, a partido page all its localidades, and the description names them too", async () => {
  for (const { nombre } of conTrabajos) {
    const adentro = PARTIDOS_POR_ZONA[nombre] ?? PARTIDOS[nombre]?.filter((l) => l !== nombre);
    if (!adentro?.length) continue;
    const html = await leer(rutaDe(nombre));
    const texto = html.match(/<main[\s\S]*<\/main>/)?.[0] ?? html;
    for (const lugar of adentro) assert.ok(texto.includes(comoHtml(lugar)), `${rutaDe(nombre)} does not name ${lugar}`);
    const descripcion = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(descripcion.includes(comoHtml(adentro[0])), `${rutaDe(nombre)} description does not name ${adentro[0]}`);
    assert.ok(descripcion.split(nombre).length - 1 <= 2, `${rutaDe(nombre)} description repeats ${nombre}`);
  }
});

const migasDe = (html) =>
  scripts(html)
    .filter(([, atributos]) => /type="application\/ld\+json"/.test(atributos))
    .map(([, , cuerpo]) => JSON.parse(cuerpo))
    .find((datos) => datos["@type"] === "BreadcrumbList")
    ?.itemListElement.map((paso) => [paso.position, paso.name, paso.item]);

test("place and job pages carry breadcrumbs from the home down to themselves", async () => {
  for (const { nombre } of conTrabajos) {
    const migas = migasDe(await leer(rutaDe(nombre)));
    assert.ok(migas, `${rutaDe(nombre)} has no breadcrumbs`);
    assert.deepEqual(migas[0], [1, "Inicio", `${RAIZ}/`]);
    assert.deepEqual(migas.at(-1), [migas.length, `Pintor en ${nombre}`, `${RAIZ}/${rutaDe(nombre)}`]);
    if (partidos.includes(nombre)) {
      const zona = Object.keys(PARTIDOS_POR_ZONA).find((z) => PARTIDOS_POR_ZONA[z].includes(nombre));
      assert.deepEqual(migas[1], [2, `Pintor en ${zona}`, `${RAIZ}/${rutaDe(zona)}`]);
    }
    if (localidades.includes(nombre)) assert.equal(migas.length, 4, `${rutaDe(nombre)}: Inicio › zona › partido › localidad`);
  }
  for (const trabajo of trabajos) {
    const migas = migasDe(await leer(`trabajos/${trabajo.slug}/`));
    assert.deepEqual(migas, [
      [1, "Inicio", `${RAIZ}/`],
      [2, "Trabajos", `${RAIZ}/trabajos/`],
      [3, trabajo.titulo, `${RAIZ}/trabajos/${trabajo.slug}/`],
    ]);
  }
});

test("a zona page links to its partidos' pages, and a partido page to its zona", async () => {
  for (const [zona, suyos] of Object.entries(PARTIDOS_POR_ZONA)) {
    for (const partido of suyos.filter((p) => trabajos.some((t) => t.partido === p))) {
      assert.ok((await leer(rutaDe(zona))).includes(`href="${BASE}${rutaDe(partido)}"`), `${rutaDe(zona)} does not link to ${partido}`);
      assert.ok((await leer(rutaDe(partido))).includes(`href="${BASE}${rutaDe(zona)}"`), `${rutaDe(partido)} does not link to ${zona}`);
    }
  }
});

test("a place without jobs gets no page, so there is never an empty page made for the search", async () => {
  for (const { nombre } of sinTrabajos) assert.equal(await existe(rutaDe(nombre)), false, `${rutaDe(nombre)} was built without jobs`);
});

test("the sitemap and llms.txt list exactly the place pages that exist", async () => {
  const mapa = await leer("sitemap-0.xml");
  const llms = await leer("llms.txt");
  for (const { nombre } of conTrabajos) {
    assert.ok(mapa.includes(`<loc>${RAIZ}/${rutaDe(nombre)}</loc>`), `sitemap lacks ${rutaDe(nombre)}`);
    assert.ok(llms.includes(`${RAIZ}/${rutaDe(nombre)}`), `llms.txt lacks ${rutaDe(nombre)}`);
  }
  for (const { nombre } of sinTrabajos) {
    assert.ok(!mapa.includes(`/${rutaDe(nombre)}<`), `sitemap lists the empty ${rutaDe(nombre)}`);
    assert.ok(!llms.includes(`/${rutaDe(nombre)})`), `llms.txt lists the empty ${rutaDe(nombre)}`);
  }
});

test("the painting page, the list of jobs and each job link to the place pages that exist", async () => {
  for (const pagina of ["pintura/", "trabajos/"]) {
    const html = await leer(pagina);
    for (const { nombre } of conTrabajos) assert.ok(html.includes(`href="${BASE}${rutaDe(nombre)}"`), `${pagina} does not link to ${rutaDe(nombre)}`);
    for (const { nombre } of sinTrabajos) assert.ok(!html.includes(`"${BASE}${rutaDe(nombre)}"`), `${pagina} links to the empty ${rutaDe(nombre)}`);
  }
  for (const trabajo of trabajos) {
    const html = await leer(`trabajos/${trabajo.slug}/`);
    const suyos = conTrabajos.filter((lugar) => lugar.propios.includes(trabajo));
    for (const { nombre } of suyos) assert.ok(html.includes(`href="${BASE}${rutaDe(nombre)}"`), `${trabajo.slug} does not link to ${nombre}`);
    if (suyos.length === 0) assert.doesNotMatch(html, /href="[^"]*pintor-en-/, `${trabajo.slug} links to a place it does not have`);
  }
});
