// 23 dic (Hogar H-1b, regla 13 de docs/diseno/plan/plazo-del-negocio.md) · Guardián topePorPersona: cuántas solicitudes puede tener una persona.
//   (1) todo `insert into operations` vive en un archivo declarado aquí: o pasa antes por el tope, o está en TODAVIA_SIN_CONECTAR con cuántos tiene. La lista solo encoge: uno nuevo pasa por el
//       tope, y el que se conecta sale de ella;  (2) los cuatro envíos de una cita llaman a topeSolicitudes después del candado del negocio y antes de retener la tarjeta y de guardar, y pasan el depósito donde lo hay;
//   (3) la función de la base toma el candado de la persona antes de contar, y cuenta lo que espera, lo confirmado por venir, lo enviado en 24 horas en cualquier estado y el cupo.
//   (4) HGR-3: la visita sin cargo de un plan pregunta al tope como todas; que no cuente lo decide una consulta a la base (el sí guardado, la persona, el negocio y ninguna viva), nunca el parámetro.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesTopePersona.cjs. Lo que pasa de verdad: pruebas/e2e/tope-persona.cjs.
const G = "topePorPersona";
export const NOMBRE = G;
const L = "apps/web/lib/", T = `${L}citas-tope.ts`, P = `${L}tope-persona.ts`, M = "packages/db/migrations/0720_tope_persona.sql";
const CITAS = { "citas.ts": "P.x, dep > 0)", "visitas.ts": "x, dep > 0)", "citas-salud.ts": "x)", "citas-pro.ts": "x)" };
const GARANTIA = "visita-garantia.ts";
// C-10 · Los pedidos de la comida por semana nacen de un plan: el tope se pregunta al apuntarse (semana.ts), una vez; cada semana, un solo pedido por persona (guardián semanaUnSoloCobro).
const SEMANA = "semana-cobro.ts";
// C-11b · Lo que se paga en una mesa no es una solicitud: nace ya cobrado. Lo que se pide lo frena la base: una ronda sin contestar por persona y 60 por cuenta (1490).
const MESA = "mesa-qr-cobro.ts";
const TODAVIA_SIN_CONECTAR = { "apartados-encargo.ts": 1, "apartados.ts": 4, "ayuda.ts": 1, "boletos-despues.ts": 1, "boletos.ts": 1, "fiestas-reservas.ts": 1, "inscripciones.ts": 1,
  "noche-reservas.ts": 1, "planes.ts": 2, "rentas.ts": 1, "reparto-envios.ts": 1, "solicitudes.ts": 1, "viajes.ts": 1, "visitas-inm.ts": 1 };
