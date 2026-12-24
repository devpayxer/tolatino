// 24 dic · Guardián ningunaSalidaSoloAvisa (S-82; dinero: CE, nace con su «al revés»). Quien termina una operación con dinero dentro deja escrito que se debe devolver (lib/devolucion-sola.ts) en la misma transacción.
//   (1) Soltar una retención por su cuenta, solo en los motores de la lista cerrada (lib/encendido-pendiente.ts), con su número exacto; la lista solo encoge (TOPE). (2) Una categoría con un motor en la lista no se enciende.
//   (3) Las salidas de una cita escriben su deuda en la misma sentencia o transacción. (4) La función: una llave por cobro, la disputa con el candado, cerrada solo si no falta nada. (5) El barrido la termina.
//   (6) En producción, un motor de la lista no cobra ni retiene. (7) Una disputa perdida solo se corrige con lo que dice el banco.
// Al revés: pruebas/alreves/alrevesNingunaSalidaSoloAvisa.cjs. De verdad: pruebas/e2e/devolucion-sola.cjs.
import { readdirSync } from "node:fs";
export const NOMBRE = "ningunaSalidaSoloAvisa";
const L = "apps/web/lib/", P = `${L}encendido-pendiente.ts`, D = `${L}devolucion-sola.ts`, F = `${L}citas-flujo.ts`, A = "apps/web/app/admin/acciones-catalogo.ts";
// Cuántas quedaban el 24 dic. Bajar: aquí y en la lista. Subir: no.
const TOPE = { "noche-reservas": 4, "fiestas-reservas": 5, inscripciones: 3, viajes: 3 };
export function ningunaSalidaSoloAvisa({ falla, sinComent }) {
  const mal = (f, m) => falla(NOMBRE, f, 0, m), pide = (f, t, x, m) => { if (!t.includes(x)) mal(f, m); };
  const lista = new Map([...sinComent(P).matchAll(/\{ archivo: "([\w-]+)", dueno: "[^"]+", categorias: \[("NEG-[A-Z]+"(?:, "NEG-[A-Z]+")*)\], salidas: (\d+) \}/g)].map((m) => [m[1], Number(m[3])]));
  const lineas = (sinComent(P).match(/\barchivo: "/g) ?? []).length;
  if (lineas !== lista.size) mal(P, "una línea de la lista no se deja leer: archivo, dueno, categorias y salidas, en ese orden y con al menos una categoría");
  for (const [k, n] of lista) if (!(k in TOPE) || n > TOPE[k]) mal(P, `la lista solo encoge: ${k} no puede entrar ni subir de ${TOPE[k] ?? 0}`);
  for (const f of readdirSync(L)) {
    if (!f.endsWith(".ts") || f === "cobros.ts" || f === "devolucion-sola.ts") continue;
    const k = f.slice(0, -3), n = (sinComent(L + f).match(/(?<!function )\b(?:soltarRetencion|soltarMercado|liberarOperacion)\(/g) ?? []).length, hay = lista.get(k) ?? 0;
    if (n > hay) mal(L + f, `suelta la retención por su cuenta ${n} ${n === 1 ? "vez" : "veces"} (la lista dice ${hay}): si Stripe ya la cobró, terminaría en un aviso al equipo. Usa seDebe en la transacción y saldar después (lib/devolucion-sola.ts)`);
    else if (n < hay) mal(P, `${k} ya solo tiene ${n}: baja su número (o quita la línea) aquí y en TOPE de este guardián`);
  }
  const a = sinComent(A), i = a.indexOf("const faltan = encender ? pendientesDe(cat) : [];"), j = a.indexOf("if (faltan.length) return E2(", i), u = a.indexOf("update categories set catalog_on = $2");
  if (i < 0 || j < 0 || u < j) mal(A, "una categoría con un motor pendiente se podría encender");
  const f = sinComent(F);
  for (const [razon, m] of [["update operations o set status = 'expired'", "la que venció"], ["cancel_reason = 'seg_vencida'", "la que liberó la hora sin elegir"], ["cancel_reason = 'alt_vencida'", "la de la otra hora vencida"]]) {
    const x = f.indexOf(razon), fin = f.indexOf("select v.id::text, v.number from v`", x);
    if (x < 0 || fin < 0 || fin - x > 700 || !f.slice(x, fin).includes('${SE_DEBE_SQL("$4")}')) mal(F, `${m} no escribe su deuda en la misma sentencia`);
  }
  for (const [ancla, m] of [['status = $2, answered_at = now(), confirmed_at', "el rechazo del negocio"], ["cancel_reason = 'alt_no'", "«no me sirve»"]]) { const x = f.indexOf(ancla), q = f.indexOf("await seDebe(c, {", x), z = f.indexOf("despues = ", x); if (x < 0 || q < 0 || q > z) mal(F, `${m} no escribe su deuda dentro de la transacción`); }
  // Pedidos de Comida: la que venció, el rechazo del negocio y la que cancela el cliente.
  const pe = sinComent(`${L}pedidos.ts`), entre = (a, x, b) => { const i = pe.indexOf(a), k = pe.indexOf(x, i), j = pe.indexOf(b, i); return i >= 0 && k > i && j > k; };
  if (!entre("for (const { id, num, enc, aj } of ids) {", "if (!enc) await seDebe(c, { opId: id", "return ids;")) mal(`${L}pedidos.ts`, "el pedido que venció no escribe su deuda en la misma transacción");
  if (!entre('if (paso === "rechazar") await devolver(c, o.id);', 'if (paso === "rechazar" && !o.enc) await seDebe(c, { opId: o.id', "return { ok: true, op: o.id, enc: !!o.enc }")) mal(`${L}pedidos.ts`, "el pedido que rechazó el negocio no escribe su deuda en la misma transacción");
  if (!entre("cancelled_by = 'user', cancel_reason = $2", "await seDebe(c, { opId: o.id", "return { ok: true, op: o.id }")) mal(`${L}pedidos.ts`, "el pedido que canceló el cliente no escribe su deuda en la misma transacción");
  {
  // KC (24 dic) · La cita que nadie marcó: vence y escribe que su depósito se debe en la misma transacción (de una sola manera), y después se salda y queda dicho. La que decide el equipo, nunca sola.
  const S = `${L}citas-salidas.ts`, sm = sinComent(S), y = sm.indexOf("async function sinMarcar("), z = sm.slice(y, sm.indexOf("\n}\n", y)), v = z.indexOf("status = 'expired', status_detail = 'sinmarcar'"), q = z.indexOf("await seDebe(c, { opId: x.id, idem: llaveSalida(x.number)", v), w = z.indexOf('return "vencida";', q);
  if (y < 0 || v < 0 || q < 0 || w < 0 || z.indexOf("await saldar(llaveSalida(x.number))", w) < 0 || z.indexOf("await dicho(llaveSalida(x.number))", w) < 0) mal(S, "la cita que nadie marcó no escribe su deuda dentro de la transacción, o no la salda y la da por dicha después");
  if (!z.includes("if (o.decide && !o.visto) {") || z.indexOf("if (o.decide && !o.visto) {") > v || !z.includes("const callan = !rebaja && !o.visto && !o.dijo;") || !z.includes("if ((callan && o.v === 1 && o.hay) || o.held) await seDebe(")) mal(S, "con trabajo aprobado, una Ayuda o una disputa, o con lo que dice Configuración en 0, la cita sin marcar se devolvería sola");
  // KC (revisión) · Lo que ya se habló cuenta: una Ayuda en cualquier estado y un «No me atendieron» resuelto; y el «sí» del cliente no lo pisa «No llegó». «No se hizo» deja la cita en manos del equipo.
  const J = sinComent(`${L}citas-flujo.ts`), dec = sm.slice(sm.indexOf("export const DECIDE_EQUIPO"), sm.indexOf("export const REVISA_EQUIPO"));
  if (!/const RECLAMO_CONTESTADO = [^;]*h\.reason = 'noatendio' and h\.status in \('answered', 'resolved'\)/.test(sm) || !dec.includes("h.reason <> 'noatendio' and h.agreed_state is distinct from 'agreed')") || /h\.status/.test(dec)) mal(S, "una Ayuda ya contestada o resuelta contaría como silencio: el depósito volvería contra lo que se habló o decidió");
  if (!J.includes('if ((paso === "nollego" || paso === "nadie") && ["", "road"].includes(o.detail ?? "") && yaDijeron(o.det) === "si") return no(') || !J.includes("if (!(await negocioDiceQueNo(c, o.id))) return { ok: true };")) mal(`${L}citas-flujo.ts`, "con el sí del cliente, «No llegó» se quedaría el depósito, o «No se hizo» no lo pasaría al equipo");
  }
  // MER-0b · El rechazo del mercado: la deuda en la transacción (tras el update a declined), y después del commit saldar, su aviso y dicho, en ese orden.
  const M = `${L}mercado.ts`, me = sinComent(M), r0 = me.indexOf('{ es: "El mercado no puede hoy"'), r1 = me.indexOf("return { ok: true };", r0), re = r0 < 0 || r1 < 0 ? "" : me.slice(r0, r1);
  const van = (...P) => { let k = -1; return P.every((x) => (k = re.indexOf(x, k + 1)) >= 0); };
  if (!van("await seDebe(c, { opId: o.id, idem: llaveSalida(numero)", "despues = async")) mal(M, "«El mercado no puede» no escribe su deuda dentro de la transacción");
  if (!van("despues = async", "await saldar(llaveSalida(numero))", 'avisar(numero, "merc_no"', "await dicho(llaveSalida(numero))")) mal(M, "«El mercado no puede» no dice y anota lo que pasó con el dinero");
  // S-82, segunda mitad · Las demás salidas del mercado: cada una escribe su deuda en la transacción que cierra y, tras el commit, saldar → aviso → dicho. Mayoreo y «nadie abrió» no entran.
  const fn = (t, n) => { const i = t.search(new RegExp(`(?:async )?function ${n}\\(`)), j = t.indexOf("\n}\n", i); return i < 0 || j < 0 ? "" : t.slice(i, j); }, en = (t, ...P) => { let k = -1; return !!t && P.every((x) => (k = t.indexOf(x, k + 1)) >= 0); };
  if (!en(fn(me, "vencerMercado"), "with v as (update operations o set status = 'expired'", "debe as (${SE_DEBE_SQL(", "select v.id::text, v.number from v`", "await saldar(llaveSalida(x.number))", "if (!(await voyADecirlo(llaveSalida(x.number)))) return;", 'avisar(x.number, "merc_exp", { dinero: dineroSinNada(L) })', "await dicho(llaveSalida(x.number))")) mal(M, "el pedido del mercado que venció no escribe su deuda en la misma sentencia, o no la salda, la dice y la da por dicha");
  if (!en(fn(me, "cancelarMercado"), "status = 'cancelled'", "await seDebe(c, { opId: x.id, idem: llaveSalida(numero)", "return x;", "await saldar(k)", "await avisarSuDinero(k, L)", "await dicho(k)", "todoSuelto(L)")) mal(M, "el pedido del mercado que canceló el cliente no escribe su deuda en la transacción, o no la salda, la dice y la da por dicha");
  if (!en(fn(me, "cerrarSinNada"), "status = 'declined'", "await seDebe(c, { opId, idem", "return async () => {", "await soltarMarcadas(extra);", "await saldar(idem)", 'avisar(numero, "merc_no"', "await dicho(idem)")) mal(M, "el pedido que se cierra sin nada no escribe su deuda en la transacción, o no la salda, la dice y la da por dicha");
  if (!en(fn(me, "porDevolverCancelado"), "await tomarCobros(c, opId)", 'if (o?.status !== "cancelled") return L;', "if (!NADIE_ABRIO(o)) await deberMercado(c, opId);")) mal(M, "cancelar uno aceptado, o no poder llevarlo, no escribe su deuda en la transacción que cierra");
  if (!en(fn(me, "saldarSalida"), "await tomarCobros(c, opId); return deberMercado(c, opId, motivo);", "await soltarDeMas(opId);", "if (idem) await saldar(idem);")) mal(M, "la deuda de un pedido cerrado se asegura con los cobros tomados, y se salda después del commit con lo de más ya suelto");
  if (!en(fn(me, "deberMercado"), "and not ${DEL_EQUIPO_SQL}", "as debe,", "and ${SALIDA_SQL}`", "if (!z.debe && (z.idem || !z.rev)) return z.idem;", 'if (!z.idem || z.st === "done") {', "await seDebe(c, { opId, idem: llaveDeuda(opId), motivo, por: \"policy\", actorId: null });", "set status = 'open', done_at = null, next_at = now(), created_at = clock_timestamp()") || !me.includes("const SALIDA_SQL = `(o.kind = 'market_order' and not o.mayoreo and o.status in ('declined', 'expired', 'cancelled') and not (o.status = 'cancelled' and o.cancel_reason is not distinct from '${NADIE}'))`;")) mal(M, "la deuda de un pedido cerrado: una sola, nunca de mayoreo ni de «nadie abrió», nunca lo que el equipo ya resolvió, y se abre otra vez si entró otro cobro");
  if (!en(fn(me, "deberMercado"), "'cobrada:' || b.id, 'suelta:' || b.pi", "'cancelacion:mcx-' || o.id || '-p' || b.id", "for (const a of z.avisos) await cerrarAlertaSola(a.k, a.s,", "}, c);")) mal(M, "la deuda se escribe y la alerta de ese cobro sigue abierta: alguien lo devolvería además a mano");
  if (!en(fn(me, "soltarMarcadas"), 'if (r.e === "cobrada")', "await cobradaTarde(o.id);") || !en(fn(me, "cobradaTarde"), "await tomarCobros(c, opId); await deberMercado(c, opId); await yaToca(c, opId);")) mal(M, "lo que Stripe ya había cobrado al soltarlo no abre otra vez la deuda de un pedido cerrado");
  if (!en(fn(me, "noAprobado"), "await saldarSalida(o.id,", "dineroSinNada(await comoQuedo(o.id))")) mal(M, "el que se cerró mientras se aprobaba el peso no salda su deuda y dice cómo quedó");
  if (!en(fn(me, "repararMercado"), "CERRADOS_COBRADOS_SQL, [negocio, 20]", "if (SE_COBRA(", "await saldarSalida(x.op);") || !me.includes("d.operation_id = o.id and d.status <> 'done') and exists (select 1 from payments p where ${COBRADO_SIN_VOLVER} and not ${DEL_EQUIPO_SQL})")) mal(M, "la reparación no escribe la deuda que falta, o toca lo que el equipo ya resolvió");
  if (!en(fn(me, "liquidarMercado"), "if (o && !SE_COBRA(o)) {", "await yaToca(c, opId);", 'return "cancelado" as const;')) mal(M, "lo que la pasarela cobró mientras se cerraba espera su turno en vez de volver ya");
  if ((me.match(/\bsoltarSuelta\(/g) ?? []).length !== 6) mal(M, "suelta una retención en un lugar nuevo: soltarSuelta va solo en lo que sobra al cobrar, en lo de más (soltarMarcadas, soltarDeMas) y al deshacer lo recién retenido (crear el pedido, retenerMas)");
  { const pc = sinComent(`${L}pedido-cancelar.ts`), ne = sinComent(`${L}encargo-no-entregado.ts`);
    if (!pc.includes("if (o.merc) await dichoDeLaOperacion(o.id);") || !ne.includes("if (mercado) await dichoDeLaOperacion(op);") || !ne.includes("const dichoYa = mercado ? await db().query(`select 1 from refund_dues where operation_id = $1::bigint and told_at is not null limit 1`, [op])")) mal(M, "lo que ya dijo quien canceló, o quien no pudo llevarlo, lo repetiría el barrido"); }
  const d = sinComent(D);
  pide(D, d, "case when p.status = 'released' and p.failure_code is not distinct from 'soltar' then 'held' else p.status end as st", "una retención que la pasarela todavía no soltó contaría como suelta, y la deuda se cerraría con el dinero en la tarjeta");
  pide(D, d, 'const merc = d.kind === "market_order" && !d.idem.startsWith("ccx-"), mcx = d.idem.startsWith("mcx-");', "un cobro del mercado que el equipo ya resolvió saldría otra vez");
  if (!en(d, '!merc ? PAGOS_SQL("false", "false") : mcx', '? PAGOS_SQL(`${DEL_MERCADO_SQL} and (${REVISADO_ANTES_SQL} or ${SUJETO_RESUELTO_SQL(SUJETOS_MERCADO, ANTES_DE_SQL("(select x.created_at from refund_dues x where x.idem_key = $2)"))})`, REVISADO_ANTES_SQL)', ': PAGOS_SQL(`${DEL_MERCADO_SQL} and ${REVISADO_ANTES_SQL}`, REVISADO_ANTES_SQL), [d.op, d.idem, d.kinds]')) mal(D, "un cobro del mercado que el equipo ya resolvió saldría otra vez");
  pide(D, d, "+ case when ${fuera} then p.amount_cents else 0 end as fuera", "un cobro del mercado que el equipo ya resolvió saldría otra vez");
  // 24 dic · Resuelto por el equipo con el pedido vivo y cerrado después: no vuelve solo (dos veces) y nunca en silencio (una alerta nueva por cobro, antes de saldar la deuda, y el aviso lo dice).
  const st = sinComent(`${L}cobro-revisado.ts`);
  if (!st.includes("export const REVISADO_ANTES_SQL = SUJETO_RESUELTO_SQL(SUJETOS_MERCADO, ANTES_DE_SQL(CIERRE_MERCADO_SQL));") || !st.includes("a.subject_id in (${sujetos})${y}") || !st.includes("where n.alert_id = a.id) < ${momento}`") || !st.includes("const CIERRE_MERCADO_SQL = `coalesce(o.cancelled_at,") || /SUJETOS_MERCADO = `[^`]*revisada:/.test(st)) mal(`${L}cobro-revisado.ts`, "un cobro revisado con el pedido vivo es el que se resolvió antes de cerrarse, y su alerta nueva no cuenta como resuelta");
  if (!en(fn(d, "anotar"), 'for (const p of P) if (porDecidir(p) > 0) await (await import("./dinero-alertas")).alertar("refund_stuck", `revisada:${p.id}`', "update refund_dues set status = $2") || !d.includes("const porDecidir = (p: Pago) => (p.rev && ")) mal(D, "un cobro que el equipo revisó con el pedido vivo se quedaría sin volver y en silencio: falta su alerta nueva, antes de dar la deuda por saldada");
  if (!en(fn(d, "contar"), 'if (porDecidir(p) > 0) return [{ e: "revision"', "if (f > 0) return") || !en(fn(me, "comoQuedo"), 'if (p.revisado && p.queda - p.banco > 0) suma("revision"', 'suma("fallida", p.falta)')) mal(D, "el aviso no diría que To'Latino está revisando ese cobro");
  if (!en(fn(me, "deberMercado"), "and ${REVISADO_ANTES_SQL}) as rev,") || !en(fn(me, "porDevolverCancelado"), "${DEL_EQUIPO_SQL} from payments p", "if (r.equipo && !NADIE_ABRIO(o)) continue;", "L.push({")) mal(M, "al cancelar se devolvería un cobro que el equipo ya resolvió, o el pedido se cerraría sin dejar escrito que falta decidirlo");
  // Nadie abrió: lo mismo, y el viaje sale primero del cobro en revisión (hasta lo que le queda); de los demás, solo lo que falte.
  if (!en(fn(me, "porDevolverCancelado"), "const revisa = NADIE_ABRIO(o) ? await revisadosDeNadie(c, opId)", "[...P.filter((x) => revisa.has(x.id)), ...P.filter((x) => !revisa.has(x.id))]", "if (enRev !== undefined) {", "const viaje = Math.min(queda, enRev);", "queda -= viaje;", 'anotarNuevaEnTx(c, "refund_stuck", `revisada:${p.id}`', "detalleRevisada(o.num, NADIE_L, enRev, viaje)", "continue;", "L.push({")
    || !en(fn(me, "revisadosDeNadie"), "greatest(0, cobro_queda(p.id) - cobro_al_banco(p.id))", "and ${REVISADO_ANTES_SQL}`") || !me.includes("${COBRADO_SIN_VOLVER} and not ${REVISADO_ANTES_SQL} and not exists (select 1 from money_alerts a")) mal(M, "nadie abrió: un cobro que el equipo ya resolvió volvería solo, en silencio, o el viaje se quedaría dos veces");
  if (!en(fn(me, "liquidarMercado"), "NADIE_ABRIO(o) ? await revisadosDeNadie(c, opId)", "cobrado: Math.max(0, T1.cobrado - vuelto) }") || !en(fn(me, "comoVaNadie"), 'suma("revision", n)', "queda += Math.min(enRev,") || !en(fn(me, "dineroDeNadie"), "await devolverCancelado(opId);", "insert into notif_once", 'avisarAlEquipo("refund_stuck"')) mal(M, "nadie abrió con un cobro en revisión: el viaje se cobra una vez, el aviso lo dice y el equipo se entera");
  if (!en(fn(d, "detalleRevisada"), "const resto = monto - viaje", "El negocio se queda ${usd(viaje)}", "como mucho, ${usd(resto)}", "The business keeps ${usd(viaje)}", "at most ${usd(resto)}")) mal(D, "la alerta no dice cuánto se queda el negocio por el viaje: el equipo lo devolvería de más");
  for (const f of ["cierre-cliente", "encargo-no-entregado"]) if (!/revisa\.has\(p\.id\)[^;]*e: "revision"/.test(sinComent(`${L}${f}.ts`))) mal(`${L}${f}.ts`, "la página del pedido prometería un dinero que el equipo todavía tiene que decidir");
  { const c = sinComent(`${L}devolucion-cancelar.ts`), R = [...c.matchAll(/if \(d\.e === "revision"\) return \{([^\n]+)\};/g)].map((x) => x[1]);
    if (R.length !== 2 || R.some((t) => !/está revisando el cobro/.test(t) || !/is reviewing the/.test(t) || /devolv|refund|No se cobr|Nothing/i.test(t)) || !c.includes("if (x.disputadas || x.delBanco || x.enRevision) {")) mal(`${L}devolucion-cancelar.ts`, "lo que está en revisión se dice así, en los dos idiomas: sin prometer el dinero ni decir que no se cobró nada"); }
  if (!en(fn(d, "voyADecirlo"), "set created_at = now() where idem_key = $1 and told_at is null", "return true;", "return !(await db().query(`select 1 from refund_dues where idem_key = $1`")) mal(D, "una tanda de vencidos repetiría lo que ya dijo el barrido, o callaría el aviso de uno sin dinero");
  pide(D, d, "d.told_at is null and d.created_at < now() - interval '2 minutes'`, [idem]", "el barrido diría lo mismo a la vez que quien está dando su aviso");
  pide(D, d, "idem: `${d.idem}-p${p.id}`", "cada cobro lleva su propia llave");
  pide(D, d, "qAcceso<Pago>({ sistema: \"cobros\" }", "los cobros se leen declarando quién (sin eso salen cero filas y parecería que no se debe nada)");
  pide(D, d, "x.status in ('needs_response', 'under_review') limit 1`, [p.id, d.op])).rowCount) throw new Disputada();", "la disputa se mira otra vez con el candado del cobro");
  pide(D, d, "if (falta <= 0 || p.disp || p.espera || p.mia || p.duda) continue;", "con una disputa, otra en camino o la suya ya pedida no se pide otra");
  pide(D, d, "p.amt - p.dev - p.fuera - p.perd", "lo que falta descuenta lo ya devuelto, lo que va en camino, lo resuelto por fuera y lo que devolvió el banco");
  pide(D, d, 'const st = !deben.length && !viva ? "done"', "se cierra solo cuando no falta nada ni hay nada en camino");
  pide(D, d, "p.st === \"held\" || p.espera || p.duda), disp", "lo retenido o en camino deja la deuda abierta");
  pide(D, d, 'if (!DE_SU_MOTOR.test(x.idem)) await decir(', "el barrido manda un segundo aviso de lo que ya avisa su propio motor");
  for (const x of ["disputas", "conciliacion"]) pide(`${L}${x}.ts`, sinComent(`${L}${x}.ts`), 'warning_closed: "won"', "una consulta que el banco cerró sin contracargo no es dinero devuelto");
  // En producción, un motor de la lista no cobra: la cuenta se quita al leer el negocio (la pantalla dice «se paga en el lugar») y la pasarela lo rechaza por la marca del cobro.
  const p = sinComent(P);
  pide(P, p, 'const espera = (archivo: string) => ENTORNO === "produccion" && PENDIENTE.some((x) => x.archivo === archivo);', "en producción cobraría un motor que todavía no devuelve solo");
  pide(P, p, "(x && espera(motor) ? { ...x, cuenta: null } : x)", "la pantalla prometería un depósito que no se va a cobrar");
  pide(P, p, "some(([k, archivo]) => meta[k] != null && espera(archivo))", "la pasarela no reconoce el cobro de un motor pendiente");
  const marca = new Map([...(p.match(/const MARCA[^=]*= \{([^}]*)\}/)?.[1] ?? "").matchAll(/(\w+): "([\w-]+)"/g)].map((m) => [m[2], m[1]]));
  for (const k of ["noche-reservas", "fiestas-reservas", "inscripciones", "viajes"]) {
    const t = sinComent(`${L}${k}.ts`), R = [...t.matchAll(/pasarela\.retener\(\{[^\n]*meta: \{ (\w+): numero/g)], lee = (t.match(/await contexto\([^)\n]*(?:\(\))?, negocio, \["NEG-/g) ?? []).length, quita = (t.match(new RegExp(`sinCobro\\("${k}", `, "g")) ?? []).length;
    if (!R.length || R.length !== (t.match(/pasarela\.(?:retener|cobrar\w*)\(/g) ?? []).length || R.some((m) => m[1] !== marca.get(k))) mal(`${L}${k}.ts`, "cobra sin la marca que la pasarela reconoce (MARCA en encendido-pendiente.ts)");
    if (quita < Math.max(1, lee)) mal(`${L}${k}.ts`, "lee la cuenta de cobro sin pasar por sinCobro");
  }
  // La ficha tampoco promete un depósito que no se va a pedir, y el precio cerrado de una mudanza se acepta sin tarjeta.
  for (const [f, k] of [["noche-publico", "noche-reservas"], ["fiestas-publico", "fiestas-reservas"], ["inscripciones-publico", "inscripciones"], ["trans-publico", "viajes"]]) if (!sinComent(`${L}${f}.ts`).includes(`enLugar("${k}")`)) mal(`${L}${f}.ts`, "la ficha promete el depósito aunque en producción no se cobre (enLugar)");
  if (/(?<!sinCobro\("viajes", )await contexto\(c, o\.biz/.test(sinComent(`${L}envios.ts`))) mal(`${L}envios.ts`, "lee la cuenta de cobro sin pasar por sinCobro");
  const pa = sinComent(`${L}pagos/pasarela.ts`), r = pa.indexOf("async retener(x: InRetener)"), q = pa.indexOf("if (metaSinCobro(x.meta)) return { ok: false", r), v = pa.indexOf("verificacionPrevia(", r);
  if (r < 0 || q < 0 || q > v) mal(`${L}pagos/pasarela.ts`, "la pasarela retiene para un motor pendiente en producción");
  // Lo que quedó guardado como perdida: solo pasa a ganada si el banco dice que era una consulta.
  const di = sinComent(`${L}disputas.ts`), z = di.indexOf("export async function revisarConsultas("), w = di.indexOf('if (st !== "warning_closed") {', z), y = di.indexOf("set status = 'won', inquiry_closed_at = now()", z);
  if (z < 0 || w < 0 || y < w || !di.slice(z, w).includes("if (st === null)")) mal(`${L}disputas.ts`, "corrige una disputa sin que el banco haya dicho que era una consulta");
  pide(`${L}barrido.ts`, sinComent(`${L}barrido.ts`), 'import("./devolucion-sola")).barrerDeudas()', "nadie termina lo que se quedó a medias");
  pide(`${L}cobros.ts`, sinComent(`${L}cobros.ts`), 'if (c.debe && !c.tarde) return { e: "cobrada", monto: c.amt };', "con la deuda abierta se le pediría al equipo devolver a mano lo que vuelve solo");
}
