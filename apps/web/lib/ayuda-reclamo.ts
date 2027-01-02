import "server-only";
import { qAcceso, txAcceso } from "./acceso-db";
import { auditar, type Staff } from "./admin";
import type { PlatoAyuda } from "./ayuda-platos";
import { soloCobros } from "./aviso-dinero";
import { SIN_RESPUESTA } from "./cobro-fuera";
import { costoParaElNegocio } from "./cobros";
import { AYUDA_DE_HOY } from "./de-quien-sql";
import { usd } from "./dinero-comun";
import { anotarReclamoDoorDash } from "./drive-dinero";
import { pasarela } from "./pagos/pasarela";
import { esSuNegocio, esSuPersona, partesDelCaso } from "./su-persona";

/* 1 ene 2027 · Comida, el negocio reclama una devolución al momento (docs/diseno/plan/comida-ayuda-motor.md, C1 a C6; 1515) · Un reclamo por devolución, dentro de su plazo y con motivo. Decide una
   persona del equipo que aprueba dinero, nunca sobre lo suyo, y siempre contesta: la paga el negocio, la pone To'Latino o fue DoorDash. En las dos últimas el negocio recibe lo que de verdad le costó,
   una vez y por transferencia nueva a la cuenta que cobró ese pedido. A quien pidió la ayuda no se le cobra ni se le dice nada. Guardián reclamoDelNegocio. */
type Bi = { es: string; en: string };
type No = { ok: false; msg: Bi };
const no = (es: string, en: string): No => ({ ok: false, msg: { es, en } });
const SUYO_ABRIR = no("Es tuyo o de un negocio tuyo: lo abre otra persona del equipo.", "It is yours or about a business of yours: another team member opens it.");
const SUYO_DECIDIR = no("Este caso es tuyo o de un negocio tuyo: lo decide otra persona del equipo.", "This case is yours or about a business of yours: another team member decides it.");
const ID = /^\d{1,18}$/, NUM = /^\d{1,12}$/;
export type Salida = "business" | "tolatino" | "doordash";
const SALIDAS: readonly Salida[] = ["business", "tolatino", "doordash"];
const limpio = (t: unknown) => (typeof t === "string" ? t.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim() : "");

/* Abrir el reclamo. Del negocio: quien llama ya comprobó que esa persona lleva Cobros. Del equipo: la venta de un dueño anterior, que lo pide por Soporte. */
type Quien = { negocio: string; actorId: string } | { equipo: Staff };
export async function reclamarAlMomento(quien: Quien, numero: string, motivo: string, enTx?: (c: import("pg").PoolClient) => Promise<void>): Promise<{ ok: true } | No> {
  const t = limpio(motivo), s = "equipo" in quien ? quien.equipo : null, actor = "equipo" in quien ? quien.equipo.id : quien.actorId, negocio = "equipo" in quien ? null : quien.negocio;
  if (!NUM.test(String(numero))) return no("Ese pedido no existe.", "That order does not exist.");
  if (t.length < 5) return no("Cuéntanos qué pasó.", "Tell us what happened.");
  if (t.length > 500) return no("Máximo 500 letras.", "Maximum 500 letters.");
  if (s && !s.puede("tx", "aprobar")) return no("Tu rol no abre reclamos de dinero.", "Your role does not open money disputes.");
  return txAcceso({ sistema: "ayuda-reclamo" }, async (c) => {
    const i = (await c.query<{ id: string; biz: string; cliente: string | null; st: string; vivo: boolean; hoy: boolean }>(
      `select i.id::text, i.business_id as biz, i.user_id::text as cliente, i.state as st, coalesce(i.claim_until > now(), false) as vivo, ${AYUDA_DE_HOY()} as hoy
         from instant_refunds i join help_requests h on h.id = i.help_id join operations o on o.id = i.operation_id
        where o.number = $1 and i.state <> 'no' and ($2::text is null or i.business_id = $2) and (cardinality($3::text[]) = 0 or i.city_id = any ($3::text[])) for update of h, i`, [numero, negocio, s?.cities ?? []])).rows[0];
    if (!i || (negocio && !i.hoy)) return no("Ese pedido no tiene una devolución al momento.", "That order has no instant refund.");
    if (s && i.hoy) return no("Ese reclamo lo abre el negocio desde su panel.", "The business opens that dispute from its dashboard.");
    if (s) {
      if (await esSuPersona(c, s.id, i.cliente)) return SUYO_ABRIR;
      if (await esSuNegocio(c, s.id, i.biz)) return SUYO_ABRIR;
    }
    if (i.st === "pending") return no("La devolución todavía va en camino. Reclama cuando quede hecha.", "The refund is still on its way. Dispute it once it is done.");
    if (i.st !== "done") return no("Esa devolución no se completó: no hay nada que reclamar.", "That refund was not completed: there is nothing to dispute.");
    if (!i.vivo) return no("El plazo para reclamar ya pasó.", "The time to dispute has passed.");
    if ((await c.query(`select 1 from refund_claims where instant_id = $1::bigint`, [i.id])).rowCount) return no("Ya reclamaste esta devolución.", "You already disputed this refund.");
    await c.query(
      `with k as (insert into refund_claims (instant_id, refund_id, operation_id, business_id, city_id, reason, by_staff, created_by) select i.id, i.refund_id, i.operation_id, i.business_id, i.city_id, $2, $3, $4::uuid from instant_refunds i where i.id = $1::bigint returning id, business_id, city_id)
       insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select 'reclamo', 'refund_claim', k.id::text, k.business_id, k.city_id, 'normal' from k`, [i.id, t, !!s, actor]);
    if (s) await auditar(c, { actor: s.id, action: "reclamo.abrir", targetKind: "business", targetId: i.biz, after: { reclamo: "abierto por el equipo" }, reason: t });
    if (enTx) await enTx(c);
    return { ok: true as const };
  });
}

