import { test } from "node:test";
import assert from "node:assert/strict";
import { leer } from "./entorno.mjs";

const figuras = (html) => [...html.matchAll(/<figure class="antes-despues"[^>]*>([\s\S]*?)<\/figure>/g)].map((m) => m[1]);

test("pintura/ shows each before/after as two labelled photos side by side", async () => {
  const lista = figuras(await leer("pintura/"));
  assert.ok(lista.length >= 1, "no before/after figure on the painting page");
  for (const figura of lista) {
    assert.equal((figura.match(/<img /g) ?? []).length, 2);
    assert.match(figura, /<img[^>]*alt="Antes[^"]*"/);
    assert.match(figura, /<img[^>]*alt="Después[^"]*"/);
    assert.match(figura, />Antes<\/span>/);
    assert.match(figura, />Después<\/span>/);
    assert.match(figura, /<figcaption/);
  }
});

test("a big three-way choice shows both photos or just one, and starts on both", async () => {
  const lista = figuras(await leer("pintura/"));
  const nombres = new Set();
  for (const figura of lista) {
    const opciones = [...figura.matchAll(/<input[^>]*type="radio"[^>]*>/g)].map((m) => m[0]);
    assert.equal(opciones.length, 3);
    const nombre = opciones[0].match(/name="([^"]+)"/)[1];
    assert.ok(opciones.every((o) => o.includes(`name="${nombre}"`)), "the three options must share one group");
    assert.ok(!nombres.has(nombre), `two figures share the group ${nombre}`);
    nombres.add(nombre);
    assert.match(opciones[0], /checked/, "the first option, both photos, starts selected");
    for (const texto of ["Las dos", "Antes", "Después"]) assert.match(figura, new RegExp(`<label[^>]*>${texto}</label>`));
  }
});

test("nothing has to be dragged and no script runs the comparison", async () => {
  const html = await leer("pintura/");
  assert.doesNotMatch(html, /type="range"/);
  assert.doesNotMatch(html, /data-antes-despues/);
  assert.doesNotMatch(html, /Arrastrá/);
});
