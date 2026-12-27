// 24 dic (repartidor2-6, 1282) · Guardián paseDeRepartidor (permisos y datos personales: CE, nace con su «al revés»). Afirma:
//   (a) Un pedido que su repartidor ya recogió no se asigna a otra persona de un toque: ni al asignar, ni con una oferta a todos, ni en la asignación sola.
//   (b) Cambia de manos solo si lo confirma la persona a quien se le pidió, con la petición viva y con la misma vara que al pedirlo (activa, sin sanción, RAMP si lleva alcohol, sin otro viaje).
//   (c) Lo pide el negocio dueño del pedido, con una razón de la lista y un lugar sin datos de nadie; queda en la auditoría.
//   (d) Una petición a la vez; la base la cierra si el pedido se entrega, se cancela o cambia de repartidor, no la reabre ni la borra, y vacía el lugar al cerrarla.
//   (e) Quien la recibe ve la calle sin número hasta que confirma; cada mensaje sigue firmado por quien lo escribió.
// Al revés: pruebas/alreves/alrevesPaseDeRepartidor.cjs. Contra la base: pruebas/e2e/repartidor-pase-base.cjs.
import { readFileSync } from "node:fs";
export const NOMBRE = "paseDeRepartidor";

export function paseDeRepartidor({ existsSync, falla, sinComent }) {
  const G = NOMBRE, W = "apps/web", L = `${W}/lib/repartidor-pase.ts`, RP = `${W}/lib/repartidor.ts`, OF = `${W}/lib/repartidor-ofertas.ts`, AU = `${W}/lib/repartidor-auto.ts`, AP = `${W}/app/panel/acciones-repartidores.ts`,
    CH = `${W}/lib/chat-cliente.ts`, BA = `${W}/lib/barrido.ts`, Q = "packages/db/migrations/1282_pasar_repartidor.sql";
  for (const f of [L, RP, OF, AU, AP, CH, BA, Q]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de pasar un pedido a otro repartidor");
  const no = (f, t) => falla(G, f, 0, t), de = (s, n) => { const i = s.search(new RegExp(`\\bfunction ${n}\\(`)); if (i < 0) return ""; const j = s.slice(i + 1).search(/\n(?:export )?(?:async )?(?:function|const|type) /); return j < 0 ? s.slice(i) : s.slice(i, i + 1 + j); };
  const l = sinComent(L), rp = sinComent(RP), of = sinComent(OF), q = readFileSync(Q, "utf8").replace(/--[^\n]*/g, "");
  const antes = (s, a, b) => s.includes(a) && s.includes(b) && s.indexOf(a) < s.indexOf(b);
  // (a)
  const asg = de(rp, "asignarRepartidor"), ESC = "update operations set driver_id = $2::bigint";
  if (!antes(asg, "if (driverId !== null && o.salio && o.drv) return no(", ESC) || !antes(asg, 'if (driverId !== null && o.salio) {', ESC) || !asg.includes('${yaSalioSql("o")} as salio')) no(RP, "lo que ya salió no se asigna a otra persona de un toque");
  if (!/coalesce\(\$\{a\}\.stage, ''\) = 'on_the_way' or exists \(select 1 from delivery_codes dc where dc\.operation_id = \$\{a\}\.id and dc\.recogido_at is not null\)/.test(sinComent(`${W}/lib/reparto-comun.ts`))) no(`${W}/lib/reparto-comun.ts`, "recogido: lo marcó el repartidor o lo confirmó el negocio");
  if (!de(of, "ofrecer").includes('if (o.salio) return no(') || !de(of, "aceptarOferta").includes('(o.salio && !o.driver)')) no(OF, "lo que ya salió no se ofrece ni se toma por una oferta");
  if (!sinComent(AU).includes("coalesce(o.stage, '') <> 'delivered' and not ${yaSalioSql(\"o\")}")) no(AU, "la asignación sola no ofrece lo que ya salió");
  // (b)
  const rs = de(l, "responderPase"), np = de(l, "noPuede");
  if (!rs.includes("where h.id = $1::bigint and d.user_id = $2::uuid and d.business_id = h.business_id`, [id, userId])")) no(L, "lo confirma solo la persona a quien se le pidió");
  if (!antes(rs, "if (!h.vivo) return no(", ESC) || !rs.includes("h.status = 'open' and h.expires_at > now() as vivo") || !/where h\.id = \$1::bigint for update/.test(rs)) no(L, "solo una petición viva cambia el pedido de manos");
  if (!antes(rs, "const q = tengo ? await noPuede(c, o.negocio, h.para, o.alcohol) : null;", ESC) || !antes(rs, 'if (q && "msg" in q) return no(', ESC) || !de(l, "abrirPase").includes("await noPuede(c, p.negocio, p.para, p.alcohol)")) no(L, "la misma vara al pedirlo y al confirmarlo");
  for (const x of ["business_id = $2 and status = 'active'", "if (d.sancion) return no(", "repartidor_puede_alcohol($1::uuid, $2)", "repartidor_ocupado($1::uuid)"]) if (!np.includes(x)) no(L, `quién puede recibirlo: ${x.slice(0, 40)}`);
  if (!antes(rs, "await candado(c, userId);", "for update of o") || !antes(de(l, "pedirPase"), "await candado(c, uid);", "for update of o")) no(L, "el candado de la persona antes que el del pedido");
  if ((l.match(/set driver_id/g) ?? []).length !== 1) no(L, "el pedido cambia de repartidor en un solo lugar");
  // (c)
  const pp = de(l, "pedirPase");
  if (!pp.includes("where o.business_id = $1 and o.number = $2") || !pp.includes("RAZONES_PASE as readonly string[]).includes(razon)") || !pp.includes("notaLinea(dondeTxt, DONDE_MAX)")) no(L, "lo pide el negocio del pedido, con razón de la lista y un lugar sin datos de nadie");
  if (!de(l, "cancelarPase").includes("where business_id = $1 and number = $2") || !de(l, "paseDelPanel").includes("where h.business_id = $1 and o.number = $2")) no(L, "cada negocio ve y cancela solo lo suyo");
  const ap = sinComent(AP);
  for (const f of ["repPasar", "repPasarCancelar", "repPasarVer"]) if (!de(ap, f).includes('await entrar(id, "ord", "dlv")')) no(AP, `${f}: con su parte del panel`);
  for (const [f, k] of [["repPasar", "pedido.pasar_repartidor"], ["repPasarCancelar", "pedido.pasar_cancelar"]]) if (!de(ap, f).includes(`(c) => auditar(c, a, "${k}"`)) no(AP, `${f}: queda en la auditoría con el cambio`);
  // (d)
  if (!/create unique index if not exists delivery_handoffs_abierta on delivery_handoffs \(operation_id\) where status = 'open'/.test(q)) no(Q, "una petición a la vez por pedido");
  if (!q.includes("(new.driver_id is distinct from old.driver_id or new.status <> 'confirmed' or new.stage = 'delivered')") || !q.includes("update delivery_handoffs set status = 'cancelled' where operation_id = new.id and status = 'open'")) no(Q, "la base cierra la petición con el pedido");
  if (!q.includes("if old.status <> 'open' and (new.status <> old.status or old.told and not new.told) then raise exception") || !q.includes("if tg_op = 'DELETE' then raise exception")) no(Q, "una petición decidida no cambia ni se borra");
  if (/vars: \{[^}]*\bdonde\b/.test(l) || q.includes("{donde}")) no(L, "el lugar no se escribe en un aviso (se queda guardado)");
  if (!q.includes("new.meet := null;") || !q.includes("check (status = 'open' or meet is null)")) no(Q, "el lugar se vacía al cerrarse");
  if (!/\["pasesRepartidor", async \(\) => \(await import\("\.\/repartidor-pase"\)\)\.vencerPases\(\)\]/.test(sinComent(BA))) no(BA, "las que nadie contesta las vence el barrido");
  // (e)
  if (!de(l, "misPases").includes("calle_sin_numero(o.details->'to'->>'street') as calle") || /details->'to'(?!->>'street'\) as calle)/.test(de(l, "misPases"))) no(L, "antes de confirmar se ve la calle sin número");
  if (!de(of, "mensajesDelPedido").includes("d.id = delivery_messages.driver_id") || !sinComent(CH).includes("on d.id = m.driver_id")) no(OF, "cada mensaje lo firma quien lo escribió");
}
