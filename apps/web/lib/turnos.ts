import "server-only";
import { avisar } from "./avisos";
import { qAcceso, txAcceso } from "./acceso-db";
import { db } from "./db";
import { soloLectura } from "./vista-equipo";
import { aLaHora, apodoOk, CADA_MIN, PERSONAS_MAX, type CupoCfg, type DiaTurnos, type MiTurno, type PanelTurnos, type PuedoVolver, type TurnoDeHoy } from "./turnos-comun";

/* Iglesias, Ig-6 · Turnos para la ayuda de un lugar (decisión GV 2). La base manda: 1025 (tablas y quién las lee) y 1026 (las puertas).
   - La persona lee lo suyo con su acceso; el negocio NUNCA lee aid_turns: pide por las funciones aid_*, que solo contestan lo de hoy.
   - Nada de un turno llega a un registro: ni el error de la base (un choque del índice trae la llave en su detalle), ni quién, ni dónde. Solo el código.
   - Lo que hace la persona no se audita; lo del personal sí, sin el turno ni el apodo. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, YMD = /^\d{4}-\d{2}-\d{2}$/;
async function callado<T>(que: string, fn: () => Promise<T>, si: T): Promise<T> {
  try { return await fn(); } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    console.error(`[turnos] ${que}: ${typeof code === "string" && /^[0-9A-Z]{5}$/.test(code) ? code : "error"}`);
    return si;
  }
}
const juntar = (F: { ymd: string; hora: number; quedan: number }[]): DiaTurnos[] => {
  const m = new Map<string, DiaTurnos>();
  for (const f of F) { const d = m.get(f.ymd) ?? { ymd: f.ymd, horas: [] }; d.horas.push({ min: f.hora, quedan: f.quedan }); m.set(f.ymd, d); }
  return [...m.values()];
};

/* ── Público: qué horas hay y cuántos quedan, sin personas. Vacío si está apagado o el lugar no da turnos. ── */
export async function cuposDe(negocio: string): Promise<DiaTurnos[]> {
  return juntar((await db().query<{ ymd: string; hora: number; quedan: number }>(
    `select g.d::text as ymd, c.hora, c.quedan from businesses b cross join lateral (select hoy_en_ciudad(b.city_id) + n as d from generate_series(0, 7) n) g
       cross join lateral aid_cupos(b.id, g.d) c where b.id = $1 and b.status = 'active' and b.category_id = 'NEG-FE' order by g.d, c.hora`, [negocio])).rows);
}
export async function daTurnos(negocio: string): Promise<boolean> {
  return (await db().query<{ si: boolean }>(
    `select exists (select 1 from aid_slots s join aid_times t on t.id = s.aid_time_id and t.removed_at is null join businesses b on b.id = s.business_id
       where s.business_id = $1 and s.active and b.status = 'active' and flag_en_ciudad('iglesias.turnos', b.city_id)) as si`, [negocio])).rows[0]!.si;
}

/** ¿Le sale «Turnos» en Más? A quien lleva «Lo que vendes» o tiene el permiso de la lista; nunca en la vista del equipo. */
export async function abreTurnos(negocio: string, miembro: string, cat: boolean): Promise<boolean> {
  if (soloLectura()) return false;
  return (await db().query<{ si: boolean }>(
    `select exists (select 1 from businesses b join business_members m on m.business_id = b.id where b.id = $1 and b.status = 'active' and flag_en_ciudad('iglesias.turnos', b.city_id)
        and m.user_id = $2 and m.status = 'active' and m.panel_off_at is null and ($3 or m.aid_list)) as si`, [negocio, miembro, cat])).rows[0]!.si;
}

