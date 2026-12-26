import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import type { Staff } from "./admin";
import { llaveOperacion, OPERACION_DELICADA, operacionDeLlave } from "./delicado-equipo";
import { usd } from "./dinero-comun";
import { SIN_RECIBIR, SUYA } from "./frenar-negocio";
import { SEG_VIVAS } from "./inscripciones";
import { esSuNegocio } from "./su-persona";

/* S-46 (decisión IY, segunda parte) · Lo pagado que ya había empezado cuando el equipo frenó un negocio o a una persona de su equipo por seguridad: un pedido en camino, un
   estimado pagado. No se cancela solo (lib/frenar-negocio.ts › SIN_RECIBIR): espera la decisión de una persona del equipo, con PLAZO_H horas.
   · La persona lee «Estamos revisando tu pago. Te contestamos antes de …», en el aviso y en la página de lo suyo, sin el porqué.
   · Se decide de dos maneras: devolverlo en Transacciones, como cualquier devolución (aquí se cierra al verla), o dejarlo como está, con motivo. Soltar los pagos del negocio
     cierra las suyas.
   · Vencido el plazo sin decidir: alerta de dinero, una vez.
   Aquí no se cobra ni se devuelve nada. Guardián pagoEnRevision; pruebas/e2e/s46-revision.cjs. */
export const PLAZO_H = 24;
const DISPUTA = `('needs_response', 'under_review', 'lost', 'accepted')`;
const RESTO = `(select coalesce(sum(greatest(0, p.amount_cents - coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status in ('pending', 'done')), 0))), 0)
   from payments p where p.operation_id = o.id and p.status in ('held', 'captured', 'partially_refunded'))`;
const EN_BANCO = `exists (select 1 from payments p join disputes d on d.payment_id = p.id where p.operation_id = o.id and d.status in ${DISPUTA})`;

/* Una devolución que todavía no salió no decide nada: si falla, el pago sigue por decidir. */
const EN_CAMINO = `exists (select 1 from payments p join refunds r on r.payment_id = p.id where p.operation_id = o.id and r.status = 'pending')`;

/* Con lo no recibido ya cancelado: abre las que faltan. Repetirlo no abre otra. Con `miembro`, solo las citas que da esa persona. */
export async function abrirRevisiones(negocio: string, miembro: string | null = null): Promise<void> {
  await txAcceso({ sistema: "frenar" }, async (c) => c.query(
    `with f as (select case when $2::uuid is null then (select min(h.held_at) from payout_holds h where h.business_id = $1 and h.cause = 'seguridad' and h.released_at is null)
                            else (select m.pay_frozen_at from business_members m where m.id = $2::uuid and m.business_id = $1) end as at)
     insert into payment_reviews (operation_id, business_id, city_id, member_id, due_at)
     select o.id, o.business_id, o.city_id, $2::uuid, now() + make_interval(hours => $3::int) from operations o, f
      where f.at is not null and o.business_id = $1 and ($2::uuid is null or (o.member_id = $2::uuid and ${SUYA})) and o.status in ('confirmed', 'change_proposed') and o.kind not in ('tickets', 'plan')
        and not coalesce(case when o.kind = 'enrollment' then ${SEG_VIVAS} else ${SIN_RECIBIR} end, false) and ${RESTO} > 0 and not ${EN_BANCO}
        and not exists (select 1 from payment_reviews x where x.operation_id = o.id and (x.decided_at is null or x.opened_at >= f.at))
      order by o.id limit 500
     on conflict (operation_id) where decided_at is null do nothing`, [negocio, miembro, PLAZO_H]));
  await avisarRevisiones(negocio);
}

