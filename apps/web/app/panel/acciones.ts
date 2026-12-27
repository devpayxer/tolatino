"use server";
import { hoyEn } from "@/lib/fecha-local";
import { ponerCierreDeHoy } from "@/lib/cerrar-hoy";
import { claveAmenidad } from "@/lib/amenidades";
import { recalcularFiltrosTrans } from "@/lib/transporte";
import { nivelValido } from "@/lib/precio-nivel";
import { quienValido } from "@/lib/quien-belleza";
import { recalcularFiltrosSP } from "@/lib/salud-pro";
import { LIC_LEGAL, NO_HAGO } from "@/lib/no-hago";
import type { PoolClient } from "pg";
import { mismoOrigen } from "@/lib/cuenta";
import { diaReal, FALTA_FECHA_SQL, quienLaDio, RENUEVA_DIAS } from "@/lib/licencias-comun";
import { fechaIso } from "@/lib/admin-alcohol-comun";
import { db, tx } from "@/lib/db";
import { accesoPanel, puedeParte, type Acceso } from "@/lib/panel";
import { abreGrupo, GRUPOS_AVISO } from "@/lib/equipo-partes";
import { aBase, diaValido, type DiaPanel } from "@/lib/panel-reglas";
import { mirando, type ResHorario } from "./mirando";
import { type CambioPrecio } from "@/lib/dinero-comun";

/* Lo que el dueño cambia desde el panel (Tu página · Hoy · Fotos · Horario · Quiénes somos). Cada acción: mismo
   sitio, miembro activo con acceso a esa parte (decide el servidor), datos revisados, y una línea en la auditoría
   (solo inserción). La pantalla solo muestra. */
type Bi = { es: string; en: string };
/* confirma: un precio ya guardado cambia diez veces o más; la pantalla enseña el antes y el después, y se guarda solo con esa misma lista (lib/dinero-comun pideConfirmar). */
export type Res = { ok: true; aviso?: Bi; escoger?: string /* S-91 · el servicio que quedó sin salir hasta escoger su especialidad: el panel abre la hoja */ } | { ok: false; mensaje: Bi; confirma?: CambioPrecio[] }; // aviso: se guardó, y esto es lo que hay que decir en vez de «ya se ve» (1146)
const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function entrar(id: unknown, parte = "page"): Promise<Acceso | null> {
  if (!(await mismoOrigen())) return null;
  return typeof id === "string" ? accesoPanel(id, parte) : null;
}
/* 9n · La auditoría va con el cliente de la transacción del cambio: entran juntos o ninguno (guardián auditoriaEnLaTransaccion). */
async function auditar(c: PoolClient, a: Acceso, action: string, before: unknown, after: unknown) {
  await c.query(
    `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(before ?? null), JSON.stringify(after ?? null)]);
}
const esPro = async (id: string) => ((await db().query<{ plan: string }>(`select plan from business_stats_cache where business_id = $1`, [id])).rows[0]?.plan ?? "free") === "pro";
const recontarFotos = (c: PoolClient, id: string) =>
  c.query(`update business_stats_cache set photo_count = (select count(*) from media where owner_kind = 'business' and owner_id = $1 and status = 'visible'), updated_at = now() where business_id = $1`, [id]);

/* ── Hoy · «Cerrar por hoy» / «Abrir de nuevo» ── */
export async function cerrarPorHoy(id: string, cerrar: boolean): Promise<ResHorario> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  const g = await mirando(a, async (c) => {
    await ponerCierreDeHoy(c, a.negocio.id, !!cerrar); // C-4a · con el candado de pedir: ninguno entra a medio cerrar
    await auditar(c, a, cerrar ? "panel.cerrar_hoy" : "panel.abrir_hoy", null, null);
  });
  return g.res;
}

/* ── C-001 · Video de presentación: «Quitar» (el aprobado y el que está en revisión). Se sube con /api/negocio/video. Nada se borra:
   quedan «quitado» y su caso en la cola Medios se cierra solo. La página vuelve a la foto de portada. ── */
export async function videoQuitar(id: string): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const n = await tx(async (c) => {
    const L = (await c.query<{ id: string }>(`update business_videos set status = 'quitado', ended_at = now() where business_id = $1 and status in ('aprobado', 'revision') returning id::text`, [a.negocio.id])).rows;
    for (const v of L) await c.query(`update queue_items set status = 'decided', decision = 'quitado', reason = 'El negocio quitó su video.', decided_at = now() where queue = 'medios' and subject_kind = 'business_video' and subject_id = $1 and status = 'open'`, [v.id]);
    if (L.length) await auditar(c, a, "negocio.video.quitar", { videos: L.length }, null);
    return L.map((x) => x.id);
  });
  if (!n.length) return no("No tienes un video puesto.", "You don’t have a video up.");
  await (await import("@/lib/video-archivo")).conciliarYa(...n); // S-47 · sale de su dirección pública
  return { ok: true };
}

/* ── Fotos y portada ──
   Las fotos se suben con /api/medios (quedan a nombre de quien sube) y aquí pasan al negocio. La portada es siempre
   la primera de la galería (sort 0). El logo es una foto aparte (owner_kind 'logo'). */
class FotoNoAdjunta extends Error {} // lanzada dentro de la transacción: deshace todo el pedido
export async function fotosAgregar(id: string, ids: string[], portada = false): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const lista = Array.isArray(ids) ? [...new Set(ids.filter((x) => typeof x === "string" && UUID.test(x)))].slice(0, 20) : [];
  if (!lista.length) return no("No llegó ninguna foto.", "No photo arrived.");
  let r: "ok" | "tope";
  try { r = await tx(async (c) => {
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from media where owner_kind = 'business' and owner_id = $1 and status = 'visible'`, [a.negocio.id])).rows[0]!.n;
    if (n + lista.length > 60) return "tope" as const;
    if (portada) await c.query(`update media set sort = sort + $2 where owner_kind = 'business' and owner_id = $1 and status = 'visible'`, [a.negocio.id, lista.length]);
    let puestas = 0;
    for (let i = 0; i < lista.length; i++) {
      puestas += (await c.query(`update media set owner_kind = 'business', owner_id = $1, sort = $2 where id = $3::uuid and owner_kind = 'user' and owner_id = $4 and status = 'visible' and not rev_sin_c2 and not private`,
        [a.negocio.id, portada ? i : n + i, lista[i], a.yo.id])).rowCount ?? 0;
    }
    // Todo o nada: si una sola no se puede adjuntar (no es suya, no está visible, es privada o está en revisión) no entra ninguna y nada más se guarda.
    if (puestas !== lista.length) throw new FotoNoAdjunta();
    await recontarFotos(c, a.negocio.id);
    await auditar(c, a, portada ? "panel.portada" : "panel.fotos_agregar", null, { media: lista });
    return "ok" as const;
  }); } catch (e) { if (e instanceof FotoNoAdjunta) return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again."); throw e; }
  if (r === "tope") return no("Tu galería llegó a 60 fotos. Quita alguna para subir más.", "Your gallery reached 60 photos. Remove some to add more.");
  return { ok: true };
}

