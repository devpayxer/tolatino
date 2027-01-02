import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso, hayAcceso, qAcceso, txAcceso } from "./acceso-db";
import { soloCobros } from "./aviso-dinero";
import type { Intencion } from "./cobro-fuera";
import { anotarCobrado, comisionDeRegla, tarjetaDe } from "./cobros";
import { db } from "./db";
import { impuestoDeGrupo, usd } from "./dinero-comun";
import { guardarEncargo } from "./encargos";
import { diaTexto, momentoTexto } from "./encargos-comun";
import { ENTORNO } from "./entorno";
import { reglaCargos } from "./margenes";
import { cargosDe, type Cargos } from "./margenes-calculo";
import { parteFuera, puedeCobrarNuevo } from "./partes-vivas";
import { PORQUE, type MotivoCaja, type PeticionSemana } from "./semana-comun";

/* C-10 (LM; plan docs/diseno/plan/comida-parte-2.md, W1 a W15; base 1432) · Comida por semana: el cobro del corte y lo que lo rodea. Comparado con CookUnity (saltar o cambiar hasta el corte) y HelloFresh
   (un corte fijo por semana). Las reglas:
   - Un solo cobro por persona y semana (W11): la caja se aparta con su clave (semana_tomar) y el cobro se anota en la MISMA transacción, por la vía de todos los cobros con tarjeta guardada (cobro-fuera, kind
     «semana», una sola intención viva por caja y una sola hecha). El barrido puede correr dos veces, morir a la mitad o chocar con quien salta: la base decide con la fila tomada.
   - Nunca se cobra más de lo que la persona aceptó, ni sin haberle avisado antes, ni con el negocio apagado: esa semana se salta y no paga nada.
   - Un «no» del banco se prueba otra vez a las 8:00 AM del día siguiente (hora de su ciudad); si tampoco pasa, la semana se salta (W8). Dos semanas seguidas dejan el plan detenido (W14).
   - Cobrada, es un pedido con fecha (clase 'semana'): su recibo, su código, su devolución y su cancelación son los de siempre (encargos, encargos-ciclo).
   Guardián semanaUnSoloCobro. */
type Bi = { es: string; en: string };
type Q = Pick<PoolClient, "query">;
const SIS = { sistema: "semana" } as const;
const PARED = "'YYYY-MM-DD HH24:MI'";

/* ── La cuenta de una semana ── La misma al apuntarse, en el aviso y al cobrar. null: su impuesto todavía no está puesto. */
export type CuentaSemana = { sub: number; tax: number; tasa: number; cargos: Cargos; total: number; regla: string | null };
export async function cuentaSemana(c: Q, plan: string, ciudad: string, cents: number): Promise<CuentaSemana | null> {
  const t = (await c.query<{ t: string | null }>(`select semana_tasa($1::bigint)::text as t`, [plan])).rows[0]?.t;
  const tasa = t == null ? null : Number(t), tax = tasa == null ? null : impuestoDeGrupo([{ c: cents, pct: tasa }]);
  if (tasa == null || tax === null) return null;
  const R = await reglaCargos(c as PoolClient, ciudad), K = cargosDe(R, cents, true);
  return { sub: cents, tax, tasa, cargos: K, total: cents + tax + K.servicio + K.pequeno, regla: R.regla };
}

/* Encendida en su ciudad, sin pausar por el equipo, con la página a la vista y, si cocina en casa, con su permiso vigente (como fogon › puedeVender): si no, ni se cobra ni se le dice a nadie que se va a cobrar. */
/* Con la cuenta suspendida no puede entrar a saltar ni a terminar: esa semana no se le cobra. */
const ENTRA = (u: string) => `exists (select 1 from users entra where entra.id = ${u} and cuenta_estado(entra.status, entra.status_until) in ('active', 'muted'))`;
const VIVA = (biz: string, ciudad: string) => `(flag_en_ciudad('comida.semana', ${ciudad}) and exists (select 1 from businesses viva where viva.id = ${biz} and viva.modules_off->'semana' is null and viva.modules_off->'pedidos' is null and negocio_recibe(viva.id) and not (viva.works_from_home and viva.id = any (cocinas_de_casa()) and not permiso_vigente(viva.id, 'licencia_alimentos_casa'))))`;

/* ── Los datos de una caja para avisar ── */
type Dato = { id: string; cliente: string; plan: string; uid: string; nombre: string | null; biz: string; negocio: string; ciudad: string; tz: string; dia: string; corte: string; cents: number; tope: number; dias: number; estado: string; motivo: MotivoCaja | null; semana: string; falta: string | null; peticion: PeticionSemana; otra: string | null; viva: boolean };
const DATO = `select x.id::text, k.id::text as cliente, k.plan_id::text as plan, k.user_id::text as uid, nullif(u.first_name, '') as nombre, k.business_id as biz, b.name as negocio, k.city_id as ciudad, c.timezone as tz, s.recoge_on::text as dia, s.id::text as semana,
    to_char(s.corte at time zone c.timezone, ${PARED}) as corte, x.cents, coalesce(a.total_cents, 0) as tope, x.dias, x.estado, x.motivo, case when x.estado = 'abierta' and s.estado = 'publicada' then semana_falta(x.id) end as falta, semana_peticion(k.id) as peticion, to_char(x.proximo_at at time zone c.timezone, ${PARED}) as otra, ${VIVA("k.business_id", "k.city_id")} and ${ENTRA("k.user_id")} as viva
  from semana_cajas x join semanas s on s.id = x.semana_id join semana_clientes k on k.id = x.cliente_id join users u on u.id = k.user_id join businesses b on b.id = k.business_id join cities c on c.id = k.city_id left join lateral semana_acepto(k.id, s.recoge_on) a on true`;
const datoDe = async (caja: string): Promise<Dato | null> => (await qAcceso<Dato>(SIS, `${DATO} where x.id = $1::bigint`, [caja])).rows[0] ?? null;
export async function decir(uid: string, cliente: string, tpl: string, v: Record<string, string | Bi>, unaVez: string): Promise<boolean> {
  return (await (await import("./avisos")).avisar(uid, tpl, v, { href: `/semana/p/${cliente}`, ref: ["semana", cliente], unaVez })) !== false;
}
export async function decirCocina(biz: string, tpl: string, v: import("./aviso-dinero").VarsNegocio, unaVez: string, semana?: string): Promise<boolean> {
  return (await import("./avisos")).avisarNegocio(biz, tpl, v, { href: `/panel/${biz}/semana${semana ? `/${semana}` : ""}`, unaVez });
}
export const ALGUIEN: Bi = { es: "Alguien", en: "Someone" };
const una = async (k: string) => { await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [k]); };

