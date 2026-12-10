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
    for (const attrs of scripts(html)) assert.match(attrs, /type="application\/ld\+json"|data-visor-fotos/, `unexpected script: <script${attrs}>`);
    for (const foto of trabajo.fotos) {
      assert.ok(await existe(`img/publicados/${foto.archivo}`), `photo ${foto.archivo} was not downloaded into the build`);
      assert.match(html, new RegExp(`<img[^>]*src="${BASE}img/publicados/${foto.archivo}"[^>]*width="${foto.ancho}"[^>]*height="${foto.alto}"`));
    }
    assert.doesNotMatch(html, /supabase\.co/, "a visitor must never load anything from the database host");
  }
});

test("every job photo has a lighter AVIF copy, served first with the JPG as fallback, and the first one loads with priority", async () => {
  for (const trabajo of trabajos) {
    const ruta = `trabajos/${trabajo.slug}/`;
    const html = await leer(ruta);
    trabajo.fotos.forEach((foto, i) => {
      const avif = foto.archivo.replace(/\.jpg$/, ".avif");
      const cuadro = html.match(new RegExp(`<picture[^>]*>\s*<source[^>]*>\s*<img[^>]*src="${BASE}img/publicados/${foto.archivo}"[^>]*>`))?.[0] ?? "";
      assert.match(cuadro, new RegExp(`<source[^>]*type="image/avif"[^>]*srcset="${BASE}img/publicados/${avif}"|<source[^>]*srcset="${BASE}img/publicados/${avif}"[^>]*type="image/avif"`), `${ruta} photo ${i + 1} has no AVIF`);
      if (i === 0) assert.match(cuadro, /fetchpriority="high"/, `${ruta} first photo does not load with priority`);
      else assert.doesNotMatch(cuadro, /fetchpriority="high"/);
    });
    for (const foto of trabajo.fotos) {
      const avif = await readFile(new URL(`../dist/img/publicados/${foto.archivo.replace(/\.jpg$/, ".avif")}`, import.meta.url));
      const jpg = await readFile(new URL(`../dist/img/publicados/${foto.archivo}`, import.meta.url));
      assert.ok(avif.length < jpg.length * 0.7, `${foto.archivo}: the AVIF (${avif.length} bytes) is not much lighter than the JPG (${jpg.length})`);
    }
  }
});

test("the job photos keep their crops and sizes: the rules that style them reach the <img> inside FotoTrabajo", async () => {
  // Astro scopes a component's CSS to its own elements; a rule written as ".obra img" in a parent stops
  // matching once the <img> is drawn by FotoTrabajo, and the 4:5 crop of the lists silently disappears.
  const { readdir } = await import("node:fs/promises");
  const carpeta = new URL("../dist/_astro/", import.meta.url);
  const hojas = await Promise.all((await readdir(carpeta)).filter((f) => f.endsWith(".css")).map((f) => readFile(new URL(f, carpeta), "utf8")));
  const paginas = await Promise.all(["trabajos/", `trabajos/${trabajos[0]?.slug}/`, "pintura/"].map((r) => leer(r)));
  const css = [...hojas, ...paginas.flatMap((html) => [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]))].join("\n");
  for (const clase of ["obra", "obra__fotos", "ultimo__foto", "ultimo__minis", "visor__pista", "visor__minis"]) {
    assert.match(css, new RegExp(`\\.${clase}(\\[data-astro-cid-[\\w-]+\\])? img[,{]`), `no rule styles every img inside .${clase}`);
  }
});

test("a shared link to a job previews its first photo, cut wide and light enough for WhatsApp", async () => {
  for (const trabajo of trabajos) {
    const html = await leer(`trabajos/${trabajo.slug}/`);
    const archivo = `img/publicados/${trabajo.slug}-compartir.jpg`;
    assert.match(html, new RegExp(`<meta property="og:image" content="${RAIZ}/${archivo}"`), `${trabajo.slug} has no preview photo`);
    assert.match(html, /<meta property="og:image:width" content="1200"/);
    assert.match(html, /<meta property="og:image:height" content="630"/);
    const bytes = await readFile(new URL(`../dist/${archivo}`, import.meta.url));
    assert.ok(bytes.length < 300_000, `${archivo} weighs ${bytes.length} bytes; WhatsApp drops previews over about 300 KB`);
    assert.match(html, /<meta property="og:image:alt" content="[^"]+"/);
    assert.match(html, /<meta name="twitter:card" content="summary_large_image"/);
  }
});

