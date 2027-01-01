import { soloCobros } from "./aviso-dinero";
import "server-only";
import type { PoolClient } from "pg";
import { qAcceso, txAcceso, type Acceso } from "./acceso-db";
import * as U from "./barrido-uno";
import type { Bi } from "./catering-comun";
import { alCliente, alNegocio, CAMBIO, leerSuelta, no, type Res } from "./catering-lee";
import { faltaCobros } from "./devolucion-cancelar";
import { usd } from "./dinero-comun";
import { montoVisto } from "./monto-visto";
import { notaLinea } from "./nota-linea";
import { tarjetaParaCobrar } from "./tarjeta-viva";

/* C-8b · El chef de cada semana (C24, docs/diseno/plan/comida-parte-3.md). Aquí no se mueve dinero: cada visita es un evento más (EP-…), sin depósito, y se avisa, se cobra, se cancela y se devuelve
   en lib/catering-cobro.ts. Saltar una visita es cancelarla. Este archivo lleva el plan: nace al aceptar, hace nacer la visita que sigue, se pausa, sigue y termina.
   - El precio de la visita es el que la persona aceptó. Si el impuesto cambia, el plan se pausa y espera su permiso.
   - Pausar o terminar cancela las visitas que todavía no cuestan nada; las que ya se cobraron pasado su plazo se hacen. */
const SIS: Acceso = { sistema: "catering" }, PM = /^pm_[A-Za-z0-9_]{3,200}$/, ID = /^\d{1,18}$/;
const NO_PLAN = no("Ese plan no existe.", "That plan does not exist.");
type Motivo = "persona" | "tarjeta" | "negocio" | "precio" | "equipo";
export type SemanaChef = { id: string; negocio: string; biz: string; cliente: string | null; estado: "activo" | "pausa" | "terminado"; motivo: Motivo | null; total: number; /* lo que costaría hoy, si está en pausa por el precio */ ahora: number | null;
  dow: number; m: number; dur: number; personas: number; proxima: { numero: string; ymd: string; resto: string } | null; tarjeta: { marca: string | null; l4: string | null } | null };
const SEL = `select w.id::text, b.name as negocio, w.business_id as biz, nullif(u.first_name, '') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') as cliente, w.estado, w.motivo, w.total_cents as total, case when w.motivo = 'precio' then chef_visita_total(w.id) end as ahora,
    extract(dow from q.starts_at at time zone c.timezone)::int as dow, (extract(hour from q.starts_at at time zone c.timezone) * 60 + extract(minute from q.starts_at at time zone c.timezone))::int as m, q.duration_min as dur, q.party_size as personas,
    (select jsonb_build_object('numero', o.number, 'ymd', (o.scheduled_at at time zone c.timezone)::date::text, 'resto', e.resto) from catering_eventos e join operations o on o.id = e.operation_id where e.semana_id = w.id and o.status = 'confirmed' and o.scheduled_at > now() order by o.scheduled_at limit 1) as proxima
  from chef_semanas w join businesses b on b.id = w.business_id join cities c on c.id = w.city_id join users u on u.id = w.user_id join catering_propuestas q on q.id = w.propuesta_id`;

/* En la transacción de aceptar (lib/catering.ts): el plan, y esa solicitud como su primera visita. */
export async function naceSemana(c: PoolClient, x: { op: string; propuesta: string; userId: string; biz: string; city: string; pm: string; dia: string }): Promise<void> {
  const w = (await c.query<{ id: string }>(`insert into chef_semanas (origen_id, propuesta_id, user_id, business_id, city_id, total_cents, pm) values ($1::bigint, $2::bigint, $3::uuid, $4, $5, 100, $6) returning id::text`, [x.op, x.propuesta, x.userId, x.biz, x.city, x.pm])).rows[0]!.id; // el total lo pone la base
  await c.query(`update catering_eventos set semana_id = $2::bigint, visita_dia = $3::date where operation_id = $1::bigint`, [x.op, w, x.dia]);
}
/* Aceptado sin cobrar nada hoy: los dos lo saben, una vez (lo repite el barrido si el proceso murió). */
export async function decirSemanal(numero: string): Promise<void> {
  const s = await leerSuelta(numero);
  if (!s?.semana || s.st !== "confirmed") return;
  const a = await alCliente(s, "cat_ok", { dinero: { es: `Va cada semana. Hoy no se cobra nada: ${usd(s.total)} por visita, con aviso antes.`, en: `Every week. Nothing is charged today: ${usd(s.total)} per visit, with notice first.` } });
  const b = await alNegocio(s, "biz_cat_ok", { dinero: soloCobros({ es: ` Va cada semana, ${usd(s.total)} por visita.`, en: ` Every week, ${usd(s.total)} per visit.` }, { es: " Va cada semana.", en: " Every week." }) });
  if (a && b) await qAcceso(SIS, `update operations set details = details || '{"dicho":true}'::jsonb where id = $1::bigint`, [s.id]);
}

