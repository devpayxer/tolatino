import "server-only";
import type { PoolClient } from "pg";
import { citaPaso, type PasoCita, type ResC } from "./citas-flujo";
import { db, tx } from "./db";
import { clienteReservado } from "./equipo-partes";
import { nadieAusente } from "./citas-negocio";
import { avisoAusente, type Ausencia } from "./no-pude-entrar";
import { direccionCita, lugarCita } from "./lugar-auto";
import { trabajoAprobado } from "./trabajo-aprobado";
import { quienCita, PASOS_SUYOS } from "./citas-quien-regla";

/* Equipo E-6 · «Mis citas» (docs/diseno/plan/carril-equipo.md): lo que ve de sus citas quien solo abre las suyas (parte «own»). ÚNICO lector para esa persona: nunca usa el detalle
   del panel (citas-panel.ts), que trae dinero, historial y datos privados. Aquí se escogen una por una las llaves que salen (guardián misCitasSoloLoMio). */
type Bi = { es: string; en: string };
const NUM = /^C-\d{1,10}$/, UUID = /^[0-9a-f-]{36}$/;
/* Las terminadas se ven estos días, ya sin nada del cliente más que su nombre corto. */
const DIAS_TERMINADA = 7;

export type MiFila = { numero: string; who: string; svc: Bi; ymd: string; dia: number; m: number; dur: number; st: "ok" | "road" | "in" | "work" | "est" | "ready" | "done" | "nos" };
export type MiCita = MiFila & {
  viva: boolean; reservado: boolean; pide: Bi[]; aprobado: Bi[] /* HGR-64 · lo que el cliente aprobó, sin precio */; nota: string | null; veh: string | null; tel: string | null; dir: string | null; entrada: string | null;
  pasos: PasoCita[]; desde: number | null; // desde: el minuto del día en que ya se puede marcar (null = ya)
  ausente: { puede: boolean; no: Bi | null; llamo: boolean } | null; // el cliente avisó que no estaría: «No pude entrar» pide la llamada, el motivo y la foto (lib/no-pude-entrar.ts)
};
const COLS = `o.number as numero, trim(coalesce(u.first_name, '') || ' ' || coalesce(left(u.last_name, 1) || '.', '')) as who, coalesce(o.details->'svc', '{"es":"","en":""}'::jsonb) as svc,
  (o.scheduled_at at time zone c.timezone)::date::text as ymd, ((o.scheduled_at at time zone c.timezone)::date - (now() at time zone c.timezone)::date)::int as dia,
  (extract(hour from o.scheduled_at at time zone c.timezone) * 60 + extract(minute from o.scheduled_at at time zone c.timezone))::int as m, coalesce(o.duration_min, 30) as dur,
  case when o.status = 'done' and o.status_detail = 'noshow' then 'nos' when o.status = 'done' then 'done' when o.status_detail in ('live', 'in') then 'in' when o.status_detail in ('road', 'work', 'ready') then o.status_detail
       when o.status_detail in ('est', 'xtra') then 'est' else 'ok' end as st`;
/* La misma regla que quienCita, para una lista: su fila del equipo de hoy, con «own». Quien renta un espacio también: de ese negocio solo abre las suyas. $1 negocio · $2 persona. */
const MIAS = `from operations o join equipo_hoy e on e.member_id = o.member_id and e.business_id = o.business_id and e.user_id = $2::uuid and 'own' = any(e.partes)
  join cities c on c.id = o.city_id join users u on u.id = o.user_id join businesses b on b.id = o.business_id
  where o.business_id = $1 and o.kind = 'appointment' and (o.status = 'confirmed' or (o.status = 'done' and o.done_at > now() - interval '${DIAS_TERMINADA} days'))`;

export async function misCitas(negocio: string, persona: string): Promise<{ vivas: MiFila[]; hechas: MiFila[] }> {
  if (!UUID.test(persona)) return { vivas: [], hechas: [] };
  const [v, h] = await Promise.all([
    db().query<MiFila>(`select ${COLS} ${MIAS} and o.status = 'confirmed' order by o.scheduled_at, o.id limit 200`, [negocio, persona]),
    db().query<MiFila>(`select ${COLS} ${MIAS} and o.status = 'done' order by o.done_at desc, o.id desc limit 50`, [negocio, persona]),
  ]);
  return { vivas: v.rows, hechas: h.rows };
}

