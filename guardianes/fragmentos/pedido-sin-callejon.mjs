// 23 dic (A-1, Pedidos sin callejón; plan docs/diseno/plan/a1-pedidos-sin-callejon.md) · Guardián pedidoSinCallejon (dinero: CE, nace con su «al revés»). Todo
// pedido aceptado de Comida, Mercados y Tiendas con envío tiene salida, y ninguna salida cobra o devuelve de más. Afirma:
//   (1) El orden de bloqueo, en cerrar («No se pudo entregar»), en cancelar y en Mercados: los cobros por id, después el pedido, el estado leído con los dos
//       tomados, la devolución anotada en esa transacción y la pasarela solo después del commit.
//   (2) El monto que se confirmó en la pantalla se compara con el recalculado bajo candado; si cambió, no se hace nada.
//   (3) «Nadie lo recibió» exige en el servidor las tres pruebas del repartidor (esperó, llamó, foto), también al avisar.
//   (4) «No pudimos llevarlo» devuelve todo: lo cobrado menos lo ya devuelto, y lo retenido se suelta (en Mercados, las dos retenciones).
//   (5) «No me llegó» se abre pasado el plazo en los tres, mientras siga en camino, y 7 días después de cerrarlo sin entregar.
//   (6) El barrido termina lo que quedó a medias y la alarma entrega_stuck se abre y se cierra sola, sin tocar dinero ni estados.
//   (7) Quien reparte no cierra, no cancela ni devuelve: el cierre se llama solo desde el panel del negocio.
//   (8) Toda salida de «En camino» sin entregar deja quién, motivo y aviso; las demás cancelaciones no alcanzan un pedido que ya salió.
//   (9) Una llamada cuenta solo si la contestaron o timbró lo que dice Configuración, según la pata que sale, y con su espera entre una y otra.
//   (10) Lo que DoorDash recogió, entregó o devolvió no se cancela; si su cierre queda hecho con el pedido vivo, el equipo de dinero recibe su alerta.
//   (11) Nadie abrió en Mercados: el viaje es del negocio, sin comisión. Lo que no se puede anotar alerta y sale del barrido, y las notas del negocio no viajan
//        a la página de quien pidió.
// Los permisos y las tres pruebas por dentro: encargoConFecha. La puerta del equipo: cancelarAceptado. Al revés: pruebas/alreves/alrevesPedidoSinCallejon.cjs.
// De punta a punta: pruebas/e2e/a1-callejon.cjs y a1-carreras.cjs.
import { readdirSync, readFileSync } from "node:fs";
export const NOMBRE = "pedidoSinCallejon";