/* ── Leer ── */
export async function misSemanasChef(userId: string): Promise<SemanaChef[]> {
  // nosemgrep: tolatino-sql-con-texto-interpolado — SEL es un texto fijo de este archivo
  const L = (await qAcceso<SemanaChef & { pm: string }>({ usuario: userId }, `select z.*, w2.pm, (select jsonb_build_object('marca', t.marca, 'l4', t.l4) from tarjeta_resumen(w2.pm) t) as tarjeta from (${SEL} where w.user_id = $1::uuid) z join chef_semanas w2 on w2.id = z.id::bigint order by (z.estado = 'terminado'), z.id::bigint desc limit 50`, [userId])).rows;
  return L.map(({ pm: _p, cliente: _c, ...x }) => ({ ...x, cliente: null }));
}
export async function semanasChefDe(negocio: string): Promise<Omit<SemanaChef, "tarjeta" | "ahora">[]> {
  // nosemgrep: tolatino-sql-con-texto-interpolado — SEL es un texto fijo de este archivo
  return (await qAcceso<SemanaChef>({ negocio }, `${SEL} where w.business_id = $1 order by (w.estado = 'terminado'), w.id desc limit 60`, [negocio])).rows.map(({ ahora: _a, tarjeta: _t, ...x }) => x);
}

/* ── Las visitas que todavía no cuestan nada se cancelan. Devuelve las que se quedan. ── */
type Por = { por: "cliente"; userId: string } | { por: "negocio"; negocio: string; actorId: string; motivo: string } | { por: "equipo"; actorId: string; motivo: string };
async function soltarVisitas(id: string, x: Por): Promise<string[]> {
  const V = (await qAcceso<{ num: string }>(SIS, `select o.number as num from catering_eventos e join operations o on o.id = e.operation_id where e.semana_id = $1::bigint and o.status = 'confirmed' and o.scheduled_at > now() order by o.scheduled_at`, [id])).rows;
  const K = await import("./catering-cobro"), siguen: string[] = [];
  for (const { num } of V) {
    // Cobrada y pasado su plazo: con visto 0 no se cancela, y se hace. Si para el negocio, vuelve todo.
    const r = await K.cerrarCatering(num, x.por === "cliente" ? { por: "cliente", userId: x.userId, visto: 0 } : x.por === "negocio" ? { por: "negocio", negocio: x.negocio, actorId: x.actorId, motivo: x.motivo } : { por: "equipo", actorId: x.actorId, motivo: x.motivo }).catch(() => null);
    if (!r?.ok) siguen.push(num);
  }
  return siguen;
}
async function pasar(quien: Acceso, id: string, de: string[], a: "pausa" | "terminado", motivo: Motivo, extra?: (c: PoolClient) => Promise<unknown>): Promise<boolean> {
  return txAcceso(quien, async (c) => {
    const u = "usuario" in quien ? quien.usuario : null, n = "negocio" in quien ? quien.negocio : null;
    const r = await c.query(`update chef_semanas set estado = $3, motivo = $4 where id = $1::bigint and estado = any($2::text[]) and ($5::uuid is null or user_id = $5::uuid) and ($6::text is null or business_id = $6)`, [id, de, a, motivo, u, n]);
    if (r.rowCount) await extra?.(c);
    return !!r.rowCount;
  });
}

