// 22 dic (Citas · salidas, S4 de docs/diseno/plan/citas-dinero-salidas.md) · Guardián ayudaMediaCitaSinDevolver: con la cita abierta, la Ayuda no devuelve dinero (el cobro final lo
// volvería a tomar). Lo que se decide queda acordado y se aplica al cerrar; «No me atendieron» primero cancela la cita y después devuelve.
//   (1) las tres puertas de la Ayuda (el negocio, el cliente que acepta, el equipo) miran la etapa con el candado de la cita ANTES de tocar dinero, y solo 'fuera' devuelve;
//   (2) lo acordado se escribe en un solo lugar, nunca pasa del total, se aplica una vez (solo de 'agreed' a 'applied', con la cita ya cerrada) y devuelve con la llave de la solicitud;
//   (3) la liquidación resta la rebaja y la aplica antes de salir;  (4) cita_total_final (la última versión) resta la rebaja y conserva el piso del depósito; una cita que no se da la cancela;
//   (5) «No me atendieron» cancela solo una cita sin empezar, bajo el candado, y devuelve por la puerta común (lib/devolucion-sola.ts);  (6) ampliar es una sola vez y guarda la versión de antes.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesAyudaMediaCita.cjs. Lo que pasa de verdad: pruebas/e2e/ayuda-media-cita.cjs.
const G = "ayudaMediaCitaSinDevolver";
export const NOMBRE = G;
const A = "apps/web/lib/ayuda-cita.ts", R = "apps/web/lib/ayuda-acuerdo.ts", T = "apps/web/lib/ayuda-etapa.ts", N = "apps/web/lib/citas-no-atendida.ts", E = "apps/web/lib/estimados.ts", S = "apps/web/app/admin/acciones-colas.ts", M = "packages/db/migrations/0584_ayuda_media_cita.sql";

