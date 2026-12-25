import "server-only";
import { SUBS_A_LA_VISTA, CONTROL_OK } from "./visible-publico";
import type { Pool, PoolClient } from "pg";
import { TIPO_SQL } from "./tipo-negocio";
import { db } from "./db";
import type { Bi } from "./inscripciones-comun";
import {
  AYUDA, DIAS_FECHAS_FE, DIAS_REP_MAX, FREQ, NOMBRE_ATAJO, PAISES_REP, atajosDe, ayudaHoyTexto, conHorarios, enlaceTransmision, etaHorarios, kindFeDe, listaAl, listaTexto, llevaDespensa, masDias, minIni, nombreSacro, paisTexto, paisesOk, pideUnHorario, preguntasDe, serviciosPorFecha,
  type AyudaDiaFe, type AyudaHorFe, type FechaFe, type HelpFe, type HerrFe, type HorarioFe, type KindFe, type RespFe, type ServicioFe,
} from "./fe-comun";
import { diasEspeciales, horasDelDia, rangosDia, type Semana } from "./dias-especiales";

/* Iglesias (Fase 4 · bloque 4ia). Plan: docs/diseno/plan/fase4-iglesias-inmuebles-autos.md §2 «0091», §3, §4ia y §5. Diseño: dash2-cat.js
   L488–507 (Horarios y ayuda · La ayuda de hoy · Precios y repatriación), apply L254–267 (tarjeta y filtros), state L179–186.
   - Los horarios son filas de worship_times (los chips del panel son atajos); al menos una misa o un culto (onboarding min 1).
   - Ig-1 (Iglesias completa, GV): lo que la página contesta sale de fe_settings.answers, solo si el lugar lo contestó. «La ayuda de hoy» sale de
     aid_times o, en un lugar de solo ayuda, de su horario con sus días especiales. Ig-4: worship_dates manda sobre la semana en su fecha.
   - «Se acabó por hoy» = out_today_on = hoy en la ciudad: vale solo ese día; el barrido rehace la tarjeta al cambiar el día.
   - El precio total de la funeraria es el del ítem (una sola fuente). Iglesias no cobra nada en la app: ningún depósito (trigger
     items_fe_sin_deposito), el plan de pagos es texto. */
type Q = Pool | PoolClient;
const HOY_SQL = `(now() at time zone ci.timezone)::date`;
const MIXTA_SQL = `exists (select 1 from subcategorias_vivas sm where sm.id = any(b.subcategory_ids) and sm.business_type is distinct from 'tienda')`;
type Fila = { subs: string[]; vista: string[]; tipo: string | null; fv: string[]; ov: string | null; hay: boolean; bil: boolean | null; help: string[] | null; sinid: boolean | null; answers: RespFe | null; confirmado: string | null; transmision: string | null; agot: string | null;
  cat: boolean | null; h24: boolean | null; plan_n: number | null; paises: unknown; al: string | null; hoy: string; ahora: number; cerrado: string | null; caja: boolean; pieza: boolean; turnos: boolean; mixta: boolean };