type Fila = { id: string; op: string; numero: string; kind: string; uid: string; tz: string; vence: string };
const bi = (iso: string, tz: string) => {
  const f = (l: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString(l, { timeZone: tz, ...o });
  const h = { hour: "numeric", minute: "2-digit" } as const, d = { day: "numeric", month: "long" } as const;
  return { es: `las ${f("en-US", h)} del ${f("es-US", d)}`, en: `${f("en-US", h)} on ${f("en-US", d)}` };
};
/* El aviso a cada persona, una vez: la abierta que todavía no lo tuvo. */
async function avisarRevisiones(negocio: string | null): Promise<void> {
  const L = (await qAcceso<Fila>({ sistema: "frenar" },
    `select v.id::text, o.id::text as op, o.number as numero, o.kind, o.user_id::text as uid, ci.timezone as tz, v.due_at::text as vence from payment_reviews v join operations o on o.id = v.operation_id join cities ci on ci.id = v.city_id
      where v.decided_at is null and v.told_at is null and v.due_at > now() and ($1::text is null or v.business_id = $1) order by v.id limit 200`, [negocio])).rows;
  const { avisar } = await import("./avisos"), { RUTA } = await import("./negocio-se-fue");
  for (const x of L) {
    const q = await avisar(x.uid, "seg_pago_rev", { numero: x.numero, cuando: bi(x.vence, x.tz) }, { href: RUTA[x.kind] ? `${RUTA[x.kind]}/${x.numero}` : "/cuenta", ref: [x.kind, x.numero], unaVez: `seg-rev:${x.id}` }).catch((e) => { console.error(`[revisión] ${x.numero}: aviso`, e); return false; });
    if (q !== false) await qAcceso({ sistema: "frenar" }, `update payment_reviews set told_at = now() where id = $1::bigint and told_at is null`, [x.id]);
  }
}
type Decidida = { id: string; numero: string; kind: string; uid: string };
async function avisarIgual(L: Decidida[]): Promise<void> {
  const { avisar } = await import("./avisos"), { RUTA } = await import("./negocio-se-fue");
  for (const x of L) await avisar(x.uid, "seg_pago_igual", { numero: x.numero }, { href: RUTA[x.kind] ? `${RUTA[x.kind]}/${x.numero}` : "/cuenta", ref: [x.kind, x.numero], unaVez: `seg-rev-ok:${x.id}` }).catch((e) => console.error(`[revisión] ${x.numero}: respuesta`, e));
}

/* Cada minuto: se cierran las que ya se devolvieron o están en manos del banco, sale el aviso que falte y, vencido el plazo, la alerta al equipo de dinero. */
export async function seguirRevisiones(): Promise<void> {
  const U = await import("./barrido-uno"), B = new U.Fallos("revisiones");
  await B.uno("cerrar", () => txAcceso({ sistema: "frenar" }, async (c) => c.query(
    `update payment_reviews v set decided_at = now(), decision = case when ${EN_BANCO} then 'banco' else 'devuelto' end from operations o
      where o.id = v.operation_id and v.decided_at is null and ((${RESTO} = 0 and not ${EN_CAMINO}) or ${EN_BANCO})`)));
  await B.uno("avisos", () => avisarRevisiones(null));
  const V = (await txAcceso({ sistema: "frenar" }, async (c) => c.query<{ id: string; numero: string; biz: string; city: string; negocio: string; monto: number }>(
    `select v.id::text, case when ${OPERACION_DELICADA("o")} then 'cobro ' || coalesce((select max(p.id)::text from payments p where p.operation_id = o.id), '') else o.number end as numero, v.business_id as biz, v.city_id as city, b.name as negocio, ${RESTO}::int as monto from payment_reviews v join operations o on o.id = v.operation_id join businesses b on b.id = v.business_id
      where v.decided_at is null and v.alerted_at is null and v.due_at <= now() and ${RESTO} > 0 order by v.due_at, v.id limit 100`))).rows;
  await B.cada(V, (x) => x.numero, async (x) => {
    await (await import("./dinero-alertas")).alertar("refund_stuck", `seg-plazo:${x.id}`, { monto: x.monto, negocio: x.biz, ciudad: x.city, detalle: {
      es: `Pasaron ${PLAZO_H} horas y nadie decidió el pago de ${x.numero} (${usd(x.monto)}) de ${x.negocio}, frenado por seguridad. Devuélvelo en Transacciones o déjalo como está desde su caso en Colas.`,
      en: `${PLAZO_H} hours passed and nobody decided the payment for ${x.numero.replace(/^cobro /, "payment ")} (${usd(x.monto)}) at ${x.negocio}, stopped for safety. Refund it in Transactions or leave it as is from its case in Queues.` } });
    await qAcceso({ sistema: "frenar" }, `update payment_reviews set alerted_at = now() where id = $1::bigint`, [x.id]);
  });
  B.fin();
}

/* Las abiertas de un negocio, para su caso en Colas: la que vence antes, primero. */
/* Seguridad · S-99 · `ref`: en lo reservado, la referencia del cobro; `numero` es entonces su llave, que no se enseña. */
export const sinSuNumero = <T extends { op: string; pago: string | null; numero: string; resv: boolean }>({ op, pago, resv, ...x }: T) => ({ ...x, numero: resv ? llaveOperacion(op) : x.numero, ref: resv ? pago ?? "" : null });
export type PagoRev = { numero: string; ref: string | null; monto: number; vence: string; vencida: boolean };
export async function revisionesDe(negocio: string): Promise<PagoRev[]> {
  return (await txAcceso({ sistema: "frenar" }, async (c) => c.query<Omit<PagoRev, "ref"> & { op: string; pago: string | null; resv: boolean }>(
    `select o.id::text as op, (select max(p.id)::text from payments p where p.operation_id = o.id) as pago, ${OPERACION_DELICADA("o")} as resv, o.number as numero, ${RESTO}::int as monto, to_char(v.due_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence, v.due_at <= now() as vencida
       from payment_reviews v join operations o on o.id = v.operation_id where v.business_id = $1 and v.decided_at is null order by v.due_at, v.id limit 200`, [negocio]))).rows.map(sinSuNumero);
}
/* La que tiene abierta la persona sobre algo suyo: para cuándo se le contesta. null = ninguna, o ya se pasó la hora que se le dijo. */
export async function revisionDeSuPago(persona: string, numero: string): Promise<{ es: string; en: string } | null> {
  const x = (await qAcceso<{ vence: string; tz: string }>({ sistema: "frenar" },
    `select v.due_at::text as vence, ci.timezone as tz from payment_reviews v join operations o on o.id = v.operation_id join cities ci on ci.id = v.city_id
      where o.number = $1 and o.user_id = $2::uuid and v.decided_at is null and v.due_at > now()`, [numero, persona])).rows[0];
  return x ? bi(x.vence, x.tz) : null;
}

/* «Dejar como está», con motivo: lo decide alguien del equipo que no sea del negocio. La persona recibe la respuesta. */
export async function dejarPago(s: Staff, negocio: string, numero: string, motivo: string): Promise<{ err: { es: string; en: string } | null }> {
  const m = String(motivo ?? "").trim().slice(0, 300), err = (es: string, en: string) => ({ err: { es, en } });
  if (m.length < 4) return err("Escribe el motivo.", "Write the reason.");
  const r = await txAcceso({ equipo: s.id }, async (c): Promise<{ err: { es: string; en: string } | null; x?: Decidida }> => {
    const x = (await c.query<Decidida & { city: string; hecho: boolean; resto: number }>(
      `select v.id::text, o.number as numero, o.kind, o.user_id::text as uid, v.city_id as city, v.decided_at is not null as hecho, ${RESTO}::int as resto from payment_reviews v join operations o on o.id = v.operation_id
        where v.business_id = $1 and (o.number = $2 or o.id = $4::bigint) and (cardinality($3::text[]) = 0 or v.city_id = any($3::text[])) order by v.decided_at is not null, v.id desc limit 1 for update of v`, [negocio, numero, s.cities, operacionDeLlave(numero)])).rows[0];
    if (!x) return err("Ese pago no está en revisión.", "That payment is not under review.");
    if (await esSuNegocio(c, s.id, negocio)) return err("Este negocio es tuyo o de una cuenta que se juntó con la tuya: lo decide otra persona del equipo.", "This business is yours, or belongs to an account merged with yours: another team member decides.");
    if (x.hecho || x.resto <= 0) return err("Ese pago ya se decidió.", "That payment was already decided.");
    await c.query(`update payment_reviews set decided_at = now(), decision = 'dejar', decided_by = $2::uuid, reason = $3 where id = $1::bigint`, [x.id, s.id, m]);
    await (await import("./admin")).auditar(c, { actor: s.id, action: "pago.revision.dejar", targetKind: "business", targetId: negocio, city: x.city, before: { pago: x.numero, estado: "en revisión" }, after: { estado: "se queda como está" }, reason: m });
    return { err: null, x };
  });
  if (r.x) await avisarIgual([r.x]);
  return { err: r.err };
}
/* Al soltar los pagos (lib/frenar.ts, en su transacción y ya sueltos): las que dependían de lo suelto se cierran. Devuelve a quién contestarle. */
export async function cerrarAlSoltar(c: PoolClient, negocio: string, staff: string, motivo: string): Promise<Decidida[]> {
  await ponerAcceso(c, { equipo: staff });
  return (await c.query<Decidida>(
    `update payment_reviews v set decided_at = now(), decision = 'soltado', decided_by = $2::uuid, reason = left($3, 300) from operations o
      where o.id = v.operation_id and v.business_id = $1 and v.decided_at is null
        and case when v.member_id is null then not exists (select 1 from payout_holds h where h.business_id = $1 and h.cause = 'seguridad' and h.released_at is null)
                 else not exists (select 1 from business_members m where m.id = v.member_id and m.pay_frozen_at is not null) end
      returning v.id::text, o.number as numero, o.kind, o.user_id::text as uid`, [negocio, staff, motivo])).rows;
}
export const contestarSueltos = avisarIgual;