/* ── La persona ── */
export async function apartarTurno(usuario: string, x: { negocio: string; ymd: string; min: number; apodo: string; cuantos: number }): Promise<string> {
  const apodo = String(x.apodo ?? "").replace(/\s+/g, " ").trim(), min = Number(x.min), n = Number(x.cuantos);
  if (typeof x.negocio !== "string" || x.negocio.length > 80 || !YMD.test(String(x.ymd)) || Number.isNaN(Date.parse(x.ymd))) return "fecha";
  if (!apodoOk(apodo)) return "apodo";
  if (!Number.isInteger(n) || n < 1 || n > PERSONAS_MAX) return "personas";
  if (!Number.isInteger(min) || min < 0 || min > 1439) return "cerrado";
  return callado("apartar", async () => (await txAcceso({ usuario }, (c) => c.query<{ r: string }>(`select aid_turno_apartar($1, $2, $3::date, $4, $5, $6) as r`, [usuario, x.negocio, x.ymd, min, apodo, n]))).rows[0]!.r, "no");
}
export async function cancelarTurno(usuario: string, id: string): Promise<boolean> {
  if (!UUID.test(id)) return false;
  return callado("cancelar", async () => (await txAcceso({ usuario }, (c) => c.query<{ r: boolean }>(`select aid_turno_cancelar($1, $2) as r`, [usuario, id]))).rows[0]!.r, false);
}
export async function misTurnos(usuario: string): Promise<{ turnos: MiTurno[]; volver: PuedoVolver[] }> {
  if (soloLectura()) return { turnos: [], volver: [] };
  const [T, V] = await Promise.all([
    qAcceso<MiTurno>({ usuario }, `select t.id::text, t.business_id as negocio, b.name as nombre, case when b.works_from_home then null else b.address end as direccion, t.on_date::text as ymd, t.at_min::int as min, t.nick as apodo, t.people::int as cuantos,
        case when t.status = 'vivo' and now() >= aid_inicio(t.city_id, t.on_date, t.at_min) + interval '20 minutes' then 'vencido' else t.status end as estado
       from aid_turns t join businesses b on b.id = t.business_id where t.user_id = $1 order by (t.status = 'vivo') desc, t.on_date desc, t.at_min desc limit 30`, [usuario]),
    qAcceso<PuedoVolver>({ usuario }, `select a.business_id as negocio, b.name as nombre, case when a.again_on > hoy_en_ciudad(a.city_id) then a.again_on::text end as vuelve, coalesce(a.priority_until > now(), false) as primero
       from aid_turn_again a join businesses b on b.id = a.business_id where a.user_id = $1 and (a.again_on > hoy_en_ciudad(a.city_id) or a.priority_until > now()) order by b.name limit 30`, [usuario]),
  ]);
  return { turnos: T.rows, volver: V.rows };
}

