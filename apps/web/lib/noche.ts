import "server-only";
import { cfgSql } from "./config";
import type { Pool, PoolClient } from "pg";
import { TIPO_SQL } from "./tipo-negocio";
import { db } from "./db";
import { tipoDe } from "./tipo-negocio-comun";
import { diasEspeciales, horasDelDia } from "./dias-especiales";
import { etaNoche, filaTexto, hNoche, KINDS_LOCAL, LISTA_HORAS, MUSICA, POR_FECHA, type Bi, type EstaNoche, type FilaNoche, type HerrNoche, type KindNoche, type NocheDia, type NocheIn, type NocheSemana, type ProgramaIn, type ProgramaNoche, AFTER_HORAS } from "./noche-comun";
export type { NocheIn } from "./noche-comun";

/* Noche (Fase 4 · bloque 4na). Plan: docs/diseno/plan/fase4-noche.md §2, §4na y §5. Diseño: neg-noche.js (nt), neg-noche-kind.js
   (el tipo sale de la base desde CA-3: lib/tipo-negocio.ts), dash2-cat.js blocksC L387–396 (Tu herramienta «Esta noche»), apply L283–286 (lo que sale en la tarjeta y en Buscar).
   - «La noche» es la fecha de la tarde en que abre: lo que pasa antes de las 6 AM es de la noche anterior (nocheDe).
   - Cada toque de la herramienta se guarda en noche_settings Y deja su fila en night_posts (solo inserción) en la misma
     transacción: la Ayuda mira el cover que el local publicó esa noche a esa hora (guardián coverConHistoria).
   - La tarjeta (attrs.nt, attrs.tarjeta.eta/fee) y los filtros de Buscar se derivan de aquí; nunca se editan a mano. El barrido
     los recalcula cuando cambia la noche o la fila deja de ser «ahora» (60 min; guardián filaNoFalsa). */
type Q = Pool | PoolClient;
/* La fecha de la noche de un instante en la zona de la ciudad (corte a las 6 AM). En SQL: */
export const NOCHE_SQL = (ts: string, tz: string) => `((${ts} at time zone ${tz}) - interval '6 hours')::date`;

export async function kindNoche(negocio: string, c: Q = db()): Promise<{ kind: KindNoche; forzado: boolean } | null> {
  const r = (await c.query<{ cat: string; ov: KindNoche | null; tipo: string | null }>(
    `select b.category_id as cat, s.kind_override as ov, ${TIPO_SQL()} as tipo
       from businesses b left join noche_settings s on s.business_id = b.id where b.id = $1`, [negocio])).rows[0];
  if (!r || r.cat !== "NEG-NOCHE") return null;
  const K = KINDS_LOCAL.map((k) => k[0]), kind = tipoDe(K, r.tipo, r.ov, "bar");
  return { kind, forzado: !!r.ov && kind === r.ov };
}

/* «08:00»/«02:00» → minutos desde las 12 PM de esa noche (cierre después de medianoche = +1440). */
function minNoche(hhmm: string, abre?: string): number {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  let t = h * 60 + m - 720;
  if (abre != null) { const [ah, am] = abre.split(":").map(Number) as [number, number]; if (h * 60 + m <= ah * 60 + am) t += 1440; }
  return t;
}

