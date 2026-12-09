import { test } from "node:test";
import assert from "node:assert/strict";
import { leer } from "./entorno.mjs";
import { MENSAJES, ZONAS, mensajePedido } from "../src/data/contacto.ts";
import { rubros } from "../src/data/servicios.ts";

const html = await leer("");
const caja = html.match(/<div[^>]*data-armar[\s>][\s\S]*?<\/fieldset>\s*<\/div>|<div[^>]*data-armar(?:=""|)[^>]*>[\s\S]*?data-armar-vista[\s\S]*?<\/div>/)?.[0] ?? "";
const valores = (nombre) => [...caja.matchAll(new RegExp(`<input[^>]*name="${nombre}"[^>]*value="([^"]*)"`, "g"))].map((m) => m[1].replace(/&quot;/g, '"'));
const guion = html.match(/<script[^>]*data-armar-mensaje[^>]*>([\s\S]*?)<\/script>/)?.[1];

test("the message builder is hidden until its script runs, so without JavaScript the button works as before", () => {
  assert.match(html, /<div[^>]*data-armar[\s>"=][^>]*hidden/);
  assert.match(html, /https:\/\/wa\.me\/5491134883317\?text=Hola%20Diego%2C%20te%20escribo%20desde%20tu%20p%C3%A1gina/);
});

test("the builder offers painting and every home repair trade, each with its own message", () => {
  const nombres = ["Pintura", ...rubros];
  assert.deepEqual(valores("armar-que"), nombres.map(mensajePedido));
});

test("the builder offers every service area and a way out for other places", () => {
  assert.deepEqual(valores("armar-donde"), [...ZONAS, ""]);
  assert.match(caja, /Otra zona/);
});

test("the builder script lives only on the home", async () => {
  assert.ok(guion, "the home has no builder script");
  for (const ruta of ["pintura/", "arreglos-del-hogar/", "pintor-en-tigre/"]) assert.doesNotMatch(await leer(ruta), /data-armar-mensaje/);
});

/** A stand-in for the few DOM calls the script makes, so its behavior can run in Node. */
function montar() {
  const elegido = { "armar-que": null, "armar-donde": null };
  const boton = { href: `https://wa.me/5491134883317?text=${encodeURIComponent(MENSAJES.inicio)}` };
  const vista = { textContent: "" };
  let alCambiar = () => {};
  const bloque = {
    hidden: true,
    querySelector: (sel) => {
      if (sel === "[data-armar-vista]") return vista;
      const nombre = sel.match(/name="([^"]+)"\]:checked/)?.[1];
      return nombre && elegido[nombre] !== null ? { value: elegido[nombre] } : null;
    },
    addEventListener: (tipo, fn) => { if (tipo === "change") alCambiar = fn; },
    closest: () => ({ querySelector: (sel) => (sel === ".pedir .wa" ? boton : null) }),
  };
  const document = { querySelector: (sel) => (sel === "[data-armar]" ? bloque : null) };
  new Function("document", "URL", guion)(document, URL);
  const elegir = (nombre, valor) => { elegido[nombre] = valor; alCambiar(); };
  const texto = () => new URL(boton.href).searchParams.get("text");
  return { bloque, vista, elegir, texto };
}

test("running the script shows the builder and starts from the page's own message", () => {
  const { bloque, vista, texto } = montar();
  assert.equal(bloque.hidden, false);
  assert.equal(texto(), MENSAJES.inicio);
  assert.equal(vista.textContent, MENSAJES.inicio);
});

test("choosing a trade and a place rewrites the button's message and the preview", () => {
  const { vista, elegir, texto } = montar();
  elegir("armar-que", mensajePedido("Plomería"));
  assert.equal(texto(), "Hola Diego, quiero pedirte un presupuesto de plomería");
  elegir("armar-donde", "Tigre");
  assert.equal(texto(), "Hola Diego, quiero pedirte un presupuesto de plomería en Tigre");
  assert.equal(vista.textContent, texto());
  elegir("armar-donde", "");
  assert.equal(texto(), "Hola Diego, quiero pedirte un presupuesto de plomería", "other places leave the place out");
});

test("choosing only a place asks for a quote in that place", () => {
  const { elegir, texto } = montar();
  elegir("armar-donde", "San Isidro");
  assert.equal(texto(), "Hola Diego, quiero pedirte un presupuesto en San Isidro");
});

test("the script waits for the page to finish loading, since the button comes after it in the HTML", () => {
  const boton = { href: `https://wa.me/5491134883317?text=${encodeURIComponent(MENSAJES.inicio)}` };
  let cargado = false;
  let alCargar = null;
  const bloque = {
    hidden: true,
    querySelector: (sel) => (sel === "[data-armar-vista]" ? { textContent: "" } : null),
    addEventListener: () => {},
    closest: () => ({ querySelector: () => (cargado ? boton : null) }),
  };
  const document = {
    readyState: "loading",
    querySelector: (sel) => (sel === "[data-armar]" ? bloque : null),
    addEventListener: (tipo, fn) => { if (tipo === "DOMContentLoaded") alCargar = fn; },
  };
  assert.doesNotThrow(() => new Function("document", "URL", guion)(document, URL));
  assert.equal(bloque.hidden, true, "nothing changes before the page has loaded");
  assert.ok(alCargar, "the script must wait for DOMContentLoaded");
  cargado = true;
  alCargar();
  assert.equal(bloque.hidden, false);
});