/* ── La persona ── */
export async function pausarSemanaChef(userId: string, id: string): Promise<Res<{ siguen: string[] }>> {
  if (!ID.test(String(id))) return NO_PLAN;
  if (!(await pasar({ usuario: userId }, id, ["activo"], "pausa", "persona"))) return CAMBIO;
  const siguen = await soltarVisitas(id, { por: "cliente", userId });
  await decirPlan(id);
  return { ok: true, siguen };
}
export async function terminarSemanaChef(userId: string, id: string): Promise<Res<{ siguen: string[] }>> {
  if (!ID.test(String(id))) return NO_PLAN;
  if (!(await pasar({ usuario: userId }, id, ["activo", "pausa"], "terminado", "persona"))) return CAMBIO;
  const siguen = await soltarVisitas(id, { por: "cliente", userId });
  await decirPlan(id);
  return { ok: true, siguen };
}
/* Sigue, con el precio que la persona tiene a la vista y su permiso de nuevo. Sirve para la pausa suya, la de la tarjeta, la del negocio que volvió y la del precio que cambió. */
export async function seguirSemanaChef(userId: string, id: string, x: { pm: string; visto: number; autoriza: boolean }): Promise<Res> {
  if (!ID.test(String(id))) return NO_PLAN;
  if (typeof x?.pm !== "string" || !PM.test(x.pm)) return no("Elige la tarjeta con que pagas.", "Choose the card you pay with.", { tarjeta: true });
  const tv = await tarjetaParaCobrar(userId, x.pm);
  if (!tv.ok) return { ok: false, msg: tv.mensaje, tarjeta: true };
  const r = await txAcceso({ usuario: userId }, async (c): Promise<Res> => {
    const w = (await c.query<{ estado: string; motivo: Motivo | null; total: number | null; puede: boolean }>(
      `select w.estado, w.motivo, chef_visita_total(w.id) as total, flag_en_ciudad('comida.chef', w.city_id) and catering_permiso(w.business_id, 'chef') and exists (select 1 from catering_ajustes a where a.business_id = w.business_id and a.clase = 'chef' and a.activo and a.cada_semana) as puede
         from chef_semanas w where w.id = $1::bigint and w.user_id = $2::uuid for update of w`, [id, userId])).rows[0];
    if (!w) return NO_PLAN;
    if (w.estado !== "pausa") return CAMBIO;
    if (w.motivo === "equipo") return no("To’Latino pausó este plan. Escríbenos por Ayuda.", "To’Latino put this plan on hold. Write to us in Help.");
    if (!w.puede || w.total === null) return no("El negocio no ofrece visitas cada semana ahora.", "The business isn’t offering weekly visits right now.");
    const v = montoVisto({ total: x.visto }, { total: w.total });
    if (!v.vale) return { ok: false, msg: v.msg, cambio: true };
    if (x.autoriza !== true) return no(`Falta tu permiso para cobrar ${usd(w.total)} por cada visita.`, `We need your permission to charge ${usd(w.total)} for each visit.`);
    await c.query(`update chef_semanas set estado = 'activo', motivo = null, total_cents = $2, pm = $3, autorizo_at = clock_timestamp() where id = $1::bigint`, [id, w.total, x.pm]);
    return { ok: true };
  });
  if (r.ok) await nacer(id);
  return r;
}
/* Otra tarjeta para las visitas que siguen, las que ya están en la lista incluidas. */
export async function tarjetaSemanaChef(userId: string, id: string, pm: string, de: string | null = null): Promise<Res> {
  if (!ID.test(String(id))) return NO_PLAN;
  if (typeof pm !== "string" || !PM.test(pm)) return no("Elige una tarjeta.", "Choose a card.", { tarjeta: true });
  const tv = await tarjetaParaCobrar(userId, pm);
  if (!tv.ok) return { ok: false, msg: tv.mensaje, tarjeta: true };
  if (!(await qAcceso({ usuario: userId }, `update chef_semanas set pm = $3, autorizo_at = clock_timestamp() where id = $1::bigint and user_id = $2::uuid and estado <> 'terminado' and ($4::text is null or pm = $4)`, [id, userId, pm, de])).rowCount) return CAMBIO;
  const V = (await qAcceso<{ num: string }>({ usuario: userId }, `select o.number as num from catering_eventos e join operations o on o.id = e.operation_id where e.semana_id = $1::bigint and o.user_id = $2::uuid and o.status = 'confirmed' and e.resto in ('por_cobrar', 'fallo') order by o.id`, [id, userId])).rows;
  const K = await import("./catering-cobro");
  for (const { num } of V) await K.cambiarTarjetaCatering(userId, num, pm);
  return { ok: true };
}