export async function herramientaNoche(negocio: string, c: Q = db()): Promise<HerrNoche | null> {
  const k = await kindNoche(negocio, c);
  if (!k) return null;
  const s = (await c.query<{ tz: string; hoy: string; cover: number | null; after_min: number | null; after_cents: number | null; by_dow: Record<string, number> | null; edad: 18 | 21 | null;
    list_on: boolean | null; list_until: number | null; list_cap: number | null; line_min: number | null; line_at: string | null; viva: boolean; f_noche: string | null; f_dow: number | null; f_hora: number | null;
    music: string[] | null; music_note: Bi | null; dress: Bi | null }>(
    `select ci.timezone as tz, ${NOCHE_SQL("now()", "ci.timezone")}::text as hoy, s.cover_cents as cover, s.after_min, s.after_cents, s.cover_by_dow as by_dow, s.min_age as edad,
            s.list_on, s.list_until_min as list_until, s.list_cap, s.line_min, s.line_at::text, coalesce(s.line_at > now() - make_interval(mins => ${cfgSql("noche_fila_viva_min")}), false) as viva,
            ${NOCHE_SQL("s.line_at", "ci.timezone")}::text as f_noche, extract(dow from ${NOCHE_SQL("s.line_at", "ci.timezone")})::int as f_dow,
            (extract(epoch from (s.line_at at time zone ci.timezone) - (${NOCHE_SQL("s.line_at", "ci.timezone")} + time '12:00')) / 60)::int as f_hora,
            s.music, s.music_note, s.dress
       from businesses b join cities ci on ci.id = b.city_id left join noche_settings s on s.business_id = b.id where b.id = $1`, [negocio])).rows[0]!;
  const H = (await c.query<{ fecha: string; dow: number; open: boolean | null; ranges: [string, string][] | null; hay: boolean }>(
    `select d::date::text as fecha, extract(dow from d)::int as dow, h.open, h.ranges, exists (select 1 from business_hours x where x.business_id = $1 and coalesce(x.module, '') = '') as hay
       from generate_series($2::date, $2::date + 6, interval '1 day') d
       left join business_hours h on h.business_id = $1 and coalesce(h.module, '') = '' and h.weekday = extract(dow from d)::int
      order by d`, [negocio, s.hoy])).rows;
  const cover = s.cover ?? 0, byDow = s.by_dow ?? {}, edad = s.edad ?? 21;
  // Feriados, días propios, temporada y cierre temporal (una sola lectura para las 7 noches): mandan sobre el horario de la semana.
  const de = await diasEspeciales(c, negocio, s.hoy, 7);
  const dias = H.map((x) => {
    const e = horasDelDia(de, x.fecha), semana = x.open && x.ranges?.length ? x.ranges : [];
    return { rangos: e ?? semana, abre: e !== null ? e.length > 0 : x.hay ? semana.length > 0 : true };
  });
  const noches: NocheDia[] = H.map((x, k) => { const v = byDow[String(x.dow)]; return { fecha: x.fecha, dow: x.dow, abre: dias[k]!.abre, cover: v ?? cover, distinto: v != null && v !== cover }; });
  const i = noches.findIndex((n) => n.abre), n0 = i >= 0 ? noches[i]! : null;
  const rg = i >= 0 && dias[i]!.rangos.length ? dias[i]!.rangos[dias[i]!.rangos.length - 1]! : null;
  const prox: EstaNoche | null = n0 ? { fecha: n0.fecha, dow: n0.dow, cuando: i === 0 ? "hoy" : i === 1 ? "manana" : "dia", cover: n0.cover,
    after: s.after_min != null && s.after_cents != null && s.after_cents > n0.cover ? { min: s.after_min, cents: s.after_cents } : null, edad,
    lista: s.list_on ? s.list_until : null, cierra: rg ? minNoche(rg[1], rg[0]) : null } : null;
  const anoche = (await c.query<{ d: string }>(`select ($1::date - 1)::text as d`, [s.hoy])).rows[0]!.d;
  const fila: FilaNoche | null = s.line_at && s.line_min != null ? { min: s.line_min, at: s.line_at, viva: s.viva, hoy: s.f_noche === s.hoy, anoche: s.f_noche === anoche, dow: s.f_dow ?? 0, hora: s.f_hora ?? 0 } : null;
  return { kind: k.kind, forzado: k.forzado, porFecha: POR_FECHA.includes(k.kind), cover, afterMin: s.after_min, afterCents: s.after_cents, byDow, edad,
    lista: !!s.list_on, listaHasta: s.list_until, listaTope: s.list_cap, fila, musica: s.music ?? [], musicaNota: s.music_note, vestimenta: s.dress,
    hoy: s.hoy, abreHoy: noches[0]?.abre ?? false, noches, prox, rangosHoy: dias[0]?.rangos ?? [] };
}

