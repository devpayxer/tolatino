import "server-only";
import { yaEraDeOtro } from "./de-quien";
import { qAcceso, txAcceso } from "./acceso-db";
import { CLASE_NOMBRE, esClase, MODOS, NUM_CAT, POR, type Bi, type Clase, type Propuesta } from "./catering-comun";
import { cerrarCatering } from "./catering-cobro";
import { alCliente, CAMBIO, cuando, deLaBase, ev, leer, no, NO_EXISTE, propuestas, type Res, type Sol } from "./catering-lee";
import { valores } from "./config";
import { cuentaActiva } from "./cuenta-activa";
import { devolucionesDe } from "./cobros";
import { faltaCobros, type ConDinero } from "./devolucion-cancelar";
import { db } from "./db";
import { usd } from "./dinero-comun";
import { diaEvp, horaL } from "./evento-privado-comun";
import { notaLinea } from "./nota-linea";
import { historialSinCobros } from "./sin-cobros";
import { soloLectura } from "./vista-equipo";

/* C-8a y C-8b · Catering, chef, barra sin alcohol y camión para un evento: lo que hace el negocio. Manda líneas (cantidad por precio) y textos; el subtotal, el impuesto, el total, el depósito y el
   plazo los calcula la base (1480). La dirección exacta se la da la base solo con el depósito pagado y hasta que termina el evento. Reglas: docs/diseno/plan/comida-parte-3.md. */
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const ent = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };

/* ── Lo que ofrece ── */
export type AjustesCatering = { clase: Clase; nombre: Bi; activo: boolean; minPersonas: number; maxPersonas: number; dias: number; depositoPct: number; plazoDias: number; millas: number; modos: string[]; cadaSemana: boolean; platos: { id: string; nombre: Bi; cents: number; ofrece: boolean; alcanza: number | null }[] };
/* Solo las clases que este negocio puede dar aquí: el interruptor de su ciudad y su permiso. */
export async function ajustesCatering(negocio: string): Promise<{ cuenta: boolean; clases: AjustesCatering[] }> {
  const A = (await db().query<Omit<AjustesCatering, "nombre" | "platos">>(
    `select k as clase, coalesce(a.activo, false) as activo, coalesce(a.min_personas, 10) as "minPersonas", coalesce(a.max_personas, 100) as "maxPersonas", coalesce(a.lead_days, 3) as dias, coalesce(a.deposito_pct, 25) as "depositoPct", coalesce(a.plazo_dias, 3) as "plazoDias",
            coalesce(a.millas, 15) as millas, coalesce(a.modos, array['bandeja']) as modos, coalesce(a.cada_semana, false) as "cadaSemana"
       from unnest(array['catering', 'chef', 'barra', 'camion']) with ordinality z(k, n) join businesses b on b.id = $1 left join catering_ajustes a on a.business_id = b.id and a.clase = k
      where flag_en_ciudad(catering_flag(k), b.city_id) and catering_permiso(b.id, k) order by n`, [negocio])).rows;
  if (!A.length) return { cuenta: false, clases: [] };
  const P = (await db().query<AjustesCatering["platos"][number] & { clase: Clase }>(
    `select z.k as clase, i.id::text, i.name as nombre, i.price_cents as cents, coalesce(p.ofrece, false) as ofrece, p.alcanza from items i cross join unnest($2::text[]) z(k) left join catering_platos p on p.item_id = i.id and p.business_id = i.business_id and p.clase = z.k
      where i.business_id = $1 and i.status = 'live' and i.sell and i.removed_at is null and not coalesce(i.age_min > 0 or i.alcohol_class is not null or i.restricted = 'alcohol', false) order by coalesce(p.ofrece, false) desc, p.sort nulls last, i.id limit 800`, [negocio, A.map((x) => x.clase)])).rows;
  return { cuenta: await cuentaActiva(negocio), clases: A.map((a) => ({ ...a, nombre: CLASE_NOMBRE[a.clase], platos: P.filter((p) => p.clase === a.clase).map(({ clase: _c, ...p }) => p) })) };
}
export type AjustesIn = { activo: boolean; minPersonas: number; maxPersonas: number; dias: number; depositoPct: number; plazoDias: number; millas: number; modos?: string[]; cadaSemana?: boolean; platos?: { id: string; ofrece: boolean; alcanza?: number | null }[] };
export async function guardarAjustesCatering(negocio: string, actorId: string, clase: string, p: AjustesIn): Promise<Res> {
  if (!esClase(clase)) return no("Eso no se puede ofrecer.", "That can’t be offered.");
  const min = ent(p?.minPersonas, 1, 500), max = ent(p?.maxPersonas, 1, 1000), dias = ent(p?.dias, 1, 60), pct = ent(p?.depositoPct, 10, 50), plazo = ent(p?.plazoDias, 1, 14), millas = ent(p?.millas, 1, 100);
  if (min === null || max === null || dias === null || pct === null || plazo === null || millas === null) return no("Revisa los números.", "Check the numbers.");
  if (max < min) return no("El máximo de personas no puede ser menor que el mínimo.", "The maximum guests can’t be less than the minimum.");
  const modos = clase === "catering" ? [...new Set((Array.isArray(p.modos) ? p.modos : []).map(String))] : ["bandeja"];
  if (!modos.length || modos.some((x) => !(MODOS as readonly string[]).includes(x))) return no("Elige al menos una forma de servir.", "Choose at least one way to serve.");
  const platos = (Array.isArray(p.platos) ? p.platos : []).slice(0, 200).map((x) => ({ id: String(x?.id), ofrece: x?.ofrece === true, alcanza: x?.alcanza == null ? null : ent(x.alcanza, 1, 500), mal: x?.alcanza != null && ent(x.alcanza, 1, 500) === null }));
  if (platos.some((x) => !/^\d{1,18}$/.test(x.id) || x.mal)) return no("Revisa para cuántas personas alcanza cada plato.", "Check how many people each dish serves.");
  if (p.activo === true && !(await cuentaActiva(negocio))) return no("Para ofrecerlo, conecta Cobros con tarjeta: el depósito y el resto se cobran en la app.", "To offer it, connect Card payouts: the deposit and balance are charged in the app.");
  try {
    return await txAcceso({ negocio }, async (c): Promise<Res> => {
      const b = (await c.query<{ city: string; puede: boolean }>(`select b.city_id as city, flag_en_ciudad(catering_flag($2), b.city_id) and catering_permiso(b.id, $2) as puede from businesses b where b.id = $1 for update`, [negocio, clase])).rows[0];
      if (!b || (p.activo === true && !b.puede)) return no("Tu negocio todavía no puede ofrecerlo. Revisa tus permisos.", "Your business can’t offer it yet. Check your permits.");
      const antes = (await c.query(`select activo, min_personas, max_personas, lead_days, deposito_pct, plazo_dias, millas, modos, cada_semana from catering_ajustes where business_id = $1 and clase = $2`, [negocio, clase])).rows[0] ?? null;
      const ahora = (await c.query(
        `insert into catering_ajustes (business_id, clase, city_id, activo, min_personas, max_personas, lead_days, deposito_pct, plazo_dias, millas, modos, updated_by, cada_semana) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::text[], $12::uuid, $13)
         on conflict (business_id, clase) do update set activo = excluded.activo, min_personas = excluded.min_personas, max_personas = excluded.max_personas, lead_days = excluded.lead_days, deposito_pct = excluded.deposito_pct, plazo_dias = excluded.plazo_dias,
           millas = excluded.millas, modos = excluded.modos, updated_by = excluded.updated_by, cada_semana = excluded.cada_semana returning activo, min_personas, max_personas, lead_days, deposito_pct, plazo_dias, millas, modos, cada_semana`, [negocio, clase, b.city, p.activo === true, min, max, dias, pct, plazo, millas, modos, actorId, clase === "chef" && p.cadaSemana === true])).rows[0];
      if (platos.length) await c.query(`insert into catering_platos (business_id, clase, item_id, city_id, alcanza, ofrece, sort) select $1, $2, x.id, $3, x.alcanza, x.ofrece, x.n from unnest($4::bigint[], $5::int[], $6::boolean[]) with ordinality x(id, alcanza, ofrece, n)
         on conflict (business_id, clase, item_id) do update set alcanza = excluded.alcanza, ofrece = excluded.ofrece, sort = excluded.sort`, [negocio, clase, b.city, platos.map((x) => x.id), platos.map((x) => x.alcanza), platos.map((x) => x.ofrece)]);
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, 'catering.ajustes', 'business', $2, $3, $4::jsonb, $5::jsonb)`,
        [actorId, negocio, b.city, JSON.stringify(antes), JSON.stringify({ clase, ...ahora, platos: platos.filter((x) => x.ofrece).length })]);
      return { ok: true };
    });
  } catch (e) { const r = deLaBase(e); if (r) return r; throw e; }
}

/* ── Contestar ── */
export type PropuestaIn = { tipo: "quote" | "alt" | "change"; fecha?: string | null; m?: number | null; dur: number; personas: number; lineas: { l: string; lEn?: string; q: number; unit: number; por?: string; alcanza?: number | null; item?: string | null }[]; incluye: string; incluyeEn?: string; nota?: string };
export async function proponerCatering(negocio: string, numero: string, actorId: string, p: PropuestaIn): Promise<Res<{ v: number }>> {
  if (!NUM_CAT.test(String(numero)) || !["quote", "alt", "change"].includes(String(p?.tipo))) return NO_EXISTE;
  const dur = ent(p.dur, 30, 900), personas = ent(p.personas, 1, 1000);
  if (dur === null) return no("Elige cuánto dura.", "Choose how long it lasts.");
  if (personas === null) return no("Revisa cuántas personas.", "Check how many guests.");
  const T = [notaLinea(p.incluye, 400), notaLinea(p.incluyeEn, 400), notaLinea(p.nota, 300)] as const, malo = T.find((x) => !x.ok);
  if (malo && !malo.ok) return malo;
  const [inc, incEn, nota] = T.map((x) => (x.ok ? x.nota : null));
  if ((inc ?? "").length < 4) return no("Escribe qué incluye: comida, platos, servicio, montaje…", "Write what it includes: food, plates, service, setup…");
  const lineas: object[] = [];
  if (!Array.isArray(p.lineas) || !p.lineas.length || p.lineas.length > 30) return no("Agrega al menos una línea.", "Add at least one line.");
  for (const x of p.lineas) {
    const l = notaLinea(x?.l, 80), en = notaLinea(x?.lEn, 80), q = ent(x?.q, 1, 1000), unit = ent(x?.unit, 0, 1_000_000), al = x?.alcanza == null ? null : ent(x.alcanza, 1, 500);
    if (!l.ok) return l;
    if (!en.ok) return en;
    if ((l.nota ?? "").length < 2 || q === null || unit === null || (x.alcanza != null && al === null) || (x.item != null && !/^\d{1,18}$/.test(String(x.item)))) return no("Revisa las líneas: cada una con su nombre, cantidad y precio.", "Check the lines: each one with its name, quantity and price.");
    lineas.push({ l: { es: l.nota, en: en.nota ?? l.nota }, q, unit, por: (POR as readonly string[]).includes(String(x.por)) ? x.por : "fijo", ...(al ? { alcanza: al } : {}), ...(x.item ? { item: Number(x.item) } : {}) });
  }
  const cfg = await valores("catering_dias_adelante");
  let s: Sol | null = null, q: Propuesta | null = null;
  try {
    const r = await txAcceso({ negocio }, async (c): Promise<Res<{ v: number }>> => {
      s = await leer(c, { negocio }, numero, true);
      if (!s) return NO_EXISTE;
      const cambio = p.tipo === "change";
      if (cambio ? !(s.st === "confirmed" && ["change_req", "change_quote"].includes(s.det ?? "")) : !["pending", "change_proposed"].includes(s.st)) return CAMBIO;
      // Mientras se cobra el resto no se cambia el total.
      if (cambio && (await c.query(`select 1 from offsession_charges where kind = 'catering' and ref_id = $1 and status = 'pending'`, [s.id])).rowCount) return no("Se está cobrando el resto de este evento. Vuelve a mirar en unos minutos.", "This event’s balance is being charged. Check again in a few minutes.");
      const h = (await c.query<{ hoy: string; tope: string }>(`select (now() at time zone $1)::date::text as hoy, ((now() at time zone $1)::date + $2::int)::text as tope`, [s.tz, cfg.catering_dias_adelante])).rows[0]!;
      const ymd = p.fecha == null ? s.ymd : String(p.fecha), m = p.m == null ? s.m : ent(p.m, 0, 1425);
      if (!YMD.test(ymd) || m === null || m % 15 !== 0) return no("Elige la fecha y la hora.", "Choose the date and time.");
      if (ymd <= h.hoy || ymd > h.tope) return no("Elige una fecha desde mañana.", "Choose a date from tomorrow on.");
      const tipo = cambio ? "change" : ymd === s.ymd && m === s.m ? "quote" : "alt"; // otra fecha se dice siempre
      const v = (await c.query<{ v: number }>(
        `insert into catering_propuestas (operation_id, version, kind, starts_at, duration_min, party_size, lines, incluye, nota, created_by) values ($1::bigint, 1, $2, ($3::date + make_interval(mins => $4::int)) at time zone $5, $6, $7, $8::jsonb, $9::jsonb, $10, $11::uuid) returning version as v`,
        [s.id, tipo, ymd, m, s.tz, dur, personas, JSON.stringify(lineas), JSON.stringify({ es: inc, en: incEn ?? inc }), nota ?? null, actorId])).rows[0]!.v;
      const Q = await propuestas(c, s.id);
      q = Q[Q.length - 1]!;
      if (cambio) await c.query(`update operations set status_detail = 'change_quote', updated_at = now() where id = $1::bigint`, [s.id]);
      else await c.query(`update operations o set status = 'change_proposed', status_detail = $2, answered_at = coalesce(o.answered_at, now()), respond_by = q.valid_until, total_cents = q.total_cents, deposit_cents = q.deposit_cents, updated_at = now() from catering_propuestas q where o.id = $1::bigint and q.operation_id = o.id and q.version = $3`, [s.id, tipo, v]);
      await ev(c, s.id, cambio ? "change_sent" : "quote_sent", "member", actorId, { es: `Propuesta ${v}: total ${usd(q.total)}, depósito ${usd(q.dep)}`, en: `Proposal ${v}: total ${usd(q.total)}, deposit ${usd(q.dep)}` });
      return { ok: true, v };
    });
    if (!r.ok) return r;
    const z = s as unknown as Sol, w = q as unknown as Propuesta;
    await alCliente(z, w.kind === "change" ? "cat_cambio" : w.kind === "alt" ? "cat_otra_fecha" : "cat_propuesta",
      { dia: { es: diaEvp(w.ymd, true), en: diaEvp(w.ymd, false) }, hora: horaL(w.m), personas: String(w.p), total: usd(w.total), hasta: cuando(w.vence, z.tz) }, `cat_propuesta:${numero}:${w.v}`);
    return r;
  } catch (e) { const r = deLaBase(e); if (r) return r; throw e; }
}
/* «No puedo»: a la solicitud entera, o solo al cambio (el evento sigue como estaba). */
export async function noPuedoCatering(negocio: string, numero: string, actorId: string, motivo: string): Promise<Res> {
  if (!NUM_CAT.test(String(numero))) return NO_EXISTE;
  const t = notaLinea(motivo, 200);
  if (!t.ok) return t;
  if ((t.nota ?? "").length < 3) return no("Escribe el motivo: se lo decimos a la persona.", "Write the reason: we tell the customer.");
  let s: Sol | null = null;
  const r = await txAcceso({ negocio }, async (c): Promise<Res> => {
    s = await leer(c, { negocio }, numero, true);
    if (!s) return NO_EXISTE;
    if (s.st === "confirmed" && ["change_req", "change_quote"].includes(s.det ?? "")) {
      await c.query(`update operations set status_detail = null, updated_at = now() where id = $1::bigint`, [s.id]);
      await ev(c, s.id, "change_declined", "member", actorId, { es: `No puede hacer el cambio: ${t.nota}`, en: `Can’t make the change: ${t.nota}` });
      return { ok: true };
    }
    if (!["pending", "change_proposed"].includes(s.st)) return CAMBIO;
    await c.query(`update operations set status = 'declined', status_detail = 'negocio', answered_at = coalesce(answered_at, now()), respond_by = null, details = details || jsonb_build_object('motivo', $2::text), updated_at = now() where id = $1::bigint`, [s.id, t.nota]);
    await ev(c, s.id, "declined", "member", actorId, { es: `No puede: ${t.nota}`, en: `Can’t do it: ${t.nota}` });
    return { ok: true };
  });
  if (r.ok && s) { const z = s as Sol, c = z.st === "confirmed"; await alCliente(z, c ? "cat_cambio_no" : "cat_no", { motivo: t.nota! }, c ? `cat_cambio_no:${numero}:${Date.now()}` : undefined); }
  return r;
}
export async function cancelarCateringNegocio(negocio: string, numero: string, actorId: string, motivo: string, pagar: boolean): Promise<Res> {
  if (!NUM_CAT.test(String(numero))) return NO_EXISTE;
  const o = (await qAcceso<ConDinero>({ negocio }, `select o.status, case when catering_pagado(o.id) > 0 then case when exists (select 1 from payments p where p.operation_id = o.id and p.status in ('captured', 'partially_refunded')) then 'captured' else 'held' end end as pay from operations o join catering_eventos e on e.operation_id = o.id where o.number = $1 and o.business_id = $2`, [numero, negocio])).rows[0];
  if (!o) return NO_EXISTE;
  const sinPermiso = faltaCobros(o, pagar); if (sinPermiso) return sinPermiso;
  const t = notaLinea(motivo, 200);
  if (!t.ok) return t;
  if ((t.nota ?? "").length < 3) return no("Escribe el motivo: se lo decimos a la persona.", "Write the reason: we tell the customer.");
  const r = await cerrarCatering(numero, { por: "negocio", negocio, actorId, motivo: t.nota! });
  return r.ok ? { ok: true } : r;
}

/* C19 · Quién va a la casa: alguien de su equipo, con su nombre y su foto (lo exige la base). La persona se entera, y si cambia, también. */
export async function quienVa(negocio: string, numero: string, actorId: string, miembro: string): Promise<Res> {
  if (!NUM_CAT.test(String(numero)) || !/^[0-9a-f-]{36}$/.test(String(miembro))) return NO_EXISTE;
  let v: { s: Sol; va: string } | null = null;
  try {
    const r = await txAcceso({ negocio }, async (c): Promise<Res> => {
      const s = await leer(c, { negocio }, numero, true);
      if (!s) return NO_EXISTE;
      if (s.st !== "confirmed" || s.paso || !["chef", "barra"].includes(s.clase)) return CAMBIO;
      if (!(await c.query(`update catering_eventos set va_member_id = $2::uuid where operation_id = $1::bigint and va_member_id is distinct from $2::uuid`, [s.id, miembro])).rowCount) return { ok: true };
      await c.query(`update operations set details = details - 'quien_pedido' where id = $1::bigint and details ? 'quien_pedido'`, [s.id]); // si luego sale del equipo, se vuelve a pedir
      v = { s, va: (await c.query<{ n: string }>(`select display_name as n from business_members where id = $1::uuid and business_id = $2`, [miembro, negocio])).rows[0]!.n };
      await ev(c, s.id, "assigned", "member", actorId, { es: `Va ${v.va}`, en: `${v.va} is going` });
      return { ok: true };
    });
    if (r.ok && v) await alCliente((v as { s: Sol }).s, "cat_quien", { va: (v as { va: string }).va }, `cat_quien:${numero}:${miembro}`);
    return r;
  } catch (e) { const r = deLaBase(e); if (r) return r; throw e; }
}

/* ── Leer ── */
export type FilaCatering = { numero: string; st: string; det: string | null; clase: Clase; cliente: string | null; ymd: string; m: number; personas: number; zona: string; millas: number | null; total: number; resto: string; contesta: boolean };
export async function listaCatering(negocio: string): Promise<FilaCatering[]> {
  return (await qAcceso<FilaCatering>({ negocio },
    `select o.number as numero, o.status as st, o.status_detail as det, e.clase, nullif(u.first_name, '') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') as cliente, (o.scheduled_at at time zone c.timezone)::date::text as ymd,
            (extract(hour from o.scheduled_at at time zone c.timezone) * 60 + extract(minute from o.scheduled_at at time zone c.timezone))::int as m, o.party_size as personas, e.zona, e.millas::float as millas, coalesce(o.total_cents, 0) as total, e.resto,
            (o.status = 'pending' or coalesce(o.status_detail, '') in ('counter', 'change_req')) as contesta
       from operations o join catering_eventos e on e.operation_id = o.id join cities c on c.id = o.city_id join users u on u.id = o.user_id
      where o.business_id = $1 and o.kind = 'private_event' and o.status in ('pending', 'change_proposed', 'confirmed') order by contesta desc, o.scheduled_at, o.id limit 60`, [negocio])).rows;
}
/* Cuántas esperan que el negocio conteste (el número del menú). */
export async function esperanCatering(negocio: string): Promise<number> {
  return (await qAcceso<{ n: number }>({ negocio }, `select count(*)::int as n from operations o join catering_eventos e on e.operation_id = o.id where o.business_id = $1 and (o.status = 'pending' or o.status in ('change_proposed', 'confirmed') and o.status_detail in ('counter', 'change_req'))`, [negocio])).rows[0]?.n ?? 0;
}
export type PanelCatering = { s: Omit<Sol, "id" | "uid" | "pm" | "pagado" | "retenido">; presupuesto: number | null; platos: Bi[]; propuestas: Propuesta[]; pideCambio: { personas: number | null; ymd: string | null; m: number | null } | null;
  /* null: la base no lo deja leer (antes de pagar el depósito, o ya terminó). */ lugar: { calle: string; apto: string | null; ciudad: string; zip: string; instrucciones: string | null } | null; alergias: { alergenos: string[]; nota: string | null } | null; nota: string | null;
  hilo: string | null; historial: { at: string; kind: string; note: Bi | null }[]; /* C19 · quién va (chef y barra) */ va: string | null; cobro: { pagado: number; retenido: boolean; devolucion: { camino: number; fallida: number } } | null; motivo: string | null };
/* cobros: si quien mira lleva «Cobros» (S-148). Sin eso no viaja nada de lo que pasó con el dinero; lo acordado sí. */
export async function panelCatering(negocio: string, numero: string, cobros: boolean): Promise<PanelCatering | null> {
  if (!NUM_CAT.test(String(numero))) return null;
  if (await yaEraDeOtro(negocio, numero)) return null;
  const v = await txAcceso({ negocio }, async (c) => {
    const s = await leer(c, { negocio }, numero);
    if (!s) return null;
    const Q = await propuestas(c, s.id), solo = soloLectura();
    const x = (await c.query<{ pres: number | null; platos: Bi[] | null; motivo: string | null; hilo: string | null; lugar: PanelCatering["lugar"]; al: string[] | null; an: string | null; nota: string | null; hay: boolean; va: string | null }>(
      `select e.presupuesto_cents as pres, o.details->'platos' as platos, o.details->>'motivo' as motivo, (select t.id::text from chat_threads t where t.user_id = o.user_id and t.business_id = o.business_id limit 1) as hilo,
              case when $2::boolean then null else (select jsonb_build_object('calle', l.calle, 'apto', l.apto, 'ciudad', l.ciudad, 'zip', l.zip, 'instrucciones', l.instrucciones) from catering_lugar l where l.operation_id = o.id and l.vaciado_at is null) end as lugar,
              case when $2::boolean then null else d.alergenos end as al, case when $2::boolean then null else d.alergia_nota end as an, case when $2::boolean then null else d.nota end as nota, d.operation_id is not null and d.vaciado_at is null and not $2::boolean as hay, (select m.id::text from business_members m where m.id = e.va_member_id and m.status = 'active' and m.removed_at is null) as va
         from operations o join catering_eventos e on e.operation_id = o.id left join catering_datos d on d.operation_id = o.id where o.id = $1::bigint`, [s.id, solo])).rows[0]!;
    const k = (await c.query<{ personas: number | null; ymd: string | null; m: number | null }>(`select party_size as personas, (starts_at at time zone $2)::date::text as ymd, (extract(hour from starts_at at time zone $2) * 60 + extract(minute from starts_at at time zone $2))::int as m from catering_cambios where operation_id = $1::bigint order by id desc limit 1`, [s.id, s.tz])).rows[0] ?? null;
    const H = (await c.query<{ at: string; kind: string; note: Bi | null }>(`select to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, kind, note from operation_events where operation_id = $1::bigint order by id limit 200`, [s.id])).rows;
    return { s, Q, x, k, H };
  });
  if (!v) return null;
  const { s, Q, x, k, H } = v, { id, uid: _u, pm: _p, pagado, retenido, ...fuera } = s;
  return { s: fuera, presupuesto: x.pres, platos: x.platos ?? [], propuestas: Q, pideCambio: ["counter", "change_req"].includes(s.det ?? "") ? k : null, lugar: x.lugar, alergias: x.hay ? { alergenos: x.al ?? [], nota: x.an } : null, nota: x.nota, hilo: x.hilo, va: x.va,
    historial: cobros ? H : historialSinCobros(H), cobro: cobros ? { pagado, retenido, devolucion: s.st === "cancelled" ? await devolucionesDe(id) : { camino: 0, fallida: 0 } } : null, motivo: x.motivo };
}