export function ayudaMediaCitaSinDevolver({ existsSync, falla, sinComent, archivos, readFileSync }) {
  for (const f of [A, R, T, N, E, S, M]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la Ayuda a media cita");
  const t = Object.fromEntries([A, R, T, N, E, S].map((f) => [f, sinComent(f)]));
  const fn = (f, n) => { const i = t[f].search(new RegExp(`(?:export )?async function ${n}\\(`)); return i < 0 ? "" : t[f].slice(i, t[f].indexOf("\n}", i)); };
  const orden = (x, ...p) => { let i = -1; for (const y of p) { i = x.indexOf(y, i + 1); if (i < 0) return false; } return true; };
  // (1)
  const ne = fn(A, "responderAyudaCita"), cl = fn(A, "citaAyudaCliente"), eq = t[S].slice(t[S].indexOf("export async function decidirSop"));
  if (!orden(ne, 'if (h.etapa !== "fuera" && (await etapaConCandado(c, negocio, h.op)) !== h.etapa) return null;', "update help_requests set", "anotarDevolucionOperacion(") || !/if \(h\.etapa !== "fuera"\) \{\s*\} else if \(dec === "ok" && h\.wants === "devolver"/.test(ne))
    falla(G, A, 0, "responderAyudaCita: con la cita abierta no se devuelve; la etapa se mira otra vez con el candado antes de escribir");
  if (!orden(cl, 'if (h.etapa !== "fuera") {', "etapaConCandado(c, h.business_id, h.op)", "acordarRebaja(", "cambio();", "if (h.caida)", "devolverOperacion(")) falla(G, A, 0, "citaAyudaCliente: aceptar a media cita acuerda la rebaja; devolver es solo con la cita terminada");
  if (!orden(eq, "const etapa = await etapaConCandado(c, q.biz, q.op);", "acordarRebaja(", "cancelarNoAtendida(", 'if (etapa !== "fuera") return', "anotarDevolucionPago(")) falla(G, S, 0, "decidirSop: el equipo sigue la misma regla: la etapa de la cita, antes de anotar la devolución");
  if (!/pg_advisory_xact_lock\(hashtext\('cita:' \|\| \$1\)\)[\s\S]*for update of o/.test(fn(T, "etapaConCandado"))) falla(G, T, 0, "etapaConCandado: el candado de la cita y su fila bloqueada");
  if (!/\('road', 'in', 'est', 'work', 'xtra', 'ready'\)/.test(t[T])) falla(G, T, 0, "la etapa 'media' cubre de «en camino» a «listo»");
  // (2)
  for (const f of archivos.filter((x) => /^(apps\/web|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && x !== R && existsSync(x)))
    if (/\bset\b[^`]*\bagreed_(?:cents|state|due_cents)\s*=/.test(sinComent(f))) falla(G, f, 0, "la rebaja acordada se escribe solo en lib/ayuda-acuerdo.ts");
  const ac = fn(R, "acordarRebaja"), ap = fn(R, "aplicarRebaja"), dv = fn(R, "devolverRebaja");
  if (!orden(ac, "for update", "if (y.n != null) return", "topeRebaja(c, x.opId)", "x.centavos > tope", "agreed_state is null")) falla(G, R, 0, "acordarRebaja: una por solicitud y nunca más que el total de la cita");
  if (!/h\.agreed_state = 'agreed' and o\.status = 'done' and o\.status_detail = 'done'/.test(ap) || !/least\(h\.agreed_cents, greatest\(0,/.test(ap)) falla(G, R, 0, "aplicarRebaja: una vez, con la cita ya cerrada, y nunca más que lo acordado");
  if (!/Math\.min\(h\.due, h\.ya \+ Math\.max\(0, h\.libre\)\)/.test(dv) || !/idem: `ayr-\$\{h\.id\}`/.test(dv) || !/devolverOperacion\(/.test(dv)) falla(G, R, 0, "devolverRebaja: por devolverOperacion, con la llave de la solicitud y nunca más de lo que queda cobrado");
  // (3)
  if (!orden(fn(E, "planLiquidar"), "await aplicarRebaja(c, opId);", "if (!st.estimado && !st.extras.length && !sobra) return;")) falla(G, E, 0, "planLiquidar aplica la rebaja acordada, también sin estimado");
  if (!orden(fn(E, "cobrarLiquidacion"), "await devolverRebaja(opId)", ".length) return")) falla(G, E, 0, "cobrarLiquidacion devuelve la diferencia de la rebaja aunque no quede nada por cobrar");
  if (!/neto = Math\.max\(0, final - rebaja\)/.test(t[E]) || !/Math\.max\(0, neto - dep - cobrado\)/.test(t[E])) falla(G, E, 0, "lo que se cobra al cerrar trae restada la rebaja");
  // (4) la última definición de cita_total_final
  const ult = archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && existsSync(x) && /create or replace function cita_total_final\(/.test(readFileSync(x, "utf8"))).sort().at(-1) ?? M, q = readFileSync(ult, "utf8").replace(/--[^\n]*/g, "");
  if (!/greatest\([\s\S]*?cita_deposito\(o\.id\) end\)/.test(q) || !/agreed_state in \('agreed', 'applied'\)/.test(q)) falla(G, ult, 0, "cita_total_final: conserva el piso del depósito (menos en Auto y Hogar, decisión DS: loQueSobraVuelve) y resta la rebaja acordada");
  if (!/operations_acuerdo_cancela/.test(readFileSync(M, "utf8"))) falla(G, M, 0, "una cita que se cancela o no se da cancela lo acordado");
  // (5)
  const ca = fn(N, "cancelarNoAtendida");
  if (!orden(ca, "pg_advisory_xact_lock(hashtext('cita:' || $1))", "update operations", "and ${NADIE_ATENDIO} and exists", "h.reason = 'noatendio'") || !t[T].includes("export const NADIE_ATENDIO = `(${CITA_SIN_EMPEZAR} or ${LLEGO_SIN_MAS})`;") || !t[T].includes("export const CITA_SIN_EMPEZAR = `(o.kind = 'appointment' and o.status = 'confirmed' and coalesce(o.status_detail, '') = '')`;")) falla(G, N, 0, "cancelarNoAtendida: con el candado, y solo una cita confirmada sin empezar que tiene su «No me atendieron»");
  if (!orden(ca, "if (!u.rowCount) return null;", '.deberDevolucion(c, { opId, razon, ') || !/deuda = llaveCita\(o\.razon, o\.num, o\.hid\), L = await saldar\(deuda\);/.test(fn(N, "devolverNoAtendida")) || !/no_atendio: +\{ vuelve: true, llave: "ayr-"/.test(sinComent("apps/web/lib/cita-razones.ts"))) falla(G, N, 0, "devolverNoAtendida: por la puerta común (saldar), con la llave de la solicitud");
  // (6)
  if (!t[A].includes("or (h.widened_at is null or ${PASO_A_NADIE}) and h.created_at < coalesce(o.done_at, o.cancelled_at)") || !t[A].includes("or (h.widened_at is null or ${PASO_A_NADIE}) and o.status = 'expired' and") || !t[A].includes("const PASO_A_NADIE = `(h.reason = 'noatendio' and coalesce(h.first_version ? 'por', false))`;") || !fn(A, "ampliar").includes("jsonb_build_object('previa', h.first_version - 'por')") || !/const ANTES_JSON = `jsonb_build_object\('at', /.test(t[A]) || !orden(fn(A, "ampliar"), "widened_at = now()", "first_version = ${ANTES_JSON}", "${AMPLIABLE_SQL}")) falla(G, A, 0, "ampliar: una sola vez, después de terminar, y guarda cómo estaba");
}