/* Qué puede marcar ahora, con el mismo orden que citaPaso (que es quien decide). */
function pasosDe(st: MiFila["st"], rubro: string | null, dom: boolean): PasoCita[] {
  if (rubro !== "auto" && rubro !== "hogar") return st === "ok" ? ["llego"] : [];
  if (st === "ok") return dom ? ["camino", "llegue"] : [];
  if (st === "road") return ["llegue"];
  return st === "in" ? (dom ? ["empezar", "listo", "nadie"] : ["empezar", "listo"]) : st === "work" ? ["listo"] : [];
}

export async function miCita(negocio: string, persona: string, numero: string): Promise<MiCita | null> {
  if (!NUM.test(numero) || !UUID.test(persona)) return null;
  const r = (await db().query<MiFila & { id: string; viva: boolean; cat: string; subs: string[] | null; rubro: string | null; dom: boolean; aviso: Record<string, unknown>; veh: string | null; tel: string | null; nota: string | null; pide: Bi[] | null }>(
    `select ${COLS}, o.id::text, o.status = 'confirmed' as viva, b.category_id as cat, b.subcategory_ids as subs, o.details->>'rubro' as rubro,
            (o.details->>'rubro' = 'hogar' or coalesce(o.details->>'dom' = 'true', false)) as dom, o.details as aviso, case when o.status = 'confirmed' then o.details #>> '{veh,t}' end as veh,
            case when o.status = 'confirmed' then u.phone end as tel, case when o.status = 'confirmed' then o.customer_note end as nota,
            case when o.status = 'confirmed' then (select jsonb_agg(x.n) from (select z->'o' as n from jsonb_array_elements(case when jsonb_typeof(o.details->'opts') = 'array' then o.details->'opts' else '[]' end) z
               union all select z->'name' from jsonb_array_elements(case when jsonb_typeof(o.details->'adds') = 'array' then o.details->'adds' else '[]' end) z) x where jsonb_typeof(x.n) = 'object') end as pide
       ${MIAS} and o.number = $3`, [negocio, persona, numero])).rows[0];
  if (!r) return null;
  // En Doctores, abogados y Niños: ni nota ni lo que pidió. Leer el motivo es otro permiso, que se da aparte.
  const reservado = clienteReservado(r.cat, r.subs), casa = r.viva && r.dom ? await direccionCita(db(), { negocio, opId: r.id }) : null, carro = r.viva && r.dom && r.rubro === "auto" ? await lugarCita(db(), { negocio, opId: r.id }) : null;
  const toca = r.viva ? pasosDe(r.st, r.rubro, r.dom) : [], avisado = toca.includes("nadie") && avisoAusente(r.aviso), ausente = avisado ? await nadieAusente(negocio, r.numero) : null;
  const pasos = avisado && !ausente ? toca.filter((p) => p !== "nadie") : toca;
  return {
    numero: r.numero, who: r.who, svc: r.svc, ymd: r.ymd, dia: r.dia, m: r.m, dur: r.dur, st: r.st, viva: r.viva, reservado, veh: r.veh, tel: r.tel,
    pide: reservado ? [] : (r.pide ?? []).map((x) => ({ es: String(x.es ?? ""), en: String(x.en || x.es || "") })).filter((x) => x.es), aprobado: r.viva && !reservado ? await trabajoAprobado(r.id) : [], nota: reservado ? null : r.nota,
    dir: carro?.exacto ? [carro.texto, carro.ref].filter(Boolean).join(" · ") : casa?.exacto ? casa.dir : null, entrada: casa?.exacto && casa.llave ? casa.entrada : null,
    pasos, ausente, desde: r.st === "ok" && pasos.length ? Math.max(0, r.m - 60) : null,
  };
}

