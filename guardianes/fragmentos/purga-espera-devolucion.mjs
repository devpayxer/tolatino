// 24 dic · Seguridad · S-115 · Guardián purgaEsperaDevolucion (dinero y datos personales). Al borrarse una cuenta todo sale a su fecha; su teléfono espera solo si se le está devolviendo dinero:
//   (1) la base decide (cuenta_con_devolucion), como su dueño y sin permiso para public; el disparador conserva SOLO el teléfono y solo en la purga;
//   (2) mira todas las tablas de devoluciones que llegan a una persona, también lo de sus cuentas fusionadas;
//   (3) el barrido repite esa cuenta una vez al día, no a cada vuelta;
//   (4) quien quiere entrar con el borrado vencido lo sabe, y nunca se le ofrece la pantalla de la cuenta suspendida, que ya no abre.
// Al revés: pruebas/alreves/alrevesPurgaDevolucion.cjs. De punta a punta: pruebas/e2e/purga-devolucion.cjs.
const G = "purgaEsperaDevolucion";
export const NOMBRE = G;
const M = "packages/db/migrations/1174_devolucion_antes_de_soltar_el_telefono.sql", P = "apps/web/lib/datos/purgar.ts", C = "apps/web/lib/cuenta.ts";
const TABLAS = ["refunds r on r.payment_id", "support_refunds r", "refund_dues d", "leg_charge_refunds r", "reservation_guarantees g", "gateway_refunds r", "sponsorship_refunds r"];

export function purgaEsperaDevolucion({ readFileSync, existsSync, falla, sinComent, ultimaFn }) {
  for (const f of [M, P, C]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la regla");
  const m = readFileSync(M, "utf8").replace(/^\s*--.*$/gm, ""), f = ultimaFn("cuenta_con_devolucion"), t = ultimaFn("users_purga_devolucion");
  // (1)
  if (!/function cuenta_con_devolucion\(p_user uuid\) returns boolean language plpgsql stable security definer set search_path = public, pg_temp/.test(m) || !m.includes("revoke execute on function cuenta_con_devolucion(uuid), devolucion_fallida_abierta(text, bigint, timestamptz, boolean), users_purga_devolucion() from public;")) falla(G, M, 0, "la regla corre como su dueño, con search_path fijo y sin permiso para public");
  if (!t.includes("if cuenta_con_devolucion(old.id) then new.phone := old.phone; end if;") || (t.match(/new\.\w+\s*:=/g) ?? []).length !== 1) falla(G, M, 0, "el disparador conserva solo el teléfono, y solo con una devolución sin terminar");
  if (!m.includes("before update of phone on users for each row") || !m.includes("when (current_setting('tl.purga', true) = 'si' and old.phone is not null and new.phone is null)")) falla(G, M, 0, "el disparador mira solo la purga cuando vacía el teléfono");
  // (2)
  if (!f.includes("array(select f.id from fusionadas_en(p_user) f) || p_user")) falla(G, M, 0, "cuenta también lo de sus cuentas fusionadas");
  for (const x of TABLAS) if (!f.includes(x)) falla(G, M, 0, `la regla no mira «${x.split(" ")[0]}»`);
  if ((f.match(/r\.status = 'failed'/g) ?? []).length !== 4) falla(G, M, 0, "una devolución fallida sin resolver cuenta (refunds, tramos, pasarela y patrocinio)");
  if ((f.match(/devolucion_fallida_abierta\('/g) ?? []).length !== 4 || !ultimaFn("devolucion_fallida_abierta").includes("return not hay and not p_otra and p_desde > now() - interval '90 days';")) falla(G, M, 0, "una fallida deja de contar al resolverse: nunca guarda el teléfono para siempre");
  if (!sinComent("apps/web/lib/avisos.ts").includes("case when u.status <> 'deleted' then u.phone end as phone")) falla(G, "apps/web/lib/avisos.ts", 0, "a una cuenta borrada no le salen SMS aunque su teléfono espere");
  // (3)
  if (!sinComent(P).includes("interval '1 day') and cuenta_con_devolucion(u.id))")) falla(G, P, 0, "la cuenta que espera una devolución se repite una vez al día");
  // (4)
  const c = sinComent(C).replace(/\s+/g, " "), i = c.indexOf("if (vencida) {"), j = c.indexOf('if (["suspended", "banned", "deleted_pending"');
  const v = i < 0 || j < i ? "" : c.slice(i, j);
  if (!v.includes("select cuenta_con_devolucion($1::uuid) as d") || !v.includes("detalle: debe ?") || /sancion:/.test(v)) falla(G, C, 0, "con el borrado vencido: se dice por qué, y sin ofrecer la cuenta suspendida");
}
