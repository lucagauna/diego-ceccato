import { test } from "node:test";
import assert from "node:assert/strict";
import { leer } from "./entorno.mjs";
import { HORARIO } from "../src/data/contacto.ts";

const html = await leer("");
const lista = html.match(/<ol[^>]*class="pasos[^"]*"[^>]*>([\s\S]*?)<\/ol>/)?.[1] ?? "";
const pasos = [...lista.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());

test("the home explains asking for a quote in three numbered steps", () => {
  assert.equal(pasos.length, 3, "expected an ordered list of three steps");
  assert.match(pasos[0], /Tocá el botón verde\. Se abre WhatsApp con un mensaje ya escrito\./);
  assert.match(pasos[1], /Mandá una foto de lo que hay que pintar o arreglar\. Tocá el clip 📎 y elegí la foto\./);
  assert.match(pasos[2], new RegExp(`Te digo cuánto sale\. Atiendo ${HORARIO.toLowerCase()}\.`));
});

test("the steps come before the message builder and the quote button", () => {
  const cuerpo = html.split("<body")[1];
  const pasosEn = cuerpo.search(/class="pasos/);
  const armarEn = cuerpo.search(/data-armar[\s>"=]/);
  // The hero has its own quote button; the one that matters here is the button after the builder.
  const botonEn = cuerpo.indexOf('class="pedir', armarEn);
  assert.ok(pasosEn !== -1 && pasosEn < armarEn && armarEn < botonEn, `order: steps ${pasosEn}, builder ${armarEn}, button ${botonEn}`);
});

test("the steps replace the old paragraph instead of repeating it", () => {
  assert.doesNotMatch(html, /Para el presupuesto, mandame una foto por WhatsApp de lo que hay que pintar o arreglar/);
});
