import { test } from "node:test";
import assert from "node:assert/strict";
import { linkWhatsApp, MENSAJES, TELEFONO } from "../src/data/contacto.ts";

test("every origin builds a wa.me link with the phone and its encoded message", () => {
  for (const origen of Object.keys(MENSAJES) as (keyof typeof MENSAJES)[]) {
    const url = new URL(linkWhatsApp(origen));
    assert.equal(url.origin + url.pathname, `https://wa.me/${TELEFONO.e164}`);
    assert.equal(url.searchParams.get("text"), MENSAJES[origen]);
  }
});

test("messages are distinct per origin so Diego can tell where a chat came from", () => {
  const textos = Object.values(MENSAJES);
  assert.equal(new Set(textos).size, textos.length);
});

test("accents and spaces survive the round trip", () => {
  const url = linkWhatsApp("arreglos");
  assert.ok(url.includes("%20"), "spaces must be percent-encoded");
  assert.ok(!/[áéíóúñ ]/.test(url), "raw accents or spaces would break on some clients");
  assert.equal(decodeURIComponent(url.split("text=")[1]), MENSAJES.arreglos);
});

test("listarZonas joins the service areas as a sentence with the given connector", async () => {
  const { listarZonas } = await import("../src/data/contacto.ts");
  assert.equal(listarZonas("y"), "Vicente López, San Isidro, San Fernando, Tigre, Nordelta, Benavídez y Malvinas Argentinas");
  assert.equal(listarZonas("o").endsWith(" o Malvinas Argentinas"), true);
});

test("a place page's message names the place, so Diego knows where the job is", async () => {
  const { mensajeWhatsApp } = await import("../src/data/contacto.ts");
  assert.equal(mensajeWhatsApp("pintura", { lugar: "Tigre" }), "Hola Diego, quiero pedirte un presupuesto de pintura en Tigre");
  const url = new URL(linkWhatsApp("pintura", { lugar: "General Pacheco" }));
  assert.equal(url.searchParams.get("text"), "Hola Diego, quiero pedirte un presupuesto de pintura en General Pacheco");
});

test("a job page's message names the job the visitor saw", async () => {
  const { mensajeWhatsApp } = await import("../src/data/contacto.ts");
  const texto = mensajeWhatsApp("trabajos", { trabajo: "Frente en Tigre" });
  assert.equal(texto, 'Hola Diego, vi tu trabajo "Frente en Tigre" y quiero pedirte un presupuesto');
  assert.equal(new URL(linkWhatsApp("trabajos", { trabajo: "Frente en Tigre" })).searchParams.get("text"), texto);
});

test("without a detail every origin keeps its own message", async () => {
  const { mensajeWhatsApp } = await import("../src/data/contacto.ts");
  for (const origen of Object.keys(MENSAJES) as (keyof typeof MENSAJES)[]) assert.equal(mensajeWhatsApp(origen), MENSAJES[origen]);
});

test("the home's message builder asks for a quote of the chosen trade", async () => {
  const { mensajePedido } = await import("../src/data/contacto.ts");
  assert.equal(mensajePedido("Pintura"), MENSAJES.pintura);
  assert.equal(mensajePedido("Plomería"), "Hola Diego, quiero pedirte un presupuesto de plomería");
  assert.equal(mensajePedido("Puertas, ventanas y cerraduras"), "Hola Diego, quiero pedirte un presupuesto de puertas, ventanas y cerraduras");
});