/* ── El negocio y el equipo ── Terminar cancela todas las visitas que faltan y devuelve lo cobrado. pagar: si quien toca lleva «Cobros». */
export async function terminarSemanaNegocio(negocio: string, id: string, actorId: string, motivo: string, pagar: boolean): Promise<Res> {
  if (!ID.test(String(id))) return NO_PLAN;
  const t = notaLinea(motivo, 200);
  if (!t.ok) return t;
  if ((t.nota ?? "").length < 3) return no("Escribe el motivo: se lo decimos a la persona.", "Write the reason: we tell the customer.");
  const pagadas = (await qAcceso(({ negocio }), `select 1 from catering_eventos e join operations o on o.id = e.operation_id where e.semana_id = $1::bigint and o.business_id = $2 and o.status = 'confirmed' and o.scheduled_at > now() and catering_pagado(o.id) > 0 limit 1`, [id, negocio])).rowCount;
  const falta = faltaCobros({ status: "confirmed", pay: pagadas ? "captured" : null }, pagar);
  if (falta) return falta;
  if (!(await pasar({ negocio }, id, ["activo", "pausa"], "terminado", "negocio"))) return CAMBIO;
  await soltarVisitas(id, { por: "negocio", negocio, actorId, motivo: t.nota! });
  await decirPlan(id);
  return { ok: true };
}
/* La llama lib/catering-equipo.ts, que ya miró permiso, ciudad, motivo y que no sea suyo. anota: la auditoría, en la misma transacción. */
export async function pausarSemanaEquipo(id: string, x: { actorId: string; motivo: string; anota: (c: PoolClient) => Promise<unknown> }): Promise<Res> {
  if (!(await pasar(SIS, id, ["activo", "pausa"], "pausa", "equipo", x.anota))) return CAMBIO;
  await soltarVisitas(id, { por: "equipo", actorId: x.actorId, motivo: x.motivo });
  await decirPlan(id);
  return { ok: true };
}
export async function reanudarSemanaEquipo(id: string, anota: (c: PoolClient) => Promise<unknown>): Promise<Res> {
  // Vuelve a manos de la persona: ella decide si sigue, con su permiso y el precio de hoy.
  const si = await txAcceso(SIS, async (c) => { const r = await c.query(`update chef_semanas set motivo = 'persona' where id = $1::bigint and estado = 'pausa' and motivo = 'equipo'`, [id]); if (r.rowCount) await anota(c); return !!r.rowCount; });
  return si ? { ok: true } : CAMBIO;
}

