import "server-only";
import { qAcceso, ponerAcceso, txAcceso } from "./acceso-db";
import { SIN_RESPUESTA } from "./cobro-fuera";
import { db } from "./db";
import { usd as money } from "./dinero-comun";
import { diaTexto } from "./encargos-comun";
import { HORAS_LLAVE_STRIPE as HORAS_LLAVE } from "./cobros";
import { consultar, MARGEN_NO_LLEGO_H, tocaConsultar, veredicto } from "./consulta-pasarela";
import { pasarela } from "./pagos/pasarela";

/* F-2 (KZ, LG) · Pagarle al negocio lo de sus ventas con fecha: el día siguiente de cada día de entrega. Qué entra, cuánto y por qué espera lo decide la base (1402 › fogon_por_pagar y
   fogon_liquidar); aquí solo se manda, con la misma llave mientras la pasarela la recuerda. Pasadas HORAS_LLAVE se le pregunta antes de volver a mandar: nunca dos transferencias de lo mismo.
   Si la pasarela contesta que no, la llave avanza (recuerda su «no») y se reintenta una hora después. Guardián fogonSinSobreventa. */
type Bi = { es: string; en: string };
const ALERTA_INTENTOS = 5;
/* Estos «no» no los da la transferencia (falta la llave, el modo o el permiso): si la vez anterior salió y nadie contestó, cambiar de llave la mandaría dos veces. Se sigue con la misma. */
const NO_ES_RESPUESTA = new Set(["apagado", "modo", "config", "invalid_request_error", "authentication_error", "api_key_expired", "invalid_api_key", "platform_api_key_expired", "secret_key_required"]);
const ACCESO = { sistema: "liquidacion" } as const;
const pedidosBi = (n: number): Bi => (n === 1 ? { es: "1 pedido", en: "1 order" } : { es: `${n} pedidos`, en: `${n} orders` });

type Liq = { id: string; biz: string; city: string; tramo: string; net: number; dest: string; kn: number; n: number; pedidos: number; vieja: boolean; enviada: boolean };
const LIQ = `l.id::text, l.business_id as biz, l.city_id as city, l.tramo::text as tramo, l.net_cents as net, l.destino as dest, l.key_n as kn, l.attempts as n, l.pedidos, l.sent_at is not null as enviada,
  l.sent_at is not null and l.key_from <= now() - make_interval(hours => 23) as vieja`; // 23: HORAS_LLAVE_STRIPE