export async function herramientaFe(negocio: string, c: Q = db()): Promise<HerrFe | null> {
  const b = (await c.query<Fila>(
    `select ${TIPO_SQL()} as tipo, coalesce((select array_agg(sc.name->>'es' order by array_position(b.subcategory_ids, sc.id)) from subcategorias_vivas sc where sc.id = any(b.subcategory_ids)), '{}') as subs,
            coalesce((select array_agg(sc.name->>'es' order by array_position(${SUBS_A_LA_VISTA("b")}, sc.id)) from subcategorias_vivas sc where sc.id = any(${SUBS_A_LA_VISTA("b")})), '{}') as vista, b.filter_values as fv, s.kind_override as ov, s.business_id is not null as hay, s.bil, s.help, s.sinid, s.answers, s.sched_checked_on::text as confirmado, s.stream_url as transmision, s.out_today_on::text as agot, s.catequesis_open as cat,
            s.h24, s.plan_n, s.rep_countries as paises, s.prices_on::text as al, fe_forma_cabe(b.id, 'pcaja') as caja, fe_forma_cabe(b.id, 'pieza') as pieza, ${MIXTA_SQL} as mixta, flag_en_ciudad('iglesias.turnos', b.city_id) as turnos, ${HOY_SQL}::text as hoy,
            (extract(hour from now() at time zone ci.timezone) * 60 + extract(minute from now() at time zone ci.timezone))::int as ahora,
            case when b.temp_closed_until > now() then (b.temp_closed_until at time zone ci.timezone)::date::text end as cerrado
       from businesses b join cities ci on ci.id = b.city_id left join fe_settings s on s.business_id = b.id where b.id = $1 and b.category_id = 'NEG-FE'`, [negocio])).rows[0];
  if (!b) return null;
  // Una tras otra: herramientaFe también corre dentro de la transacción del panel (guardián transaccionEnFila).
  const H = await c.query<HorarioFe>(`select id::text, dow, start_min as min, end_min as fin, label, lang, kind from worship_times where business_id = $1 and removed_at is null order by dow, start_min, worship_times.id`, [negocio]);
  const I = await c.query<{ id: string; name: Bi; k: string | null; cents: number; fe: string | null; vende: boolean; ok: boolean }>(
    `select id::text, name, svc_kind as k, price_cents as cents, svc_attrs->>'fe' as fe, sell and status = 'live' as vende, ${CONTROL_OK("items")} as ok from items
      where business_id = $1 and module = 'svc' and removed_at is null and not is_extra order by sort, items.id`, [negocio]);
  const fv = b.fv ?? [], kind = kindFeDe(b.tipo, b.ov), paises = kind === "fun" ? paisesOk(b.paises) : [], help = (b.help ?? AYUDA.map((a) => a[0]).filter((a) => fv.includes(a))) as HelpFe[];
  const precios = (fe: string) => I.rows.filter((x) => x.fe === fe).map((x) => ({ id: x.id, name: x.name, cents: x.cents, vende: x.vende }));
  const E = conHorarios(kind) ? (await c.query<FechaFe>(
    `select id::text, on_date::text as ymd, mode as modo, start_min as min, end_min as fin, label, lang, kind from worship_dates
      where business_id = $1 and removed_at is null and on_date >= $2::date order by on_date, start_min nulls first, worship_dates.id limit 60`, [negocio, b.hoy])).rows : [];
  // Las vacaciones y lo que cae fuera de la temporada (Horario) también callan los servicios. Un feriado o un día propio, no: suelen cerrar solo la
  // oficina, y en Navidad hay misa; para eso está la fecha especial «ese día no hay».
  const sinCulto = conHorarios(kind) ? (await c.query<{ ymd: string }>(
    `select d::date::text as ymd from generate_series($2::date, $2::date + ${DIAS_FECHAS_FE}, interval '1 day') d
      where exists (select 1 from special_hours v where v.business_id = $1 and v.status = 'active' and v.kind = 'vacation' and v.closed and d::date between v.date_from and v.date_to)
         or (exists (select 1 from special_hours t where t.business_id = $1 and t.status = 'active' and t.kind = 'season')
             and not exists (select 1 from special_hours t where t.business_id = $1 and t.status = 'active' and t.kind = 'season' and d::date between t.date_from and t.date_to))
      order by d`, [negocio, b.hoy])).rows.map((x) => x.ymd) : [];
  const lleva = llevaDespensa({ kind, help }) || help.includes("ropa"), ayudaHor = lleva ? (await c.query<AyudaHorFe>(
    `select id::text, what as que, dow, start_min as min, end_min as fin from aid_times where business_id = $1 and removed_at is null order by what, dow, start_min, aid_times.id`, [negocio])).rows : [];
  // Un horario de una ayuda que el lugar ya apagó no se publica (el panel lo sigue enseñando para poder quitarlo).
  const ayudaViva = ayudaHor.filter((x) => help.includes(x.que) || (kind === "ayuda" && x.que === "despensa"));
  const ayudaDia = lleva ? await diaDeAyuda(c, negocio, kind, ayudaViva, b.hoy) : null;
  return {
    kind, forzado: !!b.ov, subs: b.subs, subsVista: b.vista, horarios: H.rows,
    // Sin fila todavía: lo que dice hoy la página (los tags del prototipo), como state() L183–184.
    bil: b.bil ?? fv.includes("bil"), help, sinid: b.sinid ?? fv.includes("sinid"),
    resp: b.answers ?? (fv.includes("sinid") ? { papeles: "no" } : {}), fechas: E, ayudaHor, ayudaViva, sinCulto, ayudaDia, confirmado: b.confirmado, transmision: b.transmision, cerradoHasta: b.cerrado, ahora: b.ahora,
    agotado: b.agot === b.hoy, catequesis: b.cat ?? true, hayCurso: I.rows.some((x) => x.k === "curso" && x.vende),
    h24: b.h24 ?? fv.includes("24h"), plan: (b.plan_n ?? 0) > 0, paises,
    repatria: paises.length > 0 || b.subs.includes("Repatriación de restos") || I.rows.some((x) => x.vende && /^repatriaci/i.test(x.name.es)),
    repatriaVista: b.vista.includes("Repatriación de restos") || I.rows.some((x) => x.vende && x.ok && /^repatriaci/i.test(x.name.es)),
    totales: precios("tot"), piezas: precios("pieza"), preciosAl: kind === "fun" ? b.al : null, hoy: b.hoy,
    turnos: b.turnos, conCaja: b.caja, conPieza: b.pieza, mixta: b.mixta,
  };
}

/* Cuándo hay ayuda: hoy (con sus horas) y la próxima en dos semanas. Con horario de ayuda propio, ese, menos los días cerrados del lugar; sin él, un lugar
   de solo ayuda usa su horario con sus días especiales. Si no hay nada escrito, «pregunta»: la página no dice que hay. */