/* Lo que el local publicó en una noche (la Ayuda y el Super Admin lo leen). */
export type PostNoche = { field: string; value: unknown; at: string; quien: string | null };
export async function historialNoche(negocio: string, noche: string | null, lim = 30, c: Q = db()): Promise<PostNoche[]> {
  return (await c.query<PostNoche>(
    `select p.field, p.value, p.at::text, coalesce(u.first_name, case when p.by is null then 'To''Latino' end) as quien
       from night_posts p left join users u on u.id = p.by
      where p.business_id = $1 and ($2::date is null or p.night = $2::date) order by p.at desc limit $3`, [negocio, noche, Math.min(200, Math.max(1, lim))])).rows;
}

/* Guardar «Esta noche» (valida AQUÍ; el panel solo manda lo que tocó). Cada campo que cambia deja su fila en night_posts. */
type Err = { ok: false; es: string; en: string };
const err = (es: string, en: string): Err => ({ ok: false, es, en });
const txt = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, n) : "");
const dinero = (v: unknown, hi: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && n <= hi && n % 100 === 0 ? n : null; };
export async function guardarNoche(c: PoolClient, negocio: string, p: NocheIn, actor: string | null): Promise<{ ok: true } | Err> {
  const b = (await c.query<{ city: string; tz: string; noche: string }>(
    `select b.city_id as city, ci.timezone as tz, ${NOCHE_SQL("now()", "ci.timezone")}::text as noche from businesses b join cities ci on ci.id = b.city_id where b.id = $1 and b.category_id = 'NEG-NOCHE'`, [negocio])).rows[0];
  if (!b) return err("Esto es para Vida Nocturna.", "This is for nightlife businesses.");
  await c.query(`insert into noche_settings (business_id, city_id, updated_by) values ($1, $2, $3) on conflict (business_id) do nothing`, [negocio, b.city, actor]);
  const s = (await c.query<{ cover: number; after_min: number | null; after_cents: number | null; by_dow: Record<string, number>; music: string[] }>(
    `select cover_cents as cover, after_min, after_cents, cover_by_dow as by_dow, music from noche_settings where business_id = $1 for update`, [negocio])).rows[0]!;
  const set: string[] = [], v: unknown[] = [negocio, actor], posts: [string, unknown][] = [];
  const add = (col: string, val: unknown) => { v.push(val); set.push(`${col} = $${v.length}`); };
  let cover = s.cover;
  if (p.cover !== undefined) {
    const n = dinero(p.cover, 10000); if (n == null) return err("El cover va de $0 a $100, en dólares enteros.", "The cover goes from $0 to $100, in whole dollars.");
    cover = n; add("cover_cents", n); posts.push(["cover", { cents: n }]);
    // «Después de cierta hora» solo si sube: si el cover lo alcanza, se quita (MEM 164).
    if (p.after === undefined && s.after_cents != null && s.after_cents <= n) { add("after_min", null); add("after_cents", null); posts.push(["after", null]); }
  }
  if (p.after !== undefined) {
    if (p.after === null) { add("after_min", null); add("after_cents", null); posts.push(["after", null]); }
    else {
      const m = Number(p.after.min), n = dinero(p.after.cents, 15000);
      if (!AFTER_HORAS.includes(m)) return err("Elige después de qué hora sube, de las 9 PM a las 2 AM.", "Pick after what time it goes up, from 9 PM to 2 AM.");
      if (n == null || (n % 500 !== 0 && (n - cover) % 500 !== 0)) return err("Sube de $5 en $5, hasta $150.", "It goes up in $5 steps, up to $150.");
      if (n <= cover) return err("«Después de» solo si sube: ponle más que el cover.", "“After” only if it goes up: set more than the cover.");
      add("after_min", m); add("after_cents", n); posts.push(["after", { min: m, cents: n }]);
    }
  }
  if (p.byDow !== undefined) {
    const d = Number(p.byDow.d); if (!(Number.isInteger(d) && d >= 0 && d <= 6)) return err("Ese día no existe.", "That day does not exist.");
    const nv = { ...s.by_dow };
    if (p.byDow.cents == null) delete nv[String(d)];
    else { const n = dinero(p.byDow.cents, 10000); if (n == null) return err("El cover va de $0 a $100, en dólares enteros.", "The cover goes from $0 to $100, in whole dollars."); nv[String(d)] = n; }
    add("cover_by_dow", JSON.stringify(nv)); set[set.length - 1] += "::jsonb"; posts.push(["by_dow", { d, cents: p.byDow.cents == null ? null : nv[String(d)] }]);
  }
  if (p.igual) { add("cover_by_dow", "{}"); set[set.length - 1] += "::jsonb"; posts.push(["by_dow", { igual: true }]); }
  if (p.edad !== undefined) { const n = Number(p.edad); if (n !== 18 && n !== 21) return err("La edad es 18+ o 21+.", "Age is 18+ or 21+."); add("min_age", n); posts.push(["age", n]); }
  if (p.lista !== undefined) {
    if (p.lista === null) { add("list_on", false); posts.push(["list", null]); }
    else { const m = Number(p.lista); if (!LISTA_HORAS.includes(m)) return err("La lista va de las 9 PM a la 1 AM.", "The list goes from 9 PM to 1 AM."); add("list_on", true); add("list_until_min", m); posts.push(["list", { until: m }]); }
  }
  if (p.tope !== undefined) { const n = p.tope == null ? null : Math.round(Number(p.tope)); if (n != null && !(n >= 1 && n <= 2000)) return err("El tope de la lista va de 1 a 2,000.", "The list cap goes from 1 to 2,000."); add("list_cap", n); posts.push(["list", { cap: n }]); }
  if (p.fila !== undefined) {
    const n = Number(p.fila); if (![0, 10, 20, 35].includes(n)) return err("Elige cómo está la fila.", "Pick how the line is.");
    add("line_min", n); set.push("line_at = now()"); posts.push(["line", n]);
  }
  if (p.musica !== undefined) {
    const L = [...new Set((Array.isArray(p.musica) ? p.musica : []).filter((x) => MUSICA(true).some((m) => m[0] === x)))];
    if (!L.length) return err("Marca al menos una música.", "Pick at least one kind of music.");
    add("music", L); posts.push(["music", L]);
  }
  if (p.nota !== undefined) { const t = txt(p.nota, 60); add("music_note", t ? JSON.stringify({ es: t, en: t }) : null); if (t) set[set.length - 1] += "::jsonb"; posts.push(["music", { nota: t || null }]); }
  if (p.vestimenta !== undefined) { const t = txt(p.vestimenta, 60); add("dress", t ? JSON.stringify({ es: t, en: t }) : null); if (t) set[set.length - 1] += "::jsonb"; posts.push(["dress", t || null]); }
  if (!set.length) return { ok: true };
  // nosemgrep: tolatino-sql-con-texto-interpolado — set lo arma add() con columnas fijas de esta función; los valores van como $n
  await c.query(`update noche_settings set ${set.join(", ")}, updated_by = $2, updated_at = now() where business_id = $1`, v);
  // El historial de lo publicado esa noche (solo inserción; guardián coverConHistoria).
  for (const [f, val] of posts) await c.query(`insert into night_posts (business_id, city_id, night, field, value, by) values ($1, $2, $3::date, $4, $5::jsonb, $6)`, [negocio, b.city, b.noche, f, JSON.stringify(val), actor]);
  // La entrada (k cover) no tiene precio propio: sigue al cover de la herramienta.
  if (p.cover !== undefined) await c.query(`update items set price_cents = $2, updated_at = now() where business_id = $1 and module = 'svc' and svc_kind = 'cover' and removed_at is null and price_cents <> $2`, [negocio, cover]);
  return { ok: true };
}