export async function fotosOrden(id: string, orden: string[]): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  if (!Array.isArray(orden) || orden.length > 60 || !orden.every((x) => typeof x === "string" && UUID.test(x))) return no("Ese orden no es válido.", "That order is not valid.");
  const r = await tx(async (c) => {
    const r = await c.query(
      `update media m set sort = o.i - 1 from unnest($2::uuid[]) with ordinality o(id, i)
        where m.id = o.id and m.owner_kind = 'business' and m.owner_id = $1 and m.status = 'visible'`, [a.negocio.id, orden]);
    if (r.rowCount) await auditar(c, a, "panel.fotos_orden", null, { orden });
    return r;
  });
  if (!r.rowCount) return no("No se encontraron esas fotos.", "Those photos were not found.");
  return { ok: true };
}

export async function fotoQuitar(id: string, mediaId: string): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  if (typeof mediaId !== "string" || !UUID.test(mediaId)) return no("Esa foto no existe.", "That photo doesn’t exist.");
  const n = (await db().query<{ n: number }>(`select count(*)::int as n from media where owner_kind = 'business' and owner_id = $1 and status = 'visible'`, [a.negocio.id])).rows[0]!.n;
  if (n <= 1) return no("Tu página necesita al menos una foto: sube otra antes de quitar esta.", "Your page needs at least one photo: upload another before removing this one.");
  const r = await tx(async (c) => {
    const r = await c.query(
      `update media set status = 'removed', removed_reason = 'owner', removed_by = $3 where id = $2::uuid and owner_kind = 'business' and owner_id = $1 and status = 'visible'`,
      [a.negocio.id, mediaId, a.yo.id]);
    if (r.rowCount) {
      await recontarFotos(c, a.negocio.id);
      await auditar(c, a, "panel.foto_quitar", { media: mediaId }, null);
    }
    return r;
  });
  if (!r.rowCount) return no("Esa foto no existe.", "That photo doesn’t exist.");
  return { ok: true };
}

export async function logoPoner(id: string, mediaId: string | null): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  if (mediaId !== null && (typeof mediaId !== "string" || !UUID.test(mediaId))) return no("Esa foto no existe.", "That photo doesn’t exist.");
  const antes = (await db().query<{ logo_url: string | null }>(`select logo_url from businesses where id = $1`, [a.negocio.id])).rows[0]?.logo_url ?? null;
  // Todo o nada: el logo anterior se quita en la misma transacción que pone el nuevo; si la foto nueva no se puede adjuntar se lanza y se deshace (el negocio conserva su logo).
  try { await tx(async (c) => {
    await c.query(`update media set status = 'removed', removed_reason = 'replaced', removed_by = $2 where owner_kind = 'logo' and owner_id = $1 and status = 'visible'`, [a.negocio.id, a.yo.id]);
    if (mediaId === null) { await c.query(`update businesses set logo_url = null, updated_at = now() where id = $1`, [a.negocio.id]); await auditar(c, a, "panel.logo_quitar", { logo: antes }, { media: mediaId }); return; }
    const m = (await c.query<{ url: string }>(
      `update media set owner_kind = 'logo', owner_id = $1, sort = 0 where id = $2::uuid and owner_kind = 'user' and owner_id = $3 and status = 'visible' and not rev_sin_c2 and not private returning url`,
      [a.negocio.id, mediaId, a.yo.id])).rows[0];
    if (!m) throw new FotoNoAdjunta();
    await c.query(`update businesses set logo_url = $2, updated_at = now() where id = $1`, [a.negocio.id, m.url]);
    await auditar(c, a, "panel.logo", { logo: antes }, { media: mediaId });
  }); } catch (e) { if (e instanceof FotoNoAdjunta) return no("Esa foto no existe.", "That photo doesn’t exist."); throw e; }
  return { ok: true };
}

