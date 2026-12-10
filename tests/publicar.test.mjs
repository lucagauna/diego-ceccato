import { test } from "node:test";
import assert from "node:assert/strict";
import { BASE, leer } from "./entorno.mjs";

/** The page where Diego publishes a job. That it stays hidden is checked with the other tools, in herramienta.test.mjs. */

test("the upload page asks for an email and a password the browser can remember", async () => {
  const html = await leer("publicar-trabajo/");
  assert.match(html, /<input[^>]*type="email"[^>]*autocomplete="username"/);
  assert.match(html, /<input[^>]*type="password"[^>]*autocomplete="current-password"/);
});

test("the upload page takes several photos, the five kinds of job, the localidad and the barrio", async () => {
  const html = await leer("publicar-trabajo/");
  assert.match(html, /<input[^>]*type="file"[^>]*accept="image\/\*"[^>]*multiple/);
  for (const tipo of ["interiores", "exteriores", "hierro-madera", "grietas-humedad", "arreglos"]) {
    assert.match(html, new RegExp(`<input[^>]*name="tipo"[^>]*value="${tipo}"`), `no choice for ${tipo}`);
  }
  // The partidos come grouped by zona.
  const zonas = { "Zona Norte": ["Vicente López", "San Isidro", "San Fernando", "Tigre", "Malvinas Argentinas", "Pilar"], "Zona Sur": ["Quilmes", "Lomas de Zamora"] };
  for (const [zona, partidos] of Object.entries(zonas)) {
    const grupo = html.match(new RegExp(`<div[^>]*data-zona="${zona}"[\\s\\S]*?</div>\\s*</div>`))?.[0] ?? "";
    assert.match(grupo, new RegExp(zona), `no group for ${zona}`);
    for (const partido of partidos) {
      assert.match(grupo, new RegExp(`<input[^>]*name="partido"[^>]*value="${partido}"`), `${zona} has no choice for ${partido}`);
    }
  }
  assert.match(html, /<input[^>]*name="partido"[^>]*value="otro"/, "no choice for a place outside the list");
  // Each partido shows its own localidades.
  const tigre = html.match(/<div[^>]*data-localidades="Tigre"[\s\S]*?<\/div>\s*<\/div>/)?.[0] ?? "";
  for (const localidad of ["General Pacheco", "Nordelta", "Benavídez", "Don Torcuato"]) {
    assert.match(tigre, new RegExp(`<input[^>]*name="localidad"[^>]*value="${localidad}"`), `Tigre has no choice for ${localidad}`);
  }
  assert.doesNotMatch(tigre, /value="Olivos"/, "Tigre shows a localidad of another partido");
  assert.match(html, /<input[^>]*type="text"[^>]*name="barrio"[^>]*maxlength="40"/, "no field for the barrio");
});

test("the text of a job asks for the problem, what was done and the materials", async () => {
  const html = await leer("publicar-trabajo/");
  const campo = html.match(/<label class="campo"[^>]*>\s*<span class="campo__rotulo"[^>]*>[^<]*<\/span>\s*<textarea name="texto"[\s\S]*?<\/label>/)?.[0] ?? "";
  assert.match(campo, /problema/);
  assert.match(campo, /qué hiciste/i);
  assert.match(campo, /materiales|con qué/);
});

test("nothing is published without ticking the privacy reminder", async () => {
  const html = await leer("publicar-trabajo/");
  const casilla = html.match(/<input[^>]*name="privacidad"[^>]*>/)?.[0] ?? "";
  assert.match(casilla, /type="checkbox"/);
  assert.match(casilla, /required/);
  assert.match(html, /caras/);
  assert.match(html, /números de casa/);
  assert.match(html, /dueño/);
});

test("the secret key of the database never reaches the site", async () => {
  const html = await leer("publicar-trabajo/");
  const archivos = [...html.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1].slice(BASE.length));
  const codigo = (await Promise.all(archivos.map((a) => leer(a)))).join("\n") + html;
  // assert.ok instead of assert.match: a failure must not print the whole bundle.
  assert.ok(/sb_publishable_[A-Za-z0-9_-]{20,}/.test(codigo), "the page needs the publishable key to talk to the database");
  // The client library names these keys in its own messages; what must never appear is a key itself.
  assert.ok(!/sb_secret_[A-Za-z0-9_-]{8,}/.test(codigo), "a secret key is in the page");
  assert.ok(!/eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\./.test(codigo), "a signed token is in the page");
});

test("the text of a job takes up to 2000 characters, the same limit the database accepts", async () => {
  const { MAX_TEXTO } = await import("../src/data/trabajos.ts");
  const { readFile } = await import("node:fs/promises");
  assert.equal(MAX_TEXTO, 2000);
  const html = await leer("publicar-trabajo/");
  assert.match(html, new RegExp(`<textarea name="texto"[^>]*maxlength="${MAX_TEXTO}"`));
  for (const archivo of ["trabajos.sql", "texto.sql"]) {
    const sql = await readFile(new URL(`../supabase/${archivo}`, import.meta.url), "utf8");
    // The constraint itself, not the expected output quoted in a comment.
    const limites = [...sql.matchAll(/check \(char_length\(texto\) <= (\d+)\)/g)].map(([, n]) => Number(n));
    assert.deepEqual(limites, [MAX_TEXTO], `${archivo} must allow exactly ${MAX_TEXTO} characters`);
  }
});

test("the text of a job shows how many characters are left, so it is never cut without notice", async () => {
  const html = await leer("publicar-trabajo/");
  const cuenta = html.match(/<[^>]*data-cuenta-texto[^>]*>([^<]*)</);
  assert.ok(cuenta, "no character counter next to the text");
  assert.match(cuenta[0], /aria-live="polite"/);
  assert.match(cuenta[1], /Hasta 2000 caracteres/);
});