/* 1) Junta lo que ya se le puede pagar a cada negocio y lo manda. */
async function liquidar(B: import("./barrido-uno").Fallos): Promise<void> {
  const L = (await qAcceso<{ biz: string }>(ACCESO, `select distinct x.business_id as biz from fogon_por_pagar(null) x where x.razon is null order by 1 limit 100`)).rows;
  await B.cada(L, (x) => `negocio ${x.biz}`, async (x) => { await txAcceso(ACCESO, (c) => c.query(`select fogon_liquidar($1)`, [x.biz])); });
}
/* 2) Lo que está en camino. */
export async function pagarLiquidacion(id: string): Promise<boolean> {
  const s = (await qAcceso<Liq>(ACCESO, `select ${LIQ} from fogon_liquidaciones l where l.id = $1::bigint and l.status = 'paying'`, [id])).rows[0];
  if (!s) return false;
  if (s.net === 0) return cerrar(s, null);
  if (s.vieja && !(await preguntar(s))) return false;
  // Se anota que se manda ANTES de llamar, en una sentencia. Con los pagos del negocio detenidos no sale; dos barridos a la vez usan la misma llave.
  const m = (await qAcceso<{ kn: number }>(ACCESO, `update fogon_liquidaciones l set gateway_ref = coalesce(l.gateway_ref, 'fogon_liquidaciones:' || l.id), sent_at = coalesce(l.sent_at, now()), next_at = now() + interval '5 minutes'
    where l.id = $1::bigint and l.status = 'paying' and l.key_n = $2::int and not fogon_frenado(l.business_id) and (l.sent_at is null or l.key_from > now() - make_interval(hours => $3::int)) returning l.key_n as kn`, [id, s.kn, HORAS_LLAVE])).rows[0];
  if (!m) return false;
  const r = await pasarela.transferir({ centavos: s.net, destino: s.dest, grupo: `fog-liq-${id}`, idem: `fog-liq-${id}${m.kn ? `-r${m.kn}` : ""}`, meta: { business_id: s.biz, settlement: id, tl_intencion: `fogon_liquidaciones:${id}` } }).catch(() => ({ ok: false as const, codigo: "error", id: undefined }));
  if (r.ok && r.id) return cerrar(s, r.id);
  const codigo = String(r.codigo ?? "error").slice(0, 120), calla = SIN_RESPUESTA.has(codigo) || NO_ES_RESPUESTA.has(codigo);
  await qAcceso(ACCESO, `update fogon_liquidaciones set attempts = attempts + 1, last_error = $2, key_n = least(1000, key_n + case when $3::boolean then 0 else 1 end), key_from = case when $3::boolean then key_from else now() end,
      next_at = now() + case when $3::boolean then interval '5 minutes' else interval '1 hour' end where id = $1::bigint and status = 'paying' and key_n = $4::int`, [id, codigo, calla, m.kn]);
  if (s.n + 1 >= ALERTA_INTENTOS) await alertar(s, codigo);
  return false;
}
/* Pasó el tiempo de su llave. true = se puede volver a mandar (la pasarela dice que nunca llegó). */
async function preguntar(s: Liq): Promise<boolean> {
  if (await tocaConsultar("fogon_liquidaciones", s.id)) await consultar({ tabla: "fogon_liquidaciones", id: s.id, monto: s.net, ciudad: s.city, negocio: s.biz, grupo: `fog-liq-${s.id}`, via: s.dest }, { origen: "barrido" });
  await qAcceso(ACCESO, `update fogon_liquidaciones set next_at = now() + interval '15 minutes' where id = $1::bigint and status = 'paying'`, [s.id]);
  const v = await veredicto("fogon_liquidaciones", s.id);
  if (v?.resultado === "hecho" && v.stripe && v.centavos === s.net) { await cerrar(s, v.stripe); return false; }
  if (v?.noLlego) return !!(await qAcceso(ACCESO, `update fogon_liquidaciones set key_from = now(), last_error = 'nunca_llego' where id = $1::bigint and status = 'paying' and key_from <= now() - make_interval(hours => $2::int) returning 1`, [s.id, HORAS_LLAVE + MARGEN_NO_LLEGO_H])).rowCount;
  if (v?.resultado !== "no_hallado") await alertar(s, v?.resultado ?? "sin_respuesta");
  return false;
}
async function alertar(s: Liq, codigo: string): Promise<void> {
  await (await import("./dinero-alertas")).alertar("transfer_stuck", `fogon_liquidaciones:${s.id}`, { monto: s.net, negocio: s.biz, ciudad: s.city, detalle: {
    es: `Los ${money(s.net)} de ventas con fecha de este negocio no han salido (${codigo}). Se sigue intentando solo y nunca se manda dos veces: mira en Stripe la cuenta que recibe y el saldo de la plataforma`,
    en: `This business’s ${money(s.net)} from dated sales has not gone out (${codigo}). It keeps retrying on its own and is never sent twice: check the receiving account and the platform balance in Stripe` } });
}
/* El cierre: una vez, con su auditoría en la misma transacción; después, el aviso a quien vendió. */
async function cerrar(s: Liq, tr: string | null): Promise<boolean> {
  const ok = await txAcceso(ACCESO, async (c) => {
    if (!(await c.query(`update fogon_liquidaciones set status = 'paid', transfer_id = $2, paid_at = now(), last_error = null where id = $1::bigint and status = 'paying'`, [s.id, tr])).rowCount) return false;
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('system', null, 'fogon.liquidacion.pagar', 'fogon_liquidacion', $1, $2, $3::jsonb)`, [s.id, s.city, JSON.stringify({ monto: money(s.net), transferencia: tr ?? "sin transferencia ($0)" })]);
    return true;
  });
  if (!ok) return false;
  await (await import("./consulta-pasarela")).cerrarAlertaSola("transfer_stuck", `fogon_liquidaciones:${s.id}`, { es: "Cerrada sola: la transferencia salió.", en: "Closed by itself: the transfer went out." }).catch(() => undefined);
  if (s.net > 0) await avisarPago(s);
  return true;
}
async function avisarPago(s: Liq): Promise<void> {
  const A = await import("./avisos"), { soloCobros } = await import("./aviso-dinero"), ref: [string, string] = ["fog_liq", s.id];
  const x = (await qAcceso<{ hoy: boolean; uid: string | null; n: string }>(ACCESO, `select evt_tramo_de_hoy(b.id, $2::bigint) as hoy, evt_tramo_dueno(b.id, $2::bigint)::text as uid, b.name as n from businesses b where b.id = $1`, [s.biz, s.tramo])).rows[0];
  if (x?.hoy) await A.avisarNegocio(s.biz, "fog_pago", { pedidos: pedidosBi(s.pedidos), monto: soloCobros(money(s.net), { es: "los pagos", en: "the payment" }) }, { href: `/panel/${s.biz}/cobros`, ref, unaVez: `fog_pago:${s.id}` });
  else if (x?.uid) await A.avisar(x.uid, "fog_pago_antes", { pedidos: pedidosBi(s.pedidos), monto: money(s.net), negocio: x.n }, { href: "/soporte", ref, unaVez: `fog_pago:${s.id}` });
}

/* 3) Lo que se devolvió o se perdió después de pagado: se le revierte de su transferencia; si la pasarela dice que no (ya no hay saldo), sale de su siguiente pago. */
export async function revertir(id: string): Promise<void> {
  const r = (await qAcceso<{ biz: string; city: string; amt: number; tr: string; vieja: boolean; num: string; cobrado: number; n: number }>(ACCESO,
    `select r.business_id as biz, r.city_id as city, r.amount_cents as amt, r.attempts as n, l.transfer_id as tr, coalesce(r.key_from, r.sent_at) <= now() - make_interval(hours => $2::int) as vieja, o.number as num, l.net_cents as cobrado
       from fogon_reversas r join fogon_liquidaciones l on l.id = r.liquidacion_id join operations o on o.id = r.operation_id where r.id = $1::bigint and r.status = 'pending' and r.manual_at is null`, [id, HORAS_LLAVE])).rows[0];
  if (!r) return;
  const hecha = async (trr: string) => {
    if ((await qAcceso(ACCESO, `update fogon_reversas set status = 'done', reversal_id = $2, done_at = now(), last_error = null where id = $1::bigint and status = 'pending'`, [id, trr])).rowCount)
      await (await import("./consulta-pasarela")).cerrarAlertaSola("transfer_reversal_stuck", `fogon_reversas:${id}`, { es: "Cerrada sola: se le descontó.", en: "Closed by itself: it was taken back." }).catch(() => undefined);
  };
  const atascada = async (codigo: string) => (await import("./dinero-alertas")).alertar("transfer_reversal_stuck", `fogon_reversas:${id}`, { monto: r.amt, negocio: r.biz, ciudad: r.city, detalle: {
    es: `Hay que descontarle ${money(r.amt)} del pedido #${r.num} a este negocio y la pasarela no lo confirma (${codigo}). Se sigue intentando solo y nunca se descuenta dos veces: míralo en Stripe`,
    en: `${money(r.amt)} from order #${r.num} must be taken back from this business and the gateway hasn’t confirmed it (${codigo}). It keeps retrying on its own and is never taken twice: check it in Stripe` } });
  const aRestar = async (codigo: string) => {
    if (!(await qAcceso(ACCESO, `update fogon_reversas set status = 'resta', attempts = attempts + 1, last_error = $2 where id = $1::bigint and status = 'pending'`, [id, codigo])).rowCount) return;
    await (await import("./dinero-alertas")).alertar("transfer_reversal_stuck", `fogon_reversas:${id}`, { monto: r.amt, negocio: r.biz, ciudad: r.city, detalle: {
      es: `No se le pudieron revertir ${money(r.amt)} del pedido #${r.num} a este negocio (${codigo}): se le restan de su siguiente pago. Si ya no vende, decide el equipo`,
      en: `${money(r.amt)} from order #${r.num} could not be reversed from this business (${codigo}): it comes out of its next payout. If it no longer sells, the team decides` } });
  };
  if (!r.tr) return aRestar("sin_transferencia"); // su liquidación quedó en $0 por lo que debía
  if (r.vieja) {
    if (await tocaConsultar("fogon_reversas", id)) await consultar({ tabla: "fogon_reversas", id, monto: r.amt, ciudad: r.city, negocio: r.biz, medio: "reversal", objeto: r.tr }, { origen: "barrido" });
    const v = await veredicto("fogon_reversas", id);
    if (v?.resultado === "hecho" && v.stripe && v.centavos === r.amt) return void (await hecha(v.stripe));
    if (!v?.noLlego || !(await qAcceso(ACCESO, `update fogon_reversas set key_from = now() where id = $1::bigint and status = 'pending' and coalesce(key_from, sent_at) <= now() - make_interval(hours => $2::int)`, [id, HORAS_LLAVE + MARGEN_NO_LLEGO_H])).rowCount) return void (v?.resultado === "no_hallado" ? 0 : await atascada(v?.resultado ?? "sin_respuesta"));
  }
  const m = (await qAcceso<{ gref: string }>(ACCESO, `update fogon_reversas set gateway_ref = case when sent_at is null then 'fogon_reversas:' || id else gateway_ref end, sent_at = coalesce(sent_at, now()), last_sent_at = greatest(last_sent_at, now()) where id = $1::bigint and status = 'pending' and manual_at is null returning gateway_ref as gref`, [id])).rows[0];
  if (!m) return;
  const x = await pasarela.revertirTransferencia(r.tr, r.amt, `fog-rev-${id}`, { tl_intencion: m.gref }).catch(() => ({ ok: false as const, codigo: "error", id: undefined, http: 0 }));
  if (x.ok && x.id) return void (await hecha(x.id));
  const codigo = String(x.codigo ?? "error").slice(0, 120);
  if (SIN_RESPUESTA.has(codigo) || NO_ES_RESPUESTA.has(codigo) || !x.http || x.http >= 500) {
    await qAcceso(ACCESO, `update fogon_reversas set attempts = attempts + 1, last_error = $2 where id = $1::bigint and status = 'pending'`, [id, codigo]);
    return void (r.n + 1 >= ALERTA_INTENTOS ? await atascada(codigo) : 0);
  }
  await aRestar(codigo);
}

