// 24 dic (HGR-4) · Guardián garantiaSeReclama: la garantía del trabajo se reclama mientras viva, y solo eso.
//   (1) el plazo se calcula en un solo lugar (lib/garantia-reclamo, HASTA y VIVA, en la zona de la ciudad) y Mi casa lee ese;
//   (2) pedir la ayuda pasa por garantiaAlPedir: pasados los 7 días, solo «quedó mal», sin monto y sin pedir dinero;
//   (3) se reabre solo una solicitud cerrada, de la propia persona, sin visita pendiente y sin dinero de una segunda vuelta.
// Al revés: pruebas/alreves/alrevesGarantiaSeReclama.cjs. Prueba: pruebas/e2e/garantia-se-reclama.cjs.
const G = "garantiaSeReclama";
export const NOMBRE = G;
const L = "apps/web/lib/", R = `${L}garantia-reclamo.ts`, A = `${L}ayuda-cita.ts`, MC = `${L}mi-casa.ts`;

export function garantiaSeReclama({ readFileSync, existsSync, falla, sinComent }) {
  for (const f of [R, A, MC]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del reclamo de la garantía");
  const t = (f) => sinComent(f).replace(/\s+/g, " "), r = t(R), a = t(A), mc = t(MC);
  if (!r.includes("at time zone ci.timezone)::date + make_interval(months => ${meses}))::date") || !r.includes(">= (now() at time zone ci.timezone)::date")) falla(G, R, 0, "el último día se cuenta en la zona de la ciudad, con el día incluido");
  if (!mc.includes('HASTA("w.months")') || !mc.includes('VIVA("w.months")') || /make_interval\(months/.test(mc)) falla(G, MC, 0, "Mi casa calcula su propio vencimiento");
  if (!a.includes("garantiaAlPedir(c, { opId: o.id, userId, reciente: o.ok,") || !a.includes("if (gar.no) return") || !a.includes("if (gar.abre) o.ok = true;")) falla(G, A, 0, "pedir la ayuda no pasa por la regla de la garantía");
  if (!r.includes("if (x.reason !== mot) return") || !r.includes('x.wants !== "devolver" && x.cents == null') || !r.includes("if (!pideLoDeGarantia) return")) falla(G, R, 0, "pasados los 7 días se puede pedir otra cosa que arreglar lo que quedó mal");
  if (!r.includes("h.status = 'resolved' and not exists (select 1 from operations v where v.id = h.warranty_op_id") || !r.includes("r.idem_key like 'ay%-v' || h.id::text || '-p%'") || !r.includes("h.user_id = $2 and ${REABRE}")) falla(G, R, 0, "se reabre una solicitud abierta, de otra persona, con la visita pendiente o que repetiría una llave de dinero");
}