/* ── La semana (1101 · night_program): quién toca cada noche. ── */
/* El programa que vale cada noche de las 7 desde `hoy`: el de la fecha y, si no hay, el fijo de ese día. El enlace al evento sale solo si es del
   local, está en vivo y tiene una fecha listable ESA noche. */
export async function programaSemana(negocio: string, hoy: string, c: Q = db()): Promise<Map<string, ProgramaNoche>> {
  const r = await c.query<{ fecha: string; id: string; fijo: boolean; artista: Bi; nota: Bi | null; evento: string | null; slug: string | null; fid: string | null; entry: string | null }>(
    `select n.d::date::text as fecha, p.id::text, p.dow is not null as fijo, p.artist as artista, p.note as nota, p.event_id::text as evento, e.slug, f.id::text as fid, e.entry
       from generate_series($2::date, $2::date + 6, interval '1 day') n(d)
       join lateral (select * from night_program p where p.business_id = $1 and p.removed_at is null and (p.night = n.d::date or p.dow = extract(dow from n.d))
                      order by p.night nulls last limit 1) p on true
       left join events e on e.id = p.event_id and e.business_id = $1 and e.status = 'live' and e.hidden_at is null
       left join lateral (select d.id from event_dates d join cities ci on ci.id = d.city_id
                           where d.event_id = e.id and d.listable and d.ends_at > now() and ${NOCHE_SQL("d.starts_at", "ci.timezone")} = n.d::date order by d.starts_at limit 1) f on true`,
    [negocio, hoy]);
  return new Map(r.rows.map((x) => [x.fecha, { id: x.id, fijo: x.fijo, artista: x.artista, nota: x.nota, evento: x.evento,
    href: x.fid ? `/eventos/${x.slug}?fecha=${x.fid}` : null, boletos: !!x.fid && x.entry === "tickets" }]));
}
/* Los eventos del local que se pueden enlazar, por noche (en vivo y con fecha esa noche). */
async function eventosDelLocal(negocio: string, hoy: string, c: Q) {
  return (await c.query<{ fecha: string; id: string; titulo: Bi }>(
    `select distinct ${NOCHE_SQL("d.starts_at", "ci.timezone")}::text as fecha, e.id::text, e.title as titulo
       from events e join event_dates d on d.event_id = e.id join cities ci on ci.id = d.city_id
      where e.business_id = $1 and e.status = 'live' and e.hidden_at is null and d.listable and d.ends_at > now()
        and ${NOCHE_SQL("d.starts_at", "ci.timezone")} between $2::date and $2::date + 6`, [negocio, hoy])).rows;
}
/* «Esta noche» como la ve el panel: con las noches que abre, lo que está anunciado y los eventos que puede enlazar. */
export async function herramientaNochePanel(negocio: string, c: Q = db()): Promise<HerrNoche | null> {
  const h = await herramientaNoche(negocio, c);
  if (!h || h.porFecha) return h;
  const P = await programaSemana(negocio, h.hoy, c), E = await eventosDelLocal(negocio, h.hoy, c);
  const semana: NocheSemana[] = h.noches.filter((n) => n.abre).map((n) => ({ fecha: n.fecha, dow: n.dow, cover: n.cover, prog: P.get(n.fecha) ?? null,
    eventos: E.filter((e) => e.fecha === n.fecha).map((e) => ({ id: e.id, titulo: e.titulo })) }));
  return { ...h, semana };
}

