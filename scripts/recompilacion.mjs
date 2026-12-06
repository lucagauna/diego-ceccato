/**
 * Whether the database stopped asking GitHub for builds (supabase/recompilar.sql).
 * Pure on purpose: scripts/vigilar-recompilacion.mjs brings the dates, the tests feed their own.
 */

/** How long a build started by the database may take to show up before the trigger counts as broken. */
export const MARGEN_MINUTOS = 15;

/**
 * True when the newest job was published more than MARGEN_MINUTOS ago and no build started by the
 * database came after it. Deleted jobs cannot be checked this way: they are no longer in the table.
 *
 * @param {{ ultimoTrabajo: string | null, ultimoPedido: string | null, ahora: Date }} fechas
 *   ultimoTrabajo: when the newest job was created; ultimoPedido: when the newest workflow_dispatch run was created.
 */
export function disparadorFallo({ ultimoTrabajo, ultimoPedido, ahora }) {
  if (!ultimoTrabajo) return false;
  const publicado = new Date(ultimoTrabajo).getTime();
  if (ahora.getTime() - publicado < MARGEN_MINUTOS * 60_000) return false;
  return !ultimoPedido || new Date(ultimoPedido).getTime() < publicado;
}