/* W13 · Un día antes del corte: el monto, la hora y «Saltar». Sin este aviso no se cobra. A quien le falta escoger se le dice eso, y el monto en cuanto escoge (escoger llama aquí). */
export async function avisarCorte(caja: string): Promise<boolean> {
  const d = await datoDe(caja);
  if (!d || d.estado !== "abierta" || !d.viva) return false;
  const que = { negocio: d.negocio, dia: diaTexto(d.dia), corte: momentoTexto(d.corte) };
  if (d.peticion === "rechazada") return false; // ya se le dijo: no se le cobra
  if (d.falta) { await decir(d.uid, d.cliente, "sem_escoge", que, `sem_escoge24:${caja}`); return false; }
  const K = await cuentaSemana(db(), d.plan, d.ciudad, d.cents);
  if (!K) return false;
  // Con su alergia sin contestar, el monto y la hora van igual, con la condición: así el «sí» de la cocina no acorta el aviso.
  // Si el total subió, el aviso lo dice y pide aceptarlo; con el monto de hoy en la llave: si vuelve a cambiar antes del corte, se dice otra vez.
  if (!(await decir(d.uid, d.cliente, K.total > d.tope ? "sem_monto" : d.peticion === "pendiente" ? "sem_aviso_peticion" : "sem_aviso", { ...que, monto: usd(K.total) }, `sem_aviso:${caja}:${K.total}`))) return false;
  return (await qAcceso<{ si: boolean }>(SIS, `select semana_avisada($1::bigint) as si`, [caja])).rows[0]?.si === true;
}

/* ── El cobro ── */
/* Un intento que nunca llegó al banco (o se devolvió por fuera) no es un «no»: se vuelve a mandar con otra llave. */
const NO_ES_BANCO = ["nunca_llego", "devuelto", "sin_mandar"];
/* El último «no» del banco que esta caja todavía no aplicó; null si no hay, o si lo último no fue un «no» (NO_ES_BANCO). Una sola pieza: con ella se aplica (aplicarFallo) y con ella se espera (empezar).
   Si fueran dos condiciones, una caja podría esperar algo que nadie va a aplicar. */
const noSinAplicar = async (c: Q, caja: string) => (await c.query<{ intento: string; primero: boolean }>(
  `select i.id::text as intento, x.fallo_de is null as primero from semana_cajas x
     join lateral (select i.id, i.last_error from offsession_charges i where i.kind = 'semana' and i.ref_id = x.id::text and i.status = 'failed' and i.detail->>'quien' = 'corte' and i.id > coalesce(x.fallo_de, 0) order by i.id desc limit 1) i on true
    where x.id = $1::bigint and x.estado = 'por_cobrar' and not (coalesce(i.last_error, '') = any($2::text[]))`, [caja, NO_ES_BANCO])).rows[0] ?? null;
/* W8 y W14 · Aplica ese «no». Una vez por intento (lo guarda la base): si el proceso muere entre el banco y esto, lo termina el barrido. */
async function aplicarFallo(caja: string): Promise<boolean> {
  const r = await txAcceso(SIS, async (c) => {
    const x = await noSinAplicar(c, caja);
    if (!x) return null;
    // La segunda vez, a las 8:00 AM del día siguiente en la hora de su ciudad, si todavía cae antes de recoger.
    return (await c.query<{ en: string | null }>(
      `select semana_fallo(x.id, $2::bigint, case when $3::boolean and o.t < s.recoge_de then o.t end) as en from semana_cajas x join semanas s on s.id = x.semana_id join cities ci on ci.id = x.city_id
         cross join lateral (select ((now() at time zone ci.timezone)::date + 1 + time '08:00') at time zone ci.timezone as t) o where x.id = $1::bigint`, [caja, x.intento, x.primero])).rows[0]?.en ?? null;
  });
  if (!r) return false;
  const d = await datoDe(caja);
  if (!d) return true;
  const que = { negocio: d.negocio, dia: diaTexto(d.dia) };
  if (r === "otra") await decir(d.uid, d.cliente, "sem_tarjeta", { ...que, otra: momentoTexto(d.otra!) }, `sem_tarjeta:${caja}`);
  if (r === "saltada") await decirSaltada(d);
  if (r === "detenido") await decirDetenido(d.cliente);
  return true;
}
async function decirSaltada(d: Dato): Promise<void> {
  if (!d.motivo) return;
  const a = await decir(d.uid, d.cliente, "sem_saltada", { negocio: d.negocio, dia: diaTexto(d.dia), porque: PORQUE[d.motivo] }, `sem_saltada:${d.id}`);
  const b = d.motivo !== "peticion_sin" || (await decirCocina(d.biz, "biz_sem_peticion_sin", { cliente: d.nombre ?? ALGUIEN, dia: diaTexto(d.dia) }, `biz_sem_peticion_sin:${d.id}`));
  if (a && b) await una(`sem_dicha:${d.id}`);
}
/* La alergia de quien está apuntado: a la cocina, que tiene una por contestar (sin decir cuál), en cuanto se escribe y otra vez el día del corte; a la persona, lo que contestó. Una vez por versión: si la cambia, empieza de nuevo. */
type Pet = { v: number; r: PeticionSemana; uid: string; nombre: string | null; biz: string; negocio: string; limite: string | null; otra: string | null };
const petDe = async (cliente: string): Promise<Pet | null> => (await qAcceso<Pet>(SIS, `select d.alergia_v as v, semana_peticion(k.id) as r, k.user_id::text as uid, nullif(u.first_name, '') as nombre, k.business_id as biz, b.name as negocio, to_char(s.corte at time zone c.timezone, ${PARED}) as limite, case when s.corte <= now() + interval '24 hours' then s.id::text end as otra
   from semana_datos d join semana_clientes k on k.id = d.cliente_id join users u on u.id = k.user_id join businesses b on b.id = k.business_id join cities c on c.id = k.city_id
   left join lateral (select s.id, s.corte from semana_cajas x join semanas s on s.id = x.semana_id where x.cliente_id = k.id and x.estado = 'abierta' and s.corte > now() order by s.corte limit 1) s on true where k.id = $1::bigint and k.estado <> 'terminado'`, [cliente])).rows[0] ?? null;
