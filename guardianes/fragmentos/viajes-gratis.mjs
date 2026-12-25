// 23 dic (Transporte, mandato TR-2, regla 7; dinero: CE, nace con su «al revés») · Guardián viajesGratis. Reglas:
//   (1) si un negocio recibe viajes en la app lo dice un solo sitio (lib/viajes-gratis.ts): Citas encendido, sin pausa y, con Free, hasta free_ops_cap; con Pro no se cuenta;
//   (2) reservar lo cuenta en la misma transacción, con candado, antes de la tarjeta, y deja el mes en la operación;
//   (3) la ficha y la pantalla de reservar preguntan ahí, y nadie más decide un viaje por el plan;
//   (5) el mismo envío dos veces a la vez es un solo viaje: candado de su clave antes de mirar si ya está;
//   (4) el tope solo mira lo nuevo: confirmar, cambiar y cerrar un viaje ya pedido no lo preguntan.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesViajesGratis.cjs.
const G = "viajesGratis";
export const NOMBRE = G;

export function viajesGratis({ existsSync, readdirSync, falla, sinComent }) {
  const L = "apps/web/lib", VG = `${L}/viajes-gratis.ts`, V = `${L}/viajes.ts`, T = `${L}/trans-publico.ts`, no = (f, t) => falla(G, f, 0, t), u = (t) => t.replace(/\s+/g, " ");
  for (const f of [VG, V, T]) if (!existsSync(f)) return no(f, "falta un archivo del tope gratis de viajes");
  const fn = (f, n) => { const t = sinComent(f), i = t.search(new RegExp(`(?:async )?function ${n}\\(`)); if (i < 0) { no(f, `${n}: esa función no existe (el guardián nombra la de verdad)`); return ""; } return u(t.slice(i, t.indexOf("\n}", i))); };
  const en = fn(VG, "viajesEnLinea"), ap = fn(VG, "apartarCupoGratis"), rv = fn(V, "reservarViaje");
  if (!en.includes(`const por = !r || !r.citas ? "apagado" : r.pausa ? "pausa" : !r.pro && r.lleno ? "tope" : null;`)) no(VG, "viajesEnLinea: Citas, pausa y tope, en ese orden");
  if (!en.includes("o.business_id = b.id and o.kind <> 'table' and o.free_quota_month = z.mes) >= cfg_int('free_ops_cap')")) no(VG, "viajesEnLinea: el mismo contador y el mismo tope de las demás categorías");
  if (!en.includes("`select coalesce(s.plan, 'free') = 'pro' as pro, 'citas' = any(b.modules_on) as citas,") || !en.includes("left join business_stats_cache s on s.business_id = b.id")) no(VG, "viajesEnLinea: quién es Pro lo dice su plan guardado");
  if (!en.includes("now() at time zone ci.timezone, 'YYYY-MM'") || !en.includes("mes: r && !r.pro ? r.mes : null")) no(VG, "viajesEnLinea: el mes es el de su ciudad, y con Pro no cuenta");
  if (!/^async function apartarCupoGratis\([^)]*\)[^{]*\{ await c\.query\(`select pg_advisory_xact_lock\(hashtext\('cupo-gratis:' \|\| \$1\)\)/.test(ap) || !ap.endsWith("return viajesEnLinea(c, negocio);")) no(VG, "apartarCupoGratis: primero el candado y después la cuenta");
  if (!ap.includes("where b.id = $1 and coalesce(s.plan, 'free') <> 'pro'`, [negocio]);")) no(VG, "apartarCupoGratis: el candado es de ese negocio y lo toma todo el que no es Pro");
  if (!/await c\.query\("begin"\); await c\.query\(`select pg_advisory_xact_lock\(hashtextextended\('intento:' \|\| \$1::text \|\| ':' \|\| lower\(\$2::text\), 0\)\)`, \[userId, f\.clave\]\); const ya = /.test(rv)) no(V, "reservarViaje: el mismo envío dos veces espera antes de mirar si ya está");
  const A = `const cupo = await apartarCupoGratis(c, x.id); if (!cupo.ok) { await c.query("rollback"); return`, i = rv.indexOf(A);
  if (i < 0 || i > rv.indexOf("pasarela.retener(") || i > rv.indexOf("tomarAsientos(")) no(V, "reservarViaje: el cupo gratis se aparta antes de la tarjeta y de los asientos");
  if (!/pay_mode, respond_by, free_quota_month, client_key, is_test\) values \(.*?\$16, \$14, \$15\) returning/.test(rv) || !rv.includes(`entorno !== "produccion", cupo.mes])`)) no(V, "reservarViaje: la operación guarda su mes (cuenta para el tope)");
  if (!fn(V, "bookingViaje").includes("booking: (await viajesEnLinea(c, negocio)).ok &&")) no(V, "bookingViaje: pregunta al mismo sitio");
  if (!u(sinComent(T)).includes("booking: enLinea.ok &&") || !u(sinComent(T)).includes("const enLinea = await viajesEnLinea(db(), negocio);")) no(T, "la ficha: pregunta al mismo sitio");
  for (const x of readdirSync(L).filter((z) => /^(viajes?|envios|trans)[\w-]*\.ts$/.test(z))) {
    const p = `${L}/${x}`, t = u(sinComent(p)); if (p === VG) continue;
    if (/plan (?:!==|===) "pro"|\.plan\b[^;]{0,12}"pro"|'free'\) = 'pro'|free_ops_cap/.test(t)) no(p, "un viaje no se decide por el plan (viajesEnLinea)");
    if ((t.match(/(?:apartarCupoGratis|viajesEnLinea)\(/g) ?? []).length > (p === V ? 2 : p === T ? 1 : 0)) no(p, "el tope solo se mira al reservar y al enseñar: nunca en un viaje ya pedido");
  }
}