/* Lo que ve el negocio (quien lleva Cobros) de su reclamo. «enviado»: lo que To'Latino le repone ya salió para su cuenta. */
export type ReclamoNegocio = { e: "abierto" | "contestado" | "cerrado"; motivo: string; salida: Salida | null; respuesta: string | null; repone: number; enviado: boolean };
export async function reclamoDelNegocio(negocio: string, numero: string): Promise<ReclamoNegocio | null> {
  if (!NUM.test(String(numero))) return null;
  return (await qAcceso<ReclamoNegocio>({ sistema: "ayuda-reclamo" },
    `select case k.status when 'open' then 'abierto' when 'decided' then 'contestado' else 'cerrado' end as e, k.reason as motivo, k.outcome as salida, k.reply as respuesta, coalesce(p.amount_cents, 0) as repone,
            exists (select 1 from refund_claim_payout_sends x where x.payout_id = p.id and x.outcome = 'done') as enviado
       from refund_claims k join instant_refunds i on i.id = k.instant_id join help_requests h on h.id = i.help_id join operations o on o.id = k.operation_id left join refund_claim_payouts p on p.claim_id = k.id
      where o.number = $1 and k.business_id = $2 and ${AYUDA_DE_HOY()}`, [numero, negocio])).rows[0] ?? null;
}

/* Lo que mira el equipo para decidir. Quien llama ya comprobó la cola, la ciudad y que no es suyo. */
export type CasoReclamo = { num: string; monto: number; costo: number; motivo: string; cuando: string; platos: PlatoAyuda[]; conDoorDash: boolean; llevo: string | null; disputa: boolean;
  persona: { momento: number; reclamadas: number; conEste: number }; negocio: { reclamos: number; ganados: number } };
export async function casoReclamo(staffId: string, id: string): Promise<CasoReclamo | null> {
  if (!ID.test(id)) return null;
  return txAcceso({ equipo: staffId }, async (c) => {
    const k = (await c.query<Omit<CasoReclamo, "costo" | "platos"> & { dev: string; help: string }>(
      `select o.number as num, i.amount_cents as monto, k.reason as motivo, to_char(k.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as cuando, k.refund_id::text as dev, i.help_id::text as help,
              exists (select 1 from drive_closures z where z.operation_id = k.operation_id and z.closing = 'delivered') as "conDoorDash", cobro_en_disputa(i.payment_id) as disputa,
              (select u.first_name from delivery_assignments j join users u on u.id = j.driver_user where j.operation_id = k.operation_id order by j.id desc limit 1) as llevo,
              jsonb_build_object('momento', (select count(*)::int from instant_refunds x where x.state in ('done', 'fuera') and x.user_id::text = any (sus_cuentas(i.user_id))),
                'reclamadas', (select count(*)::int from refund_claims r join instant_refunds x on x.id = r.instant_id where x.user_id::text = any (sus_cuentas(i.user_id))),
                'conEste', (select count(*)::int from instant_refunds x where x.state in ('done', 'fuera') and x.business_id = i.business_id and x.user_id::text = any (sus_cuentas(i.user_id)))) as persona,
              jsonb_build_object('reclamos', (select count(*)::int from refund_claims r where r.business_id = k.business_id), 'ganados', (select count(*)::int from refund_claims r where r.business_id = k.business_id and r.outcome in ('tolatino', 'doordash'))) as negocio
         from refund_claims k join instant_refunds i on i.id = k.instant_id join operations o on o.id = k.operation_id where k.id = $1::bigint`, [id])).rows[0];
    if (!k) return null;
    const { dev, help, ...x } = k;
    return { ...x, costo: await costoParaElNegocio(c, dev), platos: await (await import("./ayuda-platos")).platosDeLaAyuda(c, help) };
  });
}