/* ── Horario ── Free: un tramo por día. Pro: dos. */
/* Iglesias (Ig-1, S4): la tarjeta de una despensa dice «Hoy 9 AM a 12 PM»; si cambia el horario o un día especial, se rehace en la misma transacción. */
const alDiaFe = async (c: PoolClient, a: Acceso) => { if (a.negocio.category_id === "NEG-FE") await (await import("@/lib/fe")).recalcularFiltrosFe(c, a.negocio.id); };
export async function horarioGuardar(id: string, dias: DiaPanel[]): Promise<ResHorario> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  if (!Array.isArray(dias) || dias.length !== 7) return no("Falta algún día.", "A day is missing.");
  const limpio: DiaPanel[] = dias.map((d) => ({ on: !!d?.on, a: Number(d?.a), b: Number(d?.b), two: !!d?.two, a2: Number(d?.a2), b2: Number(d?.b2) }));
  if (!limpio.every(diaValido)) return no("Revisa las horas: cada día cierra después de abrir.", "Check the hours: each day closes after it opens.");
  if (limpio.some((d) => d.on && d.two) && !(await esPro(a.negocio.id))) return no("Con Free: un horario por día.", "On Free: one window per day.");
  const filas = aBase(limpio);
  const antes = (await db().query(`select weekday, open, ranges from business_hours where business_id = $1 and module = '' order by weekday`, [a.negocio.id])).rows;
  const g = await mirando(a, async (c) => {
    for (const f of filas) {
      await c.query(
        `insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, $3, $4::jsonb)
         on conflict (business_id, module, weekday) do update set open = excluded.open, ranges = excluded.ranges`,
        [a.negocio.id, f.weekday, f.open, JSON.stringify(f.ranges)]);
    }
    await c.query(`update businesses set updated_at = now() where id = $1`, [a.negocio.id]);
    await recalcularFiltrosTrans(c, a.negocio.id); // Transporte: «24/7» sale del horario (TR-2)
    await auditar(c, a, "panel.horario", antes, filas);
    await alDiaFe(c, a);
  });
  return g.res;
}

/* ── 9n · Panel › Más › Lo que te avisamos (L934, hueco #10). E-3 · Cada persona apaga o enciende LO SUYO (member_notif_prefs), nunca lo de otra, y solo
   de lo que abren sus partes; «turno» = también fuera de mi turno. Lo de dinero, disputas y sanciones no tiene grupo: siempre le llega a la dueña. Queda en la auditoría. ── */
export async function avisoNegocio(id: string, pref: string, on: boolean): Promise<Res> {
  const a = await entrar(id, ""); // cualquiera del equipo: cada quien lo suyo
  if (!a) return SIN_ACCESO;
  const parte = pref === "turno" ? null : GRUPOS_AVISO[pref as keyof typeof GRUPOS_AVISO];
  if (parte === undefined || (pref === "turno" && a.kind === "owner")) return no("Ese aviso no existe.", "That notification does not exist.");
  if (parte && !abreGrupo(a.partes, pref as keyof typeof GRUPOS_AVISO)) return no("Ese aviso es de una parte del panel que no llevas.", "That notification belongs to a dashboard part you do not have.");
  const ok = await tx(async (c) => {
    const r = await c.query(`insert into member_notif_prefs (member_id, pref, off)
      select e.member_id, $3, $4 from equipo_hoy e where e.business_id = $1 and e.user_id = $2::uuid order by (e.kind = 'owner') desc limit 1
      on conflict (member_id, pref) do update set off = excluded.off, updated_at = now()`, [a.negocio.id, a.yo.id, pref, !on]);
    if (r.rowCount) await auditar(c, a, "panel.avisos", null, { aviso: pref, encendido: !!on });
    return !!r.rowCount;
  });
  return ok ? { ok: true } : SIN_ACCESO;
}

/* ── 9n · Feriados, vacaciones, días propios y «Abro por temporada» (L114) ──
   Un feriado del catálogo del servidor (holiday_catalog) se marca «cierro» con un toque; vacaciones y días propios llevan fechas (y horas
   propias si abre distinto); la temporada es el rango en que SÍ abre (fuera, la página dice cerrado). Nada se borra: «Quitar» deja status
   'removed'. La ficha, las citas, Jobs, El Compa y el estado abierto/cerrado (negocio_abierto) leen solo los activos. */
