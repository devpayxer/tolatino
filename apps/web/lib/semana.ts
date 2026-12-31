import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { alergiaValida } from "./alergia-comun";
import { db } from "./db";
import { usd } from "./dinero-comun";
import { diaTexto, momentoTexto } from "./encargos-comun";
import { puedeVender } from "./fogon";
import type { Cargos } from "./margenes-calculo";
import { ALGUIEN, avisarCorte, cobrarCaja, cuentaSemana, decir, decirCocina, pedirRespuesta, soltarRechazadas } from "./semana-cobro";
import { PAUSA_MAX, TAMANOS, textoAcepto, type EstadoCaja, type MotivoCaja, type PeticionSemana } from "./semana-comun";
import { fijarTarjeta, TARJETA_QUITADA } from "./tarjeta-viva";
import { topePersona } from "./tope-persona";

/* C-10 (LM; plan docs/diseno/plan/comida-parte-2.md, W1 a W15; base 1432) · Comida por semana, del lado de la persona: apuntarse, escoger, saltar, pausar, seguir y terminar. Comparado con CookUnity y
   HelloFresh. Todo corre a nombre de la persona y la base vuelve a decidir: el corte, el cupo, el precio y lo que aceptó. El dinero vive en semana-cobro.ts. */
type Bi = { es: string; en: string };
type Q = Pick<PoolClient, "query">;
export type NoSemana = { ok: false; msg: Bi; entrar?: true; perfil?: true; cambio?: true; llena?: true; tarde?: true; tarjeta?: true; total?: number };
type R = { ok: true } | NoSemana;
const no = (es: string, en: string, x: Omit<NoSemana, "ok" | "msg"> = {}): NoSemana => ({ ok: false, msg: { es, en }, ...x });
const ID = /^\d{1,18}$/;
const PARED = "'YYYY-MM-DD HH24:MI'";
const NO_ES = no("Ese plan no existe.", "That plan does not exist."), CAMBIO = no("Esto ya cambió. Actualiza la pantalla.", "This already changed. Refresh the screen.", { cambio: true });
const TARDE = no("Ya pasó la hora de corte de esa semana: no se guardó.", "That week’s cutoff has passed: it wasn’t saved.", { tarde: true });

/* Lo que la base niega (1432), dicho a la persona; null = otro error (se lanza). */
export function errorSemana(e: unknown): NoSemana | null {
  const x = e as { hint?: string; code?: string; constraint?: string } | null, h = x?.hint;
  if (x?.code === "23505" && x.constraint === "semana_clientes_uno") return no("Ya estás apuntado con este negocio.", "You’re already signed up with this business.", { cambio: true });
  if (h === "semana_tarde") return TARDE;
  if (h === "semana_llena") return no("Esa semana se llenó.", "That week is full.", { llena: true });
  if (h === "semana_plan") return no("Este negocio ya no ofrece ese plan.", "This business no longer offers that plan.", { cambio: true });
  if (h === "semana_platos" || h === "semana_plato") return no("Revisa tus platos: el menú cambió.", "Check your meals: the menu changed.", { cambio: true });
  if (h === "semana_precio" || h === "semana_acepto") return no("El precio cambió. Actualiza la pantalla.", "The price changed. Refresh the screen.", { cambio: true });
  if (h === "semana_en_camino") return no("Ese cobro ya está en camino al banco. En un momento sabrás en qué quedó.", "That charge is already on its way to the bank. You’ll know the result in a moment.", { cambio: true });
  if (h === "semana_pausa") return no(`Una pausa es de ${PAUSA_MAX} semanas como mucho.`, `A pause is ${PAUSA_MAX} weeks at most.`);
  return h === "semana_paso" || h === "semana_persona" ? CAMBIO : null;
}
const hacer = async <T extends { ok: true }>(uid: string, f: (c: PoolClient) => Promise<T | NoSemana>): Promise<T | NoSemana> => { try { return await txAcceso({ usuario: uid }, f); } catch (e) { const x = errorSemana(e); if (x) return x; throw e; } };

/* ── La oferta ── */
export type PlatoSemana = { id: string; nombre: Bi; descr: Bi; foto: string | null; alergenos: string[]; coc: number };
export type SemanaAbierta = { id: string; dia: string; corte: string; platos: PlatoSemana[] };
type Oferta = { id: string; negocio: string; nombre: string; ciudad: string; zona: string; tamanos: { dias: number; cents: number }[]; dow: number; desde: string; hasta: string; pago: string };
const OFERTA = `select p.id::text, p.business_id as negocio, b.name as nombre, p.city_id as ciudad, c.name as zona, p.recoge_dow as dow, to_char(time '00:00' + make_interval(mins => p.recoge_desde), 'HH24:MI') as desde, case when p.recoge_hasta = 1440 then '24:00' else to_char(time '00:00' + make_interval(mins => p.recoge_hasta), 'HH24:MI') end as hasta,
    to_char(time '00:00' + make_interval(mins => p.corte_min), 'HH24:MI') as pago, (select coalesce(jsonb_agg(jsonb_build_object('dias', t.d, 'cents', t.c) order by t.d), '[]'::jsonb) from (values (3, p.dias3_cents), (5, p.dias5_cents), (7, p.dias7_cents)) t(d, c) where t.c is not null) as tamanos
  from semana_planes p join businesses b on b.id = p.business_id join cities c on c.id = p.city_id`;