export async function pedirRespuesta(cliente: string, otra = false): Promise<void> {
  const p = await petDe(cliente);
  if (p?.r !== "pendiente" || !p.limite || (otra && !p.otra)) return;
  const k = otra ? `sem_peticion_otra:${cliente}:${p.v}:${p.otra}` : `sem_peticion_dicha:${cliente}:${p.v}`;
  if (await decirCocina(p.biz, "biz_sem_peticion", { cliente: p.nombre ?? ALGUIEN, limite: momentoTexto(p.limite) }, `biz_${k}`)) await una(k);
}
export async function decirRespuesta(cliente: string): Promise<void> {
  const p = await petDe(cliente);
  if (p && (p.r === "aceptada" || p.r === "rechazada") && (await decir(p.uid, cliente, p.r === "aceptada" ? "sem_peticion_si" : "sem_peticion_no", { negocio: p.negocio }, `sem_peticion_r:${cliente}:${p.v}`))) await una(`sem_peticion_r_dicha:${cliente}:${p.v}`);
}
async function decirDetenido(cliente: string): Promise<void> {
  const k = (await qAcceso<{ uid: string; biz: string; negocio: string; nombre: string | null; vez: string }>(SIS, `select k.user_id::text as uid, k.business_id as biz, b.name as negocio, nullif(u.first_name, '') as nombre, extract(epoch from k.updated_at)::bigint::text as vez from semana_clientes k join businesses b on b.id = k.business_id join users u on u.id = k.user_id where k.id = $1::bigint and k.estado = 'detenido'`, [cliente])).rows[0];
  if (!k) return;
  const a = await decir(k.uid, cliente, "sem_detenido", { negocio: k.negocio }, `sem_detenido:${cliente}:${k.vez}`), b = await decirCocina(k.biz, "biz_sem_detenido", { cliente: k.nombre ?? ALGUIEN, dinero: soloCobros({ es: " Su tarjeta no pasó dos semanas seguidas.", en: " Their card was declined two weeks in a row." }) }, `biz_sem_detenido:${cliente}:${k.vez}`);
  if (a && b) await una(`sem_detenido_dicho:${cliente}:${k.vez}`);
}