const FECHA = /^\d{4}-\d{2}-\d{2}$/, HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
async function hoyNegocio(id: string): Promise<string> {
  return (await db().query<{ d: string }>(`select (now() at time zone ci.timezone)::date::text as d from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [id])).rows[0]?.d ?? hoyEn();
}
export async function feriadoMarcar(id: string, key: string, dia: string, cierra: boolean): Promise<ResHorario> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const f = (await db().query<{ name: { es: string; en: string } }>(`select name from holiday_catalog where key = $1 and day = $2::date`, [String(key ?? ""), FECHA.test(String(dia)) ? dia : "1900-01-01"])).rows[0];
  if (!f) return no("Ese feriado no está en el calendario.", "That holiday is not on the calendar.");
  const g = await mirando(a, async (c) => {
    if (cierra) {
      await c.query(`insert into special_hours (business_id, kind, date_from, date_to, closed, label, holiday_key, created_by) values ($1, 'holiday', $2::date, $2::date, true, $3::jsonb, $4, $5)
                     on conflict (business_id, holiday_key, date_from) where status = 'active' and holiday_key is not null do nothing`, [a.negocio.id, dia, JSON.stringify(f.name), key, a.yo.id]);
    } else {
      await c.query(`update special_hours set status = 'removed', removed_at = now() where business_id = $1 and holiday_key = $2 and date_from = $3::date and status = 'active'`, [a.negocio.id, key, dia]);
    }
    await auditar(c, a, "panel.feriado", null, { feriado: f.name.es, día: dia, cierra: !!cierra });
    await alDiaFe(c, a);
  });
  return g.res;
}
export async function especialAgregar(id: string, x: { kind: string; desde: string; hasta: string; cerrado: boolean; a?: string; b?: string; nombre?: string }): Promise<ResHorario> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const kind = ["vacation", "own", "season"].includes(String(x?.kind)) ? String(x.kind) : null;
  if (!kind) return no("Elige qué día es.", "Choose what kind of day it is.");
  const d1 = String(x?.desde ?? ""), d2 = String(x?.hasta ?? "") || d1;
  if (!FECHA.test(d1) || !FECHA.test(d2) || Number.isNaN(Date.parse(d1)) || Number.isNaN(Date.parse(d2))) return no("Elige las fechas.", "Choose the dates.");
  if (d2 < d1) return no("La fecha final va después de la primera.", "The end date goes after the start date.");
  if ((Date.parse(d2) - Date.parse(d1)) / 86_400_000 > 366) return no("Como mucho un año.", "One year at most.");
  if (kind !== "season" && d2 < (await hoyNegocio(a.negocio.id))) return no("Esas fechas ya pasaron.", "Those dates already passed.");
  const cerrado = kind === "vacation" ? true : kind === "season" ? false : !!x?.cerrado;
  let ranges: [string, string][] = [];
  if (kind === "own" && !cerrado) {
    const h1 = String(x?.a ?? ""), h2 = String(x?.b ?? "");
    if (!HHMM.test(h1) || !HHMM.test(h2) || h1 === h2) return no("Escribe a qué hora abres y cierras ese día (como 09:00 y 15:00).", "Write when you open and close that day (like 09:00 and 15:00).");
    ranges = [[h1, h2]];
  }
  const nombre = String(x?.nombre ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  const n = (await db().query<{ n: number }>(`select count(*)::int as n from special_hours where business_id = $1 and status = 'active' and date_to >= (now() at time zone 'America/New_York')::date`, [a.negocio.id])).rows[0]!.n;
  if (n >= 50) return no("Tienes muchos días especiales por delante. Quita alguno.", "You have many special days ahead. Remove some.");
  if (kind === "season" && (await db().query(`select 1 from special_hours where business_id = $1 and status = 'active' and kind = 'season'`, [a.negocio.id])).rowCount)
    return no("Ya tienes una temporada: quítala para poner otra.", "You already have a season: remove it to set another.");
  const vj = nombre ? await (await import("@/lib/vivienda-textos")).frenoVivienda(a.negocio.id, { es: [nombre], donde: "Un día especial", actor: a.yo.id }) : null; // Br-2 · Bienes Raíces: vivienda justa
  if (vj) return no(vj.es, vj.en);
  const label = nombre ? { es: nombre, en: nombre } : null;
  const g = await mirando(a, async (c) => {
    await c.query(`insert into special_hours (business_id, kind, date_from, date_to, closed, ranges, label, created_by) values ($1, $2, $3::date, $4::date, $5, $6::jsonb, $7::jsonb, $8)`,
      [a.negocio.id, kind, d1, d2, cerrado, JSON.stringify(ranges), label ? JSON.stringify(label) : null, a.yo.id]);
    await auditar(c, a, "panel.dia_especial", null, { tipo: kind === "vacation" ? "vacaciones" : kind === "season" ? "temporada" : "día propio", desde: d1, hasta: d2, cerrado, horas: ranges.map((r) => r.join("–")).join(", ") || null });
    await alDiaFe(c, a);
  });
  return g.res;
}
export async function especialQuitar(id: string, eid: string): Promise<ResHorario> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  if (!/^\d{1,18}$/.test(String(eid))) return no("Ese día ya no está.", "That day is no longer there.");
  const g = await mirando(a, async (c) => {
    const r = (await c.query<{ desde: string; hasta: string }>(`update special_hours set status = 'removed', removed_at = now() where id = $1::bigint and business_id = $2 and status = 'active' returning date_from::text as desde, date_to::text as hasta`, [eid, a.negocio.id])).rows[0];
    if (r) await auditar(c, a, "panel.dia_especial_quitar", { desde: r.desde, hasta: r.hasta }, null);
    await alDiaFe(c, a);
    return r;
  });
  if (g.res.ok && !g.r) return no("Ese día ya no está.", "That day is no longer there.");
  return g.res;
}

/* ── Quiénes somos ── 300 caracteres por idioma; lo que hay en tu negocio = claves del catálogo de su categoría. */
/* C-018 · Con «Quiénes somos» van el nivel de precio ($ · $$ · $$$ o «Sin indicar»: null) y el año en que abrió. Los dos salen en la tarjeta y en los
   filtros de su categoría (precio; «10 años o más», derivado en la base, 0479). Solo lo que llega se cambia (undefined = no se toca); se valida aquí. */
export async function aboutGuardar(id: string, x: { es: string; en: string; amen: string[]; precio?: number | null; fundado?: number | null; quien?: string[] }): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  // C-019 · «Para quién atiendes» (solo Belleza): lista cerrada h · m · n · q; vacío = «sin indicar». Se valida aquí, no en la pantalla.
  const quien = x?.quien === undefined ? undefined : quienValido(x.quien);
  if (x?.quien !== undefined && quien === undefined) return no("Elige solo Hombres, Mujeres, Niños o Novias y quince.", "Pick only Men, Women, Kids or Brides and quinceañeras.");
  if (quien !== undefined && a.negocio.category_id !== "NEG-BELL") return no("«Para quién atiendes» es solo para Belleza.", "“Who you serve” is only for Beauty.");
  const precio = x?.precio === undefined ? undefined : nivelValido(x.precio);
  if (precio === undefined && x?.precio !== undefined) return no("Elige $, $$, $$$ o «Sin indicar».", "Pick $, $$, $$$ or “Not set”.");
  const anio = new Date().getFullYear();
  const fundado = x?.fundado === undefined ? undefined : x.fundado === null ? null : Number.isInteger(x.fundado) && x.fundado >= 1900 && x.fundado <= anio ? x.fundado : NaN;
  if (Number.isNaN(fundado)) return no(`El año en que abriste va de 1900 a ${anio}.`, `The year you opened goes from 1900 to ${anio}.`);
  const t = (s: unknown) => (typeof s === "string" ? s.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim() : "");
  const es = t(x?.es), en = t(x?.en);
  if (es.length > 300 || en.length > 300) return no("Máximo 300 letras.", "300 characters max.");
  const vj = await (await import("@/lib/vivienda-textos")).frenoVivienda(a.negocio.id, { es: [es], en: [en], donde: "Quiénes somos", actor: a.yo.id }); // Br-2 · Bienes Raíces: vivienda justa
  if (vj) return no(vj.es, vj.en);
  const pedidas = Array.isArray(x?.amen) ? [...new Set(x.amen.filter((k) => typeof k === "string").map(claveAmenidad))].slice(0, 30) : [];
  const validas = (await db().query<{ key: string }>(
    `select key from amenities where key = any($2::text[]) and (categories = '{}' or $1 = any(categories))`, [a.negocio.category_id, pedidas])).rows.map((r) => r.key);
  const amen = pedidas.filter((k) => validas.includes(k));
  const antes = (await db().query(`select about, amenities, price_level as precio, founded_year as fundado, category_attrs->'who' as quien from businesses where id = $1`, [a.negocio.id])).rows[0];
  const about = es || en ? { es, en } : null;
  // Si To'Latino lo había editado, gana lo último: lo del dueño (se quita la marca «EDITADO POR TO'LATINO»; la del precio, solo si lo cambia).
  await tx(async (c) => {
    await c.query(`update businesses set about = $2::jsonb, amenities = $3, admin_edits = admin_edits - 'about', updated_at = now() where id = $1`, [a.negocio.id, about ? JSON.stringify(about) : null, amen]);
    if (precio !== undefined && precio !== antes?.precio) await c.query(`update businesses set price_level = $2, admin_edits = admin_edits - 'price_level' where id = $1`, [a.negocio.id, precio]);
    if (fundado !== undefined) await c.query(`update businesses set founded_year = $2 where id = $1`, [a.negocio.id, fundado]);
    if (quien !== undefined) await c.query(`update businesses set category_attrs = jsonb_set(coalesce(category_attrs, '{}'::jsonb), '{who}', $2::jsonb, true)${JSON.stringify(quienValido(antes?.quien) ?? []) !== JSON.stringify(quien) ? " , admin_edits = admin_edits - 'quien'" : ""} where id = $1`, [a.negocio.id, JSON.stringify(quien)]);
    await recalcularFiltrosTrans(c, a.negocio.id); // lo de su herramienta (asiento de niño, 24/7…) no se marca aquí
    await auditar(c, a, "panel.about", antes, { about, amenities: amen, ...(precio !== undefined ? { precio } : {}), ...(fundado !== undefined ? { fundado } : {}), ...(quien !== undefined ? { quien } : {}) });
  });
  return { ok: true };
}

/* ── Verificación y sello ── Pedir el sello abre un caso en la cola «Sello de verificación» del Super Admin.
   «Ya lo mandé» (cuando To'Latino pidió un dato) lo devuelve a revisión; «Cancelar solicitud» lo saca de la cola. */
export async function selloPedir(id: string): Promise<Res> {
  const a = await entrar(id, "set");
  if (!a) return SIN_ACCESO;
  const r = await tx(async (c) => {
    // 23 dic (S-54) · El negocio se bloquea primero, como en «Revisar el sello» del 360: pedirlo a la vez desde los dos lados deja una sola solicitud.
    await c.query(`select 1 from businesses where id = $1 for update`, [a.negocio.id]);
    const ult = (await c.query<{ id: string; status: string }>(`select id::text, status from verification_requests where business_id = $1 order by created_at desc limit 1 for update`, [a.negocio.id])).rows[0];
    if (ult && ["review", "ok"].includes(ult.status)) return ult.status === "ok" ? "ya" : "revision";
    const veces = (await c.query<{ n: number }>(`select count(*)::int as n from verification_requests where business_id = $1 and created_at > now() - interval '1 day'`, [a.negocio.id])).rows[0]!.n;
    if (veces >= 3) return "muchas";
    if (ult?.status === "info") {
      await c.query(`update verification_requests set status = 'review' where id = $1::bigint`, [ult.id]);
      await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sello', 'verification_request', $1, $2, $3) on conflict do nothing`, [ult.id, a.negocio.id, a.negocio.city_id]);
    } else {
      const v = (await c.query<{ id: string }>(`insert into verification_requests (business_id, status) values ($1, 'review') returning id::text`, [a.negocio.id])).rows[0]!;
      await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sello', 'verification_request', $1, $2, $3)`, [v.id, a.negocio.id, a.negocio.city_id]);
    }
    await auditar(c, a, "panel.sello_pedir", null, null);
    return null;
  });
  if (r === "ya") return no("Ya tienes el sello.", "You already have the badge.");
  if (r === "revision") return no("Tu solicitud ya está en revisión.", "Your request is already in review.");
  if (r === "muchas") return no("Ya pediste el sello varias veces hoy. Prueba mañana.", "You requested the badge several times today. Try tomorrow.");
  return { ok: true };
}
export async function selloCancelar(id: string): Promise<Res> {
  const a = await entrar(id, "set");
  if (!a) return SIN_ACCESO;
  await tx(async (c) => {
    // Primero el caso y después la solicitud, en el mismo orden que decidirSello: así cancelar y decidir a la vez no se traban.
    await c.query(`select 1 from queue_items where business_id = $1 and queue = 'sello' and status = 'open' order by id for update`, [a.negocio.id]);
    const v = (await c.query<{ id: string }>(`update verification_requests set status = 'canceled' where business_id = $1 and status in ('review', 'info') returning id::text`, [a.negocio.id])).rows;
    for (const x of v) await c.query(`update queue_items set status = 'decided', decision = 'canceled', reason = 'El dueño canceló la solicitud', decided_at = now() where queue = 'sello' and subject_id = $1 and status = 'open'`, [x.id]);
    await auditar(c, a, "panel.sello_cancelar", null, null);
  });
  return { ok: true };
}