/* Marcar un paso de una cita suya. La regla (¿es suya?, ¿ese paso le toca?) la mira citaPaso dentro de su transacción; aquí solo se corta antes lo que nunca le toca. */
export async function citaMiaPaso(negocio: string, persona: string, numero: string, paso: PasoCita, alGuardar: (c: PoolClient) => Promise<void>, ausencia?: Ausencia | null): Promise<ResC> {
  if (!PASOS_SUYOS.has(paso)) return { ok: false, msg: { es: "Eso lo marca quien lleva «Hoy y pedidos».", en: "Whoever has “Today and orders” marks that." } };
  // «No había nadie» se queda el depósito: el aviso al dueño se apunta dentro de la misma transacción, y si no sale ahora lo manda el barrido.
  const r = await citaPaso(negocio, numero, paso, persona, async (c) => {
    if (paso === "nadie") await c.query(`insert into cita_avisos_cola (operation_id, nadie) select o.id, true from operations o where o.business_id = $1 and o.number = $2 on conflict (operation_id) do update set nadie = true, v = cita_avisos_cola.v + 1`, [negocio, numero]);
    await alGuardar(c);
  }, null, null, paso === "nadie" && ausencia && typeof ausencia === "object" ? ausencia : null);
  if (r.ok && paso === "nadie") await avisarNadie(negocio, numero).catch(() => false);
  return r;
}
/* «No había nadie» se queda el depósito: quien lleva Hoy y el dueño se enteran de quién lo marcó. */
async function avisarNadie(negocio: string, numero: string): Promise<boolean> {
  const x = (await db().query<{ nombre: string; dia: Bi; hm: string }>(
    `select m.display_name as nombre, ${cuando("o.scheduled_at")} from operations o join cities c on c.id = o.city_id join business_members m on m.id = o.member_id where o.business_id = $1 and o.number = $2 and o.kind = 'appointment'`, [negocio, numero])).rows[0];
  return !x || (await import("./avisos")).avisarNegocio(negocio, "biz_cita_nadie", { nombre: x.nombre, dia: x.dia, hora: x.hm }, { href: `/panel/${negocio}/hoy?det=cita:${numero}`, ref: ["appointment", numero], unaVez: `cita_nadie:${numero}` });
}
const cuando = (h: string) => `jsonb_build_object('es', to_char(${h} at time zone c.timezone, 'FMDD/FMMM'), 'en', to_char(${h} at time zone c.timezone, 'FMMM/FMDD')) as dia, to_char(${h} at time zone c.timezone, 'FMHH12:MI AM') as hm`;

