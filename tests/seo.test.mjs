import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { RAIZ as SITIO, PREVIEW, leer } from "./entorno.mjs";

const paginas = ["", "pintura/", "arreglos-del-hogar/"];

/** Every <script> must be JSON-LD; anything else is JavaScript we promised not to ship. */
const scripts = (html) => [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
const jsonLd = (html) =>
  scripts(html)
    .filter(([, attrs]) => /type="application\/ld\+json"/.test(attrs))
    .map(([, , cuerpo]) => JSON.parse(cuerpo));

for (const ruta of paginas) {
  const nombre = ruta || "home";

  test(`${nombre}: the only scripts are JSON-LD`, async () => {
    const html = await leer(`${ruta}index.html`);
    // The home alone also carries the message builder's script.
    const permitidos = ruta === "" ? /type="application\/ld\+json"|data-antes-despues|data-armar-mensaje/ : /type="application\/ld\+json"|data-antes-despues/;
    for (const [, attrs] of scripts(html)) assert.match(attrs, permitidos);
  });

  test(`${nombre}: Open Graph tags and canonical are present`, async () => {
    const html = await leer(`${ruta}index.html`);
    if (PREVIEW) assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
    else assert.doesNotMatch(html, /noindex/);
    assert.match(html, /<meta property="og:title" content="[^"]+"/);
    assert.match(html, /<meta property="og:description" content="[^"]+"/);
    assert.match(html, new RegExp(`<meta property="og:url" content="${SITIO}/${ruta}"`));
    assert.match(html, /<meta property="og:locale" content="es_AR"/);
    assert.match(html, new RegExp(`<link rel="canonical" href="${SITIO}/${ruta}"`));
  });
}

for (const ruta of ["pintura/", "arreglos-del-hogar/"]) {
  test(`${ruta}: one HousePainter JSON-LD with phone, hours and service area`, async () => {
    const datos = jsonLd(await leer(`${ruta}index.html`));
    assert.equal(datos.length, 1);
    const negocio = datos[0];
    assert.equal(negocio["@context"], "https://schema.org");
    assert.equal(negocio["@type"], "HousePainter");
    assert.equal(negocio.name, "Diego Ceccato Pintor");
    assert.equal(negocio.telephone, "+5491134883317");
    assert.equal(negocio.url, `${SITIO}/pintura/`);
    assert.ok(Array.isArray(negocio.areaServed) && negocio.areaServed.length >= 7);
    // The partidos of Zona Norte, from the same list the place pages use.
    const servidos = negocio.areaServed.map((lugar) => lugar.name);
    for (const partido of ["Escobar", "Pilar", "San Isidro", "Tigre", "Vicente López"]) assert.ok(servidos.includes(partido), `areaServed lacks ${partido}`);
    assert.ok(!servidos.includes("Quilmes"), "areaServed claims Zona Sur");
    const horario = negocio.openingHoursSpecification;
    assert.deepEqual(horario.dayOfWeek, ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);
    assert.equal(horario.opens, "08:00");
    assert.equal(horario.closes, "17:00");
    assert.equal(negocio.address.addressLocality, "Tigre");
    assert.equal(negocio.address.addressCountry, "AR");
    assert.ok(!("streetAddress" in negocio.address), "home address must never be published");
  });
}

test("home: Person JSON-LD for Diego and the HousePainter business he founded", async () => {
  const datos = jsonLd(await leer("index.html"));
  assert.equal(datos.length, 3);
  const [persona, negocio] = datos;
  assert.equal(persona["@type"], "Person");
  assert.equal(persona.name, "Diego Ceccato");
  assert.equal(negocio["@type"], "HousePainter");
  assert.equal(negocio.telephone, "+5491134883317");
  assert.deepEqual(negocio.founder, { "@id": persona["@id"] });
  assert.ok(!("streetAddress" in negocio.address), "home address must never be published");
});

test("home: WebSite JSON-LD gives search engines the site's name and URL", async () => {
  const sitio = jsonLd(await leer("index.html")).find((dato) => dato["@type"] === "WebSite");
  assert.ok(sitio, "WebSite JSON-LD is missing");
  assert.equal(sitio.name, "Diego Ceccato Pintor");
  assert.equal(sitio.url, `${SITIO}/`);
  assert.equal(sitio.inLanguage, "es-AR");
});

test("only the home carries the WebSite JSON-LD", async () => {
  for (const ruta of ["pintura/", "cuanto-cuesta-pintar/", "trabajos/"]) {
    assert.ok(!jsonLd(await leer(`${ruta}index.html`)).some((dato) => dato["@type"] === "WebSite"), `${ruta} has WebSite`);
  }
});

test("every job page describes the job as an Article: title, date, photos, place and who did it", async () => {
  const { trabajos } = JSON.parse(await readFile(new URL("../src/data/trabajos.generado.json", import.meta.url), "utf8"));
  for (const trabajo of trabajos) {
    const articulo = jsonLd(await leer(`trabajos/${trabajo.slug}/`)).find((dato) => dato["@type"] === "Article");
    assert.ok(articulo, `trabajos/${trabajo.slug}/ has no Article JSON-LD`);
    assert.equal(articulo.headline, trabajo.titulo);
    assert.equal(articulo.datePublished, trabajo.fecha);
    assert.equal(articulo.mainEntityOfPage, `${SITIO}/trabajos/${trabajo.slug}/`);
    assert.deepEqual(articulo.image, trabajo.fotos.map((foto) => `${SITIO}/img/publicados/${foto.archivo}`));
    assert.deepEqual(articulo.author, { "@id": `${SITIO}/#diego` });
    assert.deepEqual(articulo.publisher, { "@id": `${SITIO}/#hogar` });
    const lugar = articulo.contentLocation;
    assert.equal(lugar["@type"], "Place");
    assert.equal(lugar.name, trabajo.barrio);
    if (trabajo.partido) assert.equal(lugar.address.addressRegion, trabajo.partido);
    if (trabajo.localidad) assert.equal(lugar.address.addressLocality, trabajo.localidad);
    assert.equal(lugar.address.addressCountry, "AR");
  }
});

test("llms.txt lists the same Zona Norte partidos as the business JSON-LD", async () => {
  const zonas = (await leer("llms.txt")).match(/^- Zonas: (.*)\.$/m)?.[1] ?? "";
  const servidos = jsonLd(await leer("pintura/index.html"))[0].areaServed.map((lugar) => lugar.name);
  assert.deepEqual(zonas.replace(/^Zona Norte del Gran Buenos Aires \((.*)\)$/, "$1").split(", "), servidos);
});

test("home: the h1 names Diego, the trade and the zone, and the page has text of its own", async () => {
  const html = await leer("index.html");
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "";
  assert.match(h1, /Diego Ceccato/);
  assert.match(h1, /Pintor/);
  assert.match(h1, /Zona Norte/);
  const palabras = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean);
  // It had 145 words with only the name as h1; the text added uses only facts already on the site.
  assert.ok(palabras.length >= 200, `the home has ${palabras.length} words`);
});

