// 23 dic (Transporte, mandato TR-0; Seguridad · S-38, datos personales: CE, nace con su «al revés») · Guardián datosDelViaje. Reglas:
//   (1) los datos personales de un viaje salen al plazo de Configuración (sp_notas_purga_dias): también el que nunca se cerró, y no el que tiene una ayuda sin resolver o una disputa abierta;
//   (2) salen todos a la vez (recogida, destino, provincia, nota y fotos), con la fila tomada y mirada otra vez, y la auditoría dice cuántas fotos, nunca los datos;
//   (3) la foto sale antes del almacén, y solo si ninguna otra fila la usa;
//   (4) lo corre el barrido, y todo viaje nace con su marca (details.pickup).
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesTransporteSeguro.cjs.
const G = "datosDelViaje";
export const NOMBRE = G;

export function datosDelViaje({ existsSync, falla, sinComent }) {
  const P = "apps/web/lib/viaje-purga.ts", B = "apps/web/lib/barrido.ts", V = "apps/web/lib/viajes.ts";
  if (!existsSync(P)) return falla(G, P, 0, "falta la limpieza de los datos de un viaje");
  const t = sinComent(P).replace(/\s+/g, " "), no = (f, m) => falla(G, f, 0, m), antes = (a, b) => t.includes(a) && t.includes(b) && t.indexOf(a) < t.indexOf(b);
  if (!t.includes('const PLAZO = `now() - make_interval(days => ${cfgSql("sp_notas_purga_dias")})`;')) no(P, "el plazo sale de Configuración");
  if (!t.includes("export const VIAJE_CUMPLIO = `o.scheduled_at < ${PLAZO} and (case when o.status in ${CERRADO} then coalesce(o.done_at, o.cancelled_at, o.updated_at) < ${PLAZO} else o.details->>'k' is distinct from 'caja' or o.scheduled_at < ${TOPE_CAJA} end) and") || !t.includes("const TOCA = `o.details ? 'pickup' and ${VIAJE_CUMPLIO}`;")) no(P, "toca todo viaje cuya fecha cumplió el plazo, también el que nunca se cerró (la caja en camino, con su tope)");
  if (!sinComent("apps/web/lib/citas-flujo.ts").includes("case when o.kind = 'trip' then ${VIAJE_CUMPLIO}")) no("apps/web/lib/citas-flujo.ts", "el destinatario de una caja sale con la misma regla");
  if (!t.includes("not exists (select 1 from help_requests h where h.operation_id = o.id and h.status <> 'resolved')")) no(P, "una ayuda sin resolver espera");
  if (!t.includes("not exists (select 1 from disputes d where d.operation_id = o.id and d.status in ('needs_response', 'under_review'))")) no(P, "una disputa abierta espera");
  if (!t.includes("o.kind = 'trip' and ${TOCA} for update of o skip locked`")) no(P, "se mira otra vez con la fila tomada");
  if (!t.includes("set details = details - 'pickup' - 'drop' - 'prov', customer_note = null where id = $1::bigint")) no(P, "salen la recogida, el destino, la provincia y la nota");
  if (!t.includes("JSON.stringify({ viaje: o.num, fotos: m.rowCount })")) no(P, "la auditoría no guarda los datos");
  if (!antes("await enOtraFila(f)", "F.borrarConVariantes(") || !antes("for update of o skip locked`", "if (!(await sacarFotos(fotos))) return false;") || !antes("if (!(await sacarFotos(fotos))) return false;", "update media set status = 'removed'")) no(P, "la foto: con la fila tomada, primero si otra fila la usa, después el almacén y al final su fila");
  if (!sinComent(B).includes('["viajesPurga", async () => (await import("./viaje-purga")).purgarViajes()]')) no(B, "el barrido corre viajesPurga");
  if (!sinComent(V).replace(/\s+/g, " ").includes("inc: s.inc, from: s.from, to: s.to, run, pickup, sms:")) no(V, "todo viaje nace con details.pickup: es la marca de la limpieza");
}
