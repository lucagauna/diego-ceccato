import { test } from "node:test";
import assert from "node:assert/strict";
import { leer, comoHtml } from "./entorno.mjs";
import { OPINIONES } from "../src/data/opiniones.ts";
import { PERFIL_GOOGLE } from "../src/data/contacto.ts";

test("the client reviews copied from Google are the real ones, with first name and last initial only", () => {
  assert.deepEqual(
    OPINIONES.map((opinion) => opinion.autor),
    ["Mati G.", "Romina D.", "Ana Clara N.", "Daniela R."],
  );
  for (const opinion of OPINIONES) {
    assert.match(opinion.autor, /^[\p{L} ]+ \p{Lu}\.$/u, `${opinion.autor} must not carry a full surname`);
    assert.equal(opinion.estrellas, 5);
    assert.ok(opinion.texto.length > 20);
  }
});

for (const ruta of ["", "pintura/"]) {
  test(`${ruta || "home"}: shows every Google review with its author, stars and a link to the profile`, async () => {
    const html = await leer(ruta);
    const seccion = html.match(/<section[^>]*class="opiniones[\s\S]*?<\/section>/)?.[0] ?? "";
    assert.ok(seccion, `${ruta || "home"} has no reviews section`);
    assert.equal((seccion.match(/<h2[\s>]/g) ?? []).length, 1);
    for (const opinion of OPINIONES) {
      assert.ok(seccion.includes(comoHtml(opinion.texto)), `missing the review of ${opinion.autor}`);
      assert.ok(seccion.includes(comoHtml(opinion.autor)), `missing the author ${opinion.autor}`);
    }
    // The stars are drawn, so a screen reader hears them as words.
    assert.equal((seccion.match(/aria-label="5 de 5 estrellas"/g) ?? []).length, OPINIONES.length);
    assert.ok(seccion.includes(`href="${PERFIL_GOOGLE}"`), "the section does not link to the Google profile");
  });
}
