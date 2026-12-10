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

/** Every place, with the jobs its page would show. */
const esperadas = [
  ...Object.entries(PARTIDOS_POR_ZONA).map(([nombre, suyos]) => ({ nombre, nivel: "zona", propios: trabajos.filter((t) => suyos.includes(t.partido)) })),
  ...partidos.map((nombre) => ({ nombre, nivel: "partido", propios: trabajos.filter((t) => t.partido === nombre) })),
  ...localidades.map((nombre) => ({ nombre, nivel: "localidad", propios: trabajos.filter((t) => t.localidad === nombre) })),
];

/**
 * A page needs 3 jobs of its own and must not repeat another page: a zona needs jobs from
 * more than one partido, a localidad must hold fewer jobs than its partido.
 */
const MINIMO = 3;
const variosPartidos = (lugar) => new Set(lugar.propios.map((t) => t.partido)).size > 1;
const menosQueSuPartido = (lugar) => trabajos.some((t) => t.partido === lugar.propios[0].partido && t.localidad !== lugar.nombre);
const tienePagina = (lugar) =>
  lugar.propios.length >= MINIMO && { zona: variosPartidos, partido: () => true, localidad: menosQueSuPartido }[lugar.nivel](lugar);

const conPagina = esperadas.filter(tienePagina);
const sinTrabajos = esperadas.filter((lugar) => lugar.propios.length === 0);
const redirigidas = esperadas.filter((lugar) => lugar.propios.length > 0 && !tienePagina(lugar));
const conPaginaSe = (nombre) => conPagina.some((lugar) => lugar.nombre === nombre);

const scripts = (html) => [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];