/* 4) Pasó su día y nadie lo cerró: al día siguiente se le dice al negocio; a los 3 días lo mira el equipo. Su dinero espera; aquí nada se cierra solo. */
async function sinMarcar(B: import("./barrido-uno").Fallos): Promise<void> {
  const L = (await qAcceso<{ id: string; num: string; biz: string; negocio: string; city: string; fecha: string; clase: string; total: number; aviso: boolean; cola: boolean }>(ACCESO,
    `select * from (select o.id::text, o.number as num, o.business_id as biz, b.name as negocio, o.city_id as city, e.fecha::text as fecha, e.clase, coalesce(o.total_cents, 0) as total,
              not exists (select 1 from notif_once n where n.key = 'fog_sin_marcar:' || o.id) as aviso,
              e.fecha <= (now() at time zone zona_ciudad(o.city_id))::date - 3 and not exists (select 1 from money_alerts a where a.kind = 'encargo_stuck' and a.subject_id = 'encargo:' || o.id) as cola
         from operation_encargos e join operations o on o.id = e.operation_id join businesses b on b.id = o.business_id
        where e.clase in ('fogon', 'semana') and e.fecha between (now() - interval '60 days')::date and (now() at time zone zona_ciudad(e.city_id))::date - 1 and o.status = 'confirmed' and extract(hour from now() at time zone zona_ciudad(o.city_id)) >= 9) x
      where x.aviso or x.cola order by x.fecha, x.id limit 200`)).rows;
  await B.cada(L, (x) => `sin marcar ${x.id}`, async (x) => {
    if (x.aviso && (await (await import("./avisos")).avisarNegocio(x.biz, "biz_ape_sin_marcar", { num: x.num, dia: diaTexto(x.fecha) }, { href: `/panel/${x.biz}/hoy?det=ped:${x.num}`, ref: ["order", x.num], unaVez: `biz_ape_sin_marcar:${x.id}` })) !== false)
      await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [`fog_sin_marcar:${x.id}`]);
    if (x.cola) await (await import("./dinero-alertas")).alertar("encargo_stuck", `encargo:${x.id}`, { monto: x.total, negocio: x.biz, ciudad: x.city, detalle: {
      es: `El pedido #${x.num} de ${x.negocio} era para el ${diaTexto(x.fecha).es} y sigue sin cerrar. Habla con el negocio: que lo marque entregado o diga qué pasó. ${x.clase === "semana" ? "Ya se le pagó al negocio" : "Su dinero espera"}`,
      en: `${x.negocio}'s order #${x.num} was for ${diaTexto(x.fecha).en}. It is still open. Contact the business: it should mark it handed over; if not, say what happened. ${x.clase === "semana" ? "The business was already paid" : "Its money is waiting"}` } });
  });
}
export async function barrerLiquidacionesFogon(): Promise<void> {
  const B = new (await import("./barrido-uno")).Fallos("fogonLiquidar");
  await B.uno("reversas", () => txAcceso(ACCESO, (c) => c.query(`select fogon_anotar_reversas()`)));
  await B.uno("revertir", async () => B.cada((await qAcceso<{ id: string }>(ACCESO, `select id::text from fogon_reversas where status = 'pending' and manual_at is null and (last_sent_at is null or last_sent_at < now() - interval '1 minute') order by last_sent_at nulls first, created_at limit 50`)).rows, (x) => `reversa ${x.id}`, (x) => revertir(x.id)));
  await B.uno("juntar", () => liquidar(B));
  await B.uno("pagar", async () => B.cada((await qAcceso<{ id: string }>(ACCESO, `select id::text from fogon_liquidaciones where status = 'paying' and next_at <= now() and not fogon_frenado(business_id) order by next_at limit 50`)).rows, (x) => `liquidacion ${x.id}`, async (x) => { await pagarLiquidacion(x.id); }));
  await B.uno("sinMarcar", () => sinMarcar(B));
  B.fin();
}

