import { test } from "node:test";
import assert from "node:assert/strict";
import { BASE, RAIZ as SITIO, leer, existe } from "./entorno.mjs";

const RUTA = "cuanto-cuesta-pintar/";
const ORIGEN_PINTURA = "Hola%20Diego%2C%20quiero%20pedirte%20un%20presupuesto%20de%20pintura";

const jsonLd = (html) =>
  [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)]
    .filter(([, attrs]) => /type="application\/ld\+json"/.test(attrs))
    .map(([, , cuerpo]) => JSON.parse(cuerpo));

test("the pricing page is built as a directory index", async () => {
  assert.ok(await existe(RUTA), `dist/${RUTA}index.html is missing`);
});

test("the pricing page answers the search in its title and its one h1", async () => {
  const html = await leer(RUTA);
  assert.match(html, /<title>Cuánto cuesta pintar en Tigre y Zona Norte · Diego Ceccato Pintor<\/title>/);
  const h1s = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/g) ?? [];
  assert.equal(h1s.length, 1);
  assert.match(h1s[0], /cuesta pintar/);
  assert.match(h1s[0], /Tigre/);
  assert.match(html, new RegExp(`<link rel="canonical" href="${SITIO}/${RUTA}"`));
});

test("the pricing page publishes no amounts", async () => {
  const html = await leer(RUTA);
  const texto = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, " ");
  assert.doesNotMatch(texto, /\$\s?\d|\d\s?pesos|ARS/i);
});

test("the pricing page explains what the price depends on and how to ask for a quote", async () => {
  const html = await leer(RUTA);
  for (const factor of [/metros/i, /humedad/i, /altura/i, /hierro/i]) assert.match(html, factor);
  assert.match(html, /foto/i);
});

test("the pricing page covers the factors Google's AI overviews repeat", async () => {
  const html = await leer(RUTA);
  assert.match(html, /manos/i);
  assert.match(html, /color oscuro/i);
  assert.match(html, /cerca del río/i);
  assert.match(html, /muebles/i);
});

test("the pricing page lists what to send for a quote, also as a FAQ", async () => {
  const html = await leer(RUTA);
  assert.match(html, /Qué mandar para el presupuesto/);
  for (const dato of [/interior o exterior/i, /ambientes/i, /grietas/i]) assert.match(html, dato);
  const faq = jsonLd(html).find((d) => d["@type"] === "FAQPage");
  assert.ok(faq.mainEntity.some((p) => p.name === "¿Qué tengo que mandar para el presupuesto?"));
});

test("the pricing page's WhatsApp buttons ask for a painting quote", async () => {
  const html = await leer(RUTA);
  const links = html.match(/https:\/\/wa\.me\/5491134883317\?text=[^"']+/g) ?? [];
  assert.ok(links.length >= 2, "expected a hero button and a closing button at least");
  for (const link of links) assert.ok(link.endsWith(ORIGEN_PINTURA), `unexpected origin in ${link}`);
});

test("the pricing page carries FAQPage and breadcrumb JSON-LD, and nothing else as script", async () => {
  const html = await leer(RUTA);
  for (const [, attrs] of html.matchAll(/<script([^>]*)>/gi)) assert.match(attrs, /type="application\/ld\+json"/);
  const datos = jsonLd(html);
  const faq = datos.find((d) => d["@type"] === "FAQPage");
  assert.ok(faq, "FAQPage JSON-LD is missing");
  assert.ok(faq.mainEntity.length >= 3);
  for (const pregunta of faq.mainEntity) {
    assert.equal(pregunta["@type"], "Question");
    assert.equal(pregunta.acceptedAnswer["@type"], "Answer");
    // Every structured answer must also be visible on the page.
    assert.ok(html.includes(pregunta.name), `question not visible: ${pregunta.name}`);
  }
  const migas = datos.find((d) => d["@type"] === "BreadcrumbList");
  assert.ok(migas, "BreadcrumbList JSON-LD is missing");
  assert.equal(migas.itemListElement.at(-1).item, `${SITIO}/${RUTA}`);
});

test("the painting page and the place pages link to the pricing page", async () => {
  // The place pages that exist are the ones the sitemap lists.
  const lugares = [...(await leer("sitemap-0.xml")).matchAll(/<loc>[^<]*\/(pintor-en-[^/<]+\/)<\/loc>/g)].map(([, ruta]) => ruta);
  assert.ok(lugares.length > 0, "no place page to check");
  for (const origen of ["pintura/", ...lugares]) {
    const html = await leer(origen);
    assert.ok(html.includes(`href="${BASE}${RUTA}"`), `${origen} does not link to the pricing page`);
  }
});