const ofertaDe = async (negocio: string): Promise<Oferta | null> => (await db().query<Oferta>(`${OFERTA} where p.business_id = $1 and p.activo and p.retirado_at is null and semana_tasa(p.id) is not null`, [negocio])).rows[0] ?? null;
export const platosDe = async (c: Q, semana: string): Promise<PlatoSemana[]> => (await c.query<PlatoSemana>(`select p.id::text, p.nombre, p.descr, m.url as foto, coalesce(p.alergenos, '{}'::text[]) as alergenos, p.coc from semana_platos p left join media m on m.id = p.foto and m.status = 'visible' and m.purged_at is null where p.semana_id = $1::bigint and p.quitado_at is null order by p.sort, p.id`, [semana])).rows;
/* La primera semana con menú y lugar; si no hay, cuándo se abre la que sigue. */
async function primera(plan: string): Promise<{ abierta: SemanaAbierta | null; sigue: string | null }> {
  const S = (await db().query<{ id: string; dia: string; corte: string; lista: boolean }>(
    `select s.id::text, s.recoge_on::text as dia, to_char(s.corte at time zone c.timezone, ${PARED}) as corte, s.estado = 'publicada' as lista from semanas s join cities c on c.id = s.city_id join semana_planes p on p.id = s.plan_id
      where s.plan_id = $1::bigint and s.estado in ('borrador', 'publicada') and s.corte > now() and semana_ocupadas(s.id) < p.cupo order by s.recoge_on limit 6`, [plan])).rows, a = S.find((x) => x.lista);
  return { abierta: a ? { id: a.id, dia: a.dia, corte: a.corte, platos: await platosDe(db(), a.id) } : null, sigue: S[0]?.dia ?? null };
}
/* El renglón en la página del negocio: null si hoy no lo puede vender. */
export async function semanaEnFicha(negocio: string): Promise<{ desde: number; tamanos: number[]; dow: number } | null> {
  const o = await ofertaDe(negocio);
  return o && o.tamanos.length && (await puedeVender(db(), negocio, "semana", true)).ok ? { desde: Math.min(...o.tamanos.map((t) => t.cents)), tamanos: o.tamanos.map((t) => t.dias), dow: o.dow } : null;
}
export type HojaSemana = { oferta: Omit<Oferta, "tamanos"> & { tamanos: { dias: number; cents: number; tax: number; cargos: Cargos; total: number; acepto: Bi }[] }; abierta: SemanaAbierta | null; sigue: string | null; mia: string | null; espero: boolean; alergias: boolean };
export async function hojaSemana(negocio: string, uid: string | null): Promise<{ ok: true; h: HojaSemana } | NoSemana> {
  const o = await ofertaDe(negocio);
  if (!o) return no("Este negocio no está ofreciendo comida por semana ahora.", "This business is not offering weekly meals right now.");
  const mia = uid ? (await qAcceso<{ id: string }>({ usuario: uid }, `select id::text from semana_clientes where plan_id = $1::bigint and user_id = $2::uuid and estado <> 'terminado'`, [o.id, uid])).rows[0]?.id ?? null : null;
  const v = await puedeVender(db(), negocio, "semana", true);
  if (!v.ok && !mia) return { ok: false, msg: v.msg };
  const tamanos = (await Promise.all(o.tamanos.map(async (t) => { const K = await cuentaSemana(db(), o.id, o.ciudad, t.cents); return K ? { ...t, tax: K.tax, cargos: K.cargos, total: K.total, acepto: textoAcepto(K.total) } : null; }))).filter((x) => x !== null);
  if (!tamanos.length) return no("Este negocio no está ofreciendo comida por semana ahora.", "This business is not offering weekly meals right now.");
  const espero = uid ? !!(await qAcceso({ usuario: uid }, `select 1 from semana_espera where plan_id = $1::bigint and user_id = $2::uuid and avisado_at is null`, [o.id, uid])).rowCount : false;
  return { ok: true, h: { oferta: { ...o, tamanos }, ...(await primera(o.id)), mia, espero, alergias: await atiende(db(), negocio) } };
}
const atiende = async (c: Q, negocio: string) => (await c.query<{ si: boolean }>(`select coalesce((select alergias from menu_settings where business_id = $1), true) as si`, [negocio])).rows[0]!.si;