type Empieza = { a: Intencion } | { no: MotivoCaja } | { espera: true } | null;
/* Paso 1: con la semana y la caja tomadas se decide y se anota el cobro en la misma transacción. quien: el corte (y su segunda vez), o la persona que paga lo que no pasó con otra tarjeta. */
async function empezar(caja: string, quien: "corte" | "persona"): Promise<Empieza> {
  const CF = await import("./cobro-fuera");
  const vivo = await CF.enCamino("semana", caja);
  if (vivo) return { a: vivo };
  const n = (await qAcceso<{ biz: string }>(SIS, `select k.business_id as biz from semana_cajas x join semana_clientes k on k.id = x.cliente_id where x.id = $1::bigint and x.estado in ('abierta', 'por_cobrar')`, [caja])).rows[0];
  if (!n) return null;
  const T = await tarjetaDe(n.biz);
  return txAcceso(SIS, async (c): Promise<Empieza> => {
    const t = (await c.query<{ clave: string; cents: number; tope: number; falta: "tarde" | "sin_aviso" | "precio" | "escoger" | "pausa" | "fin" | "peticion_no" | "peticion_sin" | null }>(`select clave::text, cents, tope, falta from semana_tomar($1::bigint)`, [caja])).rows[0];
    if (!t) return null;
    const k = (await c.query<{ uid: string; biz: string; ciudad: string; plan: string; pm: string; toca: boolean; on: boolean; entra: boolean; devueltas: number }>(
      `select k.user_id::text as uid, k.business_id as biz, k.city_id as ciudad, k.plan_id::text as plan, k.pm, coalesce(x.proximo_at <= clock_timestamp(), true) as toca, ${VIVA("k.business_id", "k.city_id")} as on, ${ENTRA("k.user_id")} as entra,
              (select count(*)::int from offsession_charges i where i.kind = 'semana' and i.ref_id = x.id::text and i.status = 'failed' and i.last_error = 'devuelto') as devueltas
         from semana_cajas x join semana_clientes k on k.id = x.cliente_id join businesses b on b.id = k.business_id where x.id = $1::bigint`, [caja])).rows[0]!;
    // Otra vuelta lo anotó mientras esta esperaba la fila: se termina ese, no otro.
    if ((await c.query(`select 1 from offsession_charges where kind = 'semana' and ref_id = $1 and status = 'pending'`, [caja])).rowCount) return null;
    if (quien === "corte" && !k.toca && t.falta !== "tarde") return null;
    // El banco ya dijo que no y todavía no se aplica: primero eso, que pone la hora de la segunda vez. Va después de mirar lo que está en camino: con la caja tomada, lo que ya no está en camino aquí se ve rechazado.
    if (quien === "corte" && (await noSinAplicar(c, caja))) return null;
    const cerrar = async (m: MotivoCaja): Promise<Empieza> => ((await c.query<{ si: boolean }>(`select semana_cerrar($1::bigint, $2) as si`, [caja, m])).rows[0]?.si ? { no: m } : null);
    // Paga ella misma y la cocina todavía no contesta su alergia: ni se cobra ni se pierde la semana. La cierra su segunda vez.
    if (t.falta === "peticion_sin" && quien === "persona") return { espera: true };
    if (!k.entra) return cerrar("cuenta");
    if (t.falta) return cerrar(t.falta);
    // Dos veces cobrada sin poder crear el pedido (y devuelta): no se prueba una tercera.
    if (k.devueltas >= 2) return cerrar("apagada");
    if (!k.on || !T.on || !T.cuenta || !(await puedeCobrarNuevo({ negocio: k.biz, persona: k.uid }, c)).ok) return cerrar("apagada");
    const K = await cuentaSemana(c, k.plan, k.ciudad, t.cents);
    if (!K) return cerrar("apagada");
    if (K.total > t.tope) return cerrar("monto");
    await c.query(`select semana_mandada($1::bigint, $2::uuid, $3::int)`, [caja, t.clave, K.total]);
    const servicio = K.cargos.servicio + K.cargos.pequeno, fee = Math.min(K.total, (await comisionDeRegla(c, "ped", K.sub, K.regla)) + servicio);
    return { a: await CF.anotarCobro({ kind: "semana", ref: caja, para: "semana", negocio: k.biz, ciudad: k.ciudad, payer: k.uid, monto: K.total, fee, destino: T.cuenta, pm: k.pm, idem: (i) => `semana-${t.clave}-${i}`,
      detalle: { quien, clave: t.clave, sub: K.sub, tax: K.tax, tasa: K.tasa, servicio: K.cargos.servicio, pequeno: K.cargos.pequeno, regla: K.regla } }, c) };
  });
}
type Detalle = { quien: string; clave: string; sub: number; tax: number; tasa: number; servicio: number; pequeno: number; regla: string | null };
class YaCerrada extends Error {}
/* Lo que dice la base cuando la regla de cargos de ese cobro ya no es la que rige (operations_cargos_antes). */
const SIN_REGLA = ["cargo_servicio_regla", "cargo_servicio", "semana_peticion"];
/* Paso 3, con el banco cobrado: el pedido, su cobro y la caja cerrada, en la transacción que marca hecho el cobro. */
async function guardarPedido(c: PoolClient, a: Intencion, h: { pi: string; marca: string | null; l4: string | null }): Promise<void> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, SIS);
  const D = a.detalle as unknown as Detalle;
  const x = (await c.query<{ dias: number; dia: string; hora: string; de: string; corte: string; lead: number; mes: string; plan: string; nota: Bi | null }>(
    `select x.dias, s.recoge_on::text as dia, to_char(s.recoge_de at time zone ci.timezone, 'HH24:MI') as hora, to_char(s.recoge_de at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as de, to_char(s.corte at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as corte, p.antes_dias as lead,
            to_char(now() at time zone ci.timezone, 'YYYY-MM') as mes, coalesce(z.plan, 'free') as plan, d.pickup_note as nota
       from semana_cajas x join semanas s on s.id = x.semana_id join semana_planes p on p.id = s.plan_id join cities ci on ci.id = x.city_id left join business_stats_cache z on z.business_id = p.business_id left join delivery_settings d on d.business_id = p.business_id where x.id = $1::bigint`, [a.ref])).rows[0]!;
  // W10 · Una persona apuntada gasta un pedido del plan gratis al mes, no uno por semana.
  const cuenta = x.plan !== "pro" && !(await c.query(`select 1 from semana_cajas y join operations o on o.id = y.operation_id where y.cliente_id = (select cliente_id from semana_cajas where id = $1::bigint) and o.free_quota_month = $2 limit 1`, [a.ref, x.mes])).rowCount;
  const numero = (await c.query<{ n: string }>(`select nextval('operations_order_seq')::text as n`)).rows[0]!.n;
  const op = (await c.query<{ id: string }>(
    `insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, ready_at, subtotal_cents, tax_cents, total_cents, pay_mode, pay_status, confirmed_at, answered_at, free_quota_month, client_key, is_test, details, delivery_cents, tip_cents, discount_cents, service_fee_cents, small_order_fee_cents, margin_rule_id)
     values ($1, 'order', $2, $3, $4, 'confirmed', 'accepted', 'pickup', $5::timestamptz, $5::timestamptz, $6, $7, $8, 'app', 'captured', now(), now(), $9, $10::uuid, $11, $12::jsonb, 0, 0, 0, $13, $14, $15::bigint) returning id::text`,
    [numero, a.ciudad, a.negocio, a.payer, x.de, D.sub, D.tax, a.monto, cuenta ? x.mes : null, D.clave, ENTORNO !== "produccion", JSON.stringify({ semana: a.ref, pickupNote: x.nota ?? null }), D.servicio, D.pequeno, D.regla])).rows[0]!.id;
  await anotarCobrado(c, { op, uid: a.payer, negocio: a.negocio, ciudad: a.ciudad, pi: h.pi, monto: a.monto, fee: a.fee, servicio: D.servicio + D.pequeno, marca: h.marca, l4: h.l4, pm: a.pm });
  // Una línea por la semana; lo que lleva va como lo que escogió: es lo que la cocina lee.
  const ops = (await c.query<{ g: Bi; o: Bi; cents: number }>(`select '{"es":"Platos","en":"Meals"}'::jsonb as g, jsonb_build_object('es', z.cantidad || '× ' || (p.nombre->>'es'), 'en', z.cantidad || '× ' || coalesce(nullif(p.nombre->>'en', ''), p.nombre->>'es')) as o, 0 as cents from semana_caja_platos z join semana_platos p on p.id = z.plato_id where z.caja_id = $1::bigint and z.cantidad > 0 order by p.sort, p.id`, [a.ref])).rows;
  const linea = (await c.query<{ id: string }>(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, tax_pct_exact, options) values ($1::bigint, null, $2::jsonb, 1, $3, $3, round($4::numeric, 2), $4::numeric, $5::jsonb) returning id::text`,
    [op, JSON.stringify({ es: `${x.dias} platos de la semana`, en: `${x.dias} meals for the week` }), D.sub, D.tasa, JSON.stringify(ops)])).rows[0]!.id;
  await guardarEncargo(c, { opId: op, userId: a.payer, lineas: [linea], plan: { para: x.de, listo: x.de, prepFrom: x.corte, cancelUntil: x.corte, respondBy: x.corte, negocio: a.negocio, modo: "pickup", fecha: x.dia, hora: x.hora, lead: x.lead, efectivo: false, campos: [[]], clase: "semana" } });
  if (!(await c.query<{ si: boolean }>(`select semana_cobrada($1::bigint, $2::uuid, $3::bigint) as si`, [a.ref, D.clave, op])).rows[0]?.si) throw new YaCerrada(`semana: la caja ${a.ref} ya estaba cerrada`);
  await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'payment_captured', 'system', $2::jsonb)`, [op, JSON.stringify({ es: `Se cobraron ${usd(a.monto)} en la tarjeta: la comida de esa semana`, en: `${usd(a.monto)} charged to the card: that week’s meals` })]);
}
/* Pasos 2 y 3 (también desde el barrido de los cobros con tarjeta guardada). true = quedó cobrada. */
export async function terminarCobroSemana(a: Intencion): Promise<boolean> { return (await terminar(a)).ok; }
async function terminar(a: Intencion): Promise<{ ok: true } | { ok: false; msg: Bi; camino?: true }> {
  const CF = await import("./cobro-fuera");
  // La cocina canceló la semana y el cobro nunca salió: no sale.
  if (!a.enviada && (await qAcceso<{ si: boolean }>(SIS, `select s.estado <> 'publicada' as si from semana_cajas x join semanas s on s.id = x.semana_id where x.id = $1::bigint`, [a.ref])).rows[0]?.si && (await CF.soltarSinMandar(a.id, "sin_mandar"))) {
    await cerrarCancelada(a.ref);
    return { ok: false, msg: PORQUE.cocina };
  }
  let pi = "";
  let r: Awaited<ReturnType<typeof CF.terminarCobro>>;
  try { r = await CF.terminarCobro(a, (c, h) => { pi = h.pi; return guardarPedido(c, a, h); }); }
  catch (e) {
    // Ya se cobró y la base no deja crear ese pedido (la regla de cargos cambió con el cobro en camino, el negocio se ocultó o la cuenta se borra): el dinero vuelve
    // entero y solo. Si todavía se puede, el barrido lo cobra de nuevo con lo que rige hoy; si no, la semana se cierra sin cobro (empezar).
    if (!pi || !(parteFuera(e) || SIN_REGLA.includes((e as { hint?: string }).hint ?? ""))) throw e;
    await CF.devolverSinAplicar(a, pi, { es: "y el pedido no se pudo crear (cambió la regla de cargos, el negocio se ocultó o la cuenta se está borrando)", en: "and the order could not be created (the fee rule changed, the business was hidden or the account is being deleted)" });
    return { ok: false, camino: true, msg: { es: "No pudimos crear el pedido, así que ese cobro se devuelve entero. Vuelve a mirar en unos minutos.", en: "We couldn’t create the order, so that charge is refunded in full. Check again in a few minutes." } };
  }
  if (r.ok) { await despuesDeCobrar(a.ref); return { ok: true }; }
  if (r.enCamino && !r.noLlego) return { ok: false, msg: r.msg, camino: true };
  if (a.detalle.quien !== "persona") await aplicarFallo(a.ref);
  return { ok: false, msg: r.msg };
}
/* El recibo y los avisos (encargos-ciclo, que el barrido repite si esto se corta); si la cocina canceló mientras se cobraba, vuelve todo. */
async function despuesDeCobrar(caja: string): Promise<void> {
  const o = (await qAcceso<{ op: string; semana: string; cancelada: boolean }>(SIS, `select x.operation_id::text as op, s.id::text as semana, s.estado = 'cancelada' as cancelada from semana_cajas x join semanas s on s.id = x.semana_id where x.id = $1::bigint and x.operation_id is not null`, [caja])).rows[0];
  if (!o) return;
  // El cobro ya entró: que algo no se pueda devolver en este momento no se le dice a la persona como error de su pago; lo sigue el barrido.
  if (o.cancelada) return devolverSemana(o.semana).catch((e) => console.error(`[semana] devolver ${o.semana}: lo sigue el barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  await (await import("./encargos-ciclo")).terminarAceptar(o.op).catch((e) => console.error(`[semana] pedido ${o.op}: el aviso queda para el barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
}
/* Una caja en su corte, en su segunda vez, o pagada por la persona. */
export async function cobrarCaja(caja: string, quien: "corte" | "persona" = "corte"): Promise<{ ok: true } | { ok: false; msg: Bi; camino?: true }> {
  if (quien === "corte") await aplicarFallo(caja);
  const e = await empezar(caja, quien);
  if (!e) return { ok: false, msg: { es: "Esa semana ya no está por cobrar. Actualiza la pantalla.", en: "That week is no longer waiting for payment. Refresh the screen." } };
  if ("espera" in e) return { ok: false, msg: { es: "La cocina todavía no contesta tu alergia. En cuanto diga que puede prepararlo, pagas.", en: "The kitchen hasn’t answered your allergy yet. As soon as it says it can make it, you can pay." } };
  if ("no" in e) { const d = await datoDe(caja); if (d) await decirSaltada(d); return { ok: false, msg: PORQUE[e.no] }; }
  return terminar(e.a);
}

/* Pausó o terminó con una semana rechazada esperando su segunda vez: se suelta ahí mismo. La que tiene un cobro en camino la decide el banco. */
export async function soltarRechazadas(cliente: string): Promise<void> {
  for (const x of (await qAcceso<{ id: string }>(SIS, `select x.id::text from semana_cajas x join semana_clientes k on k.id = x.cliente_id where x.cliente_id = $1::bigint and x.estado = 'por_cobrar' and x.fallo_de is not null and k.estado in ('pausa', 'terminado')`, [cliente])).rows)
    await qAcceso(SIS, `select semana_cerrar(x.id, case k.estado when 'pausa' then 'pausa' else 'fin' end) from semana_cajas x join semana_clientes k on k.id = x.cliente_id where x.id = $1::bigint and k.estado in ('pausa', 'terminado')`, [x.id]).catch((e: { hint?: string }) => { if (e.hint !== "semana_en_camino") throw e; });
}

/* ── W5 · La cocina canceló una semana ya cobrada ── Nada nuevo se cobra; lo cobrado vuelve entero, pedido por pedido, por el camino de siempre (una llave por pedido). Se puede repetir. */
async function cerrarCancelada(caja: string): Promise<void> {
  await qAcceso(SIS, `select semana_cerrar(x.id, 'cocina') from semana_cajas x join semanas s on s.id = x.semana_id where x.id = $1::bigint and s.estado = 'cancelada'`, [caja]).catch((e: { hint?: string }) => { if (e.hint !== "semana_en_camino") throw e; });
}
export async function devolverSemana(semana: string): Promise<void> {
  const B = new (await import("./barrido-uno")).Fallos("semanas.devolver"), CF = await import("./cobro-fuera");
  const S = (await qAcceso<{ mensaje: string | null; porque: string; actor: string | null }>(SIS, `select s.mensaje, s.porque, coalesce((select a.actor_id::text from audit_entries a where a.target_kind = 'semana' and a.target_id = s.id::text and a.action in ('semana.cancelar', 'semana.devolver_equipo') order by a.id desc limit 1), s.publicada_por::text) as actor from semanas s where s.id = $1::bigint and s.estado = 'cancelada'`, [semana])).rows[0];
  if (!S) return;
  const L = (await qAcceso<{ id: string; estado: string; numero: string | null; op: string | null; biz: string }>(SIS, `select x.id::text, x.estado, o.number as numero, o.id::text as op, s.business_id as biz from semana_cajas x join semanas s on s.id = x.semana_id left join operations o on o.id = x.operation_id where s.id = $1::bigint and (x.estado = 'por_cobrar' or x.estado = 'cobrada' and o.status = 'confirmed') order by x.id limit 500`, [semana])).rows;
  await B.cada(L, (x) => `caja ${x.id}`, async (x) => {
    if (x.estado === "por_cobrar") {
      const a = await CF.enCamino("semana", x.id);
      if (a) { if (!a.enviada) await terminar(a); return; } // lo que ya salió hacia el banco lo termina su barrido, y entonces vuelve
      return cerrarCancelada(x.id);
    }
    const r = await devolverPedido(x.biz, x.numero!, S.actor!, S.porque === "equipo");
    if (!r.ok) throw new Error(`no se pudo devolver el pedido #${x.numero}: ${r.msg.es}`); // queda en el registro y en el barrido; no se calla
  });
  B.fin();
}
const MOTIVO: Bi = { es: "la cocina no puede cocinar esa semana", en: "the kitchen can’t cook that week" };
/* Un pedido de una semana vuelve entero, una vez (llave ccx-<pedido>), con su aviso. Lo cancela la cocina o el equipo. */
export async function devolverPedido(biz: string, numero: string, actor: string, equipo: boolean, porque?: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  const m: Bi = equipo ? { es: "To’Latino devolvió esa semana", en: "To’Latino refunded that week" } : MOTIVO;
  const r = await (await import("./encargos")).cancelarEncargoNegocio({ negocio: biz, numero, actorId: actor, motivo: m.es, ...(equipo ? { equipo: { m: "otro", t: porque?.slice(0, 200) ?? null, nota: { es: "To’Latino devolvió la semana", en: "To’Latino refunded the week" } } } : {}) });
  if (!r.ok) return r;
  await (await import("./encargos-ciclo")).avisarEncargoCanceladoNegocio(r.opId, m, r.devolucion);
  return { ok: true };
}

/* ── El barrido ── Cada una por su cuenta: una que falla no para a las demás. */
type Fila = { id: string };
type Pide = (vistos: string[]) => Promise<{ rows: Fila[] }>;
const NUEVA = (a: string) => `not (${a}.id = any($1::bigint[]))`;
/* Espera respuesta de la cocina, con una semana por delante y la comida por semana en marcha. */
const ESPERA = `k.estado = 'activo' and semana_peticion(k.id) = 'pendiente' and ${VIVA("k.business_id", "k.city_id")} and exists (select 1 from semana_cajas x join semanas s on s.id = x.semana_id where x.cliente_id = k.id and x.estado = 'abierta' and s.corte > now())`;
const VIENE = "s.estado in ('borrador', 'publicada') and s.corte > now()";
const PASOS = {
  /* Las 4 semanas que vienen y la caja de cada quien. */
  abrir: (v) => qAcceso<Fila>(SIS, `select p.id::text from semana_planes p where p.retirado_at is null and ${NUEVA("p")} and flag_en_ciudad('comida.semana', p.city_id) and ((select count(*) from semanas s where s.plan_id = p.id and s.corte > now() + interval '24 hours') < 4
      or exists (select 1 from semana_clientes k join semanas s on s.plan_id = k.plan_id and ${VIENE} where k.plan_id = p.id and k.estado = 'activo' and not exists (select 1 from semana_cajas x where x.cliente_id = k.id and x.semana_id = s.id) and semana_ocupadas(s.id) < p.cupo
            and (p.no_acepta = 'sigue' or p.precio_desde is null or s.recoge_on < p.precio_desde or (select a.cents from semana_acepto(k.id, s.recoge_on) a) = semana_precio_de(p, k.dias)))) order by p.id limit 50`, [v]),
  sinMenu: (v) => qAcceso<Fila>(SIS, `select s.id::text from semanas s where s.estado = 'borrador' and s.corte <= now() + interval '24 hours' and ${NUEVA("s")} order by s.corte, s.id limit 50`, [v]),
  faltaMenu: (v) => qAcceso<Fila>(SIS, `select s.id::text from semanas s join semana_planes p on p.id = s.plan_id where s.estado = 'borrador' and p.retirado_at is null and s.corte > now() + interval '24 hours' and s.corte <= now() + interval '72 hours' and ${VIVA("s.business_id", "s.city_id")} and ${NUEVA("s")} and not exists (select 1 from notif_once n where n.key = 'sem_falta_dicha:' || s.id) order by s.corte, s.id limit 50`, [v]),
  menu: (v) => qAcceso<Fila>(SIS, `select x.id::text from semana_cajas x join semanas s on s.id = x.semana_id where x.estado = 'abierta' and s.estado = 'publicada' and s.corte > now() + interval '24 hours' and ${VIVA("s.business_id", "s.city_id")} and ${NUEVA("x")} and not exists (select 1 from notif_once n where n.key = 'sem_menu_dicho:' || x.id) order by s.corte, x.id limit 50`, [v]),
  /* W13 · Si el barrido estuvo parado y quedan menos de 12 horas, ya no es un aviso a tiempo: no se manda, y esa semana no se cobra (sin_aviso). A quien se apuntó, volvió o escogió tarde se le dice en ese momento (semana › siFaltaPoco). */
  avisar: (v) => qAcceso<Fila>(SIS, `select x.id::text from semana_cajas x join semanas s on s.id = x.semana_id where x.estado = 'abierta' and x.aviso_at is null and semana_peticion(x.cliente_id) is distinct from 'rechazada' and s.estado = 'publicada' and s.corte <= now() + interval '24 hours' and (s.corte > now() + interval '12 hours' or s.corte > now() and x.created_at > s.corte - interval '24 hours') and ${VIVA("s.business_id", "s.city_id")} and ${NUEVA("x")} order by s.corte, x.id limit 50`, [v]),
  cortar: (v) => qAcceso<Fila>(SIS, `select x.id::text from semana_cajas x join semanas s on s.id = x.semana_id where x.estado = 'abierta' and s.estado = 'publicada' and s.corte <= now() and ${NUEVA("x")} order by s.corte, x.id limit 50`, [v]),
  repetir: (v) => qAcceso<Fila>(SIS, `select x.id::text from semana_cajas x join semanas s on s.id = x.semana_id where x.estado = 'por_cobrar' and s.estado = 'publicada' and x.proximo_at <= now() and x.updated_at < now() - interval '1 minute' and ${NUEVA("x")} order by x.proximo_at, x.id limit 50`, [v]),
  devolver: (v) => qAcceso<Fila>(SIS, `select s.id::text from semanas s where s.estado = 'cancelada' and s.corte > now() - interval '30 days' and ${NUEVA("s")} and exists (select 1 from semana_cajas x left join operations o on o.id = x.operation_id where x.semana_id = s.id and (x.estado = 'por_cobrar' or x.estado = 'cobrada' and o.status = 'confirmed')) order by s.id limit 50`, [v]),
  decir: (v) => qAcceso<Fila>(SIS, `select x.id::text from semana_cajas x where x.estado in ('saltada', 'no_paso') and x.motivo in ('cocina', 'sin_menu', 'escoger', 'monto', 'apagada', 'cuenta', 'sin_aviso', 'tarde', 'equipo', 'tarjeta', 'peticion_no', 'peticion_sin') and x.updated_at > now() - interval '3 days' and ${NUEVA("x")} and not exists (select 1 from notif_once n where n.key = 'sem_dicha:' || x.id)
      and not exists (select 1 from semana_clientes k where k.id = x.cliente_id and k.estado = 'detenido') order by x.updated_at, x.id limit 50`, [v]),
  /* Una alergia por contestar: al escribirla (si el aviso no salió entonces) y otra vez en las 24 horas antes del corte, si ya pasaron 3 horas del primero. */
  peticion: (v) => qAcceso<Fila>(SIS, `select k.id::text from semana_datos d join semana_clientes k on k.id = d.cliente_id where ${ESPERA} and ${NUEVA("k")} and not exists (select 1 from notif_once n where n.key = 'sem_peticion_dicha:' || k.id || ':' || d.alergia_v) order by k.id limit 50`, [v]),
  peticionOtra: (v) => qAcceso<Fila>(SIS, `select k.id::text from semana_datos d join semana_clientes k on k.id = d.cliente_id join notif_once y on y.key = 'sem_peticion_dicha:' || k.id || ':' || d.alergia_v and y.at < now() - interval '3 hours'
      join lateral (select s.id from semana_cajas x join semanas s on s.id = x.semana_id where x.cliente_id = k.id and x.estado = 'abierta' and s.corte > now() and s.corte <= now() + interval '24 hours' order by s.corte limit 1) s on true
      where ${ESPERA} and ${NUEVA("k")} and not exists (select 1 from notif_once n where n.key = 'sem_peticion_otra:' || k.id || ':' || d.alergia_v || ':' || s.id) order by k.id limit 50`, [v]),
  respuesta: (v) => qAcceso<Fila>(SIS, `select k.id::text from semana_datos d join semana_clientes k on k.id = d.cliente_id where k.estado <> 'terminado' and d.contesto_at > now() - interval '3 days' and semana_peticion(k.id) in ('aceptada', 'rechazada') and ${NUEVA("k")} and not exists (select 1 from notif_once n where n.key = 'sem_peticion_r_dicha:' || k.id || ':' || d.alergia_v) order by k.id limit 50`, [v]),
  detenidos: (v) => qAcceso<Fila>(SIS, `select k.id::text from semana_clientes k where k.estado = 'detenido' and k.updated_at > now() - interval '3 days' and ${NUEVA("k")} and not exists (select 1 from notif_once n where n.key = 'sem_detenido_dicho:' || k.id || ':' || extract(epoch from k.updated_at)::bigint) order by k.id limit 50`, [v]),
  resumir: (v) => qAcceso<Fila>(SIS, `select s.id::text from semanas s where s.estado = 'publicada' and s.resumen_at is null and s.corte <= now() and s.corte > now() - interval '10 days' and ${NUEVA("s")} and not exists (select 1 from semana_cajas x where x.semana_id = s.id and x.estado in ('abierta', 'por_cobrar')) order by s.corte, s.id limit 50`, [v]),
  /* W15 · La pausa terminó: se pregunta tres días antes del corte de su primera semana. No se cobra sola. */
  preguntar: (v) => qAcceso<Fila>(SIS, `select k.id::text from semana_clientes k join semana_planes p on p.id = k.plan_id and p.retirado_at is null where k.estado = 'pausa' and k.preguntado_at is null and (select h.corte from semana_horas(p, k.pausa_hasta) h) <= now() + interval '72 hours' and ${VIVA("k.business_id", "k.city_id")} and ${NUEVA("k")} order by k.id limit 50`, [v]),
  /* W7 · El precio nuevo, una vez; y su día, a quien no lo aceptó y la cocina no lo deja con el de antes. */
  precio: (v) => qAcceso<Fila>(SIS, `select k.id::text from semana_planes p join semana_clientes k on k.plan_id = p.id and k.estado <> 'terminado' join lateral semana_acepto(k.id, 'infinity') a on true where p.retirado_at is null and p.precio_desde > (now() at time zone zona_ciudad(p.city_id))::date and a.cents < semana_precio_de(p, k.dias) and ${VIVA("k.business_id", "k.city_id")} and ${NUEVA("k")}
      and not exists (select 1 from notif_once n where n.key = 'sem_precio_dicho:' || k.id || ':' || p.precio_desde) order by k.id limit 50`, [v]),
  noAcepto: (v) => qAcceso<Fila>(SIS, `select k.id::text from semana_planes p join semana_clientes k on k.plan_id = p.id and k.estado <> 'terminado' join lateral semana_acepto(k.id, 'infinity') a on true where p.retirado_at is null and p.no_acepta = 'termina' and p.precio_desde is not null and a.cents < semana_precio_de(p, k.dias)
      and (select h.corte from semana_horas(p, p.precio_desde) h) <= now() and ${NUEVA("k")} order by k.id limit 50`, [v]),
  /* El negocio o la persona ya no están: el plan termina. */
  sinParte: (v) => qAcceso<Fila>(SIS, `select k.id::text from semana_clientes k join users u on u.id = k.user_id where k.estado <> 'terminado' and ${NUEVA("k")} and (u.delete_at is not null or u.status in ('deleted', 'deleted_pending') or negocio_se_fue(k.business_id)) order by k.id limit 50`, [v]),
  fin: (v) => qAcceso<Fila>(SIS, `select k.id::text from semana_clientes k where k.estado = 'terminado' and k.terminado_por in ('precio', 'negocio', 'equipo') and k.terminado_at > now() - interval '3 days' and ${NUEVA("k")} and not exists (select 1 from notif_once n where n.key = 'sem_fin_dicho:' || k.id) order by k.id limit 50`, [v]),
  /* Las alergias de quien terminó se vacían en cuanto no le queda nada por cobrar (las de un pedido siguen su propio plazo). */
  vaciar: (v) => qAcceso<Fila>(SIS, `select k.id::text from semana_clientes k join semana_datos d on d.cliente_id = k.id where k.estado = 'terminado' and d.vaciado_at is null and ${NUEVA("k")} and not exists (select 1 from semana_cajas x where x.cliente_id = k.id and x.estado in ('abierta', 'por_cobrar')) order by k.id limit 50`, [v]),
} satisfies Record<string, Pide>;
const HACE: Record<keyof typeof PASOS, (id: string) => Promise<unknown>> = {
  abrir: (id) => qAcceso(SIS, `select semana_abrir($1::bigint)`, [id]),
  sinMenu: (id) => qAcceso(SIS, `update semanas set estado = 'saltada', porque = 'sin_menu' where id = $1::bigint and estado = 'borrador' and corte <= now() + interval '24 hours'`, [id]),
  faltaMenu: async (id) => {
    const s = (await db().query<{ biz: string; dia: string; limite: string }>(`select s.business_id as biz, s.recoge_on::text as dia, to_char((s.corte - interval '24 hours') at time zone c.timezone, ${PARED}) as limite from semanas s join cities c on c.id = s.city_id where s.id = $1::bigint`, [id])).rows[0]!;
    if (await decirCocina(s.biz, "biz_sem_menu", { dia: diaTexto(s.dia), limite: momentoTexto(s.limite) }, `biz_sem_menu:${id}`, id)) await una(`sem_falta_dicha:${id}`);
  },
  menu: async (id) => { const d = await datoDe(id); if (d && (await decir(d.uid, d.cliente, d.falta ? "sem_escoge" : "sem_menu", { negocio: d.negocio, dia: diaTexto(d.dia), corte: momentoTexto(d.corte) }, `sem_menu:${id}`))) await una(`sem_menu_dicho:${id}`); },
  avisar: avisarCorte, cortar: (id) => cobrarCaja(id), repetir: (id) => cobrarCaja(id), devolver: devolverSemana,
  decir: async (id) => { const d = await datoDe(id); if (d) await decirSaltada(d); },
  peticion: (id) => pedirRespuesta(id), peticionOtra: (id) => pedirRespuesta(id, true), respuesta: decirRespuesta,
  detenidos: decirDetenido,
  resumir: async (id) => {
    const s = (await qAcceso<{ biz: string; dia: string; n: number; platos: number }>(SIS, `select s.business_id as biz, s.recoge_on::text as dia, count(x.id) filter (where x.estado = 'cobrada')::int as n, coalesce(sum(x.dias) filter (where x.estado = 'cobrada'), 0)::int as platos from semanas s left join semana_cajas x on x.semana_id = s.id where s.id = $1::bigint group by s.id`, [id])).rows[0]!;
    if (!s.n || (await decirCocina(s.biz, "biz_sem_lista", { dia: diaTexto(s.dia), platos: String(s.platos), personas: s.n === 1 ? { es: "1 persona", en: "1 person" } : { es: `${s.n} personas`, en: `${s.n} people` } }, `biz_sem_lista:${id}`, id))) await qAcceso(SIS, `update semanas set resumen_at = now() where id = $1::bigint and resumen_at is null`, [id]);
  },
  preguntar: async (id) => {
    const k = (await qAcceso<{ uid: string; negocio: string; hasta: string }>(SIS, `select k.user_id::text as uid, b.name as negocio, k.pausa_hasta::text as hasta from semana_clientes k join businesses b on b.id = k.business_id where k.id = $1::bigint and k.estado = 'pausa'`, [id])).rows[0];
    if (k && (await decir(k.uid, id, "sem_sigue", { negocio: k.negocio }, `sem_sigue:${id}:${k.hasta}`))) await qAcceso(SIS, `update semana_clientes set preguntado_at = now() where id = $1::bigint and estado = 'pausa' and pausa_hasta = $2::date`, [id, k.hasta]);
  },
  precio: async (id) => {
    const k = (await qAcceso<{ uid: string; negocio: string; antes: number; ahora: number; dia: string; sigue: boolean }>(SIS, `select k.user_id::text as uid, b.name as negocio, a.cents as antes, semana_precio_de(p, k.dias) as ahora, p.precio_desde::text as dia, p.no_acepta = 'sigue' as sigue from semana_clientes k join semana_planes p on p.id = k.plan_id join businesses b on b.id = k.business_id join lateral semana_acepto(k.id, 'infinity') a on true where k.id = $1::bigint`, [id])).rows[0]!;
    const si_no: Bi = k.sigue ? { es: "Si no, sigues con el de antes.", en: "If you don’t, you keep the old one." } : { es: "Si no, tu plan termina antes de ese día.", en: "If you don’t, your plan ends before that day." };
    if (await decir(k.uid, id, "sem_precio", { negocio: k.negocio, antes: usd(k.antes), ahora: usd(k.ahora), dia: diaTexto(k.dia), si_no }, `sem_precio:${id}:${k.dia}`)) await una(`sem_precio_dicho:${id}:${k.dia}`);
  },
  noAcepto: (id) => qAcceso(SIS, `update semana_clientes k set estado = 'terminado', terminado_por = 'precio' from semana_planes p where k.id = $1::bigint and p.id = k.plan_id and k.estado <> 'terminado' and p.no_acepta = 'termina' and (select a.cents from semana_acepto(k.id, 'infinity') a) < semana_precio_de(p, k.dias)`, [id]),
  sinParte: (id) => qAcceso(SIS, `update semana_clientes k set estado = 'terminado', terminado_por = case when negocio_se_fue(k.business_id) then 'negocio' else 'cuenta' end where k.id = $1::bigint and k.estado <> 'terminado'`, [id]),
  fin: async (id) => {
    const k = (await qAcceso<{ uid: string; negocio: string; por: string }>(SIS, `select k.user_id::text as uid, b.name as negocio, k.terminado_por as por from semana_clientes k join businesses b on b.id = k.business_id where k.id = $1::bigint and k.estado = 'terminado'`, [id])).rows[0]!;
    const porque: Bi = k.por === "precio" ? { es: "no aceptaste el precio nuevo.", en: "you didn’t accept the new price." } : k.por === "equipo" ? { es: "lo terminó To’Latino.", en: "To’Latino ended it." } : { es: "ya no ofrece comida por semana.", en: "it no longer offers weekly meals." };
    if (await decir(k.uid, id, "sem_fin", { negocio: k.negocio, porque }, `sem_fin:${id}`)) await una(`sem_fin_dicho:${id}`);
  },
  vaciar: (id) => qAcceso(SIS, `update semana_datos set alergenos = null, alergia_nota = null, vaciado_at = now() where cliente_id = $1::bigint and vaciado_at is null`, [id]),
};
/* «Avísame cuando abra»: a tantas personas como lugares hay, primero quien lleva más tiempo esperando. */
async function avisarEspera(): Promise<number> {
  const L = (await qAcceso<{ plan: string; uid: string; biz: string; negocio: string; dia: string }>(SIS,
    `select e.plan_id::text as plan, e.user_id::text as uid, p.business_id as biz, b.name as negocio, s.dia from semana_planes p join businesses b on b.id = p.business_id
       join lateral (select s.recoge_on::text as dia, p.cupo - semana_ocupadas(s.id) as hay from semanas s where s.plan_id = p.id and s.estado = 'publicada' and s.corte > now() and semana_ocupadas(s.id) < p.cupo order by s.recoge_on limit 1) s on true
       join lateral (select * from semana_espera e where e.plan_id = p.id and e.avisado_at is null order by e.created_at, e.user_id limit s.hay) e on true
      where p.activo and p.retirado_at is null and ${VIVA("p.business_id", "p.city_id")} and exists (select 1 from semana_espera z where z.plan_id = p.id and z.avisado_at is null) limit 200`)).rows;
  const B = new (await import("./barrido-uno")).Fallos("semanas.espera"), av = await import("./avisos");
  await B.cada(L, (x) => `espera ${x.plan}`, async (x) => {
    if ((await av.avisar(x.uid, "sem_lugar", { negocio: x.negocio, dia: diaTexto(x.dia) }, { href: `/semana/${x.biz}`, unaVez: `sem_lugar:${x.plan}:${x.dia}` })) !== false) await qAcceso(SIS, `update semana_espera set avisado_at = now() where plan_id = $1::bigint and user_id = $2::uuid`, [x.plan, x.uid]);
  });
  B.fin();
  return L.length;
}
export async function barrerSemanas(): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("semanas");
  let n = 0;
  for (const k of ["sinParte", "noAcepto", "sinMenu", "abrir", "peticion", "peticionOtra", "respuesta", "avisar", "cortar", "repetir", "devolver", "decir", "detenidos", "resumir", "faltaMenu", "menu", "preguntar", "precio", "fin", "vaciar"] as const)
    await B.uno(k, () => U.porTandas(B, 50, async (vistos) => (await PASOS[k](vistos)).rows, (x) => `${k} ${x.id}`, async (x) => { await HACE[k](x.id); n++; }, { clave: (x) => x.id }));
  await B.uno("espera", avisarEspera);
  B.fin();
  return n;
}