const scriptsVisor = (html) => [...html.matchAll(/<script([^>]*data-visor-fotos[^>]*)>([\s\S]*?)<\/script>/g)];

test("every photo of a job opens large: a link to its file without JavaScript, and a viewer with a thumbnail per photo", async () => {
  for (const trabajo of trabajos) {
    const ruta = `trabajos/${trabajo.slug}/`;
    const html = await leer(ruta);
    trabajo.fotos.forEach((foto, i) => {
      assert.match(html, new RegExp(`<a[^>]*href="${BASE}img/publicados/${foto.archivo}"[^>]*data-ampliar="${i}"`), `${ruta} photo ${i + 1} does not open large`);
    });
    const visores = html.match(/<dialog[^>]*data-visor[\s\S]*?<\/dialog>/g) ?? [];
    assert.equal(visores.length, 1, `${ruta} must have exactly one photo viewer`);
    const [visor] = visores;
    assert.ok(visor.includes(comoHtml(trabajo.titulo)), `${ruta} viewer does not name the job`);
    assert.equal((visor.match(/<img[^>]*src="[^"]*img\/publicados\//g) ?? []).length, trabajo.fotos.length * (trabajo.fotos.length > 1 ? 2 : 1), `${ruta} viewer must hold every photo, plus a thumbnail of each when there is more than one`);
    assert.equal((visor.match(/data-ir="\d+"/g) ?? []).length, trabajo.fotos.length > 1 ? trabajo.fotos.length : 0);
  }
});

test("one small inline script powers the viewer, only on the pages of a job", async () => {
  for (const trabajo of trabajos) {
    const encontrados = scriptsVisor(await leer(`trabajos/${trabajo.slug}/`));
    assert.equal(encontrados.length, 1);
    const [, attrs, cuerpo] = encontrados[0];
    assert.doesNotMatch(attrs, /src=/, "the script must be inline");
    assert.ok(cuerpo.length < 2500, `script is ${cuerpo.length} chars; keep it small`);
  }
  for (const pagina of [...publicas, "trabajos/"]) {
    assert.equal(scriptsVisor(await leer(pagina)).length, 0, `${pagina || "home"} must not ship the viewer`);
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

const jsonLd = (html) =>
  [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)]
    .filter(([, attrs]) => /type="application\/ld\+json"/.test(attrs))
    .map(([, , cuerpo]) => JSON.parse(cuerpo));

test("the list of jobs describes itself as a CollectionPage listing every job in order, with its breadcrumb", async () => {
  const datos = jsonLd(await leer("trabajos/"));
  const coleccion = datos.find((dato) => dato["@type"] === "CollectionPage");
  if (!hay) return assert.equal(coleccion, undefined, "an empty list must not describe a collection");
  assert.ok(coleccion, "CollectionPage JSON-LD is missing");
  assert.equal(coleccion.url, `${RAIZ}/trabajos/`);
  assert.equal(coleccion.isPartOf["@id"], `${RAIZ}/#sitio`);
  const lista = coleccion.mainEntity;
  assert.equal(lista["@type"], "ItemList");
  assert.equal(lista.numberOfItems, trabajos.length);
  assert.deepEqual(
    lista.itemListElement.map((item) => [item.position, item.url, item.name]),
    trabajos.map((trabajo, i) => [i + 1, `${RAIZ}/trabajos/${trabajo.slug}/`, trabajo.titulo]),
  );
  const migas = datos.find((dato) => dato["@type"] === "BreadcrumbList");
  assert.ok(migas, "BreadcrumbList JSON-LD is missing");
  assert.deepEqual(migas.itemListElement.map((paso) => paso.item), [`${RAIZ}/`, `${RAIZ}/trabajos/`]);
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
