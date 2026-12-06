import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { BASE, leer } from "./entorno.mjs";

/** The database asks GitHub for a build when a job is published or deleted. This repository is public: the token must never be in it. */

const archivo = (ruta) => readFile(new URL(`../${ruta}`, import.meta.url), "utf8");

test("the rebuild script reads the token from the vault and carries none itself", async () => {
  const sql = await archivo("supabase/recompilar.sql");
  assert.ok(!/github_pat_[A-Za-z0-9_]{20,}/.test(sql), "a fine-grained token is in the file");
  assert.ok(!/gh[pousr]_[A-Za-z0-9]{20,}/.test(sql), "a GitHub token is in the file");
  assert.match(sql, /from vault\.decrypted_secrets/);
  assert.match(sql, /security definer/);
  assert.match(sql, /set search_path = ''/);
});

test("the rebuild script starts the same workflow that deploys the site, on main", async () => {
  const sql = await archivo("supabase/recompilar.sql");
  const flujo = await archivo(".github/workflows/deploy.yml");
  assert.match(sql, /api\.github\.com\/repos\/lucagauna\/diego-ceccato\/actions\/workflows\/deploy\.yml\/dispatches/);
  assert.match(sql, /'ref', 'main'/);
  assert.match(flujo, /^\s+workflow_dispatch:/m, "the workflow cannot be started from outside");
  assert.match(flujo, /branches: \[main\]/);
});

test("the token is loaded from the Vault screen, never typed into the SQL editor, which keeps a history", async () => {
  const sql = await archivo("supabase/recompilar.sql");
  assert.doesNotMatch(sql, /vault\.create_secret\(/);
  assert.doesNotMatch(sql, /vault\.update_secret\(/);
  assert.match(sql, /Integrations → Vault/);
  assert.match(sql, /github_recompilar/);
});

test("the script ends with a check that says whether everything was installed", async () => {
  const sql = await archivo("supabase/recompilar.sql");
  for (const pieza of [/extname = 'pg_net'/, /vault\.secrets where name = 'github_recompilar'/, /'pedir_recompilacion', 'recompilar_sitio'/, /tgname = 'recompilar_sitio'/]) {
    assert.match(sql, pieza);
  }
});

test("a job that is published or deleted asks for a build, and a failed request never blocks Diego", async () => {
  const sql = await archivo("supabase/recompilar.sql");
  assert.match(sql, /after insert or update or delete on public\.trabajos/);
  assert.match(sql, /exception\s+when others then/);
});

test("the upload page does not promise a time the site cannot keep", async () => {
  const html = await leer("publicar-trabajo/");
  const archivos = [...html.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1].slice(BASE.length));
  const codigo = (await Promise.all(archivos.map((a) => leer(a)))).join("\n");
  // assert.ok instead of assert.match: a failure must not print the whole bundle.
  assert.ok(!/dentro de la hora/.test(codigo), "the page still says a post shows within the hour");
  assert.ok(/Publicado\. Aparece en la web en unos minutos\./.test(codigo), "the page does not say when a post shows");
  assert.ok(/Borrado\. Desaparece de la web en unos minutos\./.test(codigo), "the page does not say when a deleted post goes away");
});