/* ── Los platos de una caja ── Completos, o ninguno: con ninguno va el menú de la cocina. */
type Cuantos = Record<string, number>;
async function ponerPlatos(c: Q, caja: string, dias: number, platos: Cuantos | null): Promise<NoSemana | null> {
  const L = Object.entries(platos && typeof platos === "object" ? platos : {}).filter(([, n]) => n);
  if (L.some(([k, n]) => !ID.test(k) || !Number.isInteger(n) || n < 1 || n > 7)) return CAMBIO;
  const suma = L.reduce((a, [, n]) => a + n, 0);
  if (suma && suma !== dias) return no(`Escoge ${dias} platos.`, `Choose ${dias} meals.`);
  await c.query(`update semana_caja_platos set cantidad = 0 where caja_id = $1::bigint and cantidad > 0`, [caja]);
  for (const [k, n] of L) await c.query(`insert into semana_caja_platos (caja_id, plato_id, cantidad) values ($1::bigint, $2::bigint, $3) on conflict (caja_id, plato_id) do update set cantidad = excluded.cantidad`, [caja, k, n]);
  return null;
}
/* Se cobra cada semana: la tarjeta tiene que ser una de las suyas guardadas. */
const guardada = async (c: PoolClient, uid: string, pm: string) => { await ponerAcceso(c, { usuario: uid }); return !!(await c.query(`select 1 from payment_methods where user_id = $1::uuid and stripe_pm_id = $2 and status = 'active'`, [uid, pm])).rowCount; };
/* Quitarla siempre se puede; ponerla, solo si el negocio atiende alergias por aquí. */
const NO_ATIENDE = no("Este negocio no atiende alergias por aquí. Llámale antes.", "This business doesn’t handle allergies here. Call them first.");
const alergiaPone = (x: unknown) => { const a = alergiaValida(x); return !a.ok || !!a.peticion; };
const SIN_GUARDAR: NoSemana = { ok: false, msg: TARJETA_QUITADA, tarjeta: true };
async function ponerAlergias(c: Q, cliente: string, x: unknown): Promise<NoSemana | null> {
  const a = alergiaValida(x);
  if (!a.ok) return a;
  await c.query(`insert into semana_datos (cliente_id, city_id, alergenos, alergia_nota) select k.id, k.city_id, $2::text[], $3 from semana_clientes k where k.id = $1::bigint on conflict (cliente_id) do update set alergenos = excluded.alergenos, alergia_nota = excluded.alergia_nota`,
    [cliente, a.peticion?.alergenos.length ? a.peticion.alergenos : null, a.peticion?.nota || null]);
  return null;
}
/* La persona lo hizo con menos de un día para el corte: el aviso con el monto sale ahora (W13). */
const siFaltaPoco = async (cliente: string) => {
  for (const x of (await qAcceso<{ id: string }>({ sistema: "semana" }, `select x.id::text from semana_cajas x join semanas s on s.id = x.semana_id where x.cliente_id = $1::bigint and x.estado = 'abierta' and x.aviso_at is null and s.estado = 'publicada' and s.corte > now() and s.corte <= now() + interval '24 hours'`, [cliente])).rows)
    await avisarCorte(x.id).catch((e) => console.error(`[semana] aviso ${x.id}: queda para el barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
};
/* La cocina se entera en el momento de que tiene una alergia por contestar; si algo falla, lo repite el barrido. */
const pedir = (cliente: string) => pedirRespuesta(cliente).catch((e) => console.error(`[semana] plan ${cliente}: el aviso queda para el barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
const abrirSemanas = (plan: string) => qAcceso({ sistema: "semana" }, `select semana_abrir($1::bigint)`, [plan]).then(() => undefined, (e) => console.error(`[semana] abrir ${plan}: queda para el barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`));

/* ── Apuntarse ── Hoy no se cobra nada. total: el que la persona vio y aceptó; si no es el de ahora, se le enseña el nuevo y no se apunta. */
export type ApuntarIn = { negocio: string; semana: string; dias: number; platos: Cuantos | null; alergia?: unknown; pm: string; total: number; acepto: boolean };
export async function apuntarse(uid: string, i: ApuntarIn): Promise<{ ok: true; id: string } | NoSemana> {
  if (!i || typeof i !== "object" || !ID.test(String(i.semana)) || !(TAMANOS as readonly number[]).includes(i.dias)) return CAMBIO;
  if (i.acepto !== true) return no("Marca que aceptas el cobro de cada semana.", "Check that you agree to the weekly charge.");
  if (typeof i.pm !== "string" || !i.pm) return no("Elige una tarjeta.", "Choose a card.", { tarjeta: true });
  const r = await hacer(uid, async (c): Promise<{ ok: true; id: string; plan: string } | NoSemana> => {
    const v = await puedeVender(c, i.negocio, "semana");
    if (!v.ok) return { ok: false, msg: v.msg };
    const t = await topePersona(c, uid, { id: v.b.id, name: v.b.name }, "order");
    if (t) return { ok: false, msg: t };
    const p = (await c.query<{ id: string; cents: number | null; viva: boolean }>(`select p.id::text, semana_precio_de(p, $3) as cents, exists (select 1 from semanas s where s.id = $2::bigint and s.plan_id = p.id and s.estado = 'publicada' and s.corte > now()) as viva from semana_planes p where p.business_id = $1 and p.activo and p.retirado_at is null`, [i.negocio, i.semana, i.dias])).rows[0];
    if (!p || p.cents == null) return no("Este negocio ya no ofrece ese plan.", "This business no longer offers that plan.", { cambio: true });
    if (!p.viva) return TARDE;
    if (i.alergia && !(await atiende(c, i.negocio))) return NO_ATIENDE;
    const K = await cuentaSemana(c, p.id, v.b.city, p.cents);
    if (!K) return no("Este negocio no está ofreciendo comida por semana ahora.", "This business is not offering weekly meals right now.");
    if (K.total !== i.total) return no(`El total cambió: son ${usd(K.total)}.`, `The total changed: it’s ${usd(K.total)}.`, { cambio: true, total: K.total });
    const fj = await fijarTarjeta(c, uid, i.pm);
    if (!fj.ok) return { ok: false, msg: fj.mensaje, tarjeta: true };
    if (!(await guardada(c, uid, i.pm))) return SIN_GUARDAR;
    const id = (await c.query<{ id: string }>(`insert into semana_clientes (plan_id, business_id, city_id, user_id, dias, pm) values ($1::bigint, $2, $3, $4::uuid, $5, $6) returning id::text`, [p.id, i.negocio, v.b.city, uid, i.dias, i.pm])).rows[0]!.id;
    await aceptar(c, id, v.b.city, p.cents, K.total);
    if (i.alergia) { const a = await ponerAlergias(c, id, i.alergia); if (a) throw new Corta(a); }
    const caja = (await c.query<{ id: string }>(`insert into semana_cajas (cliente_id, semana_id, city_id, dias, cents) values ($1::bigint, $2::bigint, $3, $4, $5) returning id::text`, [id, i.semana, v.b.city, i.dias, p.cents])).rows[0]!.id;
    const m = await ponerPlatos(c, caja, i.dias, i.platos);
    if (m) throw new Corta(m);
    await c.query(`update semana_espera set avisado_at = now() where plan_id = $1::bigint and user_id = $2::uuid and avisado_at is null`, [p.id, uid]);
    return { ok: true, id, plan: p.id };
  }).catch((e: unknown) => { if (e instanceof Corta) return e.no; throw e; });
  if (!r.ok) return r;
  await abrirSemanas(r.plan);
  const d = (await qAcceso<{ negocio: string; biz: string; nombre: string; corte: string; dia: string }>({ sistema: "semana" }, `select b.name as negocio, b.id as biz, coalesce(nullif(u.first_name, ''), 'Alguien') as nombre, to_char(s.corte at time zone c.timezone, ${PARED}) as corte, s.recoge_on::text as dia from semana_clientes k join businesses b on b.id = k.business_id join users u on u.id = k.user_id join cities c on c.id = k.city_id join semanas s on s.id = $2::bigint where k.id = $1::bigint`, [r.id, i.semana])).rows[0]!;
  const corte = momentoTexto(d.corte);
  await decir(uid, r.id, "sem_apuntado", { negocio: d.negocio, platos: String(i.dias), monto: usd(i.total), corte }, `sem_apuntado:${r.id}`);
  await decirCocina(d.biz, "biz_sem_nuevo", { cliente: d.nombre ?? ALGUIEN, platos: String(i.dias), dia: diaTexto(d.dia) }, `biz_sem_nuevo:${r.id}`);
  if (i.alergia) await pedir(r.id);
  await siFaltaPoco(r.id);
  return { ok: true, id: r.id };
}
class Corta extends Error { constructor(readonly no: NoSemana) { super(no.msg.es); } }
/* Lo que aceptó, con sus palabras, su monto y su fecha. desde lo pone la base. */
const aceptar = (c: Q, cliente: string, ciudad: string, cents: number, total: number) => c.query(`insert into semana_aceptos (cliente_id, city_id, cents, total_cents, desde, texto) values ($1::bigint, $2, $3, $4, (now() at time zone zona_ciudad($2))::date, $5::jsonb)`, [cliente, ciudad, cents, total, JSON.stringify(textoAcepto(total))]);

/* ── Mi plan ── */
export type SemanaMia = { caja: string | null; semana: string; dia: string; corte: string; cerrada: boolean; menu: boolean; estado: EstadoCaja | "cocina"; motivo: MotivoCaja | null; falta: "alergia" | "menu" | null; escogio: boolean; platos: { nombre: Bi; foto: string | null; n: number }[]; cents: number /* la comida de esa semana */; total: number /* lo cobrado o, si no se cobró, la cuenta de esa semana con su precio */; pasa: boolean /* ese total pasa de lo que aceptó para ese día: sin su sí no se cobra y la semana se salta */; numero: string | null; otra: string | null; devuelta: boolean; porCocina: boolean /* la cocina canceló esa semana (no el equipo) */ };
export type MiPlan = { id: string; tz: string; negocio: { id: string; nombre: string; zona: string }; dias: number; cents: number; tope: number /* lo máximo que aceptó: no es lo que se cobra */; paga: { cents: number; total: number } | null /* la próxima semana, con el precio que ya aceptó para ese día */; estado: "activo" | "pausa" | "detenido" | "terminado"; por: string | null; pausa: string | null; pregunta: boolean; pm: string; tarjeta: { marca: string; l4: string } | null; alergenos: string[]; nota: string | null; peticion: PeticionSemana; alergias: boolean;
  semanas: SemanaMia[]; precio: { antes: number; ahora: number; dia: string; termina: boolean; total: number } | null; sube: { total: number; tope: number } | null; sigue: { dia: string; corte: string } | null; ofrece: boolean };
export async function miPlan(uid: string, id: string): Promise<MiPlan | null> {
  if (!ID.test(id)) return null;
  const k = (await qAcceso<Omit<MiPlan, "semanas" | "paga" | "precio" | "sube" | "sigue" | "negocio" | "tarjeta"> & { biz: string; nombre: string; zona: string; ciudad: string; plan: string; nuevo: number | null; pdesde: string | null; acepto_ultimo: number; no_acepta: string; marca: string | null; l4: string | null }>({ usuario: uid },
    `select k.id::text, c.timezone as tz, k.business_id as biz, b.name as nombre, c.name as zona, k.city_id as ciudad, k.plan_id::text as plan, k.dias, k.estado, k.terminado_por as por, k.pausa_hasta::text as pausa, k.preguntado_at is not null as pregunta, k.pm, coalesce(d.alergenos, '{}'::text[]) as alergenos, d.alergia_nota as nota, semana_peticion(k.id) as peticion,
            a.cents, a.total_cents as tope, u.cents as acepto_ultimo, semana_precio_de(p, k.dias) as nuevo, case when p.precio_desde > (now() at time zone c.timezone)::date then p.precio_desde::text end as pdesde, p.no_acepta, p.retirado_at is null and p.activo as ofrece, t.marca, t.l4,
            coalesce((select m.alergias from menu_settings m where m.business_id = k.business_id), true) as alergias
       from semana_clientes k join semana_planes p on p.id = k.plan_id join businesses b on b.id = k.business_id join cities c on c.id = k.city_id left join semana_datos d on d.cliente_id = k.id left join lateral tarjeta_resumen(k.pm) t on true
       cross join lateral semana_acepto(k.id, (now() at time zone c.timezone)::date) a cross join lateral semana_acepto(k.id, 'infinity') u where k.id = $1::bigint and k.user_id = $2::uuid`, [id, uid])).rows[0];
  if (!k) return null;
  const S = (await qAcceso<Omit<SemanaMia, "pasa"> & { hasta: number | null }>({ usuario: uid },
    `select x.id::text as caja, s.id::text as semana, s.recoge_on::text as dia, to_char(s.corte at time zone c.timezone, ${PARED}) as corte, s.corte <= now() as cerrada, s.estado = 'publicada' as menu, case when s.estado in ('saltada', 'cancelada') and coalesce(x.estado, 'saltada') = 'saltada' then 'cocina' else coalesce(x.estado, 'saltada') end as estado, x.motivo,
            case when x.estado = 'abierta' and s.estado = 'publicada' then semana_falta(x.id) end as falta, coalesce((select sum(z.cantidad) > 0 from semana_caja_platos z where z.caja_id = x.id), false) as escogio, coalesce(x.total_cents, 0) as total, coalesce(x.cents, 0) as cents, (select a.total_cents from semana_acepto($1::bigint, s.recoge_on) a) as hasta, o.number as numero, coalesce(o.status = 'cancelled', false) as devuelta, s.estado = 'cancelada' and s.porque is distinct from 'equipo' as "porCocina",
            case when x.estado = 'por_cobrar' and x.fallo_de is not null then to_char(x.proximo_at at time zone c.timezone, ${PARED}) end as otra,
            coalesce((select jsonb_agg(jsonb_build_object('nombre', q.nombre, 'foto', m.url, 'n', y.n) order by q.sort, q.id) from (select z.plato_id, sum(z.cantidad)::int as n from (select plato_id, cantidad from semana_caja_platos where caja_id = x.id and cantidad > 0 union all select g.plato_id, g.cantidad from semana_pone(x.id) g where x.estado = 'abierta' and s.estado = 'publicada' and semana_falta(x.id) is null) z group by 1) y
               join semana_platos q on q.id = y.plato_id left join media m on m.id = q.foto and m.status = 'visible' and m.purged_at is null), '[]'::jsonb) as platos
       from semanas s join cities c on c.id = s.city_id left join semana_cajas x on x.semana_id = s.id and x.cliente_id = $1::bigint left join operations o on o.id = x.operation_id
      where s.plan_id = $2::bigint and s.recoge_a > now() - interval '3 days' and (x.id is not null or s.estado = 'saltada' and s.corte > now()) order by s.recoge_on limit 8`, [id, k.plan])).rows;
  const sube = k.estado !== "terminado" ? await txAcceso({ usuario: uid }, (c) => subeDe(c, id, k.plan, k.ciudad)) : null;
  const N = k.nuevo != null && k.pdesde && k.nuevo > k.acepto_ultimo ? await cuentaSemana(db(), k.plan, k.ciudad, k.nuevo) : null;
  const sigue = k.estado === "pausa" || k.estado === "detenido" ? (await qAcceso<{ dia: string; corte: string; cents: number | null }>({ usuario: uid }, `select s.recoge_on::text as dia, to_char(s.corte at time zone c.timezone, ${PARED}) as corte, (select a.cents from semana_acepto($3::bigint, s.recoge_on) a) as cents from semanas s join cities c on c.id = s.city_id where s.plan_id = $1::bigint and s.estado in ('borrador', 'publicada') and s.corte > now() and ($2::date is null or s.recoge_on >= $2::date) order by s.recoge_on limit 1`, [k.plan, k.pregunta ? k.pausa : null, id])).rows[0] ?? null : null;
  // Lo que se anuncia de cada semana: la misma cuenta que hace el cobro (cuentaSemana), con los centavos de ESA semana. Una con una subida ya aceptada anuncia el precio nuevo, no el de hoy.
  const suyos = (x: { cents: number }) => x.cents || k.cents, cuentas = new Map(await Promise.all([...new Set([sigue?.cents ?? k.cents, ...S.map(suyos)])].map(async (c) => [c, await cuentaSemana(db(), k.plan, k.ciudad, c)] as const)));
  const pagaCents = sigue?.cents ?? k.cents, pagaTotal = cuentas.get(pagaCents)?.total;
  const { biz, nombre, zona, marca, l4 } = k;
  return { id: k.id, tz: k.tz, negocio: { id: biz, nombre, zona }, dias: k.dias, cents: k.cents, tope: k.tope, estado: k.estado, por: k.por, pausa: k.pausa, pregunta: k.pregunta, pm: k.pm, tarjeta: marca && l4 ? { marca, l4 } : null, alergenos: k.alergenos, nota: k.nota, peticion: k.peticion, alergias: k.alergias, ofrece: k.ofrece,
    semanas: S.map(({ hasta, ...x }) => { const total = x.total || cuentas.get(suyos(x))?.total || 0; return { ...x, cents: suyos(x), total, pasa: !x.total && hasta != null && total > hasta }; }), paga: pagaTotal ? { cents: pagaCents, total: pagaTotal } : null, sube, sigue: sigue && { dia: sigue.dia, corte: sigue.corte }, precio: N && k.pdesde ? { antes: k.cents, ahora: k.nuevo!, dia: k.pdesde, termina: k.no_acepta === "termina", total: N.total } : null };
}
/* Lo que se puede escoger de una semana suya, con lo que ya escogió. */
export async function miMenu(uid: string, caja: string): Promise<{ id: string; dias: number; dia: string; corte: string; abierta: boolean; falta: "alergia" | "menu" | null; platos: (PlatoSemana & { mio: number })[]; alergenos: string[]; nota: string | null; alergias: boolean; negocio: { id: string; nombre: string }; plan: string } | null> {
  if (!ID.test(caja)) return null;
  const x = (await qAcceso<{ dias: number; dia: string; corte: string; abierta: boolean; falta: "alergia" | "menu" | null; semana: string; alergenos: string[]; nota: string | null; biz: string; nombre: string; plan: string }>({ usuario: uid }, `select x.dias, s.recoge_on::text as dia, to_char(s.corte at time zone c.timezone, ${PARED}) as corte, x.estado = 'abierta' and s.estado = 'publicada' and s.corte > now() as abierta, semana_falta(x.id) as falta, s.id::text as semana, coalesce(d.alergenos, '{}'::text[]) as alergenos, d.alergia_nota as nota, b.id as biz, b.name as nombre, k.id::text as plan
      from semana_cajas x join semanas s on s.id = x.semana_id join cities c on c.id = s.city_id join semana_clientes k on k.id = x.cliente_id join businesses b on b.id = k.business_id left join semana_datos d on d.cliente_id = k.id where x.id = $1::bigint and k.user_id = $2::uuid`, [caja, uid])).rows[0];
  if (!x) return null;
  const M = new Map((await qAcceso<{ p: string; n: number }>({ usuario: uid }, `select plato_id::text as p, cantidad as n from semana_caja_platos where caja_id = $1::bigint and cantidad > 0`, [caja])).rows.map((y) => [y.p, y.n]));
  return { id: caja, dias: x.dias, dia: x.dia, corte: x.corte, abierta: x.abierta, falta: x.abierta ? x.falta : null, platos: (await platosDe(db(), x.semana)).map((p) => ({ ...p, mio: M.get(p.id) ?? 0 })), alergenos: x.alergenos, nota: x.nota, alergias: await atiende(db(), x.biz), negocio: { id: x.biz, nombre: x.nombre }, plan: x.plan };
}
/* Para Mis pedidos: los planes que siguen, con lo próximo de cada uno. */
export async function misSemanas(uid: string): Promise<{ id: string; negocio: string; dias: number; estado: "activo" | "pausa" | "detenido"; dia: string | null; corte: string | null; pide: boolean }[]> {
  return (await qAcceso<{ id: string; negocio: string; dias: number; estado: "activo" | "pausa" | "detenido"; dia: string | null; corte: string | null; pide: boolean }>({ usuario: uid },
    `select k.id::text, b.name as negocio, k.dias, k.estado, s.dia, s.corte, k.estado = 'detenido' or k.preguntado_at is not null or coalesce(s.pide, false) as pide from semana_clientes k join businesses b on b.id = k.business_id join cities c on c.id = k.city_id
       left join lateral (select s.recoge_on::text as dia, to_char(s.corte at time zone c.timezone, ${PARED}) as corte, x.estado = 'por_cobrar' and x.fallo_de is not null or x.estado = 'abierta' and s.estado = 'publicada' and semana_falta(x.id) is not null as pide from semana_cajas x join semanas s on s.id = x.semana_id where x.cliente_id = k.id and x.estado in ('abierta', 'por_cobrar') order by s.recoge_on limit 1) s on true
      where k.user_id = $1::uuid and k.estado <> 'terminado' order by k.id limit 20`, [uid])).rows;
}

/* ── Lo que hace la persona ── */
const suya = async (c: Q, uid: string, caja: string) => (ID.test(String(caja)) ? (await c.query<{ cliente: string; biz: string; dias: number; estado: EstadoCaja }>(`select k.id::text as cliente, k.business_id as biz, x.dias, x.estado from semana_cajas x join semana_clientes k on k.id = x.cliente_id where x.id = $1::bigint and k.user_id = $2::uuid`, [caja, uid])).rows[0] : undefined);
export async function escoger(uid: string, caja: string, platos: Cuantos | null, alergia?: unknown): Promise<R> {
  let cliente = "";
  const r = await hacer(uid, async (c): Promise<R> => {
    const x = await suya(c, uid, caja);
    if (!x) return NO_ES;
    if (x.estado !== "abierta") return TARDE;
    cliente = x.cliente;
    if (alergia !== undefined && alergiaPone(alergia) && !(await atiende(c, x.biz))) return NO_ATIENDE;
    if (alergia !== undefined) { const a = await ponerAlergias(c, x.cliente, alergia); if (a) throw new Corta(a); }
    const m = await ponerPlatos(c, caja, x.dias, platos);
    if (m) throw new Corta(m);
    return { ok: true };
  }).catch((e: unknown) => { if (e instanceof Corta) return e.no; throw e; });
  if (r.ok && alergia !== undefined) await pedir(cliente);
  if (r.ok) await siFaltaPoco(cliente);
  return r;
}
/* W3 · Hasta el corte. Con la tarjeta rechazada y sin cobro en camino, también se salta: no debe nada. */
export async function saltar(uid: string, caja: string): Promise<R> {
  const r = await hacer(uid, async (c): Promise<{ ok: true; tomada?: true } | NoSemana> => {
    const x = await suya(c, uid, caja);
    if (!x) return NO_ES;
    if (x.estado === "por_cobrar") return { ok: true, tomada: true };
    if (x.estado === "saltada") return { ok: true };
    if (x.estado !== "abierta") return TARDE;
    await c.query(`update semana_cajas set estado = 'saltada', motivo = 'persona' where id = $1::bigint and estado = 'abierta'`, [caja]);
    return { ok: true };
  });
  if (!r.ok || !r.tomada) return r;
  try {
    return (await qAcceso<{ si: boolean }>({ sistema: "semana" }, `select semana_cerrar(x.id, 'persona') as si from semana_cajas x where x.id = $1::bigint and x.fallo_de is not null`, [caja])).rows[0]?.si ? { ok: true } : TARDE;
  } catch (e) { const x = errorSemana(e); if (x) return x; throw e; }
}
export async function volverAPoner(uid: string, caja: string): Promise<R> {
  let cliente = "";
  const r = await hacer(uid, async (c): Promise<R> => {
    const x = await suya(c, uid, caja);
    if (!x) return NO_ES;
    cliente = x.cliente;
    if (x.estado !== "abierta") await c.query(`update semana_cajas set estado = 'abierta', motivo = null where id = $1::bigint`, [caja]);
    return { ok: true };
  });
  if (r.ok) await siFaltaPoco(cliente);
  return r;
}
const elPlan = async (c: Q, uid: string, id: string) => (ID.test(String(id)) ? (await c.query<{ estado: string; plan: string; dias: number; ciudad: string; biz: string; pausa: string | null; pregunta: boolean }>(`select k.estado, k.plan_id::text as plan, k.dias, k.city_id as ciudad, k.business_id as biz, k.pausa_hasta::text as pausa, k.preguntado_at is not null as pregunta from semana_clientes k where k.id = $1::bigint and k.user_id = $2::uuid for update of k`, [id, uid])).rows[0] : undefined);
/* W15 · De la próxima que todavía no se cobra, tantas semanas. */
export async function pausar(uid: string, id: string, semanas: number): Promise<{ ok: true; hasta: string } | NoSemana> {
  if (!Number.isInteger(semanas) || semanas < 1 || semanas > PAUSA_MAX) return no(`Una pausa es de 1 a ${PAUSA_MAX} semanas.`, `A pause is 1 to ${PAUSA_MAX} weeks.`);
  const r = await hacer(uid, async (c): Promise<{ ok: true; hasta: string } | NoSemana> => {
    const k = await elPlan(c, uid, id);
    if (!k) return NO_ES;
    if (k.estado !== "activo") return CAMBIO;
    const h = (await c.query<{ h: string | null }>(`select (min(d.d) + 7 * $2::int)::text as h from semana_planes p cross join lateral (select (now() at time zone zona_ciudad(p.city_id))::date + n as d from generate_series(0, 14) n) d where p.id = $1::bigint and extract(dow from d.d) = p.recoge_dow and (select h.corte from semana_horas(p, d.d) h) > now()`, [k.plan, semanas])).rows[0]?.h;
    if (!h) return CAMBIO;
    await c.query(`update semana_clientes set estado = 'pausa', pausa_hasta = $2::date where id = $1::bigint`, [id, h]);
    return { ok: true, hasta: h };
  });
  if (r.ok) await soltarRechazadas(id);
  return r;
}
/* Sigue después de una pausa o de dos rechazos, con la misma tarjeta o con otra. Vuelven las semanas que quedaron saltadas por eso; la que ya se llenó, no. */
export async function seguir(uid: string, id: string, pm: string | null): Promise<R> {
  let plan = "";
  const r = await hacer(uid, async (c): Promise<R> => {
    const k = await elPlan(c, uid, id);
    if (!k) return NO_ES;
    if (k.estado === "activo") return { ok: true };
    if (k.estado === "terminado") return CAMBIO;
    const v = await puedeVender(c, k.biz, "semana", true);
    if (!v.ok) return { ok: false, msg: v.msg };
    plan = k.plan;
    const t = pm ?? (await c.query<{ pm: string }>(`select pm from semana_clientes where id = $1::bigint`, [id])).rows[0]!.pm, fj = await fijarTarjeta(c, uid, t);
    if (!fj.ok) return { ok: false, msg: fj.mensaje, tarjeta: true };
    if (!(await guardada(c, uid, t))) return SIN_GUARDAR;
    await c.query(`update semana_clientes set estado = 'activo', fallos = 0, pm = $2 where id = $1::bigint`, [id, t]);
    for (const x of (await c.query<{ id: string }>(`select x.id::text from semana_cajas x join semanas s on s.id = x.semana_id where x.cliente_id = $1::bigint and x.estado = 'saltada' and x.motivo in ('pausa', 'detenido') and s.estado in ('borrador', 'publicada') and s.corte > now() and ($2::date is null or s.recoge_on >= $2::date) order by s.recoge_on, x.id`, [id, k.pregunta ? k.pausa : null])).rows) {
      await c.query(`savepoint una`);
      try { await c.query(`update semana_cajas set estado = 'abierta', motivo = null where id = $1::bigint`, [x.id]); await c.query(`release savepoint una`); }
      catch (e) { await c.query(`rollback to savepoint una`); if ((e as { hint?: string })?.hint !== "semana_llena") throw e; }
    }
    return { ok: true };
  });
  if (r.ok && plan) { await abrirSemanas(plan); await siFaltaPoco(id); }
  return r;
}
/* W9 · Un toque. Lo que ya se cobró sigue su curso. */
export async function terminarPlan(uid: string, id: string): Promise<{ ok: true; pagadas: string[] } | NoSemana> {
  const r = await hacer(uid, async (c): Promise<{ ok: true; pagadas: string[] } | NoSemana> => {
    const k = await elPlan(c, uid, id);
    if (!k) return NO_ES;
    if (k.estado !== "terminado") await c.query(`update semana_clientes set estado = 'terminado', terminado_por = 'persona' where id = $1::bigint`, [id]);
    return { ok: true, pagadas: (await c.query<{ d: string }>(`select s.recoge_on::text as d from semana_cajas x join semanas s on s.id = x.semana_id join operations o on o.id = x.operation_id where x.cliente_id = $1::bigint and o.status = 'confirmed' and s.recoge_a > now() order by s.recoge_on`, [id])).rows.map((x) => x.d) };
  });
  if (r.ok) await soltarRechazadas(id);
  return r;
}
/* W7 · El total que pasó de lo aceptado porque subieron el impuesto o los cargos: el de hoy o, si ese alcanza, el del precio nuevo que ya aceptó para más adelante. */
async function subeDe(c: Q, id: string, plan: string, ciudad: string): Promise<{ cents: number; total: number; tope: number } | null> {
  for (const a of (await c.query<{ cents: number; tope: number }>(`select a.cents, a.total_cents as tope from semana_clientes k cross join lateral (select h.*, 0 as o from semana_acepto(k.id, (now() at time zone zona_ciudad(k.city_id))::date) h union all select u.*, 1 from semana_acepto(k.id, 'infinity') u) a where k.id = $1::bigint order by a.o`, [id])).rows) {
    const K = await cuentaSemana(c, plan, ciudad, a.cents);
    if (K && K.total > a.tope) return { cents: a.cents, total: K.total, tope: a.tope };
  }
  return null;
}
/* W7 · Acepta un precio nuevo de la cocina (que), o el total de hoy si subieron el impuesto o los cargos. total: el que vio. */
export async function aceptarMonto(uid: string, id: string, que: "precio" | "total", total: number): Promise<R> {
  const r = await hacer(uid, async (c): Promise<R> => {
    const k = await elPlan(c, uid, id);
    if (!k) return NO_ES;
    if (k.estado === "terminado") return CAMBIO;
    const cents = que === "total" ? (await subeDe(c, id, k.plan, k.ciudad))?.cents : (await c.query<{ c: number | null }>(`select semana_precio_de(p, k.dias) as c from semana_clientes k join semana_planes p on p.id = k.plan_id where k.id = $1::bigint`, [id])).rows[0]?.c;
    const K = cents == null ? null : await cuentaSemana(c, k.plan, k.ciudad, cents);
    if (!K) return CAMBIO;
    if (K.total !== total) return no(`El total cambió: son ${usd(K.total)}.`, `The total changed: it’s ${usd(K.total)}.`, { cambio: true, total: K.total });
    await aceptar(c, id, k.ciudad, cents!, K.total);
    return { ok: true };
  });
  if (r.ok) await siFaltaPoco(id);
  return r;
}
/* La tarjeta del plan. de: solo si todavía es esa (Mi cuenta › Pagos › «Usar esta en su lugar»). No reanuda ni cobra. */
export async function cambiarTarjeta(uid: string, id: string, a: string, de: string | null = null): Promise<R> {
  return hacer(uid, async (c): Promise<R> => {
    const k = await elPlan(c, uid, id);
    if (!k) return NO_ES;
    if (k.estado === "terminado") return CAMBIO;
    const fj = await fijarTarjeta(c, uid, a);
    if (!fj.ok) return { ok: false, msg: fj.mensaje, tarjeta: true };
    if (!(await guardada(c, uid, a))) return SIN_GUARDAR;
    await c.query(`update semana_clientes set pm = $2 where id = $1::bigint and ($3::text is null or pm = $3)`, [id, a, de]);
    return { ok: true };
  });
}
/* W8 · Pagar ahora la semana que no pasó, con la misma tarjeta o con otra. Si tampoco pasa, sigue en pie la segunda vez de mañana. */
export async function pagarAhora(uid: string, caja: string, pm: string | null): Promise<R> {
  const x = await txAcceso({ usuario: uid }, (c) => suya(c, uid, caja));
  if (!x) return NO_ES;
  if (x.estado === "cobrada") return { ok: true };
  if (x.estado !== "por_cobrar") return CAMBIO;
  if (pm) { const t = await cambiarTarjeta(uid, x.cliente, pm); if (!t.ok) return t; }
  const r = await cobrarCaja(caja, "persona");
  // Dos toques, o el barrido a la vez: si ya quedó pagada, lo está para los dos.
  if (r.ok || (await txAcceso({ usuario: uid }, (c) => suya(c, uid, caja)))?.estado === "cobrada") return { ok: true };
  return { ok: false, msg: r.msg, ...(r.camino ? { cambio: true as const } : { tarjeta: true as const }) };
}
export async function esperar(uid: string, negocio: string): Promise<R> {
  const o = await ofertaDe(negocio);
  if (!o) return no("Este negocio no está ofreciendo comida por semana ahora.", "This business is not offering weekly meals right now.");
  const v = await puedeVender(db(), negocio, "semana", true);
  if (!v.ok) return { ok: false, msg: v.msg };
  await qAcceso({ usuario: uid }, `insert into semana_espera (plan_id, user_id, city_id) values ($1::bigint, $2::uuid, $3) on conflict (plan_id, user_id) do update set created_at = now(), avisado_at = null where semana_espera.avisado_at is not null`, [o.id, uid, o.ciudad]);
  return { ok: true };
}