/* 5) Lo que ve el negocio en Cobros: lo pagado y lo que espera, con su porqué. Solo lo del dueño de hoy. */
export const ESPERA: Record<string, Bi> = {
  sin_entregar: { es: "Sale el día después de entregarlo", en: "Goes out the day after you hand it over" }, manana: { es: "Sale mañana", en: "Goes out tomorrow" },
  devolucion: { es: "Hay una devolución en camino", en: "There is a refund on the way" }, disputa: { es: "El banco lo está revisando", en: "The bank is reviewing it" },
  reclamo: { es: "Hay una ayuda sin resolver", en: "There is an open help request" }, seguridad: { es: "Pagos detenidos: escríbele a Soporte", en: "Payouts on hold: write to Support" },
  cuenta: { es: "Tu cuenta de cobro no puede recibir pagos", en: "Your payout account cannot receive payouts" }, modo: { es: "Es de prueba", en: "It is a test" },
  nuevo: { es: "Tu primer pago grande sale a la semana", en: "Your first large payout goes out after a week" },
};
export type FogonCobros = { pagos: { id: string; dia: string; pedidos: number; cobrado: number; devuelto: number; comision: number; impuesto: number; cargos: number; resta: number; neto: number; estado: "paying" | "paid" }[]; espera: { razon: string; texto: Bi; pedidos: number; neto: number }[] };
export async function fogonCobros(negocio: string): Promise<FogonCobros> {
  return txAcceso({ negocio }, async (c) => {
    await ponerAcceso(c, { negocio });
    const pagos = (await c.query<FogonCobros["pagos"][number]>(`select l.id::text, l.dia::text as dia, l.pedidos, l.cobrado_cents as cobrado, l.devuelto_cents + l.perdido_cents as devuelto, l.comision_cents as comision, l.impuesto_cents as impuesto, l.cargos_cents as cargos, l.resta_cents as resta, l.net_cents as neto, l.status as estado
      from fogon_liquidaciones l where l.business_id = $1 and evt_tramo_de_hoy(l.business_id, l.tramo) order by l.id desc limit 30`, [negocio])).rows;
    const espera = (await c.query<{ razon: string; pedidos: number; neto: number }>(`select coalesce(x.razon, 'manana') as razon, count(*)::int as pedidos, sum(x.neto)::int as neto from fogon_por_pagar($1) x where evt_tramo_de_hoy(x.business_id, x.tramo) group by 1 order by 1`, [negocio])).rows;
    return { pagos, espera: espera.map((x) => ({ ...x, texto: ESPERA[x.razon] ?? ESPERA.manana! })) };
  });
}