export function pedidoSinCallejon({ existsSync, falla, sinComent, archivos }) {
  const G = NOMBRE, L = "apps/web/lib/", NE = L + "encargo-no-entregado.ts", NC = L + "encargo-no-entregado-comun.ts", NA = L + "nadie-abre.ts", PC = L + "pedido-cancelar.ts", MC = L + "mercado.ts", TC = L + "entrega-tarde-comun.ts",
    ET = L + "entrega-tarde.ts", AY = L + "ayuda.ts", AC = L + "ayuda-cita.ts", BA = L + "barrido.ts", AP = L + "apartados.ts", PE = L + "pedidos.ts", AR = "apps/web/app/repartidor/acciones.ts";
  for (const f of [NE, NC, NA, PC, MC, TC, ET, AY, AC, BA, AP, PE, AR]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de los pedidos sin callejón");
  const no = (f, t) => falla(G, f, 0, t), T = (f) => sinComent(f);
  const de = (t, n) => { const i = t.search(new RegExp(`(?:^|\\n)(?:export )?(?:async )?function ${n}\\(`)); return i < 0 ? "" : t.slice(i, t.indexOf("\n}", i + 1)); };
  const enOrden = (t, ...P) => { let k = -1; for (const p of P) { const j = t.indexOf(p, k + 1); if (j < 0) return false; k = j; } return true; };
  const entre = (t, a, b) => { const i = t.indexOf(a), j = i < 0 ? -1 : t.indexOf(b, i); return j < 0 ? "" : t.slice(i, j); };
  // Lo que habla con la pasarela o abre otra transacción: nunca con los candados puestos.
  const PASARELA = /\b(?:ejecutarDevolucionPago|soltarRetencion|soltarSuelta|soltarDeMas|saldarSalida|cobrarOperacion|cobrarApartado|liquidarMercado|devolverCancelado|devolverTarde|devolverTodo|devolverAlCancelar|devolverEncargo|dineroDelCancelado|dineroDeNadie|trasCerrar|saldar|saldarCierre)\(|\bpasarela\./;
  const ne = T(NE), pc = T(PC), mc = T(MC), nc = T(NC), na = T(NA);

  // (1) El orden de bloqueo.
  const cu = de(ne, "cuentaDe"), h = de(ne, "noEntregado"), txN = entre(h, "const r = await tx(async (c0)", ".catch((e: unknown)"), dt = de(ne, "saldarCierre");
  const LOCK_P = "from payments where operation_id = $1::bigint and kind in ('full', 'extra') order by payments.id for update`";
  if (!enOrden(cu, "if (candado) await c.query(`select 1 " + LOCK_P, "status as st, amount_cents as amt")) no(NE, "cuentaDe: con candado, los cobros (el primero y el de más) se bloquean por id ANTES de leerlos");
  if (!enOrden(txN, "await cuentaDe(c, o0.id, true)", "for update of o`", 'if (o.status !== "confirmed" || o.stage !== "on_the_way") return no(', "update operations set status = 'cancelled'", "await anotarDevolucionPago(c, ", "if (!an.ok) throw new Alto(an.msg)"))
    no(NE, "noEntregado: cobros por id, después el pedido, el estado releído con los dos tomados y la devolución anotada en la misma transacción (si no entra, no se cierra)");
  if (!txN || PASARELA.test(txN)) no(NE, "noEntregado: nada habla con la pasarela dentro de la transacción que cierra; se manda después del commit");
  const trasN = txN ? h.slice(h.indexOf(txN) + txN.length) : "";
  if (!enOrden(trasN, "if (r) return r;", "h.hecho ? await trasCerrar(o0.id)") || !/for \(const id of h\.refs\) await ejecutarDevolucionPago\(id, /.test(trasN)) no(NE, "noEntregado: con el commit hecho se manda la devolución y se suelta lo retenido, y solo lo hace quien cerró");
  const cx = de(pc, "cancelar"), txC = entre(cx, "const hecho = await tx(async (c) =>", "if (hecho) return");
  if (!enOrden(txC, "from payments where operation_id = $1::bigint order by payments.id for update`", "from operations o where o.id = $1::bigint for update of o`", "select o.status, o.stage, o.status_detail as detalle", "const p2 = z ? porQueNo({ ...o, status: z.status, stage: z.stage, detalle: z.detalle, recogido: z.recogido, llevado: z.llevado, disputa: z.disputa, tarde: z.tarde }, q)", "if (p2) return p2;", "update operations set status = 'cancelled'", "await anota("))
    no(PC, "cancelar: cobros por id, después el pedido, el estado releído con los dos tomados y la devolución anotada en la misma transacción");
  if (!txC || PASARELA.test(txC) || !enOrden(cx, "const hecho = await tx(async (c) =>", "if (hecho) return", "await devolverTodo(o, q, nota)")) no(PC, "cancelar: nada habla con la pasarela dentro de la transacción; el dinero se mueve después del commit");
  if (!enOrden(de(mc, "tomarCobros"), "kind in ('full', 'extra') order by payments.id for update`", "and kind = 'market_order' for update`")) no(MC, "tomarCobros: los dos cobros por id y después el pedido");
  const pd = de(mc, "porDevolverCancelado"), dcx = de(mc, "devolverCancelado"), txD = entre(dcx, "await tx(async (c) =>", "return nuevas;");
  if (!enOrden(pd, "await tomarCobros(c, opId)", 'if (o?.status !== "cancelled") return L;', "L.push(")) no(MC, "porDevolverCancelado: con los candados tomados y solo de un pedido cancelado");
  if (!enOrden(txD, "await porDevolverCancelado(c, opId)", "await anotarDevolucionPago(c, ") || PASARELA.test(txD) || !enOrden(dcx, "return nuevas;", "await ejecutarDevolucionPago(id, ")) no(MC, "devolverCancelado: se anota con los candados tomados y se manda después del commit");
  const txT = entre(dt, "await tx(async (c0) =>", "});\n");
  if (!enOrden(txT, "await tomarCobros(c, op)", "await deber(c, { opId: op, idem,") || PASARELA.test(txT) || !enOrden(dt, 'if (z.m !== "enc_no_llevado" || z.kind === "market_order") return [];', "await deber(c, ", "return saldar(idem);") || !/const cierreDe = [^\n]*o\.status = 'cancelled'/.test(ne)) no(NE, "devolverTarde: solo de uno cerrado; los cobros con candado, la deuda, commit y después la pasarela");
  if (!enOrden(txN, "await cuentaDe(c, o0.id, true)", "update operations set status = 'cancelled'", "if (sola) await deber(c, { opId: o0.id, idem: llaveSegun(o0.id, o0.kind, o0.enc),") || !/const sola = normal && !merc && m === "enc_no_llevado";/.test(txN)) no(NE, "noEntregado: «no pudimos llevarlo» deja escrita la deuda en la transacción que cierra");

  // (2) El monto confirmado contra el recalculado.
  if (!enOrden(txN, "const monto = vuelve(m, { cobrado: p.cobrado + p.retenido, devuelto: p.devuelto, envio: o.envio, propina: o.propina }, reglaDe(o0));", "if (Number(x.visto) !== monto) return {", "update operations set status = 'cancelled'")) no(NE, "noEntregado: el monto se recalcula bajo candado y, si no es el que se confirmó en la pantalla, no se cierra nada");
  for (const [f, n] of [["acciones-pedidos", "pedidoNoEntregado"], ["acciones-pedidos", "encargoNoEntregado"], ["acciones-mercado", "mercNoEntregado"], ["acciones-apartados", "apartadoNoEntregado"]].map(([a, b]) => [`apps/web/app/panel/${a}.ts`, b]))
    if (!/\.noEntregado\(\{ negocio: [^\n]* motivo, visto \}\);/.test(de(T(f), n))) no(f, `${n}: manda al servidor el monto que la pantalla enseñó (visto), sin tocarlo`);

  // (3) Las tres pruebas de «nadie abre», en el servidor.
  if (!enOrden(txN, '} else if (m === "enc_nadie") {', "pruebas = await pruebasNadie(c, o0.id);", "if (pruebas.faltan.length) {", "faltan: pruebas.faltan }; }", "update operations set status = 'cancelled'")) no(NE, "noEntregado: «nadie lo recibió» de un pedido normal pide las tres pruebas antes de cerrar");
  const pr = de(na, "pruebasNadie");
  for (const [re, que] of [[/if \(!r\?\.espera\) faltan\.push\("espera"\);/, "esperó"], [/if \(!r \|\| ll\.cuentan < LLAMADAS_NADIE\) faltan\.push\("llamadas"\);/, "llamó"], [/if \(!\(r\?\.foto \|\| r\?\.nueva\)\) faltan\.push\("foto"\);/, "dejó la foto"]]) if (!re.test(pr)) no(NA, `pruebasNadie: falta comprobar que ${que}`);
  if (!enOrden(de(na, "nadieAbre"), "await pruebasNadie(c, o.id, foto)", "if (p.faltan.length)", "insert into operation_events")) no(NA, "nadieAbre: avisar también exige las tres pruebas");

  // (9) Qué llamada cuenta: la última definición de la base, quién le dice cuánto timbró y la cuenta.
  const DM = "packages/db/migrations/", ultima = (n) => { let r = ["", ""]; for (const f of readdirSync(DM).filter((x) => x.endsWith(".sql")).sort()) { const s = readFileSync(DM + f, "utf8"), i = s.lastIndexOf(`create or replace function ${n}(`); if (i >= 0) r = [DM + f, s.slice(i, s.indexOf("$$;", i)).replace(/^\s*--.*$/gm, "")]; } return r; };
  const [f1, so] = ultima("llamada_sono"), [f2, ev] = ultima("llamada_evento"), [f3, an] = ultima("masked_calls_antes"), M65 = DM + "0565_llamada_que_sono.sql";
  if (!/when k\.answered_at is not null and \(k\.ended_at is null or k\.ended_at > k\.answered_at\) then 'si'/.test(so) || !/when k\.ring_sec is null and \(k\.rang_at is null or k\.end_reason is not distinct from 'sin_aviso'\) then 'sin_dato'/.test(so) || !/>= coalesce\(cfg_int\('nadie_llamada_min_seg'\), 20\) then 'si'\s+else 'corta' end/.test(so) || (so.match(/then 'si'/g) ?? []).length !== 2) no(f1 || M65, "llamada_sono: cuenta la contestada o la que timbró los segundos de Configuración; lo demás, no");
  if (!/if k\.status = 'bridging' and p_que in \('colgada_salida', 'colgada_contestada'\) and p_seg is not null then timbro := /.test(ev) || !/ring_sec = coalesce\(timbro, ring_sec\)/.test(ev)) no(f2 || M65, "llamada_evento: cuánto timbró lo dice solo la pata que sale");
  if (!/new\.rang_at := case when new\.status = 'bridging' then now\(\) else old\.rang_at end;/.test(an) || !/if new\.ring_sec is distinct from old\.ring_sec and \(old\.ring_sec is not null or/.test(an)) no(f3 || M65, "masked_calls_antes: desde cuándo timbra lo pone la base y cuánto timbró se escribe una vez");
  if (!existsSync(M65) || !/\('nadie_llamada_min_seg', 10, 60, 20,/.test(readFileSync(M65, "utf8")) || !/\('nadie_llamada_separa_seg', 60, 600, 60,/.test(readFileSync(M65, "utf8"))) no(M65, "los segundos que timbra y la espera entre llamadas viven en Configuración, con su piso");
  if (!/: e\.direccion === "outgoing" \? "colgada_salida" : "colgada";/.test(T(L + "llamada.ts"))) no(L + "llamada.ts", "recibirEventoVoz: el cuelgue de la pata que sale se dice aparte («colgada_salida»)");
  const cl = de(nc, "contarLlamadas");
  if (!/if \(k\.sono !== "si"\) \{[^\n]*continue; \}/.test(cl) || !/if \(antes !== null && k\.ini - antes < separa\) \{ ultima = "seguida"; continue; \}/.test(cl) || !/ll = contarLlamadas\(r\?\.llamadas \?\? \[\], r\?\.separa \?\? 60\);/.test(pr)) no(NC, "contarLlamadas: solo las que sonaron y separadas lo que dice Configuración");

  // (10) DoorDash.
  if (!/const DRIVE_HECHO_SQL = `\(\$\{CON_DOORDASH_SQL\} and not \$\{DRIVE_SQL\}\)`;/.test(pc) || (pc.match(/\$\{DRIVE_HECHO_SQL\} as llevado/g) ?? []).length !== 2 || !/if \(o\.llevado\) return \{/.test(de(pc, "porQueNo")) || !/\|\| o\.recogido \|\| o\.llevado\) return \{/.test(de(pc, "porQueNo")) || !/llevado: z\.llevado, disputa: z\.disputa, tarde: z\.tarde \}, q\)/.test(txC)) no(PC, "cancelar: lo que DoorDash recogió, entregó o devolvió no se cancela, mirado antes y con los candados tomados");
  const ac2 = de(pc, "avisarCierreSinCancelar"), AD = "apps/web/app/admin/acciones-drive.ts";
  if (!/k\.order_cancelled and o\.status = 'confirmed'/.test(ac2) || !/alertar\("refund_stuck", `cancelacion:drive-vivo-\$\{x\.id\}`/.test(ac2) || !/if \(hecho\) await avisarCierreSinCancelar\(o\.id\);\s*if \(hecho\) return/.test(cx) || !/if \(P\?\.ok && !c\?\.ok\) await avisarCierreSinCancelar\(op\)/.test(T(AD)) || !/\["cierreSinCancelar", async \(\) => \(await import\("\.\/pedido-cancelar"\)\)\.avisarCierreSinCancelar\(\)\]/.test(T(BA))) no(PC, "un cierre de DoorDash «con el pedido» y el pedido vivo: una alerta por pedido al equipo de dinero, en el momento y en el barrido");

  // (11) La comisión del viaje, lo que no se puede anotar, una llave y las notas.
  const cn = de(mc, "comisionDeNadie");
  if (!enOrden(dcx, "await ejecutarDevolucionPago(id, ", "await comisionDeNadie(opId);") || !enOrden(cn, "COMISION_NADIE_SQL, [null, opId, ", "await pasarela.devolverComision(p.pi)", "if (!r.ok) {", "set fee_cents = 0, service_cents = 0") || !/const COMISION_NADIE_SQL = `[^`]*o\.cancel_reason = '\$\{NADIE\}'[^`]*r\.status = 'pending'\)[^`]*from disputes d/.test(mc)) no(MC, "nadie abrió: con lo demás devuelto, el negocio recibe el viaje sin comisión, y solo entonces");
  if (!/if \(!va \|\| !NO_LA_BASE\(e\)\) throw e;/.test(dcx) || !/for \(const x of mal\) await atascadaMerc\(/.test(dcx) || !/a\.subject_id = 'cancelacion:mcx-' \|\| o\.id \|\| '-p' \|\| p\.id\)/.test(mc)) no(MC, "una devolución que no se puede anotar alerta al equipo y sale del barrido; un corte de la base se reintenta");
  if (!/not exists \(select 1 from refund_dues d where d\.operation_id = o\.id\)/.test(de(ne, "barrerNoEntregados")) ) no(NE, "barrerNoEntregados: la que ya tiene su deuda la termina (y alerta) barrerDeudas; no se repite aquí");
  if (/money_alerts/.test(de(ne, "barrerNoEntregados"))) no(NE, "barrerNoEntregados: una alerta no saca nada del barrido; solo la deuda escrita");
  // La única salvedad: la que el EQUIPO ya resolvió (quizá por fuera de Stripe). Ni abierta, ni reabierta, ni cerrada sola.
  const st = T("apps/web/lib/salida-tienda.ts"), rv = T("apps/web/lib/cobro-revisado.ts");
  if ([st, rv.replace("a.id${notas} order", "a.id order")].some((x) => x.split("(select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) in ('resuelta', 'resuelta_a_mano'))`;").length !== 2) || !rv.includes("a.kind in ('refund_stuck', 'hold_stuck') and a.subject_id in (${sujetos})") || !st.includes("a.kind = 'refund_stuck' and a.subject_id = 'cancelacion:' || ${llave}")) no("apps/web/lib/salida-tienda.ts", "RESUELTA_SQL: solo la alerta que el equipo resolvió saca un cierre viejo del barrido");
  if (!de(ne, "barrerNoEntregados").includes("and not ${RESUELTA_SQL(\"case when o.kind = 'hold' then 'anx-' else 'pcx-' end || o.id\")}") || !de(ne, "saldarCierre").includes("if (await yaLaResolvio(c, idem)) return false;")) no(NE, "un cierre viejo que el equipo ya resolvió no se devuelve otra vez");
  if (!de(T("apps/web/lib/encargos.ts"), "barrerEncargosSinDevolver").includes("and not ${RESUELTA_SQL(\"'ccx-' || o.id\")}") || !de(T("apps/web/lib/encargos.ts"), "devolverEncargo").includes("!(await yaLaResolvio(c, llave))")) no("apps/web/lib/encargos.ts", "un encargo viejo que el equipo ya resolvió no se devuelve otra vez");
  if (!de(T("apps/web/lib/encargos.ts"), "cancelarEncargoNegocio").includes('o.por === por && !esNoEntrega(o.motivo) && o.motivo !== "no_recogido")')) no("apps/web/lib/encargos.ts", "cancelarEncargoNegocio: lo que se cerró sin entregar no es su segundo toque (devolvería el envío y la propina)");
  if (!/o\.cancel_reason = 'enc_no_llevado' and o\.pay_status in \('held', 'captured', 'partially_refunded'\)/.test(de(ne, "barrerNoEntregados"))) no(NE, "barrerNoEntregados: de lo viejo, solo lo que todavía tiene algo cobrado o retenido");
  if (!/const llaveSegun = [^\n]*kind === "hold" && !enc \? llaveTienda\(op\) : llaveDe\(op\)/.test(ne) || (txN.match(/idem: llaveSegun\(o0\.id, o0\.kind, o0\.enc\)/g) ?? []).length !== 3 || /llaveSegun\(o0\.id(?!, o0\.kind, o0\.enc\))/.test(txN)) no(NE, "un encargo se anota y se lee con una sola llave, sea del tipo que sea");
  if (!/case when \$2::boolean and note is not null then note else [^`]*from operation_events where operation_id = \$1::bigint order by id`, \[o\.id, !!filtro\.negocio && !filtro\.userId\]/.test(mc)) no(MC, "vistaMercado: las notas de la historia son del negocio; a quien pidió, solo qué pasó y cuándo");

  // (4) «No pudimos llevarlo» devuelve todo.
  const vu = de(nc, "vuelve");
  if (!/const queda = Math\.max\(0, x\.cobrado - x\.devuelto\);\s*return m === "enc_no_llevado" \? queda : /.test(vu) || !/if \(m === "enc_nadie" && regla === "normal"\) return 0;/.test(vu) || (vu.match(/\breturn\b/g) ?? []).length !== 2) no(NC, "vuelve: «no pudimos llevarlo» devuelve todo lo que queda, con el envío y la propina");
  const tc = de(ne, "trasCerrar");
  if (!/return frases\(z, await dineroDelCancelado\(op, /.test(tc) || !enOrden(tc, "const L = z.pago ? await saldarCierre(op, z) : [];", "return L.length ? frases(z, L, 0) : comoVa(op);")) no(NE, "trasCerrar: al no poder llevarlo, lo retenido se suelta y lo que la pasarela ya cobró se devuelve");
  if (!/const NADIE = "enc_nadie";/.test(mc) || !/const NADIE_ABRIO = \(o: [^\n]*\) => o\.status === "cancelled" && o\.motivo === NADIE;/.test(mc) || !/let queda = NADIE_ABRIO\(o\) \? o\.viaje : 0;/.test(pd)) no(MC, "Mercados: solo «nadie abrió» deja algo cobrado (el viaje); cualquier otro cierre devuelve todo");
  if (!enOrden(de(mc, "dineroDelCancelado"), "await saldarSalida(opId, motivo);", "return comoQuedo(opId);") || !enOrden(de(mc, "saldarSalida"), "await soltarDeMas(opId);", "await saldar(idem);") || !/p\.kind = 'extra' and \$\{VIVA_SQL\} and \$\{SALIDA_SQL\}/.test(de(mc, "soltarDeMas"))) no(MC, "un pedido del mercado cancelado suelta sus dos retenciones y devuelve lo cobrado");
  if (!/const SE_COBRA = \(o: [^\n]*\) => \["confirmed", "done"\]\.includes\(o\.status\) \|\| \(o\.status === "cancelled" && o\.motivo === NADIE\);/.test(mc) || !/if \(!o \|\| !P\.length \|\| !SE_COBRA\(o\)\) return null;/.test(de(mc, "liquidarMercado"))) no(MC, "liquidarMercado: un pedido cancelado no se cobra (salvo el viaje, si nadie abrió)");
  if (!/p\.status = 'held' and [^`]*o\.status in \('confirmed', 'done'\)/.test(de(T(AP), "cobrarApartado"))) no(AP, "cobrarApartado: un envío que se cerró sin entregarse ya no se cobra");

  // (5) «No me llegó».
  const te = T(TC);
  for (const [n, v] of [["CAMINO_AVISO_HORAS", 1], ["CAMINO_EQUIPO_HORAS", 3], ["ENVIO_AVISO_DIAS", 2], ["ENVIO_EQUIPO_DIAS", 7], ["AYUDA_DIAS", 7]]) if (!te.includes(`export const ${n} = ${v};`)) no(TC, `${n}: el plazo decidido es ${v} (y es el que dice la ayuda)`);
  if (!te.includes("export const SIN_LLEGAR_SQL = `(${EN_CAMINO_SQL} and ${SALIO_SQL} + ${PLAZO_AVISO_SQL} <= now())`;") || !/export const EN_CAMINO_SQL = `\(o\.status = 'confirmed' and o\.stage = 'on_the_way' and o\.kind in \('order', 'market_order', 'hold'\) and o\.mode = 'delivery'/.test(te)) no(TC, "SIN_LLEGAR_SQL: en Comida, Mercados y Tiendas, pasado el plazo y mientras siga en camino");
  if (!te.includes("`(o.status = 'cancelled' and o.cancel_reason in ${NO_ENTREGA_SQL} and o.cancelled_at > now() - interval '${AYUDA_DIAS} days')`")) no(TC, "NO_ENTREGADO_SQL: lo cerrado sin entregarse tiene ayuda 7 días");
  const ay = T(AY), ac = T(AC), pa = de(ay, "pedirAyuda"), pcx = de(ac, "pedirAyudaCita");
  if (!ay.includes("const NO_LLEGO = `(${SIN_LLEGAR_SQL} or ") || !/const NO_ENTREGADO = NO_ENTREGADO_SQL;/.test(ay) || !/puede: \(r\.puede \|\| r\.nollego \|\| r\.noent \|\| r\.nolisto\) && !a/.test(de(ay, "ayudaDePedido")) || !/\$\{NO_LLEGO\} as nollego, \$\{NO_ENTREGADO\} as noent/.test(pa) || !pa.includes('if (!o.ok && !o.noent && !o.norec && !(o.nolisto && reason === "nolisto") && !(o.nollego && reason === "nollego")) return')) no(AY, "Comida: «No me llegó» se ofrece y se acepta pasado el plazo, y tras cerrarlo sin entregar");
  if (!/\bmerc: \[[^\]]*"nollego"/.test(ac) || !/\btienda: \[[^\]]*"nollego"/.test(ac) || !/e\.sinLlegar \? \["nollego"\] : e\.noEntregado \? SIN_ENTREGAR : /.test(ac) || !/const SIN_ENTREGAR: MotivoCita\[\] = \["nollego", /.test(ac)) no(AC, "Mercados y Tiendas: «No me llegó» está entre los motivos");
  if (!/const motivo2 = sinEntregar \? null : /.test(de(ac, "ayudaDeCita")) || !/sinEntregar = !!en && \(en\.sinLlegar \|\| en\.noEntregado\);/.test(pcx) || !pcx.includes("if ((!o.ok && !sinEntregar) || ") || !pcx.includes("if (!abierta && !dada && !sinDar && !sinEntregar) return")) no(AC, "Mercados y Tiendas: un pedido que no llega, o cerrado sin entregarse, puede pedir ayuda");
  for (const [f, t] of [[AY, pa], [AC, pcx]]) if (PASARELA.test(t) || /\banotarDevolucionPago\(|\bnoEntregado\(/.test(t)) no(f, "decir «No me llegó» no mueve dinero ni cierra nada: responde el negocio y, si no, el equipo");

  // (6) El barrido y la alarma.
  const ba = T(BA), bn = de(ne, "barrerNoEntregados"), be = de(T(ET), "barrerEntregasTarde");
  if (!/\["noEntregados", async \(\) => \(await import\("\.\/encargo-no-entregado"\)\)\.barrerNoEntregados\(\)\]/.test(ba)) no(BA, "el barrido termina el dinero y los avisos de lo que se cerró sin entregar");
  if (!/\["entregasTarde", async \(\) => \(await import\("\.\/entrega-tarde"\)\)\.barrerEntregasTarde\(\)\]/.test(ba)) no(BA, "el barrido vigila lo que lleva demasiado en camino");
  if (!/\.negociosPorDevolver\(\)/.test(de(ba, "negociosConRetenido"))) no(BA, "el barrido va también a los negocios con un pedido del mercado cancelado y cobrado sin su devolución");
  if (!/async \(x\) => avisarNormal\(x\.id, await trasCerrar\(x\.id\), true\)/.test(bn) || !/o\.kind in \('order', 'market_order', 'hold'\)/.test(bn) || !/not exists \(select 1 from notif_once n where n\.key = 'dlv_no_entregado:'/.test(bn) || !/o\.cancel_reason = 'enc_no_llevado' and [^\n]*p\.amount_cents > p\.refunded_cents/.test(bn)) no(NE, "barrerNoEntregados: el que quedó sin aviso, o cobrado sin su devolución, se termina con las mismas llaves");
  if (!/if \(x\.equipo && !x\.alerta\) await \([^\n]*\)\.alertar\("entrega_stuck", `entrega:\$\{x\.id\}`,/.test(be) || !/if \(!x\.aviso\) await [\s\S]*?avisarNegocio\(x\.biz, "biz_dlv_camino",/.test(be) || !be.includes("and ${EN_CAMINO_SQL} and") || !be.includes("x.salio + x.p_equipo <= now() as equipo")) no(ET, "barrerEntregasTarde: el aviso al negocio y, pasado el segundo plazo, la alerta entrega_stuck al equipo");
  if (!/cerrarAlertaSola\("entrega_stuck", x\.s,/.test(be) || !/o\.status <> 'confirmed' or o\.stage is distinct from 'on_the_way'/.test(be)) no(ET, "la alerta entrega_stuck se cierra sola cuando el pedido ya no está en camino");
  if (PASARELA.test(T(ET)) || /update (?:operations|payments)\b|\banotarDevolucionPago\(|\bnoEntregado\(/.test(T(ET))) no(ET, "la alarma solo avisa: no toca dinero ni estados");

  // (7) Quien reparte no cierra ni mueve dinero.
  const CIERRA = /\b(?:noEntregado|cancelarAceptadoNegocio|cancelarAceptadoEquipo|anotarDevolucionPago|devolverTarde|devolverCancelado|saldarSalida|dineroDelCancelado|dineroDeNadie)\b/;
  const PANEL = new Set(["acciones-pedidos", "acciones-mercado", "acciones-apartados"].map((x) => `apps/web/app/panel/${x}.ts`));
  for (const f of archivos.filter((x) => /^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(x))) {
    const t = T(f);
    if ((/^apps\/web\/app\/repartidor\//.test(f) || /^apps\/web\/lib\/(?:repartidor[^/]*|nadie-abre)\.ts$/.test(f)) && CIERRA.test(t)) no(f, "quien reparte no cierra, no cancela ni devuelve un pedido: avisa, y lo cierra el negocio");
    if (f !== NE && !PANEL.has(f) && /\bnoEntregado\(/.test(t)) no(f, "noEntregado se llama solo desde las acciones del panel del negocio (permiso y sesión)");
    // (8) El motivo de «no se entregó» lo escribe un solo lugar.
    if (f !== NE && /'not_delivered'|'pedido\.no_entregado'/.test(t) && /insert into (?:operation_events|audit_entries)/.test(t) && /insert into (?:operation_events|audit_entries)[^`]*(?:'not_delivered'|'pedido\.no_entregado')/.test(t)) no(f, "un pedido se cierra sin entregar solo por lib/encargo-no-entregado.ts");
  }
  if (PASARELA.test(na) || /\bupdate (?:operations|payments|refunds)\b|insert into (?:payments|refunds)\b/.test(na)) no(NA, "«Nadie abre» avisa: no cierra el pedido ni toca dinero");
  if (!/await nadieAbre\(u\.id, num, /.test(de(T(AR), "repNadieAbre")) || !/avisarNegocio\(r\.aviso\.negocio, "biz_dlv_issue"/.test(de(T(AR), "repNadieAbre"))) no(AR, "repNadieAbre: con la persona de la sesión, y el negocio recibe el aviso");

  // (8) Quién, motivo y aviso.
  if (!/update operations set status = 'cancelled', cancelled_at = now\(\), cancelled_by = 'business', cancel_reason = \$2,/.test(txN) || !/values \(\$1::bigint, 'not_delivered', 'member', \$2, \$3::jsonb\)`, \[o0\.id, x\.userId, JSON\.stringify\(nota\)\]/.test(txN) || !/'pedido\.no_entregado', 'operation'[\s\S]*?\[x\.userId, o0\.id, o\.ciudad,/.test(txN)) no(NE, "noEntregado: queda quién lo cerró y por qué, en el pedido, su historia y la auditoría, en la misma transacción");
  const av = de(ne, "avisarNormal");
  if (!/if \(h\.hecho\) await avisarNormal\(o0\.id, d\);/.test(trasN) || !/if \(h\.hecho\) await avisar\(o0\.id, d\);/.test(trasN)) no(NE, "noEntregado: quien pidió recibe el aviso al cerrarse");
  if (!/avisar\(o\.uid, "dlv_no_entregado", \{[^}]*motivo: \{[^}]*\}, dinero: d\.cliente \}/.test(av) || !/unaVez: `dlv_no_entregado:\$\{op\}`/.test(av) || !/if \(o\.drv\) await A\.avisar\(o\.drv, o\.salio \? "drv_devuelve" : "drv_cx",/.test(av)) no(NE, "avisarNormal: a quien pidió, con el motivo y su dinero, y a quien lo llevaba; una vez cada uno");
  // Las otras cancelaciones no alcanzan lo que ya salió.
  const pq = de(pc, "porQueNo");
  if (!/const ETAPAS = \["accepted", "preparing", "ready"\];/.test(pc) || !/const ETAPAS_MERC = \["preparando", "pesado", "listo"\];/.test(pc) || (pq.match(/!ETAPAS\.includes\(o\.stage \?\? "preparing"\)/g) ?? []).length !== 3 || !/if \(o\.recogido\) return \{/.test(pq)) no(PC, "porQueNo: lo que ya salió o ya se recogió no se cancela, ni por el negocio ni por el equipo");
  for (const s of T(AP).match(/update operations set status = '(?:cancelled|expired)'[^`]*`/g) ?? []) if (!/stage is distinct from 'on_the_way'/.test(s)) no(AP, "un envío de la tienda que ya salió no se cancela ni vence: se entrega o se cierra con «No se pudo entregar»");
  const SOLO_SIN_ACEPTAR = "quien pidió cancela solo lo que el negocio todavía no acepta";
  if (!enOrden(de(mc, "cancelarMercado"), 'x.status !== "pending") return null;', "update operations set status = 'cancelled'")) no(MC, SOLO_SIN_ACEPTAR);
  if (!enOrden(de(T(PE), "cancelarDelCliente"), 'if (o.status !== "pending") return', "update operations set status = 'cancelled'")) no(PE, SOLO_SIN_ACEPTAR);
}