/* La decisión. Candados: la solicitud, el reclamo y el caso; lo que costó se mira con la devolución quieta. El dinero sale después del commit, o en el barrido. */
export async function decidirReclamo(s: Staff, caso: string, salida: Salida, respuesta: string): Promise<{ ok: true; repone: number } | No> {
  const t = limpio(respuesta);
  if (!ID.test(String(caso)) || !SALIDAS.includes(salida)) return no("Elige quién la paga.", "Choose who pays for it.");
  if (t.length < 5) return no("Escríbele al negocio la respuesta.", "Write the answer to the business.");
  if (t.length > 500) return no("Máximo 500 letras.", "Maximum 500 letters.");
  if (!s.puede("colas", "aprobar") || !s.puede("tx", "aprobar") || !(s.colas ?? []).includes("reclamo")) return no("Tu rol no decide dinero.", "Your role does not decide money.");
  const r = await txAcceso({ equipo: s.id }, async (c) => {
    await c.query(`select h.id from queue_items q join refund_claims k on k.id = entero_o_nulo(q.subject_id) join instant_refunds i on i.id = k.instant_id join help_requests h on h.id = i.help_id where q.id = $1::bigint and q.subject_kind = 'refund_claim' for update of h`, [caso]);
    const k = (await c.query<{ id: string; dev: string; op: string; biz: string; city: string; num: string; cta: string | null; listo: boolean; hoy: boolean }>(
      `select k.id::text, k.refund_id::text as dev, k.operation_id::text as op, k.business_id as biz, k.city_id as city, o.number as num, operacion_cuenta_cobro(k.operation_id) as cta, i.state = 'done' as listo, not operacion_de_dueno_anterior(k.business_id, k.operation_id) as hoy
         from refund_claims k join instant_refunds i on i.id = k.instant_id join operations o on o.id = k.operation_id
        where k.status = 'open' and k.id = (select entero_o_nulo(q.subject_id) from queue_items q where q.id = $1::bigint and q.queue = 'reclamo' and q.subject_kind = 'refund_claim' and q.status = 'open')
          and (cardinality($2::text[]) = 0 or k.city_id = any ($2::text[])) for update of k`, [caso, s.cities])).rows[0];
    if (!k || !k.listo) return no("Este caso ya se decidió, o no es de tus ciudades.", "This case was already decided, or it is not in your cities.");
    const P = await partesDelCaso(c, s.id, caso);
    if (P.desconocido) return SUYO_DECIDIR;
    if (await esSuPersona(c, s.id, ...P.cuentas)) return SUYO_DECIDIR;
    if (await esSuNegocio(c, s.id, ...P.negocios)) return SUYO_DECIDIR;
    const entrega = (await c.query<{ id: string }>(`select z.delivery_id::text as id from drive_closures z where z.operation_id = $1::bigint and z.closing = 'delivered' order by z.delivery_id desc limit 1`, [k.op])).rows[0]?.id ?? null;
    if (salida === "doordash" && !entrega) return no("Ese pedido no lo entregó DoorDash.", "DoorDash did not deliver that order.");
    const costo = salida === "business" ? null : await costoParaElNegocio(c, k.dev);
    if (costo && !k.cta) return no("No encontramos la cuenta que cobró ese pedido. Avisa al equipo técnico.", "We could not find the account that charged that order. Tell the tech team.");
    await c.query(`update refund_claims set status = 'decided', outcome = $2, reply = $3, cost_cents = $4::int, decided_by = $5::uuid, decided_at = now() where id = $1::bigint`, [k.id, salida, t, costo, s.id]);
    if (costo) await c.query(`insert into refund_claim_payouts (claim_id, operation_id, business_id, city_id, account, amount_cents, idem_key) select k.id, k.operation_id, k.business_id, k.city_id, $2, k.cost_cents, 'drive-reclamo-' || k.id from refund_claims k where k.id = $1::bigint`, [k.id, k.cta]);
    // C5 · Lo que puso To'Latino por culpa de DoorDash queda como gasto que se le pide.
    if (costo && salida === "doordash") await anotarReclamoDoorDash(c, { entrega: entrega!, reclamo: k.id, centavos: costo, actorId: s.id, nota: t });
    await c.query(`update queue_items set status = 'decided', decision = $2, reason = $3, decided_by = $4::uuid, decided_at = now() where id = $1::bigint`, [caso, salida, t, s.id]);
    await auditar(c, { actor: s.id, action: "reclamo.decidir", targetKind: "case", targetId: caso, city: k.city, before: { reclamo: "abierto" }, after: { paga: salida, repone: usd(costo ?? 0) }, reason: t });
    return { ok: true as const, id: k.id, repone: costo ?? 0, biz: k.biz, num: k.num, hoy: k.hoy };
  });
  if (!r.ok) return r;
  if (r.repone > 0) await pagarReclamo(r.id).catch((e) => console.error(`[reclamo ${r.id}] el pago espera al barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  // La venta de un dueño anterior no le avisa a quien compró: a quien vendió le contesta Soporte.
  if (r.hoy) await (await import("./avisos")).avisarNegocio(r.biz, "biz_reclamo", { num: r.num, dinero: soloCobros(r.repone > 0 ? { es: ` Te devolvemos ${usd(r.repone)}.`, en: ` We are returning ${usd(r.repone)} to you.` } : { es: "", en: "" }) },
    { href: `/panel/${r.biz}/hoy?det=ped:${r.num}`, unaVez: `reclamo:${r.id}` }).catch(() => undefined);
  return { ok: true, repone: r.repone };
}

/* El envío. Cada intento queda anotado antes de salir y solo sale uno a la vez (ENVIO_MIN minutos). Stripe olvida una llave a las 24 h: pasadas HORAS_LLAVE se le pregunta antes si ya salió y, si no, va con la
   llave de esa ventana. Un «no» definitivo avisa al equipo y se vuelve a probar en la ventana siguiente. Espera si el cobro tiene una disputa abierta o si al negocio todavía no se le cobró su parte (DoorDash). */
const HORAS_LLAVE = 20, ENVIO_MIN = 5;
const LISTO = `exists (select 1 from refund_claims k join refunds r on r.id = k.refund_id where k.id = p.claim_id and r.status = 'done' and not cobro_en_disputa(r.payment_id)
  and not exists (select 1 from drive_recoveries v where v.refund_id = r.id and v.kind = 'refund_share' and not exists (select 1 from drive_recovery_results w where w.recovery_id = v.id and w.outcome = 'done')))`;
export async function pagarReclamo(reclamo: string, o: { horasLlave?: number; envioMin?: number } = {}): Promise<boolean> {
  const H = o.horasLlave ?? HORAS_LLAVE;
  const p = await txAcceso({ sistema: "ayuda-reclamo" }, async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtext('reclamo-pago:' || $1))`, [reclamo]);
    const x = (await c.query<{ id: string; op: string; biz: string; city: string; cta: string; n: number; idem: string; horas: number }>(
      `select p.id::text, p.operation_id::text as op, p.business_id as biz, p.city_id as city, p.account as cta, p.amount_cents as n, p.idem_key as idem, extract(epoch from now() - p.created_at)::float8 / 3600 as horas
         from refund_claim_payouts p left join lateral (select z.outcome, z.code, z.at from refund_claim_payout_sends z where z.payout_id = p.id order by z.id desc limit 1) u on true
        where p.claim_id = $1::bigint and ${LISTO} and not exists (select 1 from refund_claim_payout_sends z where z.payout_id = p.id and z.outcome = 'done')
          and (u.outcome is null or (u.outcome = 'sent' and u.at < now() - make_interval(mins => $2::int)) or (u.outcome = 'failed' and (u.code = any ($3::text[]) or u.at < now() - make_interval(secs => $4::float8 * 3600))))`,
      [reclamo, o.envioMin ?? ENVIO_MIN, [...SIN_RESPUESTA], H])).rows[0];
    if (x) await c.query(`insert into refund_claim_payout_sends (payout_id, outcome) values ($1::bigint, 'sent')`, [x.id]);
    return x;
  });
  if (!p) return false;
  const anota = (outcome: "done" | "failed", sid: string | null, code: string | null) => qAcceso({ sistema: "ayuda-reclamo" },
    `insert into refund_claim_payout_sends (payout_id, outcome, stripe_id, code) select $1::bigint, $2, $3, left($4, 60) where not exists (select 1 from refund_claim_payout_sends z where z.payout_id = $1::bigint and z.outcome = 'done')`, [p.id, outcome, sid, code]);
  const grupo = `drive-op-${p.op}`; // el mismo grupo y dato propio que la consulta a Stripe ya sabe buscar (pasarela.buscarRecobroDrive)
  let llave = p.idem;
  if (p.horas >= H) {
    const b = await pasarela.buscarRecobroDrive(p.idem, { grupo, cuenta: p.cta }).catch(() => ({ ok: false as const }));
    if (!b.ok) { await anota("failed", null, "red"); return false; }
    if ("varios" in b) { await anota("failed", null, "varios_en_stripe"); await atascado(p, "varios_en_stripe"); return false; }
    if (b.hallado) { await anota("done", b.hallado.id, null); await salio(p.idem); return true; }
    llave = `${p.idem}-v${H > 0 ? Math.floor(p.horas / H) : 1}`;
  }
  const g = await pasarela.transferir({ centavos: p.n, destino: p.cta, grupo, idem: llave, meta: { tl_drive: p.idem, operation_id: p.op } }).catch(() => ({ ok: false as const, id: undefined, codigo: "error" }));
  if (g.ok && g.id) { await anota("done", g.id, null); await salio(p.idem); return true; }
  const codigo = String(g.codigo ?? "error").slice(0, 60);
  await anota("failed", null, codigo);
  if (!SIN_RESPUESTA.has(codigo)) await atascado(p, codigo);
  return false;
}
const atascado = async (p: { idem: string; n: number; biz: string; city: string }, codigo: string) => (await import("./dinero-alertas")).alertar("transfer_stuck", p.idem, { monto: p.n, negocio: p.biz, ciudad: p.city, detalle: {
  es: `Un negocio ganó un reclamo por una devolución al momento y su transferencia de ${usd(p.n)} no salió (${codigo}). Se vuelve a probar sola una vez al día. Revisa el saldo y su cuenta en Stripe.`,
  en: `A business won a dispute over an instant refund and its ${usd(p.n)} transfer did not go out (${codigo}). It is retried once a day. Check the balance and its account in Stripe.` } }).catch(() => undefined);