/* ── Tus licencias (Trámites y profesionales) ── Agregar una del catálogo (en revisión + caso en la cola Licencias),
   ponerle el número (vuelve a revisión), quitarla (retirada, nada se borra; queda al menos una) y «lo que no hago». */
export async function licenciaAgregar(id: string, kind: string, miembro?: string | null, numero?: string | null, quien?: string | null): Promise<Res> {
  const a = await entrar(id, "page"); // PERM · las licencias son de Tu página › Tus licencias (y de la hoja de cada persona del equipo)
  if (!a) return SIN_ACCESO;
  if (typeof kind !== "string" || !/^[a-z][a-z0-9_]{1,23}$/.test(kind)) return no("Esa licencia no existe.", "That license doesn’t exist.");
  // 4h-3: la licencia de una persona del equipo (Doctores y Profesionales) lleva su número desde el principio.
  const mid = miembro == null ? null : String(miembro), num = typeof numero === "string" ? numero.trim().slice(0, 40) : "";
  if (mid !== null && !/^[0-9a-f-]{36}$/.test(mid)) return no("Esa persona ya no está en tu equipo.", "That person is no longer on your team.");
  if (mid !== null && !(a.negocio.category_id === "NEG-SALUD" || a.negocio.category_id === "NEG-PRO")) return no("Esa licencia no existe.", "That license doesn’t exist.");
  if (mid === null && num && !/^[A-Za-z0-9 #./-]+$/.test(num)) return no("Escribe el número como sale en tu licencia.", "Type the number as it appears on your license.");
  if (mid !== null && (!num || !/^[A-Za-z0-9 #./-]+$/.test(num))) return no("Escribe el número como sale en su licencia.", "Type the number as it appears on their license.");
  const r = await tx(async (c) => {
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from licenses where business_id = $1 and created_at > now() - interval '1 day'`, [a.negocio.id])).rows[0]!.n;
    if (n >= 10) return "muchas";
    if (mid !== null && !(await c.query(`select 1 from business_members where id = $1::uuid and business_id = $2 and status = 'active'`, [mid, a.negocio.id])).rowCount) return "persona";
    // CA-7a (P5) · La del negocio: de su categoría o de un permiso que piden sus servicios; el estado sale de la regla, nunca de la pantalla. El licor va por su motor.
    const adm = mid === null ? await (await import("@/lib/permisos-negocio")).licenciaAdmitida(c, a.negocio.id, a.negocio.category_id, kind) : { estado: null };
    if (!adm) return "kind";
    // 0690 · La que da una autoridad local (estado, condado o ciudad) no entra sin su número y sin quién la dio: es con quien el equipo la comprueba.
    const local = (await c.query<{ l: boolean }>(`select local_issuer as l from license_kinds where key = $1`, [kind])).rows[0]?.l === true, dio = local ? quienLaDio(quien) : null;
    if (local && !num) return "numero";
    if (local && !dio) return "quien";
    const ins = (await c.query<{ id: string }>(
      `insert into licenses (business_id, city_id, kind, title, can, cannot, issuer, registry_url, status, source, sort, member_id, number, state, issued_by)
       select $1, $2, k.key, k.title, k.can, coalesce(k.cannot, '[]'::jsonb), k.issuer->>'es', k.registry_url, 'review', 'panel',
              (select coalesce(max(sort), 0) + 1 from licenses where business_id = $1), $5::uuid, nullif($6, ''),
              coalesce($7, (select nullif(estado_negocio($1), ci.state) from cities ci where ci.id = $2)), $8 -- sin estado escrito es el de su ciudad: si el del negocio es otro, se escribe
         from license_kinds k where k.key = $3 and not k.alcohol and ($5::uuid is null or exists (select 1 from license_kind_categories kc where kc.kind = k.key and kc.category_id = $4 and k.holder <> 'negocio'))
       on conflict do nothing returning id::text`, [a.negocio.id, a.negocio.city_id, kind, a.negocio.category_id, mid, num, adm.estado, dio])).rows[0];
    if (!ins) return "ya";
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('lic', 'license', $1, $2, $3)`, [ins.id, a.negocio.id, a.negocio.city_id]);
    await auditar(c, a, "panel.licencia_agregar", null, { kind, ...(mid ? { persona: mid } : {}), ...(adm.estado ? { estado: adm.estado } : {}) });
    return null;
  });
  if (r === "kind") return no("Esa licencia no existe.", "That license doesn’t exist.");
  if (r === "ya") return mid ? no("Esa persona ya tiene esa licencia.", "That person already has that license.") : no("Ya tienes esa licencia.", "You already have that license.");
  if (r === "persona") return no("Esa persona ya no está en tu equipo.", "That person is no longer on your team.");
  if (r === "numero") return no("Escribe el número como sale en tu licencia.", "Type the number as it appears on your license.");
  if (r === "quien") return no(...SIN_QUIEN);
  if (r === "muchas") return no("Agregaste muchas licencias hoy. Prueba mañana.", "You added many licenses today. Try tomorrow.");
  return { ok: true };
}
const SIN_QUIEN = ["Escribe quién te la dio: la ciudad, el condado o el estado (hasta 80 letras).", "Enter who issued it: the city, county or state (up to 80 characters)."] as const;
/* `quien` solo cuenta en la que da una autoridad local (0690); sin él se queda el que tenía. Cambiar el número o quién la dio la vuelve a revisión y borra su fecha. */
export async function licenciaNumero(id: string, licId: string, numero: string, quien?: string | null): Promise<Res> {
  const a = await entrar(id, "page"); // PERM · las licencias son de Tu página › Tus licencias (y de la hoja de cada persona del equipo)
  if (!a) return SIN_ACCESO;
  const n = typeof numero === "string" ? numero.trim().slice(0, 40) : "";
  if (!/^\d{1,18}$/.test(String(licId))) return no("Esa licencia no existe.", "That license doesn’t exist.");
  if (!n || !/^[A-Za-z0-9 #./-]+$/.test(n)) return no("Escribe el número como sale en tu licencia.", "Type the number as it appears on your license.");
  const r = await tx(async (c) => {
    const l = (await c.query<{ id: string; number: string | null; quien: string | null; local: boolean }>(`select l.id::text, l.number, l.issued_by as quien, k.local_issuer as local from licenses l join license_kinds k on k.key = l.kind where l.id = $1::bigint and l.business_id = $2 and l.status <> 'withdrawn' for update of l`, [licId, a.negocio.id])).rows[0];
    if (!l) return "no";
    const dio = l.local && quien != null ? quienLaDio(quien) : l.quien;
    if (l.local && !dio) return "quien";
    if (l.number === n && l.quien === dio) { await auditar(c, a, "panel.licencia_numero", null, { licencia: licId }); return null; }
    // Un número nuevo se vuelve a revisar: sale «en revisión» hasta que el equipo lo confirme en el registro.
    await c.query(`update licenses set number = $2, issued_by = $3, expires_on = null, status = 'review', fecha_dicha = null, biz_reason = null, updated_at = now() where id = $1::bigint`, [licId, n, dio]); // su plazo lo borra la base
    await c.query(`select licencias_refrescar($1)`, [a.negocio.id]); await (await import("@/lib/ninos")).recalcularFiltrosNinos(c, a.negocio.id); // Niños: la tarjeta sigue a la licencia del DHS (4eb)
    await recalcularFiltrosSP(c, a.negocio.id); // «El médico habla español» sale de las licencias verificadas del equipo
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('lic', 'license', $1, $2, $3) on conflict do nothing`, [l.id, a.negocio.id, a.negocio.city_id]);
    await auditar(c, a, "panel.licencia_numero", null, { licencia: licId });
    return null;
  });
  if (r === "quien") return no(...SIN_QUIEN);
  if (r) return no("Esa licencia no existe.", "That license doesn’t exist.");
  return { ok: true };
}
/* CA-7a (P5) · «Ya la renové»: muchas se renuevan con el mismo número. La que venció o no se pudo verificar vuelve a revisión; la que sigue vigente y vence pronto
   (RENUEVA_DIAS) solo abre su caso: sus servicios no dejan de salir mientras el equipo la mira. La fecha nueva la pone el equipo, nunca el negocio.
   S-58 · `tramite`: el número de la renovación que da el estado. Con él, antes de vencer, los carros de un dealer siguen hasta 10 días más; sin él se manda igual y no da días. */
export async function licenciaRenovada(id: string, licId: string, tramite?: string | null): Promise<Res> {
  const a = await entrar(id, "page");
  if (!a) return SIN_ACCESO;
  if (!/^\d{1,18}$/.test(String(licId))) return no("Esa licencia no existe.", "That license doesn’t exist.");
  const pelado = (x: string) => x.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const t = typeof tramite === "string" ? tramite.trim().slice(0, 40) : "";
  if (t && !(/^[A-Za-z0-9 #./-]{3,40}$/.test(t) && /\d/.test(t))) return no("Escribe el número de trámite como sale en tu renovación.", "Type the application number as it appears on your renewal.");
  const r = await tx(async (c) => {
    const l = (await c.query<{ id: string; numero: string | null; vigente: boolean; pronto: boolean; est: string }>(
      `select l.id::text, l.number as numero, l.status as est, l.status = 'valid' and licencia_vale(l.id) as vigente,
              coalesce(l.expires_on <= fecha_en_ciudad(l.city_id, now()) + $3::int, ${FALTA_FECHA_SQL("l", "k")}) as pronto
         from licenses l join license_kinds k on k.key = l.kind and not k.alcohol where l.id = $1::bigint and l.business_id = $2 and l.status <> 'withdrawn' for update of l`, [licId, a.negocio.id, RENUEVA_DIAS])).rows[0];
    if (!l) return "no";
    if (!l.numero) return "numero";
    if (t && pelado(t) === pelado(l.numero)) return "mismo";
    if (l.est === "review") return null; // ya está en revisión
    if (l.vigente && !l.pronto) return "lejos";
    if (l.vigente) await c.query(`update licenses set renovada_at = now(), renovacion_num = coalesce($2, renovacion_num), updated_at = now() where id = $1::bigint`, [licId, t || null]); // S-58 · enviada a tiempo: la base calcula hasta cuándo sigue publicado (1303)
    else {
      await c.query(`update licenses set status = 'review', renovada_at = now(), renovacion_num = coalesce($2, renovacion_num), biz_reason = null, updated_at = now() where id = $1::bigint`, [licId, t || null]);
      await c.query(`select licencias_refrescar($1)`, [a.negocio.id]); await (await import("@/lib/ninos")).recalcularFiltrosNinos(c, a.negocio.id);
      await recalcularFiltrosSP(c, a.negocio.id);
    }
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('lic', 'license', $1, $2, $3) on conflict do nothing`, [l.id, a.negocio.id, a.negocio.city_id]);
    await auditar(c, a, "panel.licencia_renovada", null, { licencia: licId, vigente: l.vigente, tramite: !!t });
    return null;
  });
  if (r === "numero") return no("Primero escribe el número de tu licencia.", "First enter your license number.");
  if (r === "mismo") return no("Ese es el número de tu licencia. Escribe el del trámite de la renovación.", "That is your license number. Enter the renewal application number.");
  if (r === "lejos") return no("Todavía le queda tiempo: avísanos cuando falten 60 días o menos.", "It still has time: let us know when 60 days or fewer are left.");
  if (r) return no("Esa licencia no existe.", "That license doesn’t exist.");
  return { ok: true };
}
/* 1235 · Hasta cuándo vale, como lo dice el documento del negocio (MM/DD/AAAA). Es su palabra: no cambia si la licencia cuenta. El equipo la ve en el caso y pone la que comprueba. */
export async function licenciaFecha(id: string, licId: string, fecha: string): Promise<Res> {
  const a = await entrar(id, "page");
  if (!a) return SIN_ACCESO;
  if (!/^\d{1,18}$/.test(String(licId))) return no("Esa licencia no existe.", "That license doesn’t exist.");
  const f = typeof fecha === "string" ? fechaIso(fecha) : null;
  if (!diaReal(f)) return no("Escribe la fecha como MM/DD/AAAA.", "Type the date as MM/DD/YYYY.");
  const r = await tx(async (c) => {
    const l = (await c.query<{ id: string; est: string; falta: boolean; dicha: string | null; pasada: boolean; lejos: boolean }>(
      `select l.id::text, l.status as est, ${FALTA_FECHA_SQL("l", "k")} as falta, l.fecha_dicha::text as dicha, $3::date < fecha_en_ciudad(l.city_id, now()) as pasada, $3::date > fecha_en_ciudad(l.city_id, now()) + 3660 as lejos
         from licenses l join license_kinds k on k.key = l.kind and not k.alcohol where l.id = $1::bigint and l.business_id = $2 and l.status <> 'withdrawn' for update of l`, [licId, a.negocio.id, f])).rows[0];
    if (!l) return "no";
    if (!l.falta || !["valid", "review"].includes(l.est)) return "tiene";
    if (l.pasada) return "pasada";
    if (l.lejos) return "lejos";
    if (l.dicha !== f) await c.query(`update licenses set fecha_dicha = $2::date, updated_at = now() where id = $1::bigint`, [licId, f]);
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('lic', 'license', $1, $2, $3) on conflict do nothing`, [l.id, a.negocio.id, a.negocio.city_id]);
    if (l.dicha !== f) await auditar(c, a, "panel.licencia_fecha", { licencia: licId, fecha: l.dicha }, { licencia: licId, fecha: f });
    return null;
  });
  if (r === "tiene") return no("Esa licencia no espera una fecha.", "That license isn’t waiting for a date.");
  if (r === "pasada") return no("Esa fecha ya pasó: renueva la licencia y escribe la nueva.", "That date has passed: renew the license and enter the new one.");
  if (r === "lejos") return no("Revisa el año: la fecha queda demasiado lejos.", "Check the year: the date is too far away.");
  if (r) return no("Esa licencia no existe.", "That license doesn’t exist.");
  return { ok: true };
}
export async function licenciaQuitar(id: string, licId: string): Promise<Res> {
  const a = await entrar(id, "page"); // PERM · las licencias son de Tu página › Tus licencias (y de la hoja de cada persona del equipo)
  if (!a) return SIN_ACCESO;
  if (!/^\d{1,18}$/.test(String(licId))) return no("Esa licencia no existe.", "That license doesn’t exist.");
  const r = await tx(async (c) => {
    const deP = (await c.query<{ m: string | null; cat: boolean }>(`select member_id::text as m, exists (select 1 from license_kind_categories kc where kc.kind = licenses.kind and kc.category_id = $3) as cat from licenses where id = $1::bigint and business_id = $2`, [licId, a.negocio.id, a.negocio.category_id])).rows[0];
    if (!deP) return "no";
    // CA-7a · La que piden unos servicios (de otra categoría o ninguna) sí se puede quitar aunque sea la única: esos servicios dejan de salir.
    const vivas = (await c.query<{ n: number }>(`select count(*)::int as n from licenses where business_id = $1 and member_id is null and status <> 'withdrawn' and exists (select 1 from license_kind_categories kc where kc.kind = licenses.kind and kc.category_id = $2)`, [a.negocio.id, a.negocio.category_id])).rows[0]!.n;
    if (deP.m === null && deP.cat && vivas <= 1) return "una";
    const u = await c.query(`update licenses set status = 'withdrawn', updated_at = now() where id = $1::bigint and business_id = $2 and status <> 'withdrawn'`, [licId, a.negocio.id]);
    if (!u.rowCount) return "no";
    await c.query(`update queue_items set status = 'decided', decision = 'withdrawn', reason = 'El dueño la quitó', decided_at = now() where queue = 'lic' and subject_id = $1 and status = 'open'`, [String(licId)]);
    await c.query(`select licencias_refrescar($1)`, [a.negocio.id]); await (await import("@/lib/ninos")).recalcularFiltrosNinos(c, a.negocio.id); // Niños: la tarjeta sigue a la licencia del DHS (4eb)
    await recalcularFiltrosSP(c, a.negocio.id); // «El médico habla español» sale de las licencias verificadas del equipo
    await auditar(c, a, "panel.licencia_quitar", { licencia: licId }, null);
    return null;
  });
  if (r === "una") return no("Tu página necesita al menos una licencia aquí.", "Your page needs at least one license here.");
  if (r) return no("Esa licencia no existe.", "That license doesn’t exist.");
  return { ok: true };
}
export async function noHago(id: string, i: number): Promise<Res> {
  const a = await entrar(id, "cat");
  if (!a) return SIN_ACCESO;
  const f = NO_HAGO((es) => es)[Number(i)];
  if (!f) return no("Elige una opción.", "Pick an option.");
  const x: [string, string] = [f[0], f[1]]; // se guarda el par [español, inglés] del código, igual que siempre
  const legal = (await db().query(`select 1 from licenses where business_id = $1 and status <> 'withdrawn' and kind = any($2::text[]) limit 1`, [a.negocio.id, LIC_LEGAL])).rowCount;
  if (!legal) return no("Esto es para negocios con licencia legal.", "This is for businesses with a legal license.");
  const antes = (await db().query(`select category_attrs->'cant' as cant from businesses where id = $1`, [a.negocio.id])).rows[0]?.cant ?? null;
  await tx(async (c) => {
    await c.query(`update businesses set category_attrs = jsonb_set(category_attrs, '{cant}', $2::jsonb), updated_at = now() where id = $1`, [a.negocio.id, JSON.stringify(x)]);
    await auditar(c, a, "panel.no_hace", antes, x);
  });
  return { ok: true };
}