const minDe = (t: string) => { const [h, m] = t.split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };
async function diaDeAyuda(c: Q, negocio: string, kind: KindFe, H: AyudaHorFe[], hoy: string): Promise<AyudaDiaFe> {
  const que = kind === "ayuda" || H.some((x) => x.que === "despensa") ? "despensa" : "ropa", L = H.filter((x) => x.que === que);
  if (!L.length && kind !== "ayuda") return { hoy: [], proxima: null, pregunta: true };
  const esp = await diasEspeciales(c, negocio, hoy, 15);
  const S = L.length ? [] : (await c.query<Semana[number]>(`select weekday, open, ranges from business_hours where business_id = $1 and module = '' order by weekday`, [negocio])).rows;
  if (!L.length && !S.some((x) => x.open && x.ranges?.length)) return { hoy: [], proxima: null, pregunta: true };
  const del = (ymd: string): [number, number][] => {
    if (!L.length) return rangosDia(S, esp, ymd).map(([a, b]) => { const x = minDe(a), y = minDe(b); return [x, y > x ? y : y + 1440]; });
    const h = horasDelDia(esp, ymd), dow = new Date(`${ymd}T12:00:00Z`).getUTCDay();
    return h !== null && !h.length ? [] : L.filter((x) => x.dow === dow).map((x) => [x.min, x.fin]);
  };
  const D = del(hoy);
  for (let i = 1; i <= 14; i++) { const ymd = masDias(hoy, i), x = del(ymd)[0]; if (x) return { hoy: D, proxima: { ymd, dias: i, min: x[0], fin: x[1] }, pregunta: false }; }
  return { hoy: D, proxima: null, pregunta: false };
}

/* Los próximos servicios de un lugar, ya resueltos por fecha (la semana, menos los días que no hay, más las fechas especiales). Es la fuente para quien
   necesite decir «cuándo es la próxima misa» fuera de la ficha. `sin` = los días que el lugar
   dijo que no hay. Vacío = el lugar no lleva horarios o no tiene ninguno por delante. */
export async function proximosServiciosFe(negocio: string, o: { dias?: number; max?: number } = {}, c: Q = db()): Promise<{ servicios: ServicioFe[]; sin: { ymd: string; label: Bi }[]; confirmado: string | null }> {
  const h = await herramientaFe(negocio, c);
  if (!h || !conHorarios(h.kind)) return { servicios: [], sin: [], confirmado: null };
  const dias = o.dias ?? DIAS_FECHAS_FE;
  return { servicios: serviciosPorFecha(h.horarios, h.fechas, h.hoy, h.ahora, h.cerradoHasta, dias, h.sinCulto).slice(0, o.max ?? 20),
    sin: h.fechas.filter((x) => x.modo === "sin" && x.ymd <= masDias(h.hoy, dias)).map((x) => ({ ymd: x.ymd, label: x.label })), confirmado: h.confirmado };
}

/* Lo que manda el panel (un toque a la vez). */
export type FeIn = {
  atajo?: { dow: number; min: number; on: boolean }; nuevo?: { dow: number; min: number; fin?: number | null; label: Bi; lang: string; kind: string }; quitar?: string;
  fin?: { id: string; fin: number | null }; confirmar?: boolean; transmision?: string; quitarFecha?: string;
  fecha?: { ymd: string; modo: string; min: number | null; fin?: number | null; label: Bi; lang: string; kind: string };
  ayudaHor?: { que: string; dow: number; min: number; fin: number }; quitarAyudaHor?: string; resp?: { k: string; v: string | null };
  bil?: boolean; ayuda?: { k: string; on: boolean }; agotado?: boolean; catequesis?: boolean;
  h24?: boolean; plan?: boolean; pais?: { p: string; a: number; b: number }; quitarPais?: string; lista?: boolean; precio?: { item: string; cents: number };
};
type R = { ok: true } | { ok: false; es: string; en: string };
const err = (es: string, en: string): R => ({ ok: false, es, en });
const ID = /^\d{1,18}$/;
const txt = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, n) : "");