/* Anunciar una noche (valida AQUÍ). Fijo: vale cada semana ese día, y quita lo que hubiera solo de esa fecha (si no, taparía lo que se acaba de
   escribir). Quien llama abre la transacción con el negocio bloqueado. */
export async function guardarPrograma(c: PoolClient, negocio: string, p: ProgramaIn, actor: string): Promise<{ ok: true } | Err> {
  const h = await herramientaNoche(negocio, c);
  if (!h || h.porFecha) return err("Esto es para un local de noche que abre sus puertas.", "This is for a nightlife venue.");
  const n = h.noches.find((x) => x.fecha === p?.fecha && x.abre);
  if (!n) return err("Esa noche no abres o ya no está en la semana.", "You are closed that night or it is no longer in the week.");
  const es = txt(p.es, 60), en = txt(p.en, 60), nes = txt(p.notaEs, 80), nen = txt(p.notaEn, 80);
  if (es.length < 2) return err("Escribe quién toca (al menos 2 letras).", "Write who plays (at least 2 letters).");
  if (!nes && nen) return err("Escribe la nota en español; el inglés es opcional.", "Write the note in Spanish; English is optional.");
  let evento: string | null = null;
  if (p.evento != null && p.evento !== "") {
    evento = String(p.evento);
    if (!(await eventosDelLocal(negocio, h.hoy, c)).some((e) => e.id === evento && e.fecha === n.fecha)) return err("Ese evento no es tuyo, no está en vivo o no es esa noche.", "That event is not yours, is not live or is not on that night.");
  }
  const fijo = p.fijo === true;
  if (fijo) await c.query(`update night_program set removed_at = now(), updated_at = now() where business_id = $1 and night >= $2::date and extract(dow from night) = $3::int and removed_at is null`, [negocio, n.fecha, n.dow]);
  const llave = fijo ? [null, n.dow] : [n.fecha, null];
  const datos = [JSON.stringify({ es, en }), nes ? JSON.stringify({ es: nes, en: nen }) : null, evento, actor];
  const u = await c.query(`update night_program set artist = $4::jsonb, note = $5::jsonb, event_id = $6::bigint, created_by = $7, updated_at = now()
                            where business_id = $1 and removed_at is null and (night = $2::date or dow = $3::int)`, [negocio, ...llave, ...datos]);
  if (!u.rowCount) await c.query(`insert into night_program (business_id, city_id, night, dow, artist, note, event_id, created_by)
                                  select b.id, b.city_id, $2::date, $3::smallint, $4::jsonb, $5::jsonb, $6::bigint, $7 from businesses b where b.id = $1`, [negocio, ...llave, ...datos]);
  return { ok: true };
}
/* Quitar: no se borra, se marca. */
export async function quitarPrograma(c: PoolClient, negocio: string, id: string): Promise<{ ok: true } | Err> {
  if (!/^\d{1,18}$/.test(id)) return err("Eso ya no está.", "That is no longer there.");
  const r = await c.query(`update night_program set removed_at = now(), updated_at = now() where id = $1::bigint and business_id = $2 and removed_at is null`, [id, negocio]);
  return r.rowCount ? { ok: true } : err("Eso ya no está.", "That is no longer there.");
}
/* «Repetir la semana»: lo anunciado para una fecha de estas 7 noches pasa a la misma noche de la semana siguiente, sin pisar lo que ya haya. El
   evento va solo si también tiene fecha esa noche. Lo fijo ya se repite solo. */
