import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { BASE, RAIZ, leer, existe, comoHtml } from "./entorno.mjs";

/** What the build brought from the database, so the tests check whatever was built. */
const { trabajos } = JSON.parse(await readFile(new URL("../src/data/trabajos.generado.json", import.meta.url), "utf8"));
const hay = trabajos.length > 0;
const publicas = ["", "pintura/", "arreglos-del-hogar/"];

const scripts = (html) => [...html.matchAll(/<script([^>]*)>/gi)].map((m) => m[1]);

test("the list of jobs is built, with one h1 and no JavaScript", async () => {
  const html = await leer("trabajos/");
  assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1);
  for (const attrs of scripts(html)) assert.match(attrs, /type="application\/ld\+json"/, `unexpected script: <script${attrs}>`);
});

test("every published job has its own page, linked from the list, with its photos in the HTML", async () => {
  const lista = await leer("trabajos/");
  for (const trabajo of trabajos) {
    const ruta = `trabajos/${trabajo.slug}/`;
    assert.ok(await existe(ruta), `dist/${ruta}index.html is missing`);
    assert.ok(lista.includes(`href="${BASE}${ruta}"`), `the list does not link to ${ruta}`);
    const html = await leer(ruta);
    assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1);
    // Diego types the place himself: a name with quotes or an apostrophe must not stop the deploy.
    assert.ok(html.includes(`>${comoHtml(trabajo.titulo)}</h1>`), `${ruta} does not show its title`);
    for (const attrs of scripts(html)) assert.match(attrs, /type="application\/ld\+json"/, `unexpected script: <script${attrs}>`);
    for (const foto of trabajo.fotos) {
      assert.ok(await existe(`img/publicados/${foto.archivo}`), `photo ${foto.archivo} was not downloaded into the build`);
      assert.match(html, new RegExp(`<img[^>]*src="${BASE}img/publicados/${foto.archivo}"[^>]*width="${foto.ancho}"[^>]*height="${foto.alto}"`));
    }
    assert.doesNotMatch(html, /supabase\.co/, "a visitor must never load anything from the database host");
  }
});

/** Which jobs each service page shows: the repairs page its own trade, the painting page every other. */
const propiosDe = {
  "pintura/": (trabajo) => trabajo.tipo !== "arreglos",
  "arreglos-del-hogar/": (trabajo) => trabajo.tipo === "arreglos",
};

test("each service page shows its latest job large, the next two as links, and nothing when it has none", async () => {
  for (const [pagina, esPropio] of Object.entries(propiosDe)) {
    const propios = trabajos.filter(esPropio);
    const seccion = (await leer(pagina)).match(/<section[^>]*data-ultimo-trabajo[\s\S]*?<\/section>/)?.[0];
    if (propios.length === 0) {
      assert.equal(seccion, undefined, `${pagina} shows a latest job it does not have`);
      continue;
    }
    assert.ok(seccion, `${pagina} does not show its latest job`);
    const [ultimo, ...siguientes] = propios;
    assert.ok(seccion.includes(comoHtml(ultimo.titulo)), `${pagina} does not name its latest job`);
    assert.match(seccion, new RegExp(`<img[^>]*src="${BASE}img/publicados/${ultimo.fotos[0].archivo}"`), `${pagina} does not show the cover of its latest job`);
    assert.ok(seccion.includes(`href="${BASE}trabajos/${ultimo.slug}/"`), `${pagina} does not link to its latest job`);
    for (const trabajo of siguientes.slice(0, 2)) assert.ok(seccion.includes(`href="${BASE}trabajos/${trabajo.slug}/"`), `${pagina} does not link to ${trabajo.slug}`);
    for (const trabajo of siguientes.slice(2)) assert.ok(!seccion.includes(`trabajos/${trabajo.slug}/`), `${pagina} lists more than three jobs`);
    for (const trabajo of trabajos.filter((t) => !esPropio(t))) assert.ok(!seccion.includes(`trabajos/${trabajo.slug}/`), `${pagina} shows ${trabajo.slug}, of the other page`);
    assert.ok(seccion.includes(`href="${BASE}trabajos/"`), `${pagina} does not link to all the jobs`);
  }
});

test("the header links to the jobs once there is one to show", async () => {
  for (const pagina of [...publicas, "trabajos/"]) {
    const cabecera = (await leer(pagina)).match(/<header[\s\S]*?<\/header>/)?.[0] ?? "";
    assert.equal(cabecera.includes(`href="${BASE}trabajos/"`), hay, `${pagina || "home"} header ${hay ? "does not link" : "links"} to the jobs`);
  }
});

test("the jobs section is public only once there is a job to show", async () => {
  const lista = await leer("trabajos/");
  const mapa = await leer("sitemap-0.xml");
  const llms = await leer("llms.txt");
  if (hay) {
    assert.doesNotMatch(lista, /noindex/);
    assert.ok(mapa.includes(`<loc>${RAIZ}/trabajos/</loc>`));
    assert.ok(llms.includes(`${RAIZ}/trabajos/`));
    for (const pagina of publicas) {
      const pie = (await leer(pagina)).match(/<footer[\s\S]*?<\/footer>/)?.[0] ?? "";
      assert.ok(pie.includes(`href="${BASE}trabajos/"`), `${pagina || "home"} footer does not link to the jobs`);
    }
  } else {
    assert.match(lista, /<meta name="robots" content="noindex, nofollow">/);
    assert.ok(!mapa.includes("/trabajos/"));
    assert.ok(!llms.includes("/trabajos/"));
    for (const pagina of publicas) assert.ok(!(await leer(pagina)).includes(`href="${BASE}trabajos/"`), `${pagina || "home"} links to an empty section`);
  }
});