const salio = async (idem: string) => (await import("./dinero-alertas")).cerrarAlertaSola("transfer_stuck", idem, { es: "Cerrada sola: la transferencia ya salió.", en: "Closed by itself: the transfer went out." }).catch(() => undefined);

/* El barrido: los pagos que no salieron, que esperaban una disputa o que se quedaron a medias. */
export async function barrerReclamos(limite = 50): Promise<number> {
  const L = (await txAcceso({ sistema: "ayuda-reclamo" }, (c) => c.query<{ id: string }>(`select p.claim_id::text as id from refund_claim_payouts p where not exists (select 1 from refund_claim_payout_sends z where z.payout_id = p.id and z.outcome = 'done') and ${LISTO} order by p.id limit $1`, [limite]))).rows;
  let n = 0;
  for (const x of L) if (await pagarReclamo(x.id).catch((e) => { console.error(`[reclamo ${x.id}] ${String((e as Error)?.message ?? e).slice(0, 200)}`); return false; })) n++;
  return n;
}

/* La devolución falló después de pagar el reclamo: la persona no tiene su dinero y el negocio sí. No se le descuenta solo: lo ve el equipo de dinero. */
export async function reclamoDeFallida(devolucion: string): Promise<void> {
  const x = (await qAcceso<{ id: string; n: number; biz: string; city: string }>({ sistema: "ayuda-reclamo" }, `select k.id::text, p.amount_cents as n, p.business_id as biz, p.city_id as city from refund_claims k join refund_claim_payouts p on p.claim_id = k.id where k.refund_id = $1::bigint`, [devolucion])).rows[0];
  if (x) await (await import("./dinero-alertas")).alertar("transfer_reversal_stuck", `reclamo:${x.id}`, { monto: x.n, negocio: x.biz, ciudad: x.city, detalle: {
    es: `El banco dio por fallida una devolución al momento cuyo reclamo ya ganó el negocio: To'Latino le repuso ${usd(x.n)} de un dinero que volvió a su cuenta. Si ya salió, acuerda con el negocio cómo lo devuelve; no se le descuenta solo.`,
    en: `The bank failed an instant refund whose dispute the business had already won: To'Latino returned ${usd(x.n)} for money that went back to its account. If it already went out, agree with the business how to give it back; it is not deducted automatically.` } }).catch(() => undefined);
}
