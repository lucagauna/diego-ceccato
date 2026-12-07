import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PARTIDOS, PARTIDOS_POR_ZONA, lugarDe, zonaDe } from "../src/data/lugares.ts";

test("the database accepts exactly the partidos and localidades the site knows", async () => {
  const sql = await readFile(new URL("../supabase/lugar.sql", import.meta.url), "utf8");
  const pares = [...sql.matchAll(/\('([^']+)', '([^']+)'\)/g)].map(([, p, l]) => `${p}/${l}`);
  const esperados = Object.entries(PARTIDOS).flatMap(([p, ls]) => ls.map((l) => `${p}/${l}`));
  assert.deepEqual(pares.sort(), esperados.sort());
  const soloPartido = sql.match(/localidad is null and partido in \(([^)]*)\)/)?.[1] ?? "";
  assert.deepEqual([...soloPartido.matchAll(/'([^']+)'/g)].map(([, p]) => p).sort(), Object.keys(PARTIDOS).sort());
});

test("each partido belongs to exactly one zona, and the zona follows from the partido", () => {
  const enZonas = Object.values(PARTIDOS_POR_ZONA).flat();
  assert.deepEqual([...enZonas].sort(), Object.keys(PARTIDOS).sort());
  assert.equal(new Set(enZonas).size, enZonas.length, "a partido is in two zonas");
  assert.deepEqual(Object.keys(PARTIDOS_POR_ZONA), ["Zona Norte", "Zona Sur"]);
  assert.equal(zonaDe("Tigre"), "Zona Norte");
  assert.equal(zonaDe("Pilar"), "Zona Norte");
  assert.equal(zonaDe("Quilmes"), "Zona Sur");
  assert.equal(zonaDe("Lomas de Zamora"), "Zona Sur");
});

test("a typed name finds its place, ignoring case and accents, unless two partidos share it", () => {
  assert.deepEqual(lugarDe("benavidez"), { partido: "Tigre", localidad: "Benavídez" });
  assert.deepEqual(lugarDe("Malvinas Argentinas"), { partido: "Malvinas Argentinas", localidad: null });
  assert.equal(lugarDe("Villa Adelina"), null);
  assert.equal(lugarDe("El Zorzal"), null);
});