export async function guardarFe(c: PoolClient, negocio: string, p: FeIn, actor: string): Promise<R> {
  const b = (await c.query<{ city: string }>(`select city_id as city from businesses where id = $1 and category_id = 'NEG-FE' for update`, [negocio])).rows[0];
  if (!b) return err("Esto es para Iglesias.", "This is for churches.");
  const h = (await herramientaFe(negocio, c))!;
  if (h.kind === "tienda") return err("Tu tienda va por contacto: lo que vendes va en Servicios.", "Your store works by contact: what you sell goes in Services.");
  // La primera vez se guarda lo que ya dice la página (para no apagar nada sin querer).
  await c.query(`insert into fe_settings (business_id, city_id, bil, help, sinid, h24, plan_n, updated_by, answers) values ($1, $2, $3, $4, $5, $6, 0, $7, $8::jsonb) on conflict (business_id) do nothing`,
    [negocio, b.city, h.bil, h.help, h.sinid, h.h24, actor, JSON.stringify(h.resp)]);
  // nosemgrep: tolatino-sql-con-texto-interpolado — set() es de esta función y cada llamada pasa columnas fijas; los valores van como $2, $3
  const set = (sql: string, v: unknown[]) => c.query(`update fe_settings set ${sql}, updated_by = $${v.length + 2}, updated_at = now() where business_id = $1`, [negocio, ...v, actor]);
  const quedan = (sin: (x: HorarioFe) => boolean) => h.horarios.filter((x) => !sin(x)).length;
  const MIN1 = h.kind === "misa" ? err("Deja al menos una misa.", "Keep at least one mass.") : err("Deja al menos un culto.", "Keep at least one service.");

  // Tocar los horarios es confirmarlos: la página dice «Actualizado el…» con el día de hoy.
  const confirmado = () => set(`sched_checked_on = $2::date`, [h.hoy]);
  const finOk = (min: number, fin: unknown): number | null | false => { if (fin === null || fin === undefined) return null; const f = Math.round(Number(fin)); return f > min && f <= min + 720 && f % 15 === 0 ? f : false; };
  const FIN = err("La hora de fin va después de empezar, hasta 12 horas.", "The end time goes after the start, up to 12 hours.");

  if (p.atajo !== undefined) {
    if (!conHorarios(h.kind)) return err("Tu tipo de lugar no lleva horarios de la semana.", "Your kind of place has no weekly schedule.");
    const a = atajosDe(h.kind).find((x) => x[2] === Number(p.atajo!.dow) && x[3] === Number(p.atajo!.min));
    if (!a) return err("Ese horario no está en la lista. Escríbelo en «Otro horario».", "That time is not on the list. Add it under “Other time”.");
    const en = (x: HorarioFe) => x.dow === a[2] && x.min === a[3];
    if (p.atajo.on) {
      if (h.horarios.some(en)) return { ok: true };
      const k = h.kind === "misa" ? "misa" : "culto";
      await c.query(`insert into worship_times (business_id, city_id, dow, start_min, label, lang, kind, sort) values ($1, $2, $3, $4, $5::jsonb, 'es', $6, $7) on conflict do nothing`,
        [negocio, b.city, a[2], a[3], JSON.stringify(NOMBRE_ATAJO[k]), k, h.horarios.length]);
      await confirmado(); return { ok: true };
    }
    if (pideUnHorario(h.kind) && !quedan(en)) return MIN1;
    await c.query(`update worship_times set removed_at = now(), updated_at = now() where business_id = $1 and dow = $2 and start_min = $3 and removed_at is null`, [negocio, a[2], a[3]]);
    await confirmado(); return { ok: true };
  }
  if (p.nuevo !== undefined) {
    if (!conHorarios(h.kind)) return err("Tu tipo de lugar no lleva horarios de la semana.", "Your kind of place has no weekly schedule.");
    const n = p.nuevo, dow = Math.round(Number(n?.dow)), min = Math.round(Number(n?.min)), es = txt(n?.label?.es, 40), en = txt(n?.label?.en, 40);
    if (!(dow >= 0 && dow <= 6)) return err("Elige el día.", "Pick the day.");
    if (!(min >= 0 && min <= 1425 && min % 15 === 0)) return err("Elige la hora.", "Pick the time.");
    if (es.length < 2) return err("Escribe el nombre, por ejemplo «Jóvenes».", "Type the name, for example “Youth”.");
    if (!["es", "en", "bil", "otro"].includes(String(n?.lang))) return err("Elige el idioma.", "Pick the language.");
    if (!["misa", "culto", "grupo", "oracion"].includes(String(n?.kind))) return err("Elige qué es.", "Pick what it is.");
    if (h.horarios.length >= 21) return err("Hasta 21 horarios por semana.", "Up to 21 times a week.");
    if (h.horarios.some((x) => x.dow === dow && x.min === min && x.kind === n.kind)) return err("Ya tienes ese horario.", "You already have that time.");
    const fin = finOk(min, n.fin); if (fin === false) return FIN;
    await c.query(`insert into worship_times (business_id, city_id, dow, start_min, end_min, label, lang, kind, sort) values ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9)`,
      [negocio, b.city, dow, min, fin, JSON.stringify({ es, en: en || es }), n.lang, n.kind, h.horarios.length]);
    await confirmado(); return { ok: true };
  }
  if (p.quitar !== undefined) {
    const id = String(p.quitar);
    if (!ID.test(id) || !h.horarios.some((x) => x.id === id)) return err("Ese horario ya no está.", "That time is gone.");
    if (pideUnHorario(h.kind) && !quedan((x) => x.id === id)) return MIN1;
    await c.query(`update worship_times set removed_at = now(), updated_at = now() where id = $1 and business_id = $2 and removed_at is null`, [id, negocio]);
    await confirmado(); return { ok: true };
  }
  if (p.fin !== undefined) {
    const x = h.horarios.find((z) => z.id === String(p.fin?.id));
    if (!x) return err("Ese horario ya no está.", "That time is gone.");
    const fin = finOk(x.min, p.fin.fin); if (fin === false) return FIN;
    await c.query(`update worship_times set end_min = $3, updated_at = now() where id = $1 and business_id = $2 and removed_at is null`, [x.id, negocio, fin]);
    await confirmado(); return { ok: true };
  }
  if (p.confirmar !== undefined) {
    if (!conHorarios(h.kind) || !h.horarios.length) return err("Primero pon tus horarios.", "Add your times first.");
    await confirmado(); return { ok: true };
  }
  // Ig-4 · Lo de una fecha: se suma, reemplaza lo de siempre o dice que ese día no hay.
  if (p.fecha !== undefined) {
    if (!conHorarios(h.kind)) return err("Tu tipo de lugar no lleva horarios de la semana.", "Your kind of place has no weekly schedule.");
    const f = p.fecha, ymd = String(f?.ymd ?? ""), modo = String(f?.modo ?? ""), es = txt(f?.label?.es, 40), en = txt(f?.label?.en, 40);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd) || Number.isNaN(Date.parse(ymd)) || masDias(ymd, 0) !== ymd) return err("Elige el día.", "Pick the day.");
    if (ymd < h.hoy || ymd > masDias(h.hoy, 365)) return err("Elige un día de hoy a un año.", "Pick a day within a year from today.");
    if (!["suma", "solo", "sin"].includes(modo)) return err("Elige qué pasa ese día.", "Pick what happens that day.");
    if (es.length < 2) return err("Escribe el nombre, por ejemplo «Navidad».", "Type the name, for example “Christmas”.");
    if (!["es", "en", "bil", "otro"].includes(String(f?.lang))) return err("Elige el idioma.", "Pick the language.");
    if (!["misa", "culto", "grupo", "oracion"].includes(String(f?.kind))) return err("Elige qué es.", "Pick what it is.");
    const min = modo === "sin" ? null : Math.round(Number(f.min));
    if (min !== null && !(f.min !== null && min >= 0 && min <= 1425 && min % 15 === 0)) return err("Elige la hora.", "Pick the time.");
    const fin = min === null ? null : finOk(min, f.fin); if (fin === false) return FIN;
    if (h.fechas.length >= 40) return err("Hasta 40 fechas por delante. Quita alguna.", "Up to 40 dates ahead. Remove one.");
    const D = h.fechas.filter((x) => x.ymd === ymd);
    if (modo === "sin" ? D.length > 0 : D.some((x) => x.modo === "sin")) return err("Ese día ya tiene otra cosa puesta. Quítala primero.", "That day already has something set. Remove it first.");
    if (D.some((x) => x.min === min && x.kind === f.kind)) return err("Ya tienes esa hora ese día.", "You already have that time that day.");
    await c.query(`insert into worship_dates (business_id, city_id, on_date, mode, start_min, end_min, label, lang, kind) values ($1, $2, $3::date, $4, $5, $6, $7::jsonb, $8, $9)`,
      [negocio, b.city, ymd, modo, min, fin, JSON.stringify({ es, en: en || es }), f.lang, f.kind]);
    await confirmado(); return { ok: true };
  }
  if (p.quitarFecha !== undefined) {
    const id = String(p.quitarFecha);
    if (!ID.test(id) || !h.fechas.some((x) => x.id === id)) return err("Esa fecha ya no está.", "That date is gone.");
    await c.query(`update worship_dates set removed_at = now(), updated_at = now() where id = $1 and business_id = $2 and removed_at is null`, [id, negocio]);
    await confirmado(); return { ok: true };
  }
  if (p.transmision !== undefined) {
    if (!conHorarios(h.kind)) return err("Tu tipo de lugar no lleva transmisión.", "Your kind of place has no livestream.");
    const t = String(p.transmision ?? "").trim(), u = t ? enlaceTransmision(t) : null;
    if (t && !u) return err("Pon el enlace de tu video en YouTube, Facebook, Instagram, TikTok, Twitch o Vimeo. No puede ser una página para dar dinero.", "Use your video link on YouTube, Facebook, Instagram, TikTok, Twitch or Vimeo. It cannot be a page for giving money.");
    await set(`stream_url = $2`, [u]); return { ok: true };
  }
  // S5 · Cuándo se da la ayuda.
  if (p.ayudaHor !== undefined) {
    const x = p.ayudaHor, que = String(x?.que), dow = Math.round(Number(x?.dow)), min = Math.round(Number(x?.min)), fin = Math.round(Number(x?.fin));
    if (!["despensa", "ropa"].includes(que) || !(h.help.includes(que as HelpFe) || (que === "despensa" && llevaDespensa(h)))) return err("Primero marca esa ayuda.", "First turn on that help.");
    if (!(dow >= 0 && dow <= 6)) return err("Elige el día.", "Pick the day.");
    if (!(min >= 0 && min % 15 === 0 && fin > min && fin <= 1440 && fin % 15 === 0)) return err("La hora de fin va después de empezar.", "The end time goes after the start.");
    if (h.ayudaHor.length >= 21) return err("Hasta 21 horarios de ayuda.", "Up to 21 help times.");
    if (h.ayudaHor.some((z) => z.que === que && z.dow === dow && z.min < fin && min < z.fin)) return err("Ese horario se cruza con otro.", "That time overlaps another one.");
    await c.query(`insert into aid_times (business_id, city_id, what, dow, start_min, end_min) values ($1, $2, $3, $4, $5, $6)`, [negocio, b.city, que, dow, min, fin]);
    return { ok: true };
  }
  if (p.quitarAyudaHor !== undefined) {
    const id = String(p.quitarAyudaHor);
    if (!ID.test(id) || !h.ayudaHor.some((x) => x.id === id)) return err("Ese horario ya no está.", "That time is gone.");
    await c.query(`update aid_times set removed_at = now(), updated_at = now() where id = $1 and business_id = $2 and removed_at is null`, [id, negocio]);
    return { ok: true };
  }
  // Ig-1 · Lo que la gente pregunta: solo las preguntas de su tipo y sus opciones; null = sin contestar.
  if (p.resp !== undefined) {
    const q = preguntasDe(h).find((x) => x.k === String(p.resp?.k)), v = p.resp?.v ?? null;
    if (!q) return err("Esa pregunta no es de tu tipo de lugar.", "That question is not for your kind of place.");
    if (v !== null && !q.op.some((o) => o.v === v)) return err("Elige una respuesta.", "Pick an answer.");
    await set(`answers = case when $3::text is null then answers - $2::text else answers || jsonb_build_object($2::text, $3::text) end`, [q.k, v]);
    // Las columnas de antes siguen diciendo lo mismo (la app anterior las lee).
    if (q.k === "papeles") await set(`sinid = $2`, [v === "no"]);
    if (q.k === "freq" && v) await set(`freq = $2`, [v]);
    return { ok: true };
  }
  if (p.bil !== undefined) { await set(`bil = $2`, [p.bil === true]); return { ok: true }; }
  if (p.ayuda !== undefined) {
    const k = String(p.ayuda?.k);
    if (!AYUDA.some((a) => a[0] === k)) return err("Esa ayuda no está en la lista.", "That help is not on the list.");
    const L = p.ayuda.on === true ? [...new Set([...h.help, k])] : h.help.filter((x) => x !== k);
    await set(`help = $2::text[]`, [AYUDA.map((a) => a[0]).filter((a) => L.includes(a))]); return { ok: true };
  }
  if (p.agotado !== undefined) {
    if (!llevaDespensa(h)) return err("«Se acabó por hoy» es de la despensa.", "“Out for today” is for food pantries.");
    // Vale solo hoy (hora de la ciudad): mañana se apaga solo.
    await set(`out_today_on = $2::date`, [p.agotado === true ? h.hoy : null]); return { ok: true };
  }
  if (p.catequesis !== undefined) { if (h.kind !== "misa") return err("El catecismo es de las parroquias.", "Catechism is for parishes."); await set(`catequesis_open = $2`, [p.catequesis === true]); return { ok: true }; }
  if (p.h24 !== undefined) { if (h.kind !== "fun") return err("Esto es para funerarias.", "This is for funeral homes."); await set(`h24 = $2`, [p.h24 === true]); return { ok: true }; }
  if (p.plan !== undefined) { if (h.kind !== "fun") return err("Esto es para funerarias.", "This is for funeral homes.");
    // D5 · Ningún texto fijo promete plazos: lo que la funeraria acuerde va en su papel. Solo se puede apagar.
    if (p.plan === true) return err("El plan de pagos se acuerda con la familia por escrito; la página no lo promete.", "Payment plans are agreed with the family in writing; the page does not promise them.");
    await set(`plan_n = $2`, [0]); return { ok: true }; }
  // Ig-2 · Los países a los que repatría, con los días que tarda cada uno: solo los que ella pone.
  if (p.pais !== undefined) {
    if (h.kind !== "fun") return err("Esto es para funerarias.", "This is for funeral homes.");
    const x = { p: String(p.pais?.p ?? ""), a: Math.round(Number(p.pais?.a)), b: Math.round(Number(p.pais?.b)) };
    if (!Object.hasOwn(PAISES_REP, x.p)) return err("Elige el país.", "Pick the country.");
    if (!(x.a >= 1 && x.b >= x.a && x.b <= DIAS_REP_MAX)) return err(`Pon de 1 a ${DIAS_REP_MAX} días.`, `Set 1 to ${DIAS_REP_MAX} days.`);
    await set(`rep_countries = $2::jsonb`, [JSON.stringify([...h.paises.filter((z) => z.p !== x.p), x])]); return { ok: true };
  }
  if (p.quitarPais !== undefined) {
    if (!h.paises.some((x) => x.p === String(p.quitarPais))) return err("Ese país ya no está.", "That country is gone.");
    await set(`rep_countries = $2::jsonb`, [JSON.stringify(h.paises.filter((x) => x.p !== String(p.quitarPais)))]); return { ok: true };
  }
  // Ig-2 · La lista de precios con fecha: ponerla dice «estos son mis precios hoy»; quitarla, y la página vuelve a «Pregunta el precio».
  if (p.lista !== undefined) {
    if (h.kind !== "fun") return err("Esto es para funerarias.", "This is for funeral homes.");
    if (p.lista === true && !listaAl(h.hoy, [...h.totales, ...h.piezas].filter((x) => x.vende))) return err("Primero pon al menos un precio en Servicios.", "First set at least one price in Services.");
    await set(`prices_on = $2::date`, [p.lista === true ? h.hoy : null]); return { ok: true };
  }
  if (p.precio !== undefined) {
    if (h.kind !== "fun") return err("Esto es para funerarias.", "This is for funeral homes.");
    const it = h.totales.find((x) => x.id === String(p.precio?.item)), v = Math.round(Number(p.precio?.cents));
    if (!it) return err("Ese servicio ya no está.", "That service is gone.");
    if (!(Number.isFinite(v) && v >= 50000 && v <= 3000000 && v % 100 === 0)) return err("El precio total va de $500 a $30,000.", "The total price goes from $500 to $30,000.");
    await c.query(`update items set price_cents = $2, updated_at = now() where id = $1 and business_id = $3 and removed_at is null and svc_attrs->>'fe' = 'tot'`, [it.id, v, negocio]);
    if (it.cents !== v) await tocarLista(c, negocio); // volver a poner el mismo precio no cambia la fecha
    return { ok: true };
  }
  return err("No hay nada que guardar.", "Nothing to save.");
}

