/**
 * Runs after every scheduled build (.github/workflows/deploy.yml, job "vigilar").
 *
 * The scheduled build hides a broken rebuild trigger: posts still show up, only hours late. So this
 * script fails, and GitHub emails the owner, when the newest job has no build started by the
 * database after it. The usual cause is an expired token: see "Diego's job posts" in README.md.
 */
import { SUPABASE_CLAVE, SUPABASE_URL } from "../src/data/trabajos.ts";
import { MARGEN_MINUTOS, disparadorFallo } from "./recompilacion.mjs";

const ESPERA = 30_000;
const REPO = process.env.GITHUB_REPOSITORY ?? "lucagauna/diego-ceccato";

async function pedir(url, headers) {
  const respuesta = await fetch(url, { headers, signal: AbortSignal.timeout(ESPERA) });
  if (!respuesta.ok) throw new Error(`${respuesta.status} ${respuesta.statusText} from ${url}`);
  return respuesta.json();
}

const [trabajo] = await pedir(`${SUPABASE_URL}/rest/v1/trabajos?select=creado&order=creado.desc&limit=1`, {
  apikey: SUPABASE_CLAVE,
  Accept: "application/json",
});

const { workflow_runs: corridas } = await pedir(
  `https://api.github.com/repos/${REPO}/actions/workflows/deploy.yml/runs?event=workflow_dispatch&per_page=1`,
  {
    Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  },
);

const ultimoTrabajo = trabajo?.creado ?? null;
const ultimoPedido = corridas[0]?.created_at ?? null;
console.log(`Newest job: ${ultimoTrabajo ?? "none"}. Newest build started by the database: ${ultimoPedido ?? "none"}.`);

if (disparadorFallo({ ultimoTrabajo, ultimoPedido, ahora: new Date() })) {
  console.error(
    `The rebuild trigger is not working: a job published more than ${MARGEN_MINUTOS} minutes ago started no build. ` +
      "Run step 7 of supabase/recompilar.sql: a 0 means the trigger is not installed. If it is, the GitHub token in the " +
      "Supabase Vault most likely expired: replace it as step 2 says, then check with step 6.",
  );
  process.exit(1);
}
