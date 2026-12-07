import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PARTIDOS, lugarDe } from "../src/data/lugares.ts";

test("the database accepts exactly the partidos and localidades the site knows", async () => {
  const sql = await readFile(new URL("../supabase/lugar.sql", import.meta.url), "utf8");
  const pares = [...sql.matchAll(/\('([^']+)', '([^']+)'\)/g)].map(([, p, l]) => `${p}/${l}`);
  const esperados = Object.entries(PARTIDOS).flatMap(([p, ls]) => ls.map((l) => `${p}/${l}`));
  assert.deepEqual(pares.sort(), esperados.sort());
});

test("a typed name finds its place, ignoring case and accents, unless two partidos share it", () => {
  assert.deepEqual(lugarDe("benavidez"), { partido: "Tigre", localidad: "Benavídez" });
  assert.deepEqual(lugarDe("Malvinas Argentinas"), { partido: "Malvinas Argentinas", localidad: null });
  assert.equal(lugarDe("Villa Adelina"), null);
  assert.equal(lugarDe("El Zorzal"), null);
});