export async function repetirSemana(c: PoolClient, negocio: string, actor: string): Promise<{ ok: true; copiadas: number } | Err> {
  const h = await herramientaNoche(negocio, c);
  if (!h || h.porFecha) return err("Esto es para un local de noche que abre sus puertas.", "This is for a nightlife venue.");
  const r = await c.query(
    `insert into night_program (business_id, city_id, night, artist, note, event_id, created_by)
     select p.business_id, p.city_id, p.night + 7, p.artist, p.note,
            case when exists (select 1 from events e join event_dates d on d.event_id = e.id join cities ci on ci.id = d.city_id
                               where e.id = p.event_id and e.business_id = p.business_id and e.status = 'live' and e.hidden_at is null and d.listable
                                 and ${NOCHE_SQL("d.starts_at", "ci.timezone")} = p.night + 7) then p.event_id end, $3
       from night_program p
      where p.business_id = $1 and p.removed_at is null and p.night between $2::date and $2::date + 6
        and not exists (select 1 from night_program q where q.business_id = p.business_id and q.night = p.night + 7 and q.removed_at is null)
        and not exists (select 1 from night_program f where f.business_id = p.business_id and f.dow = extract(dow from p.night) and f.removed_at is null)`,
    [negocio, h.hoy, actor]);
  return { ok: true, copiadas: r.rowCount ?? 0 };
}

/* Los filtros de Noche que salen de los datos (nunca se editan a mano) y la tarjeta del buscador. Los demás (terraza, karaoke,
   deportes, comida, esp, estac, y10) salen de las amenidades, la subcategoría o el catálogo y se conservan. */
