// 23 dic (Hogar 2 · admin-avisos-1, 8 y 9) · Guardián decisionLlegaAlNegocio:
//   (1) decidirSop y reponerSop avisan la decisión TAMBIÉN al negocio, una vez, con su enlace, sin el nombre del cliente ni lo que se le escribió;
//   (2) «cobros con tarjeta» del 360 del negocio se cuentan con el MISMO filtro de estado que la suma, y el 360 de la persona dice bruto igual;
//   (3) el motivo escrito de una cancelación de Salud o Profesionales no sale en el Super Admin.
// Al revés: pruebas/alreves/alrevesDecisionNegocio.cjs. Prueba: pruebas/e2e/admin-citas-cierre.cjs.
const G = "decisionLlegaAlNegocio";
export const NOMBRE = G;
const AC = "apps/web/app/admin/acciones-colas.ts", DN = "apps/web/lib/admin-dinero.ts", US = "apps/web/lib/admin-usuarios.ts", TX = "apps/web/lib/admin-tx.ts", M = "packages/db/migrations/0842_aviso_decision_negocio.sql";
const COBRADO = "status in ('captured', 'partially_refunded', 'refunded')";

export function decisionLlegaAlNegocio({ readFileSync, existsSync, falla, sinComent }) {
  for (const f of [AC, DN, US, TX, M]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del aviso al negocio o de las cifras del 360");
  const a = sinComent(AC).replace(/\s+/g, " ");
  const trozo = (desde, hasta) => { const i = a.indexOf(desde), j = a.indexOf(hasta, i + 1); return i < 0 ? "" : a.slice(i, j < 0 ? undefined : j); };
  const aviso = trozo("async function avisarDecisionAlNegocio(", "export async function decidirSop(");
  const sop = trozo("export async function decidirSop(", "class NoReponer"), rep = trozo("export async function reponerSop(", "export async function decidirRep(");
  if (!aviso.includes('await avisarNegocio(h.biz, "biz_ayuda_decidida",') || !aviso.includes("unaVez: `sop_decidido:${caso}`") || !aviso.includes("href: enPanel(h.biz, h.k, h.num)")) falla(G, AC, 0, "el aviso de la decisión no va al negocio, una vez y con su enlace");
  if (/join users|first_name|cliente:|motivo:|mensaje/.test(aviso)) falla(G, AC, 0, "el aviso al negocio lleva datos del cliente o lo que se le escribió");
  if (!sop.includes('if ("decision" in r && r.decision) await avisarDecisionAlNegocio(id, r.caso, { decision: r.decision })')) falla(G, AC, 0, "decidirSop no avisa la decisión al negocio");
  if ((sop.match(/return \{ ok: true as const, decision, mensaje:/g) ?? []).length !== 3) falla(G, AC, 0, "una salida de decidirSop resuelve sin decir la decisión (el negocio no se entera)");
  if ((sop.match(/\? null\b/g) ?? []).length !== 1 || !sop.includes(": a.cancelada ? null")) falla(G, AC, 0, "solo la cita cancelada (que ya tiene su aviso) va sin decisión");
  // 24 dic · Repone por dos caminos (el pedido y la visita de un plan): cada salida buena, con su aviso justo antes. Con mirar que hubiera uno, quitar el otro no se veía.
  const salidas = rep.split("return { ok: true, mensaje: r.mensaje };").slice(0, -1);
  if (salidas.length < 2 || !salidas.every((t) => /await avisarDecisionAlNegocio\(id, r\.ayuda, \{ decision: \{ es: `[^;]+\.catch\(\(\) => undefined\); $/.test(t))) falla(G, AC, 0, "reponerSop no avisa la decisión al negocio en cada camino");
  const d = sinComent(DN);
  if (!d.includes(`sum(amount_cents) filter (where ${COBRADO}), 0)::int as cobrado`) || !d.includes(`count(*) filter (where ${COBRADO})::int as n`)) falla(G, DN, 0, "«cobros con tarjeta» no se cuenta con el filtro de la suma cobrada");
  if (!sinComent(US).includes("sum(p.amount_cents) filter (where p.status in ('captured', 'partially_refunded', 'refunded') and p.created_at > now() - interval '90 days'), 0)::int as cobrado")) falla(G, US, 0, "«Cobrado» de la persona no es el mismo bruto que el del negocio");
  if (!sinComent(TX).includes('if (razon === "negocio" && (rubro === "salud" || rubro === "pro")) return')) falla(G, TX, 0, "el motivo de una cancelación de Salud o Profesionales sale en el Super Admin");
  if (!readFileSync(M, "utf8").includes("('biz_ayuda_decidida', 'biz', null, false, 'nunca', true, false, 'negocio', false,")) falla(G, M, 0, "la plantilla del aviso no es del negocio (app 'negocio', sin grupo que se apague)");
}