/* ── Avisos a quien atiende (barrido) ── compara cómo está la cita con lo último que se le dijo a cada persona (1250). */
type Cola = { op: string; v: number; llave: string; numero: string; negocio: string; estado: string; futura: boolean; hora: string; dia: Bi; hm: string; svc: Bi; cat: string; subs: string[] | null; para: string | null; mid: string | null; sigue: string | null; nadie: boolean };
type Dicho = { uid: string; mid: string; hora: string; dia: Bi; hm: string };
export async function avisarMisCitas(): Promise<number> {
  const L = (await db().query<Cola>(
    `select q.operation_id::text as op, q.v, extract(epoch from q.desde)::text || ':' || q.v as llave, o.number as numero, o.business_id as negocio, o.status as estado, o.scheduled_at > now() as futura, o.scheduled_at::text as hora,
            ${cuando("o.scheduled_at")}, coalesce(o.details->'svc', '{"es":"","en":""}'::jsonb) as svc, b.category_id as cat, b.subcategory_ids as subs, e.user_id::text as para, e.member_id::text as mid,
            (select m.user_id::text from business_members m where m.id = o.member_id) as sigue, q.nadie
       from cita_avisos_cola q join operations o on o.id = q.operation_id join businesses b on b.id = o.business_id join cities c on c.id = o.city_id
       left join equipo_hoy e on e.member_id = o.member_id and 'own' = any(e.partes) order by q.intentos, q.desde limit 200`)).rows;
  let n = 0;
  for (const x of L) try { n += await avisarUna(x); } catch (e) { console.error(`[mis citas] ${x.numero}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); await tropezo(x.op); }
  return n;
}
/* Lo que no sale se vuelve a intentar unas veces; una cita que siempre falla va al final y no tapa a las demás. `desde` no cambia: es parte de la llave, y así lo que ya salió no se repite. */
const tropezo = async (op: string) => { await db().query(`update cita_avisos_cola set intentos = intentos + 1 where operation_id = $1::bigint`, [op]); await db().query(`delete from cita_avisos_cola where operation_id = $1::bigint and intentos >= 5`, [op]); };
async function avisarUna(x: Cola): Promise<number> {
  const { avisar } = await import("./avisos"), D = (await db().query<Dicho>(`select a.user_id::text as uid, a.member_id::text as mid, a.hora::text as hora, ${cuando("a.hora")}
    from cita_avisada a join operations o on o.id = a.operation_id join cities c on c.id = o.city_id where a.operation_id = $1::bigint`, [x.op])).rows;
  // Mientras se propone otra hora la cita sigue siendo suya: se espera a cómo queda. Terminada o ya pasada: no hay nada que decir.
  const espera = x.estado === "pending" || x.estado === "change_proposed", toca = x.estado === "confirmed" && x.futura ? x.para : null, callar = espera || x.estado === "done" || !x.futura;
  const manda = async (uid: string, mid: string, tpl: string, dia: Bi, hm: string, href: string): Promise<boolean> => {
    const t = (await db().query<{ off: boolean; fuera: boolean }>(`select exists (select 1 from member_notif_prefs p where p.member_id = $1::uuid and p.pref = 'citas' and p.off) as off,
      not exists (select 1 from member_notif_prefs p where p.member_id = $1::uuid and p.pref = 'turno' and not p.off) and not equipo_en_turno($1::uuid) as fuera`, [mid])).rows[0]!;
    if (t.off) return true;
    return (await avisar(uid, tpl, { dia, hora: hm, servicio: clienteReservado(x.cat, x.subs) || !x.svc.es ? { es: "Cita", en: "Booking" } : { es: x.svc.es, en: x.svc.en || x.svc.es } },
      { href, ref: ["appointment", x.numero], unaVez: `mia:${x.op}:${x.llave}:${tpl}`, equipo: { member: mid, sms: false, fuera: t.fuera } })) !== false;
  };
  const suya = `/panel/${x.negocio}/citas?det=mia:${x.numero}`, ya = D.find((d) => d.uid === toca);
  let ok = true, n = 0;
  if (x.nadie) ok = await avisarNadie(x.negocio, x.numero);
  // A quien la sigue atendiendo pero ya abre todo (pasó a dueño o a «Hoy y pedidos») no se le dice que salió de su agenda.
  if (!callar) for (const d of D) if (d.uid !== toca && !(x.estado === "confirmed" && d.uid === x.sigue)) { ok = (await manda(d.uid, d.mid, "mi_cita_fuera", d.dia, d.hm, `/panel/${x.negocio}/citas`)) && ok; n++; }
  if (toca && x.mid && ya?.hora !== x.hora) { ok = (await manda(toca, x.mid, ya ? "mi_cita_hora" : "mi_cita_nueva", x.dia, x.hm, suya)) && ok; n++; }
  if (!ok) { await tropezo(x.op); return 0; }
  await tx(async (c) => {
    if (!espera) await c.query(`delete from cita_avisada where operation_id = $1::bigint and user_id is distinct from $2::uuid`, [x.op, toca]);
    if (toca && x.mid) await c.query(`insert into cita_avisada (operation_id, user_id, member_id, hora) values ($1::bigint, $2::uuid, $3::uuid, $4::timestamptz) on conflict (operation_id, user_id) do update set member_id = excluded.member_id, hora = excluded.hora`, [x.op, toca, x.mid, x.hora]);
    // Si cambió otra vez mientras se avisaba, `v` ya es otro y se queda en la cola.
    await c.query(`delete from cita_avisos_cola where operation_id = $1::bigint and v = $2`, [x.op, x.v]);
  });
  return n;
}
export { quienCita, PASOS_SUYOS };