/* La fecha de la lista es la del último cambio de precio. Solo si ya hay lista: publicarla la primera vez lo decide la funeraria. */
export async function tocarLista(c: Q, negocio: string) {
  await c.query(`update fe_settings s set prices_on = ${HOY_SQL}, updated_at = now() from businesses b join cities ci on ci.id = b.city_id where s.business_id = $1 and b.id = s.business_id and s.prices_on is not null`, [negocio]);
}
/* De qué familia es lo que se guarda (Ig-2); la usa limpiarFe. Manda la subcategoría del servicio (o la de su sugerido): un sacramento o una ayuda nunca es «tienda», aunque el
   lugar también lo sea. Luego el nombre. Lo demás escrito a mano: el precio de caja si el lugar tiene una subcategoría de tienda y la pieza si la tiene de funeraria. */
export async function familiaFe(c: Q, negocio: string, itemId: string, forma: unknown, nombre: Bi): Promise<KindFe | null> {
  const r = (await c.query<{ tipo: string | null; ov: string | null; sub: KindFe | null; caja: boolean; pieza: boolean; mixta: boolean }>(
    `select ${TIPO_SQL()} as tipo, s.kind_override as ov, fe_tipo_item(b.id, $2::bigint) as sub, fe_forma_cabe(b.id, 'pcaja') as caja, fe_forma_cabe(b.id, 'pieza') as pieza, ${MIXTA_SQL} as mixta
       from businesses b left join fe_settings s on s.business_id = b.id where b.id = $1 and b.category_id = 'NEG-FE'`, [negocio, ID.test(itemId) ? itemId : null])).rows[0];
  if (!r) return null;
  if (r.sub && r.sub !== "tienda" && r.sub !== "fun") return r.sub;
  const s = nombreSacro(nombre), k = kindFeDe(r.tipo, r.ov), conPrecio = forma === "pcaja" || forma === "pieza";
  if (s) return s;
  // Lo que era de la tienda o de la funeraria de un lugar que ya no lo es: sin precio de caja ni pieza; gratis o con donativo, sí.
  if (r.sub) return (r.sub === "tienda" ? r.caja : r.pieza) ? r.sub : conPrecio ? null : r.sub === "fun" ? r.sub : k;
  if (forma === "pcaja" && r.caja) return "tienda";
  if (forma === "pieza" && r.pieza) return "fun";
  return k === "tienda" && (forma === "curso" || forma === "don") && r.mixta ? "sacr" : k; // una tienda que además es iglesia sí abre un curso y sí recibe una ofrenda
}

