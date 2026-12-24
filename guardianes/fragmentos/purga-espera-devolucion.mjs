// 24 dic · Seguridad · S-115 · Guardián purgaEsperaDevolucion (dinero y datos personales). Al borrarse una cuenta todo sale a su fecha; su teléfono espera solo si se le debe dinero (una devolución,
// o lo que tiene por cobrar como repartidor o por un premio):
//   (1) la base decide (cuenta_con_dinero, 1343: cuenta_con_devolucion o cuenta_por_pagar), como su dueño y sin permiso para public; el disparador conserva SOLO el teléfono y solo en la purga;
//   (2) mira todas las tablas de devoluciones que llegan a una persona, también lo de sus cuentas fusionadas;
//   (3) el barrido repite esa cuenta una vez al día, no a cada vuelta;
//   (5) nunca es para siempre: cada espera tiene una alerta que el equipo puede cerrar, y cada devolución fallida mira la alerta que la app de verdad escribe para ella;
//   (4) quien quiere entrar con el borrado vencido lo sabe, y nunca se le ofrece la pantalla de la cuenta suspendida, que ya no abre.
// Al revés: pruebas/alreves/alrevesPurgaDevolucion.cjs. De punta a punta: pruebas/e2e/purga-devolucion.cjs.
const G = "purgaEsperaDevolucion";
export const NOMBRE = G;
const M = "packages/db/migrations/1174_devolucion_antes_de_soltar_el_telefono.sql", P = "apps/web/lib/datos/purgar.ts", C = "apps/web/lib/cuenta.ts";
const TABLAS = ["refunds r on r.payment_id", "support_refunds r", "refund_dues d", "leg_charge_refunds r", "reservation_guarantees g", "gateway_refunds r", "sponsorship_refunds r"];