/* Cuántas operaciones guarda un archivo sin llamar antes al tope dentro de la misma función. */
const sinTope = (t) => [...t.matchAll(INSERTA)].filter((m) => { const a = t.slice(0, m.index), f = [...a.matchAll(/^(?:export )?(?:async )?function |^(?:export )?const \w+ = (?:async )?\(/gm)].pop(); return !LLAMA.test(a.slice(f?.index ?? 0)); }).length;
const u = (t) => t.replace(/\s+/g, " ");
const INSERTA = /insert\s+into\s+operations\s*\(/g, LLAMA = /await (?:topeSolicitudes|topePersona)\(/;

export function topePorPersona({ existsSync, falla, sinComent, archivos, ultimaFn }) {
  for (const f of [T, P, M]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del tope por persona");
  for (const f of archivos.filter((x) => /^(apps\/web|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && existsSync(x))) {
    const t = sinComent(f), n = (t.match(INSERTA) ?? []).length, k = f.startsWith(L) ? f.slice(L.length) : f;
    if (!n || Object.hasOwn(CITAS, k)) continue;
    if (k === GARANTIA || k === SEMANA || k === MESA) continue;
    const van = sinTope(t), dice = TODAVIA_SIN_CONECTAR[k] ?? 0;
    if (van > dice) falla(G, f, 0, `guarda ${van} operación(es) sin pasar por el tope y la lista declara ${dice}: llama antes a topePersona (lib/tope-persona.ts); la lista no crece`);
    if (van < dice) falla(G, f, 0, `ya pasa por el tope: baja su número en TODAVIA_SIN_CONECTAR de ${dice} a ${van} (con 0, sácalo)`);
  }
  if (existsSync(L + MESA)) {
    const mq = sinComent(L + MESA), ro = ultimaFn("mesa_rondas_antes") ?? "";
    if ((mq.match(INSERTA) ?? []).length !== 1 || !/'dine_in', [^`]*'done', [^`]*'captured', /.test(mq) || !ro.includes("r.estado = 'nueva') >= 1 then raise") || !ro.includes("if new.n > 60 then raise")) falla(G, L + MESA, 0, "el pago de una mesa nace ya cobrado y en un solo lugar, y las rondas tienen su tope en la base");
  }
  if (existsSync(L + SEMANA)) {
    const sc = sinComent(L + SEMANA), se = sinComent(`${L}semana.ts`), a = se.slice(se.indexOf("export async function apuntarse(")), i = a.indexOf('const t = await topePersona(c, uid, { id: v.b.id, name: v.b.name }, "order");\n    if (t) return { ok: false, msg: t };'), j = a.indexOf("insert into semana_clientes");
    if (i < 0 || j < i || (se.match(/insert into semana_clientes/g) ?? []).length !== 1) falla(G, `${L}semana.ts`, 0, "apuntarse a la comida por semana pregunta al tope antes de guardar el plan, y es el único lugar que lo guarda");
    if ((sc.match(INSERTA) ?? []).length !== 1 || !sc.includes("semana_cobrada(")) falla(G, L + SEMANA, 0, "la comida por semana guarda su pedido en un solo lugar, y su semana pasa a cobrada con él (semana_cobrada)");
  }
  // 24 dic · La visita sin cargo ya aceptada no cuenta (regla 13; antes, `warr ? null` en visitas.ts): su tope es propio y más estrecho, UNA por ayuda aceptada, y se mira aquí.
  const g = existsSync(L + GARANTIA) ? sinComent(L + GARANTIA) : "", una = "warranty_op_id = $2::bigint, updated_at = now() where id = $1::bigint and (warranty_op_id is null or garantia_perdida(warranty_op_id))`, [g.id, op])).rowCount) return await mal(";
  if ((g.match(INSERTA) ?? []).length !== 1 || !g.includes("{ negocio, bloquear: true }") || !g.includes(una) || g.indexOf(una) > g.indexOf('query("commit")')) falla(G, L + GARANTIA, 0, "la visita sin cargo se guarda en un solo lugar, con la ayuda tomada, y una sola vez por ayuda aceptada");
  for (const k of Object.keys(TODAVIA_SIN_CONECTAR)) if (!existsSync(L + k) || !sinComent(L + k).match(INSERTA)) falla(G, L + k, 0, "ya no guarda operaciones: sácalo de TODAVIA_SIN_CONECTAR");
  for (const [k, args] of Object.entries(CITAS)) {
    const f = L + k; if (!existsSync(f)) { falla(G, f, 0, "falta un envío de cita"); continue; }
    const t = sinComent(f), i = t.indexOf("await topeSolicitudes("), ins = [...t.matchAll(INSERTA)].map((x) => x.index), can = t.indexOf("pg_advisory_xact_lock(hashtext('cita:' || $1))"), ret = t.indexOf("await pasarela.retener(");
    if (ins.length !== 1 || i < 0 || i > ins[0]) { falla(G, f, 0, "el envío de una cita pasa por topeSolicitudes antes de guardarla (y hay un solo lugar que la guarda)"); continue; }
    if (can < 0 || can > i || (ret >= 0 && ret < i)) falla(G, f, 0, "el tope va después del candado del negocio y antes de retener la tarjeta");
    if (!t.slice(i).startsWith(`await topeSolicitudes(c, userId, ${args}`)) falla(G, f, 0, "el tope recibe el negocio y si la cita lleva depósito");
    if (!/^[^\n]*\n\s*if \(tope\) \{ await c\.query\("rollback"\); return \{ ok: false, msg: tope \}; \}/.test(t.slice(i))) falla(G, f, 0, "si el tope dice que no, la cita no se guarda y se explica");
  }
  // Comida: después del candado del negocio, antes de retener y de guardar, y si dice que no, no sigue.
  for (const [k, kind, sale] of [["pedir.ts", "order", 'if (topeP) { await c.query("rollback"); return no(topeP.es, topeP.en); }']]) {
    const f = L + k, t = existsSync(f) ? sinComent(f) : "", i = t.indexOf(`await topePersona(c, userId, { id: p.negocio, name: nombreNeg }, "${kind}")`), can = t.indexOf("pg_advisory_xact_lock(hashtext('pedido:' || $1))"), ret = t.indexOf("await retenerPedido(");
    if (i < 0 || can < 0 || can > i || ret < i || t.search(INSERTA) < i) falla(G, f, 0, "el tope de un pedido va después del candado del negocio y antes de retener la tarjeta y de guardar");
    else if (!t.slice(i, i + 260).includes(sale)) falla(G, f, 0, "si el tope dice que no, el pedido no se guarda y se explica");
  }
  if (!/topePersona\(c, userId, negocio, "appointment", \{ conDeposito \}\)/.test(sinComent(T)) || !/select tope_persona\(\$1::uuid, \$2, \$3, \$4\) as r/.test(sinComent(P))) falla(G, T, 0, "topeSolicitudes usa la función común (topePersona → tope_persona)");
  // (4) La garantía: la exención es de la base.
  const GP = `${L}garantia-plan.ts`, tp = u(sinComent(P)), ex = /const GARANTIA_SQL = `([^`]*)`;/.exec(tp)?.[1] ?? "", cu = tp.slice(tp.indexOf("export async function topePersona(")), G4 = "la visita sin cargo no gasta el tope solo si la base lo confirma";
  if (!cu.includes("if (o.garantia && /^\\d{1,18}$/.test(o.garantia) && (await c.query(GARANTIA_SQL, [o.garantia, userId, negocio.id])).rowCount) return null; const r = (await c.query") || (cu.match(/garantia/g) ?? []).length !== 4 || (cu.match(/return null;/g) ?? []).length !== 2) falla(G, P, 0, `${G4}: la decide la consulta, con la persona y el negocio de la solicitud, no el parámetro`);
  for (const [pide, que] of [["from help_requests h join operations o on o.id = h.operation_id where h.id = $1::bigint and ", "esa ayuda y su operación"], ["h.user_id = $2::uuid and o.user_id = $2::uuid and ", "la ayuda y la operación son de esa persona"], ["and o.business_id = $3 and ", "es de ese negocio"], ["and h.wants = 'reponer' and ", "pidió que volvieran"],
    ["and ((h.decision = 'ok' and h.status in ('answered', 'resolved')) or (h.status = 'resolved' and h.closed_by = 'admin' and (h.warranty_op_id is not null or h.resolved_at = now()))) and ", "hay un sí guardado"], [" and (h.warranty_op_id is null or garantia_perdida(h.warranty_op_id))", "no tiene ya una visita viva"]]) if (!ex.includes(pide)) falla(G, P, 0, `${G4}: ${que}`);
  if (existsSync(GP)) {
    const g = u(sinComent(GP)), y = ["pg_advisory_xact_lock(hashtext('cita:'", "for update of h`", "if (h.ya) return", 'const tope = await topePersona(c, v.uid, { id: v.biz, name: v.neg }, "appointment", { garantia: ayuda }); if (tope) return { num: null, dia: null, nueva: false, motivo: tope };', "insert into operations ("].map((x) => g.indexOf(x, g.indexOf("export async function ponerGarantiaDePlan(")));
    if (y.some((x, k) => x < 0 || (k && x < y[k - 1]))) falla(G, GP, 0, "la visita sin cargo pregunta al tope con la solicitud tomada y antes de guardarse, y si dice que no, no nace");
  }
  const b = u(ultimaFn("tope_persona").replace(/--[^\n]*/g, "")), lee = b.indexOf("from operations"), can = b.indexOf("perform pg_advisory_xact_lock(hashtext('persona:' || p_user::text))");
  if (can < 0 || lee < can) falla(G, M, 0, "tope_persona toma el candado de la persona antes de contar");
  if (!/\(y\.espera or y\.status = 'confirmed'\) and y\.futura and y\.deposit_cents = 0 as viva/.test(b)) falla(G, M, 0, "tope_persona cuenta también lo confirmado que todavía no pasa");
  if (!b.includes("case when p_kind = 'order' and o.status = 'confirmed' then coalesce(coalesce(o.scheduled_at, o.ready_at) > now(), false) else coalesce(o.scheduled_at > now(), true) end as futura")) falla(G, M, 0, "tope_persona: un pedido aceptado cuenta por delante solo hasta su hora (la programada o la de estar listo)");
  if (!/if \(kind === "order"\) \{\s+M\.vivas_negocio = \{ es: `[^`]*Podrás pedir otro cuando recibas/.test(sinComent(P)) || /M\.vivas_(?:negocio|total) = [^\n]*(?:[Cc]ancela|cancel one)/.test(sinComent(P))) falla(G, P, 0, "a quien ya tiene pedidos aceptados no se le manda cancelarlos");
  if (!/o\.sent_at > now\(\) - interval '24 hours' as dia/.test(b) || !/and \(o\.sent_at > now\(\) - interval '24 hours' or o\.status in \('pending', 'change_proposed', 'confirmed'\)\)/.test(b)) falla(G, M, 0, "tope_persona cuenta lo enviado en 24 horas en cualquier estado");
  if (!/when 'pending' then coalesce\(o\.respond_by > now\(\), true\)/.test(b)) falla(G, M, 0, "tope_persona no cuenta como en espera lo que ya venció");
  if (!/not \(o\.details \?\| array\['plan', 'emer', 'warr'\]\)/.test(b)) falla(G, M, 0, "tope_persona no cuenta las visitas de un plan, las urgencias ni la garantía");
  if (!(b.indexOf("return 'cupo'") < b.indexOf("return 'enviadas_negocio'") && b.indexOf("return 'enviadas_total'") < b.indexOf("return 'esperando_negocio'"))) falla(G, M, 0, "primero lo que no se arregla cancelando: cupo y enviadas van antes que esperando y vivas");
  if (/cancelled|status <> /.test(b.slice(b.indexOf("select count(*) from operations")))) falla(G, M, 0, "la parte del cupo del mes cuenta todo lo enviado");
  for (const r of ["esperando_negocio", "esperando_total", "vivas_negocio", "vivas_total", "enviadas_negocio", "enviadas_total", "cupo"]) {
    const v = r.replace("enviadas_", "dia_"), pide = r === "cupo" ? "cfg_int('free_ops_cap') * tope_persona_valor(p_kind, 'cupo_pct')" : `>= tope_persona_valor(p_kind, '${v}') then return '${r}'`;
    if (!b.includes(pide) || !b.includes(`return '${r}'`)) falla(G, M, 0, `tope_persona aplica la regla «${r}» con su valor de Configuración`);
  }
}