/* Los filtros de Iglesias que salen de los datos (nunca se editan a mano) y la tarjeta del buscador (apply L254–267). Cada variante
   deriva solo lo suyo; lo demás (catolica, y10, verified, lo de otras variantes) se conserva. */
const DER_HOR = ["misaesp", "bil", "sinid", ...AYUDA.map((a) => a[0])];
const DER_AYU = ["sinid", "ropa"];
const DER_FUN = ["24h", "repatria"];
type Tj = Record<string, Bi>;
const bi = (v: unknown): v is Bi => !!v && typeof v === "object" && typeof (v as Bi).es === "string";

export async function recalcularFiltrosFe(c: Q, negocio: string) {
  const b = (await c.query<{ fv: string[]; ca: Record<string, unknown> | null; hay: boolean; hoy: string }>(
    `select b.filter_values as fv, b.category_attrs as ca, exists (select 1 from fe_settings s where s.business_id = b.id) as hay, ${HOY_SQL}::text as hoy
       from businesses b join cities ci on ci.id = b.city_id where b.id = $1 and b.category_id = 'NEG-FE'`, [negocio])).rows[0];
  if (!b || !b.hay) return;
  const h = (await herramientaFe(negocio, c))!, F = new Set<string>(), ca = b.ca ?? {}, tj0 = (ca.tarjeta && typeof ca.tarjeta === "object" ? ca.tarjeta : {}) as Record<string, unknown>;
  const tj: Tj = {}, extra: Record<string, unknown> = {};
  let DER: string[] = [];
  if (conHorarios(h.kind)) {
    DER = [...DER_HOR, ...(h.horarios.length ? ["esp"] : [])];
    if (h.kind === "misa" && h.horarios.some((x) => x.kind === "misa" && (x.lang === "es" || x.lang === "bil"))) F.add("misaesp");
    if (h.horarios.some((x) => x.lang === "es" || x.lang === "bil")) F.add("esp");
    if (h.bil) F.add("bil");
    for (const a of h.help) F.add(a);
    if (llevaDespensa(h) && h.resp.papeles === "no") F.add("sinid");
    // La tarjeta (apply L256–261): los horarios; el catecismo (parroquia con catecismo), el transporte o los dos idiomas.
    if (h.horarios.length) tj.eta = { es: etaHorarios(h.horarios, true), en: etaHorarios(h.horarios, false) };
    if (h.kind === "misa" && h.hayCurso) tj.fee = h.catequesis ? { es: "Catecismo: inscripciones abiertas", en: "Catechism: registration open" } : { es: "Catecismo: inscripciones cerradas", en: "Catechism: registration closed" };
    else if (h.help.includes("transporte")) tj.fee = h.horarios.some((x) => x.dow === 0) ? { es: "Transporte gratis los domingos", en: "Free Sunday rides" } : { es: "Transporte gratis los días de servicio", en: "Free rides on service days" };
    else if (h.bil) tj.fee = { es: "Español e inglés", en: "Spanish and English" };
  } else if (h.kind === "ayuda") {
    DER = DER_AYU;
    if (h.resp.papeles === "no") F.add("sinid");
    if (h.help.includes("ropa")) F.add("ropa");
    // La tarjeta dice el día de hoy (S4): nunca «hay ayuda» si hoy no abre. Los papeles y cada cuánto, solo si el lugar lo contestó.
    const f = FREQ.find((x) => x[0] === h.resp.freq), pap = h.agotado ? null : h.resp.papeles === "no" ? { es: "sin papeles", en: "no papers" } : h.resp.papeles === "id" ? { es: "trae una ID", en: "bring an ID" } : null;
    tj.eta = { es: [ayudaHoyTexto(h, true).v, pap?.es].filter(Boolean).join(" · "), en: [ayudaHoyTexto(h, false).v, pap?.en].filter(Boolean).join(" · ") };
    tj.fee = f ? { es: f[3].replace(/\.$/, ""), en: f[4].replace(/\.$/, "") } : { es: "La ayuda es gratis", en: "Help is free" };
    extra.freq = f ? [f[3], f[4]] : null;
    extra.agot = h.agotado ? 1 : 0;
  } else if (h.kind === "fun") {
    DER = DER_FUN;
    if (h.h24) F.add("24h");
    if (h.repatria) F.add("repatria");
    const px = h.paises[0], al = listaAl(h.preciosAl, [...h.totales, ...h.piezas].filter((x) => x.vende));
    if (h.repatriaVista && px) tj.eta = { es: `Repatriación · ${paisTexto(px, true)}`, en: `Repatriation · ${paisTexto(px, false)}` };
    else if (h.h24) tj.eta = { es: "Atiende las 24 horas", en: "Open 24 hours" };
    // «Precio claro» solo con su lista de precios puesta (decisión GV 4).
    tj.fee = al ? { es: `Precio claro · ${minIni(listaTexto(al, h.hoy, true))}`, en: `Clear price · ${listaTexto(al, h.hoy, false)}` } : { es: "Pregunta el precio", en: "Ask for the price" };
  }
  const fv = [...(b.fv ?? []).filter((x) => !DER.includes(x)), ...F];
  // Lo que se derivó la última vez y hoy ya no aplica se quita (fe_der); lo que puso el prototipo y nadie deriva se conserva.
  const antes = Array.isArray(ca.fe_der) ? (ca.fe_der as string[]) : [], nuevo: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(tj0)) if (bi(v) && !antes.includes(k)) nuevo[k] = v;
  Object.assign(nuevo, tj);
  await c.query(`update businesses set filter_values = $2, category_attrs = coalesce(category_attrs, '{}'::jsonb) || $3::jsonb, updated_at = now() where id = $1`,
    [negocio, fv, JSON.stringify({ tarjeta: nuevo, fe_der: Object.keys(tj), ...extra })]);
  await c.query(`update fe_settings set derived_on = $2::date where business_id = $1`, [negocio, b.hoy]);
}

/* El barrido (cada minuto): rehace la tarjeta y los filtros de Iglesias cuyo día cambió («Se acabó por hoy» se apaga solo). */
export async function barrerFe(): Promise<number> {
  const L = (await db().query<{ id: string }>(
    `select s.business_id as id from fe_settings s join businesses b on b.id = s.business_id join cities ci on ci.id = b.city_id
      where b.status = 'active' and s.derived_on is distinct from ${HOY_SQL} order by s.derived_on nulls first limit 500`)).rows;
  for (const x of L) await recalcularFiltrosFe(db(), x.id);
  return L.length;
}