for (const ruta of paginas) {
  test(`${ruta || "home"}: JSON-LD names the Instagram and Google Business profiles as the same entity`, async () => {
    const [datos] = jsonLd(await leer(`${ruta}index.html`));
    assert.deepEqual(datos.sameAs, ["https://www.instagram.com/diegoceccato.pintura/", "https://www.google.com/search?kgmid=/g/11p2k73zg0"]);
  });
}

test("llms.txt lists the Instagram profile with the contact data", async () => {
  assert.match(await leer("llms.txt"), /- Instagram: https:\/\/www\.instagram\.com\/diegoceccato\.pintura\//);
});

test("robots.txt allows search and AI crawlers and points to the sitemap", { skip: PREVIEW && "preview builds close robots.txt" }, async () => {
  const robots = await leer("robots.txt");
  assert.match(robots, /User-agent: \*\s+Allow: \//);
  for (const bot of ["GPTBot", "ClaudeBot", "PerplexityBot", "Google-Extended"]) {
    assert.match(robots, new RegExp(`User-agent: ${bot}\\s+Allow: /`), `${bot} must be allowed`);
  }
  assert.doesNotMatch(robots, /Disallow: \/\s*$/m);
  assert.match(robots, new RegExp(`Sitemap: ${SITIO}/sitemap-index\\.xml`));
});

test("preview builds close robots.txt to every crawler", { skip: !PREVIEW && "only on preview builds" }, async () => {
  const robots = await leer("robots.txt");
  assert.match(robots, /User-agent: \*\s+Disallow: \//);
});

test("sitemap lists every built page with its canonical URL", async () => {
  const indice = await leer("sitemap-index.xml");
  assert.match(indice, new RegExp(`${SITIO}/sitemap-0\\.xml`));
  const mapa = await leer("sitemap-0.xml");
  for (const ruta of paginas) assert.match(mapa, new RegExp(`<loc>${SITIO}/${ruta}</loc>`));
});

test("llms.txt describes the business and links the service pages", async () => {
  const llms = await leer("llms.txt");
  assert.match(llms, /^# Diego Ceccato Pintor$/m);
  assert.match(llms, /pintura/i);
  assert.doesNotMatch(llms, /batería/i);
  assert.match(llms, new RegExp(`${SITIO}/pintura/`));
  assert.match(llms, new RegExp(`${SITIO}/arreglos-del-hogar/`));
  assert.match(llms, /5491134883317|11 3488 3317/);
});

test("every page's description fits the 160 characters search engines show", async () => {
  const mapa = await leer("sitemap-0.xml");
  for (const [, url] of mapa.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const ruta = url.slice(SITIO.length + 1);
    const descripcion = (await leer(`${ruta}index.html`)).match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    const texto = descripcion.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
    assert.ok(texto.length > 50 && texto.length <= 160, `/${ruta} description has ${texto.length} characters`);
  }
});

test("every link has a name a screen reader can read", async () => {
  for (const ruta of ["", "pintura/", "arreglos-del-hogar/", "trabajos/"]) {
    const html = await leer(`${ruta}index.html`);
    for (const [enlace, atributos, adentro] of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) {
      const nombre = adentro.replace(/<img[^>]*alt="([^"]+)"[^>]*>/g, " $1 ").replace(/<[^>]*>/g, "").trim();
      assert.ok(nombre || /aria-label="[^"]+"/.test(atributos), `/${ruta} has a link without a name: ${enlace.slice(0, 120)}`);
    }
  }
});