export function purgaEsperaDevolucion({ readFileSync, existsSync, falla, sinComent, ultimaFn, archivos }) {
  for (const f of [M, P, C]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la regla");
  const m = readFileSync(M, "utf8").replace(/^\s*--.*$/gm, ""), f = ultimaFn("cuenta_con_devolucion"), t = ultimaFn("users_purga_devolucion"), M2 = "packages/db/migrations/1343_dinero_por_pagar_espera.sql";
  const m2 = existsSync(M2) ? readFileSync(M2, "utf8").replace(/^\s*--.*$/gm, "") : "", cd = ultimaFn("cuenta_con_dinero"), pp = ultimaFn("cuenta_por_pagar"), fa = ultimaFn("devolucion_fallida_abierta"), sa = ultimaFn("devolucion_solo_en_alerta");
  // (1)
  if (!/function cuenta_con_devolucion\(p_user uuid\) returns boolean language plpgsql stable security definer set search_path = public, pg_temp/.test(m) || !m.includes("revoke execute on function cuenta_con_devolucion(uuid), devolucion_fallida_abierta(text, bigint, timestamptz, boolean), users_purga_devolucion() from public;")) falla(G, M, 0, "la regla corre como su dueño, con search_path fijo y sin permiso para public");
  if (!t.includes("if cuenta_con_dinero(old.id) then new.phone := old.phone; end if;") || (t.match(/new\.\w+\s*:=/g) ?? []).length !== 1) falla(G, M, 0, "el disparador conserva solo el teléfono, y solo con un dinero sin terminar");
  if (!m.includes("before update of phone on users for each row") || !m.includes("when (current_setting('tl.purga', true) = 'si' and old.phone is not null and new.phone is null)")) falla(G, M, 0, "el disparador mira solo la purga cuando vacía el teléfono");
  if (!/function cuenta_con_dinero\(p_user uuid\) returns boolean language plpgsql stable security definer set search_path = public, pg_temp/.test(m2) || !m2.includes("revoke execute on function cuenta_por_pagar(uuid), cuenta_con_dinero(uuid), users_purga_devolucion() from public;") || !m.includes("revoke execute on function alerta_dinero_abierta(bigint), devolucion_solo_en_alerta(uuid[]) from public;")) falla(G, M2, 0, "lo que espera por pagar corre como su dueño y sin permiso para public");
  if (!cd.includes("return cuenta_con_devolucion(p_user)") || !cd.includes("cuenta_por_pagar(p_user) > 0")) falla(G, M2, 0, "espera por una devolución y por lo que se le va a pagar");
  if (!pp.includes("array(select f.id from fusionadas_en(p_user) f) || p_user")) falla(G, M2, 0, "por pagar: cuenta también lo de sus cuentas fusionadas");
  for (const x of ["driver_balances b", "leg_charges l", "driver_payouts y", "business_referrals r", "driver_adjust_requests a"]) if (!pp.includes(`from ${x} where`)) falla(G, M2, 0, `lo que se le va a pagar no mira «${x.split(" ")[0]}»`);
  // (5)
  if (!cd.includes("a.subject_id = 'por-pagar:' || p_user") || !cd.includes("in ('resuelta', 'resuelta_a_mano')")) falla(G, M2, 0, "el equipo puede cerrar la espera de un pago con su motivo: nunca guarda el teléfono para siempre");
  const pu = sinComent(P); if (!pu.includes("`por-pagar:${x.id}`") || !pu.includes("u.delete_at <= now() - interval '14 days'") || !pu.includes('await B.uno("porPagar", () => avisarPorPagar());')) falla(G, P, 0, "a los 14 días de esperar un pago, el equipo de dinero lo sabe");
  if (!fa.includes("a.kind = 'extra_refund_stuck' and p_tabla = 'gateway_refunds' and a.subject_id = p_id::text") || !fa.includes("hay := hay or x.kind <> 'gateway_review';")) falla(G, M, 0, "la devolución de pasarela fallida mira su propia alerta (extra_refund_stuck)");
  const RP = "apps/web/lib/revision-pasarela.ts"; if (!/"extra_refund_stuck"/.test(sinComent(RP))) falla(G, RP, 0, "la alerta de una devolución de pasarela cambió de nombre: cámbiala también en devolucion_fallida_abierta");
  if (!f.includes("or devolucion_solo_en_alerta(ids)") || !sa.includes("dinero_alerta_de(a.subject_id) = any (de) and alerta_dinero_abierta(a.id)")) falla(G, M, 0, "un dinero que solo quedó en una alerta abierta también cuenta");
  // Cada forma de alerta de una devolución que la app escribe dice de quién es; las que no son de una persona, aquí.
  const de = ultimaFn("dinero_alerta_de"), SIN = ["por-pagar", "restaurado"];
  for (const a of archivos.filter((x) => /^apps\/web\/(?:lib|app)\/.*\.ts$/.test(x) && existsSync(x))) for (const k of sinComent(a).matchAll(/"refund_stuck",\s*`([a-z-]+):/g))
    if (!SIN.includes(k[1]) && !new RegExp(`\\b${k[1]}\\b(?!-)`).test(de)) falla(G, a, 0, `la alerta «${k[1]}:» no está en dinero_alerta_de: al borrarse la cuenta su teléfono saldría con dinero por decidir`);
  if (!f.includes("a.subject_id = 'deuda:' || d.id and not alerta_dinero_abierta(a.id)")) falla(G, M, 0, "una deuda que el equipo cerró no guarda el teléfono para siempre");
  if (!pu.includes("and cuenta_por_pagar(u.id) > 0") ) falla(G, P, 0, "el aviso de los 14 días filtra lo que se debe antes de cortar la tanda");
  if ((f.match(/g\.amount_cents >= r\.amount_cents/g) ?? []).length !== 2) falla(G, M, 0, "otra devolución solo cubre la fallida si es por lo mismo o más");
  // (2)
  if (!f.includes("array(select f.id from fusionadas_en(p_user) f) || p_user")) falla(G, M, 0, "cuenta también lo de sus cuentas fusionadas");
  for (const x of TABLAS) if (!f.includes(x)) falla(G, M, 0, `la regla no mira «${x.split(" ")[0]}»`);
  if ((f.match(/r\.status = 'failed'/g) ?? []).length !== 4) falla(G, M, 0, "una devolución fallida sin resolver cuenta (refunds, tramos, pasarela y patrocinio)");
  if ((f.match(/devolucion_fallida_abierta\('/g) ?? []).length !== 4 || !ultimaFn("devolucion_fallida_abierta").includes("return not hay and not p_otra and p_desde > now() - interval '90 days';")) falla(G, M, 0, "una fallida deja de contar al resolverse: nunca guarda el teléfono para siempre");
  if (!sinComent("apps/web/lib/avisos.ts").includes("case when u.status <> 'deleted' then u.phone end as phone")) falla(G, "apps/web/lib/avisos.ts", 0, "a una cuenta borrada no le salen SMS aunque su teléfono espere");
  // (3)
  if (!sinComent(P).includes("interval '1 day') and cuenta_con_dinero(u.id))")) falla(G, P, 0, "la cuenta que espera una devolución se repite una vez al día");
  // (4)
  const c = sinComent(C).replace(/\s+/g, " "), i = c.indexOf("if (vencida) {"), j = c.indexOf('if (["suspended", "banned", "deleted_pending"');
  const v = i < 0 || j < i ? "" : c.slice(i, j);
  if (!v.includes("select cuenta_con_dinero($1::uuid) as d") || !v.includes("detalle: debe ?") || /sancion:/.test(v)) falla(G, C, 0, "con el borrado vencido: se dice por qué, y sin ofrecer la cuenta suspendida");
}