const DER = ["cover", "sincover", "lista", "mesas", "fila", "e18", "e21", "vestimenta", "tarde", ...MUSICA(true).map((m) => m[0])];
export async function recalcularFiltrosNoche(c: Q, negocio: string) {
  const b = (await c.query<{ cat: string; fv: string[]; mods: string[]; hay: boolean }>(
    `select b.category_id as cat, b.filter_values as fv, b.modules_on as mods, exists (select 1 from noche_settings s where s.business_id = b.id) as hay from businesses b where b.id = $1`, [negocio])).rows[0];
  if (!b || b.cat !== "NEG-NOCHE" || !b.hay) return;
  const h = (await herramientaNoche(negocio, c))!;
  const S = (await c.query<{ k: string }>(`select svc_kind as k from items where business_id = $1 and module = 'svc' and removed_at is null and sell and status = 'live'`, [negocio])).rows;
  const tarde = (await c.query(`select 1 from business_hours h, jsonb_array_elements(h.ranges) r
                                  where h.business_id = $1 and coalesce(h.module, '') = '' and h.open and (r->>1) between '02:00' and '05:59' and (r->>1) < (r->>0) limit 1`, [negocio])).rowCount! > 0;
  const F = new Set<string>();
  if (!h.porFecha) {
    if (h.prox) F.add(h.prox.cover > 0 ? "cover" : "sincover");
    if (h.lista) F.add("lista");
    // «Fila corta»: la última fila que puso el local (esta noche o la última que abrió), de 10 minutos o menos.
    if (h.fila && h.fila.min <= 10 && Date.parse(h.fila.at) > Date.now() - 7 * 864e5) F.add("fila");
    F.add(h.edad === 18 ? "e18" : "e21");
    if (h.vestimenta) F.add("vestimenta");
  }
  if (S.some((x) => x.k === "mesa" || x.k === "vip") && (b.mods ?? []).includes("rsv")) F.add("mesas");
  for (const m of h.musica) F.add(m);
  if (tarde) F.add("tarde");
  const fv = [...(b.fv ?? []).filter((x) => !DER.includes(x)), ...F];
  const e = h.prox, fee = filaTexto(h.fila, true);
  const nt = h.porFecha ? null : { cover: h.prox ? h.prox.cover / 100 : h.cover / 100, after: e?.after ? [12 + e.after.min / 60, e.after.cents / 100] : null, edad: h.edad,
    mus: h.musicaNota ? [h.musicaNota.es, h.musicaNota.en] : null, dress: h.vestimenta ? [h.vestimenta.es, h.vestimenta.en] : null,
    fila: h.fila?.min ?? 0, filaH: h.fila ? hNoche(h.fila.hora) : null, list: h.lista && h.listaHasta != null ? 12 + h.listaHasta / 60 : null };
  const tj: Record<string, Bi> = {};
  if (e && !h.porFecha) tj.eta = { es: etaNoche(e, true), en: etaNoche(e, false) };
  if (fee && !h.porFecha) tj.fee = { es: fee, en: filaTexto(h.fila, false)! };
  await c.query(
    `update businesses set filter_values = $2,
            category_attrs = coalesce(category_attrs, '{}'::jsonb) || jsonb_build_object('nt', $3::jsonb, 'tarjeta', (coalesce(category_attrs->'tarjeta', '{}'::jsonb) - 'eta' - 'fee') || $4::jsonb),
            updated_at = now()
      where id = $1 and (filter_values is distinct from $2 or category_attrs->'nt' is distinct from $3::jsonb or (coalesce(category_attrs->'tarjeta', '{}'::jsonb) - 'offer') is distinct from $4::jsonb)`,
    [negocio, fv, JSON.stringify(nt), JSON.stringify(tj)]);
  await c.query(`update noche_settings set derived_night = $2::date, derived_line_live = $3 where business_id = $1`, [negocio, h.hoy, !!h.fila?.viva]);
}

/* El barrido (cada minuto): recalcula solo los locales cuya noche cambió (6 AM) o cuya fila dejó de ser «ahora» (60 min). */
export async function barrerNoche(): Promise<number> {
  const L = (await db().query<{ id: string }>(
    `select s.business_id as id from noche_settings s join businesses b on b.id = s.business_id join cities ci on ci.id = b.city_id
      where b.status = 'active' and (s.derived_night is distinct from ${NOCHE_SQL("now()", "ci.timezone")}
         or (s.derived_line_live and s.line_at <= now() - make_interval(mins => ${cfgSql("noche_fila_viva_min")})))
      order by s.derived_night nulls first limit 500`)).rows;
  for (const x of L) await recalcularFiltrosNoche(db(), x.id);
  return L.length;
}
