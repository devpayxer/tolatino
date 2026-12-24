// 24 dic (HGR-4) · Guardián garantiaSeReclama: la garantía del trabajo se reclama mientras viva, y solo eso.
//   (1) el plazo se calcula en un solo lugar (lib/garantia-reclamo, HASTA y VIVA, en la zona de la ciudad) y Mi casa lee ese;
//   (2) pedir la ayuda pasa por garantiaAlPedir: pasados los 7 días, solo «quedó mal», sin monto y sin pedir dinero;
//   (3) se reabre solo una solicitud cerrada, de la propia persona, sin visita pendiente y sin dinero de una segunda vuelta.
//   (4) HGR-3 · la visita sin cargo de una visita de plan la pone solo garantia-plan: la pide su dueña (o el negocio al aceptar, o el equipo con su permiso), con el «sí» guardado, una sola viva,
//       en $0, fuera del plan y con los candados en su orden.
// Al revés: pruebas/alreves/alrevesGarantiaSeReclama.cjs. Pruebas: pruebas/e2e/garantia-se-reclama.cjs y plan-garantia.cjs.
const G = "garantiaSeReclama";
export const NOMBRE = G;
const L = "apps/web/lib/", R = `${L}garantia-reclamo.ts`, A = `${L}ayuda-cita.ts`, MC = `${L}mi-casa.ts`;
const GP = `${L}garantia-plan.ts`, AA = "apps/web/app/(app)/cita/[num]/ayuda/acciones.ts", AC = "apps/web/app/admin/acciones-colas.ts";