/* ── El reloj ── */
const PORQUE: Record<Motivo, [Bi, Bi]> = {
  persona: [{ es: "Así lo pediste.", en: "You asked for it." }, { es: "Lo pidió la persona.", en: "The customer asked for it." }],
  tarjeta: [{ es: "Tu tarjeta no pasó en dos visitas seguidas. Sigue cuando quieras con otra.", en: "Your card failed for two visits in a row. Resume anytime with another one." }, { es: "La tarjeta no pasó en dos visitas seguidas.", en: "The card failed for two visits in a row." }],
  negocio: [{ es: "El negocio no puede seguir yendo cada semana por ahora.", en: "The business can’t keep coming every week for now." }, { es: "Ahora no ofreces visitas cada semana.", en: "You aren’t offering weekly visits right now." }],
  precio: [{ es: "Cambió el impuesto y la visita cuesta otra cosa. Mira el precio nuevo y acéptalo para seguir.", en: "The tax changed and the visit has a new price. Check it and accept it to continue." }, { es: "Cambió el impuesto; falta que la persona acepte el precio nuevo.", en: "The tax changed; the customer still has to accept the new price." }],
  equipo: [{ es: "Lo pausó To’Latino.", en: "To’Latino put it on hold." }, { es: "Lo pausó To’Latino.", en: "To’Latino put it on hold." }],
};
async function decirPlan(id: string): Promise<void> {
  const w = (await qAcceso<{ num: string; estado: string; motivo: Motivo; vez: string }>(SIS, `select o.number as num, w.estado, w.motivo, extract(epoch from w.updated_at)::bigint::text as vez from chef_semanas w join operations o on o.id = w.origen_id where w.id = $1::bigint and w.estado <> 'activo' and w.dicho_at is null`, [id])).rows[0];
  const s = w ? await leerSuelta(w.num) : null;
  if (!w || !s) return;
  const t = w.estado === "terminado" ? "chef_fin" : "chef_pausa", [cli, neg] = PORQUE[w.motivo];
  const a = await alCliente(s, t, { porque: cli }, `${t}:${id}:${w.vez}`), b = await alNegocio(s, `biz_${t}`, { porque: neg }, `biz_${t}:${id}:${w.vez}`);
  if (a && b) await qAcceso(SIS, `update chef_semanas set dicho_at = now() where id = $1::bigint and dicho_at is null and estado = $2`, [id, w.estado]);
}
async function nacer(id: string): Promise<void> {
  // Una por vuelta: si faltan más, la siguiente vuelta la hace.
  const r = await txAcceso(SIS, async (c) => (await c.query<{ n: string | null }>(`select chef_visita_nace($1::bigint) as n`, [id])).rows[0]!.n);
  if (r?.startsWith("!")) await decirPlan(id);
}
type Pide = (id: string | null, vistos: string[]) => Promise<{ rows: { id: string }[] }>;
const FIN = `and ($1::bigint is null or w.id = $1::bigint) and not (w.id = any($2::bigint[])) order by w.id limit 50`;
const PASOS = {
  sinParte: ((id, v) => qAcceso<{ id: string }>(SIS, `select w.id::text from chef_semanas w where w.estado <> 'terminado' and (negocio_se_fue(w.business_id) or not persona_recibe(w.user_id)) ${FIN}`, [id, v])) as Pide,
  nacer: ((id, v) => qAcceso<{ id: string }>(SIS, `select w.id::text from chef_semanas w where w.estado = 'activo' and (select max(e.visita_dia) from catering_eventos e where e.semana_id = w.id) + 7 <= (now() + interval '9 days')::date + (select q.plazo_dias from catering_propuestas q where q.id = w.propuesta_id) + 3 ${FIN}`, [id, v])) as Pide,
  decir: ((id, v) => qAcceso<{ id: string }>(SIS, `select w.id::text from chef_semanas w where w.estado <> 'activo' and w.dicho_at is null ${FIN}`, [id, v])) as Pide,
  aceptado: ((id, v) => qAcceso<{ id: string }>(SIS, `select w.id::text from chef_semanas w join operations o on o.id = w.origen_id where o.status = 'confirmed' and w.created_at > now() - interval '2 days' and not o.details ? 'dicho' and not exists (select 1 from payments p where p.operation_id = o.id) ${FIN}`, [id, v])) as Pide,
};
/* Cada minuto (lib/barrido.ts). id: solo ese (las pruebas). */
export async function barrerChefSemanas(id: string | null = null): Promise<void> {
  const B = new U.Fallos("chef_semanas");
  const tanda = (k: keyof typeof PASOS, f: (x: { id: string }) => Promise<unknown>) => B.uno(k, () => U.porTandas(B, 50, async (vistos) => (await PASOS[k](id, vistos)).rows, (x) => `${k} ${x.id}`, f, { clave: (x) => x.id }));
  // Se fue el negocio, o la persona borra su cuenta: el plan termina, y lo que todavía no cuesta nada se cancela (si se fue el negocio, vuelve todo).
  await tanda("sinParte", async (x) => {
    const w = (await qAcceso<{ uid: string; neg: boolean }>(SIS, `select user_id::text as uid, negocio_se_fue(business_id) as neg from chef_semanas where id = $1::bigint`, [x.id])).rows[0]!;
    if (!(await pasar(SIS, x.id, ["activo", "pausa"], "terminado", w.neg ? "negocio" : "persona"))) return;
    await soltarVisitas(x.id, { por: "cliente", userId: w.uid });
    await decirPlan(x.id);
  });
  // La visita que sigue: siete días después de la última que nació, saltada o no.
  await tanda("nacer", (x) => nacer(x.id));
  await tanda("decir", (x) => decirPlan(x.id));
  await tanda("aceptado", async (x) => {
    const n = (await qAcceso<{ n: string }>(SIS, `select o.number as n from chef_semanas w join operations o on o.id = w.origen_id where w.id = $1::bigint`, [x.id])).rows[0]?.n;
    if (n) await decirSemanal(n);
  });
  B.fin();
}