/* ── El panel ── (la lista nunca viene aquí: se pide aparte, y pedirla queda anotado) */
export async function panelTurnos(negocio: string, miembro: string, dueno: boolean): Promise<PanelTurnos | null> {
  if (soloLectura()) return null;
  const b = (await db().query<{ id: string; nombre: string; hoy: string; mia: boolean }>(
    `select b.id, b.name as nombre, hoy_en_ciudad(b.city_id)::text as hoy, coalesce((select bool_or(m.aid_list) from business_members m where m.business_id = b.id and m.user_id = $2 and m.status = 'active' and m.panel_off_at is null), false) as mia
       from businesses b where b.id = $1 and b.status = 'active' and b.category_id = 'NEG-FE' and flag_en_ciudad('iglesias.turnos', b.city_id)
        and not exists (select 1 from staff_members s where s.user_id = $2 and s.status = 'active')`, [negocio, miembro])).rows[0];
  if (!b) return null;
  const [C, D, E, A, M] = await Promise.all([
    db().query<CupoCfg>(`select t.id::text, t.dow::int, t.start_min::int as min, t.end_min::int as fin, coalesce(s.slot_min, 30)::int as cada, coalesce(s.per_hour * s.slot_min / 60, 6)::int as por, coalesce(s.active, false) as on
        from aid_times t left join aid_slots s on s.aid_time_id = t.id where t.business_id = $1 and t.what = 'despensa' and t.removed_at is null order by t.dow, t.start_min`, [negocio]),
    cuposDe(negocio),
    db().query<{ ymd: string; estado: "cerrado" | "acabo" }>(`select on_date::text as ymd, state as estado from aid_day_state where business_id = $1 and on_date between $2::date and $2::date + 7 and state <> 'abierto'`, [negocio, b.hoy]),
    db().query<{ min: number; quedan: number }>(`select hora as min, quedan from aid_cupos($1, $2::date, true)`, [negocio, b.hoy]),
    dueno ? db().query<{ id: string; nombre: string; lista: boolean; yo: boolean }>(
      `select m.id::text, coalesce(nullif(trim(m.display_name), ''), nullif(trim(u.first_name), ''), '—') as nombre, m.aid_list as lista, m.user_id = $2 as yo from business_members m join users u on u.id = m.user_id
        where m.business_id = $1 and m.status = 'active' and m.panel_off_at is null order by (m.user_id = $2) desc, 2 limit 50`, [negocio, miembro]) : { rows: [] },
  ]);
  const est = new Map(E.rows.map((x) => [x.ymd, x.estado])), dias = new Map(D.map((x) => [x.ymd, x]));
  for (const k of est.keys()) if (!dias.has(k)) dias.set(k, { ymd: k, horas: [] });
  return { negocio: { id: b.id, nombre: b.nombre }, hoy: b.hoy, dueno, miLista: b.mia, cupos: C.rows, dias: [...dias.values()].sort((x, y) => (x.ymd < y.ymd ? -1 : 1)).map((x) => ({ ...x, estado: est.get(x.ymd) ?? null })), ahora: A.rows, equipo: M.rows };
}
const auditarTurnos = (c: { query: (q: string, v: unknown[]) => Promise<unknown> }, miembro: string, negocio: string, que: string, after: Record<string, string | number | boolean>) =>
  c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) select 'user', $1, $2, 'business', b.id, b.city_id, $4::jsonb from businesses b where b.id = $3`, [miembro, `turnos.${que}`, negocio, JSON.stringify(after)]);

export async function listaDeHoy(negocio: string, miembro: string, que: "lista" | "imprimir"): Promise<TurnoDeHoy[] | null> {
  if (soloLectura()) return null;
  return callado("lista", () => txAcceso({ usuario: miembro }, async (c) => {
    const L = (await c.query<TurnoDeHoy>(`select turno::text as id, hora as min, apodo, cuantos, estado = 'llego' as llego from aid_turnos_hoy($1, $2, $3)`, [negocio, miembro, que])).rows;
    await auditarTurnos(c, miembro, negocio, que, {});
    return L as TurnoDeHoy[] | null;
  }), null);
}
export async function marcarLlego(negocio: string, miembro: string, turno: string): Promise<string> {
  if (soloLectura() || !UUID.test(turno)) return "no";
  return callado("llego", () => txAcceso({ usuario: miembro }, async (c) => {
    const r = (await c.query<{ r: string }>(`select aid_turno_llego($1, $2, $3) as r`, [negocio, miembro, turno])).rows[0]!.r;
    if (r === "ok") await auditarTurnos(c, miembro, negocio, "llego", {});
    return r;
  }), "no");
}
export async function apuntarEnPuerta(negocio: string, miembro: string, x: { min: number; apodo: string; cuantos: number }): Promise<string> {
  const apodo = String(x.apodo ?? "").replace(/\s+/g, " ").trim(), min = Number(x.min), n = Number(x.cuantos);
  if (soloLectura()) return "no";
  if (!apodoOk(apodo)) return "apodo";
  if (!Number.isInteger(n) || n < 1 || n > PERSONAS_MAX) return "personas";
  if (!Number.isInteger(min) || min < 0 || min > 1439) return "cerrado";
  return callado("apuntar", () => txAcceso({ usuario: miembro }, async (c) => {
    const r = (await c.query<{ r: string }>(`select aid_turno_apuntar($1, $2, $3, $4, $5) as r`, [negocio, miembro, min, apodo, n])).rows[0]!.r;
    if (r === "ok") await auditarTurnos(c, miembro, negocio, "apuntar", {});
    return r;
  }), "no");
}
export async function ponerDia(negocio: string, miembro: string, ymd: string, estado: "cerrado" | "acabo" | "abierto"): Promise<{ avisados: number; sinCuenta: number } | null> {
  if (soloLectura() || !YMD.test(ymd) || !["cerrado", "acabo", "abierto"].includes(estado)) return null;
  return callado("dia", () => txAcceso({ usuario: miembro }, async (c) => {
    const r = (await c.query<{ con: number; sin: number }>(`select con_cuenta as con, sin_cuenta as sin from aid_dia_poner($1, $2, $3::date, $4)`, [negocio, miembro, ymd, estado])).rows[0]!;
    await auditarTurnos(c, miembro, negocio, "dia", { fecha: ymd, estado });
    return { avisados: r.con, sinCuenta: r.sin } as { avisados: number; sinCuenta: number } | null;
  }), null);
}
export async function darLista(negocio: string, dueno: string, fila: string, on: boolean): Promise<boolean> {
  if (soloLectura() || !UUID.test(fila)) return false;
  return callado("permiso", () => txAcceso({ usuario: dueno }, async (c) => {
    const r = (await c.query<{ r: boolean }>(`select aid_lista_permiso($1, $2, $3::uuid, $4) as r`, [negocio, dueno, fila, on === true])).rows[0]!.r;
    if (r) await auditarTurnos(c, dueno, negocio, "permiso", { miembro: fila, on: on === true });
    return r;
  }), false);
}
/* Los cupos de un día de ayuda. Quien llama ya comprobó «Lo que vendes» (accesoPanel cat). Bajar los cupos no quita un turno dado. */
export async function ponerCupos(negocio: string, miembro: string, x: { id: string; cada: number; por: number; on: boolean }): Promise<boolean> {
  const cada = Number(x.cada), por = Number(x.por), hora = (por * 60) / cada;
  if (soloLectura() || !/^\d{1,18}$/.test(String(x.id)) || !(CADA_MIN as readonly number[]).includes(cada) || !Number.isInteger(por) || por < 1 || por > 60 || hora > 240) return false;
  return callado("cupos", () => txAcceso({ usuario: miembro }, async (c) => {
    const r = await c.query(`insert into aid_slots (aid_time_id, business_id, city_id, slot_min, per_hour, active) select t.id, t.business_id, t.city_id, $3, $4, $5 from aid_times t join businesses b on b.id = t.business_id
        where t.id = $1 and t.business_id = $2 and t.what = 'despensa' and t.removed_at is null and b.status = 'active' and flag_en_ciudad('iglesias.turnos', b.city_id)
      on conflict (aid_time_id) do update set slot_min = excluded.slot_min, per_hour = excluded.per_hour, active = excluded.active, updated_at = now()`, [x.id, negocio, cada, hora, x.on === true]);
    if (r.rowCount) await auditarTurnos(c, miembro, negocio, "cupos", { cada, por, on: x.on === true });
    return !!r.rowCount;
  }), false);
}

/* ── El Super Admin: cuántos turnos hubo por día. Nunca de quién, ni de 1 a 4 cuántos; sin totales. ── */
export async function conteoTurnos(negocio: string): Promise<{ ymd: string; n: number | null }[]> {
  return (await db().query<{ ymd: string; n: number | null }>(`select on_date::text as ymd, n from aid_turn_counts where business_id = $1 order by on_date desc limit 14`, [negocio])).rows;
}

/* ── El barrido ── Conteo, purga y los dos avisos, neutros y sin decir de qué negocio son. */
export async function barrerTurnos(): Promise<number> {
  const sistema = "turnos";
  const n = await callado("barrer", async () => (await txAcceso({ sistema }, (c) => c.query<{ n: number }>(`select aid_turnos_barrer() as n`))).rows[0]!.n, 0);
  const A = await callado("avisos", async () => (await txAcceso({ sistema }, (c) => c.query<{ turno: string; usuario: string; que: string; hora: number }>(`select turno::text, usuario::text, que, hora from aid_avisos_tomar()`))).rows, []);
  for (const a of A) {
    const r = a.que === "cambio" ? await avisar(a.usuario, "turno_cambio", {}, { href: "/cuenta/turnos", sinSms: true }) : await avisar(a.usuario, "turno_hora", { hora: aLaHora(a.hora) }, { href: "/cuenta/turnos", sinSms: true });
    if (a.que === "cambio" && r !== false) await callado("aviso", async () => { await txAcceso({ sistema }, (c) => c.query(`select aid_aviso_hecho($1)`, [a.turno])); return true; }, false);
  }
  return n + A.length;
}
