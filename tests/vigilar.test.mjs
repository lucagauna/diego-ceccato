import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { MARGEN_MINUTOS, disparadorFallo } from "../scripts/recompilacion.mjs";

/**
 * The scheduled build checks that the database is still asking for builds: a job published more
 * than MARGEN_MINUTOS ago with no build started by the database after it means the trigger failed.
 */

const ahora = new Date("2026-12-06T12:00:00Z");
const hace = (minutos) => new Date(ahora.getTime() - minutos * 60_000).toISOString();

test("the margin before calling the trigger broken is fifteen minutes", () => {
  assert.equal(MARGEN_MINUTOS, 15);
});

test("with no job published there is nothing to check", () => {
  assert.equal(disparadorFallo({ ultimoTrabajo: null, ultimoPedido: null, ahora }), false);
});

test("a job published more than fifteen minutes ago with no build from the database means the trigger failed", () => {
  assert.equal(disparadorFallo({ ultimoTrabajo: hace(16), ultimoPedido: null, ahora }), true);
});

test("a job published more than fifteen minutes ago whose build came only before it means the trigger failed", () => {
  assert.equal(disparadorFallo({ ultimoTrabajo: hace(30), ultimoPedido: hace(40), ahora }), true);
});

test("a job followed by a build from the database is fine", () => {
  assert.equal(disparadorFallo({ ultimoTrabajo: hace(30), ultimoPedido: hace(29), ahora }), false);
});

test("a job published less than fifteen minutes ago is not judged yet: its build may still be queued", () => {
  assert.equal(disparadorFallo({ ultimoTrabajo: hace(14), ultimoPedido: null, ahora }), false);
});

test("the check runs only on scheduled builds, after the deploy, and can read the runs of this repository", async () => {
  const flujo = await readFile(new URL("../.github/workflows/deploy.yml", import.meta.url), "utf8");
  const trabajo = flujo.match(/^  vigilar:\n[\s\S]*?(?=^  \S|(?![\s\S]))/m)?.[0];
  assert.ok(trabajo, "deploy.yml has no vigilar job");
  assert.match(trabajo, /needs: deploy/);
  assert.match(trabajo, /if: github\.event_name == 'schedule'/);
  assert.match(trabajo, /actions: read/);
  assert.match(trabajo, /node scripts\/vigilar-recompilacion\.mjs/);
  assert.match(trabajo, /GITHUB_TOKEN: \$\{\{ secrets\.GITHUB_TOKEN \}\}/);
});