export function garantiaSeReclama({ readFileSync, existsSync, falla, sinComent }) {
  for (const f of [R, A, MC, GP, AA, AC]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del reclamo de la garantía");
  const t = (f) => sinComent(f).replace(/\s+/g, " "), r = t(R), a = t(A), mc = t(MC);
  if (!r.includes("at time zone ci.timezone)::date + make_interval(months => ${meses}))::date") || !r.includes(">= (now() at time zone ci.timezone)::date")) falla(G, R, 0, "el último día se cuenta en la zona de la ciudad, con el día incluido");
  if (!mc.includes('HASTA("w.months")') || !mc.includes('VIVA("w.months")') || /make_interval\(months/.test(mc)) falla(G, MC, 0, "Mi casa calcula su propio vencimiento");
  if (!a.includes("garantiaAlPedir(c, { opId: o.id, userId, reciente: o.ok,") || !a.includes("if (gar.no) return") || !a.includes("if (gar.abre) o.ok = true;")) falla(G, A, 0, "pedir la ayuda no pasa por la regla de la garantía");
  if (!r.includes("if (x.reason !== mot) return") || !r.includes('x.wants !== "devolver" && x.cents == null') || !r.includes("if (!pideLoDeGarantia) return")) falla(G, R, 0, "pasados los 7 días se puede pedir otra cosa que arreglar lo que quedó mal");
  if (!r.includes("h.status = 'resolved' and not exists (select 1 from operations v where v.id = h.warranty_op_id") || !r.includes("r.idem_key like 'ay%-v' || h.id::text || '-p%'") || !r.includes("h.user_id = $2 and ${REABRE}")) falla(G, R, 0, "se reabre una solicitud abierta, de otra persona, con la visita pendiente o que repetiría una llave de dinero");
  // (4)
  const g = t(GP), aa = t(AA), ac = t(AC), po = g.slice(g.indexOf("export async function ponerGarantiaDePlan("), g.indexOf("export async function ponerGarantiaCliente(")), cl = g.slice(g.indexOf("export async function ponerGarantiaCliente("), g.indexOf("export async function avisarGarantia("));
  if (!/export async function ayudaCitaGarantia\(numero: string\): Promise<R> \{ if \(!\(await mismoOrigen\(\)\)\) return NO; const u = await yo\(\); if \(!u\) return [^;]*; return ponerGarantiaCliente\(u\.id, String\(numero \?\? ""\)\); \}/.test(aa)) falla(G, AA, 0, "la visita sin cargo de un plan se pide sin sesión, desde otro sitio o con una cuenta que manda la pantalla");
  if (!cl.includes("where o.number = $1 and o.user_id = $2 and h.user_id = $2`, [numero, userId]") || !cl.includes("await ponerAcceso(c, { usuario: userId });") || !cl.includes("await ponerGarantiaDePlan(c, h.op, h.id) : null")) falla(G, GP, 0, "la visita sin cargo de un plan la puede pedir quien no es su dueña");
  if (!t(`${L}ayuda-plan.ts`).includes("(h.wants = 'reponer' and h.status in ('answered', 'resolved') and (h.decision = 'ok' or (h.closed_by = 'admin' and h.warranty_op_id is not null)))") || !po.includes("(${DA_GARANTIA_SQL} or ($3::boolean and h.wants = 'reponer' and h.status = 'resolved' and h.closed_by = 'admin')) for update of h`, [ayuda, opId, equipo, v.tz]") || !po.includes("${DADA_DE_PLAN_SQL} for update of o`")) falla(G, GP, 0, "nace una visita sin cargo sin el «sí» del negocio o del equipo, o de una visita que no se dio");
  const rs = ac.slice(ac.indexOf("export async function reponerSop(")), paso = ["await G.candadosDeGarantia(c, q.op);", "const antes = G ? await cerrar() : null; if (antes && !antes.rowCount) throw new NoReponer(", "await G.ponerGarantiaDePlan(c, q.op, q.subject_id, true)", "if (q.dada && !g?.num) throw new NoReponer("].map((x) => rs.indexOf(x));
  if (paso.some((x, k) => x < 0 || (k && x < paso[k - 1]))) falla(G, AC, 0, "el equipo pone la visita sin cargo antes de escribir su «sí», o un «no» de después deja algo a medias");
  if ((ac.match(/ponerGarantiaDePlan\(c, q\.op, q\.subject_id, true\)/g) ?? []).length !== 1 || (a.match(/ponerGarantiaDePlan\(/g) ?? []).length !== 1 || !a.includes('if (dec === "ok" && h.wants === "reponer" && h.dada) vuelve = await (await import("./garantia-plan")).ponerGarantiaDePlan(c, h.op, h.id);')) falla(G, A, 0, "la visita sin cargo de un plan nace por otro camino que el «sí» del negocio o del equipo");
  if (!po.includes("if (h.ya) return") || !po.includes("w.id = h.warranty_op_id and not garantia_perdida(w.id)") || !po.includes("(warranty_op_id is null or garantia_perdida(warranty_op_id))`, [ayuda, op])).rowCount) throw")) falla(G, GP, 0, "una solicitud puede tener dos visitas sin cargo vivas");
  const det = /const det = \{[^;]*\};/.exec(po)?.[0] ?? "", sinCopia = det.replace("...copiaDeLugar(d, s)", "");
  // Lo único que se copia de golpe es el lugar (planes › copiaDeLugar), y esa función no trae nada del plan.
  const pl = t(`${L}planes.ts`), cop = /export function copiaDeLugar\(.*?\) \{ const llave = d\.acceso === "llave"; return \{ (.*?) \}; \} /.exec(pl)?.[1] ?? "";
  if (!/^casa: .*, acceso: .*, accesoNota: .*, landlord: /.test(cop) || /\b(plan|mes|repone|reponePor|reponeDe|fija)\b|\.\.\.|\[/.test(cop)) falla(G, `${L}planes.ts`, 0, "la copia del lugar trae algo más que la casa, cómo entrar y si es rentada");
  if (!det.includes("warr: h.num, garantiaDe: v.num") || /\b(plan|mes|repone|reponePor|reponeDe|fija)\b\s*:|\.\.\./.test(sinCopia) || !po.includes("$9::jsonb, 0, 0, 'none',") || /update (operations|plan_|payments|refunds)|insert into (plan_|payments|refunds)/.test(po)) falla(G, GP, 0, "la visita sin cargo cuenta como una del plan, cobra algo o mueve el plan");
  const cand = g.slice(g.indexOf("export async function candadosDeGarantia("), g.indexOf("export async function ponerGarantiaDePlan(")), ya = ["pg_advisory_xact_lock(hashtext('cita:'", "from operations where id = $1::bigint for update`", "l.kind = 'plan' for update of s`"].map((x) => cand.indexOf(x));
  if (ya.some((x, k) => x < 0 || (k && x < ya[k - 1]))) falla(G, GP, 0, "el equipo no toma las citas, la visita y el plan antes que la solicitud");
  const orden = ["pg_advisory_xact_lock(hashtext('cita:'", "for update of o`", "for update of s`", "for update of h`"].map((x) => po.indexOf(x));
  if (orden.some((x, k) => x < 0 || (k && x < orden[k - 1]))) falla(G, GP, 0, "los candados no van en su orden (citas, visita, plan, solicitud)");
}