test("each place with enough jobs of its own has a page, titled for the search, showing its jobs and only those", async () => {
  for (const { nombre, propios } of conPagina) {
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
  for (const { nombre, propios } of conPagina.filter((lugar) => localidades.includes(lugar.nombre))) {
    const html = await leer(rutaDe(nombre));
    assert.ok(html.includes(`href="${BASE}${rutaDe(propios[0].partido)}"`), `${rutaDe(nombre)} does not link to its partido`);
    const partido = await leer(rutaDe(propios[0].partido));
    assert.ok(partido.includes(`href="${BASE}${rutaDe(nombre)}"`), `${rutaDe(propios[0].partido)} does not link to ${nombre}`);
  }
});

test("a zona page names all its partidos, a partido page all its localidades, and the description names them too", async () => {
  for (const { nombre } of conPagina) {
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
  // Inicio › zona › partido › localidad, each step that has a page.
  const zonaDe = (partido) => Object.keys(PARTIDOS_POR_ZONA).find((z) => PARTIDOS_POR_ZONA[z].includes(partido));
  for (const { nombre, nivel, propios } of conPagina) {
    const migas = migasDe(await leer(rutaDe(nombre)));
    assert.ok(migas, `${rutaDe(nombre)} has no breadcrumbs`);
    const partido = nivel === "localidad" ? propios[0].partido : nivel === "partido" ? nombre : null;
    const pasos = [nivel === "zona" ? null : zonaDe(partido), nivel === "localidad" ? partido : null, nombre].filter(
      (paso) => paso !== null && (paso === nombre || conPaginaSe(paso)),
    );
    assert.deepEqual(migas, [
      [1, "Inicio", `${RAIZ}/`],
      ...pasos.map((paso, i) => [i + 2, `Pintor en ${paso}`, `${RAIZ}/${rutaDe(paso)}`]),
    ]);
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
    if (!conPaginaSe(zona)) continue;
    for (const partido of suyos.filter(conPaginaSe)) {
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
  for (const { nombre } of conPagina) {
    assert.ok(mapa.includes(`<loc>${RAIZ}/${rutaDe(nombre)}</loc>`), `sitemap lacks ${rutaDe(nombre)}`);
    assert.ok(llms.includes(`${RAIZ}/${rutaDe(nombre)}`), `llms.txt lacks ${rutaDe(nombre)}`);
  }
  for (const { nombre } of [...sinTrabajos, ...redirigidas]) {
    assert.ok(!mapa.includes(`/${rutaDe(nombre)}<`), `sitemap lists ${rutaDe(nombre)}, which has no page`);
    assert.ok(!llms.includes(`/${rutaDe(nombre)})`), `llms.txt lists ${rutaDe(nombre)}, which has no page`);
  }
});

test("a place with jobs but no page of its own redirects to a page that shows all its jobs", async () => {
  for (const { nombre, propios } of redirigidas) {
    const ruta = rutaDe(nombre);
    assert.ok(await existe(ruta), `dist/${ruta}index.html is missing: its old address would be a dead link`);
    const html = await leer(ruta);
    const destino = html.match(/<meta http-equiv="refresh" content="0;url=([^"]+)"/)?.[1];
    assert.ok(destino, `${ruta} does not redirect`);
    assert.match(html, /<meta name="robots" content="noindex">/);
    assert.match(html, new RegExp(`<link rel="canonical" href="${RAIZ}/${destino.slice(BASE.length)}"`));
    const pagina = conPagina.find((lugar) => `${BASE}${rutaDe(lugar.nombre)}` === destino);
    if (pagina) for (const trabajo of propios) assert.ok(pagina.propios.includes(trabajo), `${ruta} redirects to ${destino}, which lacks ${trabajo.slug}`);
    else assert.equal(destino, `${BASE}trabajos/`, `${ruta} redirects to ${destino}, which is not a place page nor the list of jobs`);
  }
});

test("the painting page, the list of jobs and each job link to the place pages that exist", async () => {
  for (const pagina of ["pintura/", "trabajos/"]) {
    const html = await leer(pagina);
    for (const { nombre } of conPagina) assert.ok(html.includes(`href="${BASE}${rutaDe(nombre)}"`), `${pagina} does not link to ${rutaDe(nombre)}`);
    for (const { nombre } of [...sinTrabajos, ...redirigidas]) assert.ok(!html.includes(`"${BASE}${rutaDe(nombre)}"`), `${pagina} links to ${rutaDe(nombre)}, which has no page`);
  }
  for (const trabajo of trabajos) {
    const html = await leer(`trabajos/${trabajo.slug}/`);
    const suyos = conPagina.filter((lugar) => lugar.propios.includes(trabajo));
    for (const { nombre } of suyos) assert.ok(html.includes(`href="${BASE}${rutaDe(nombre)}"`), `${trabajo.slug} does not link to ${nombre}`);
    if (suyos.length === 0) assert.doesNotMatch(html, /href="[^"]*pintor-en-/, `${trabajo.slug} links to a place it does not have`);
  }
});

const { parrafosCompletos } = await import("../src/data/trabajos.ts");
const { OPINIONES } = await import("../src/data/opiniones.ts");
const datosDe = (html) =>
  scripts(html)
    .filter(([, atributos]) => /type="application\/ld\+json"/.test(atributos))
    .map(([, , cuerpo]) => JSON.parse(cuerpo));

test("a place page tells what was done in each of its jobs, in Diego's words, without a cut sentence", async () => {
  for (const { nombre, propios } of conPagina) {
    const html = await leer(rutaDe(nombre));
    assert.match(html, new RegExp(`<h2[^>]*>Cómo fue cada trabajo en ${comoHtml(nombre)}</h2>`));
    for (const trabajo of propios) for (const parrafo of parrafosCompletos(trabajo.texto)) assert.ok(html.includes(comoHtml(parrafo)), `${rutaDe(nombre)} lacks: ${parrafo.slice(0, 40)}`);
  }
});

test("a place page shows the client reviews from Google and what to send for a quote", async () => {
  for (const { nombre } of conPagina) {
    const html = await leer(rutaDe(nombre));
    for (const opinion of OPINIONES) assert.ok(html.includes(comoHtml(opinion.texto)), `${rutaDe(nombre)} lacks the review by ${opinion.autor}`);
    assert.match(html, /Qué mandar para el presupuesto/);
    for (const dato of [/interior o exterior/i, /grietas/i]) assert.match(html, dato);
  }
});

test("a place page answers the usual questions, also as FAQPage JSON-LD, without amounts", async () => {
  for (const { nombre } of conPagina) {
    const html = await leer(rutaDe(nombre));
    const faq = datosDe(html).find((dato) => dato["@type"] === "FAQPage");
    assert.ok(faq, `${rutaDe(nombre)} has no FAQPage`);
    const preguntas = faq.mainEntity.map((p) => p.name);
    assert.ok(preguntas.includes(`¿Cuánto cuesta pintar en ${nombre}?`), `${rutaDe(nombre)} lacks the price question`);
    assert.ok(preguntas.length >= 3);
    for (const p of faq.mainEntity) {
      assert.ok(html.includes(comoHtml(p.name)), `question not visible: ${p.name}`);
      assert.ok(html.includes(comoHtml(p.acceptedAnswer.text)), `answer not visible: ${p.name}`);
    }
    const texto = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, " ");
    assert.doesNotMatch(texto, /\$\s?\d|\d\s?pesos|ARS/i);
  }
});
