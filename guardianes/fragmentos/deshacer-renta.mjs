// Seguridad · S-70 · Guardián deshacerDevuelveTodo (dinero y permisos: CE, nace con su «al revés»). Deshacer la entrega de una renta devuelve todo una vez, y nada se cobra otra vez hasta que vuelva.
//   (1) deshacerRecogida: nunca a uno mismo; la renta y sus cobros tomados ANTES de leer; solo si está fuera, antes de su día, sin cobros en camino y sin disputa; todas las partes o ninguna; la
//       pasarela, fuera de la transacción; y dice lo que pasó con el dinero, leído del libro.
//   (2) «La recogió» mira sinVolver antes de anotar el cobro, y sinVolver cuenta como devuelto solo lo que de verdad volvió (nunca lo que va en camino).
//   (3) «Un día más» toma la renta y la lee otra vez en la transacción que anota el cobro.
//   (4) En el panel, deshacer pide «Cobros y plan» (pay). (5) Al cancelar o vencer, «no se cobró nada» sale de loCobrado o vueltaDe.
// Al revés: pruebas/alreves/alrevesDeshacerRenta.cjs. Lo que pasa de verdad: pruebas/e2e/s70-renta.cjs.
export const NOMBRE = "deshacerDevuelveTodo";
const R = "apps/web/lib/rentas.ts", P = "apps/web/app/panel/acciones-rentas.ts";
export function deshacerDevuelveTodo({ falla, sinComent }) {
  const s = sinComent(R), no = (m, f = R) => falla(NOMBRE, f, 0, m);
  const fn = (n) => { const i = s.search(new RegExp(`function ${n}\\(`)); return i < 0 ? "" : s.slice(i).split(/\n}\n/)[0]; };
  // Cada trozo está y en este orden.
  const orden = (z, ...L) => { let i = -1; for (const x of L) { const j = z.indexOf(x, i + 1); if (j < 0) return false; i = j; } return true; };
  const d = fn("deshacerRecogida"), k = d.indexOf("await tx(async (c)"), fin = d.indexOf("}).catch("), t = k < 0 || fin < k ? "" : d.slice(k, fin);
  if (!t) return no("no encuentro deshacerRecogida y su transacción: cambió de nombre o se fue");
  if (!/\n  if \(await esSuPersona\(db\(\), q\.actorId, x\.uid\)\) return no\(/.test(d.slice(0, k))) no("deshacer: nadie se devuelve a sí mismo, ni desde el panel ni desde Transacciones");
  if (!orden(t, "select 1 from rentals where id = $1::bigint for update", "select 1 from payments where operation_id = $1::bigint order by id for update", "const y = await tomarRenta(c, x);", 'if (y.st !== "out") return no(')) no("deshacer: la renta y sus cobros se toman, en ese orden, antes de leer");
  const w = t.search(/anotarDevolucionOperacion\(|\bupdate \w+ set\b/), a = t.slice(0, w < 0 ? 0 : w);
  if (!/const h = await yaEsHora\(c, \{ op: y\.id,/.test(a) || !/if \(h\.vale && !h\.antes\) return no\(/.test(a)) no("deshacer: solo hasta que llega su día");
  if (!/if \(y\.enCamino \|\| \(await c\.query\(`select 1 from hold_renewals h [^`]*h\.status = 'pending'`, \[x\.op\]\)\)\.rowCount\) return \{ ok: false/.test(a)) no("deshacer: con un cobro o una renovación en camino, no");
  if (!/if \(\(await c\.query\(`select 1 from disputes d [^`]*d\.status <> 'won'`, \[x\.op\]\)\)\.rowCount\) return no\(/.test(a)) no("deshacer: con una disputa del banco, no");
  if (!orden(t, "anotarDevolucionOperacion(", "if (!d.ok) throw new NoSeDeshace(d.msg);", "update rentals set status = 'held'")) no("deshacer: todas las partes de la devolución o ninguna, antes de cambiar la renta");
  if (/ejecutarDevolucionPago\(|soltarDeshecho\(|pasarela\./.test(t) || !orden(d.slice(fin), "if (!r.ok) return", "ejecutarDevolucionPago(", "soltarDeshecho(", "await vueltaDe(x.op)", 'if (v === "revisa") return {')) no("deshacer: la pasarela va después de la transacción, y lo que se dice sale de lo que pasó");
  const q = s.match(/const SIN_VOLVER = `([^`]*)`;/)?.[1] ?? "", volvio = q.match(/lateral \(select (greatest\([\s\S]*?) as volvio,/)?.[1] ?? "";
  if (!volvio || /'pending'/.test(volvio) || !/filter \(where q\.status = 'done'\)/.test(volvio) || !/filter \(where q\.status <> 'done' and coalesce\(q\.manual_at, q\.outside_at, q\.chargeback_at\) is not null\)/.test(volvio)
    || !/sum\(greatest\(0, p\.amount_cents - v\.volvio\)\), 0\)::int as falta/.test(q) || !/p\.kind in \('rental', 'security'\)/.test(q)) no("lo que falta por volver cuenta solo lo devuelto de verdad: una devolución en camino o rechazada sigue sin volver");
  if (!/const sinVolver = async [^\n]*\(SIN_VOLVER, \[op\]\)[^\n]*return v\.falta > 0 \|\| v\.retenido; \};/.test(s)) no("sinVolver mira lo que falta y el depósito retenido");
  const n = fn("rentaNegocio"), g = n.slice(Math.max(0, n.indexOf('=== "recogio")')));
  if (!orden(g, "await tomarRenta(c, x);", "if (y.des && (await sinVolver(c, x.op))) return no(", "anotarCobro(")) no("«La recogió»: antes de cobrar otra vez, lo de la entrega deshecha ya volvió");
  const c = fn("rentaCliente"), i = c.indexOf('if (que === "dia") {'), u = i < 0 ? "" : c.slice(i, c.indexOf('if (que === "adelanto_si"', i));
  if (!orden(u, "tx(async (c)", "const y = await tomarRenta(c, x);", 'if (y.st !== "out") return', "if (y.dias !== x.dias) return", "anotarCobro(", "toque: clave } }, c);")) no("«Un día más»: la renta se toma y se lee otra vez en la transacción que anota el cobro");
  if (!orden(sinComent(P), 'accesoPanel(id, "ord")', 'if (a.que === "deshacer" && !puedeParte(x.partes, "pay")) return', "await rentaNegocio(")) no("deshacer en el panel devuelve dinero: pide «Cobros y plan»", P);
  if (/canceló el apartado\. No se cobró|entregar\. No se cobró|se canceló\. No se cobró/.test(s) || !/loCobrado\(x\.op\)/.test(fn("noRecogida")) || !/const w = await vueltaDe\(x\.op\)/.test(fn("barrerRentas"))) no("al cancelar o vencer, «no se cobró nada» solo si es verdad (loCobrado, vueltaDe)");
}
