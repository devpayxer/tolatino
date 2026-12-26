"use server";
import { TOPE_SUBS } from "@/lib/especialidades-comun";
import { claveAmenidad } from "@/lib/amenidades";
import { confianzaDelAlta } from "@/lib/confianza";
import { SIN_ABOGADO } from "@/lib/catalogo-sub";
import type { PoolClient } from "pg";
import { db, tx } from "@/lib/db";
import { puntoFinal, sugerir } from "@/lib/direcciones";
import { dispositivo, mismoOrigen, yo } from "@/lib/cuenta";
import { anotarReferido, codigoPermitido, codigoVivo } from "@/lib/crecimiento/promotores";
import { ubicacion } from "@/lib/ubicacion";
import { falta, precioMal, pesos, guardadas, cocinaCasa, daysOf, derive, descEs, horasDe, items as itemsDe, needZone, ok as okPaso, opOf, limpiasC1, plantillaHoras, SEQ, zoneOf, type Borrador, type PlantillaCat } from "./logica";
import { evento } from "@/lib/eventos";
import { ACEPTABLES, aceptarEn, contextoAceptar } from "@/lib/legal";
import { altaAuto, AltaAutoNo, datosAlta } from "@/lib/onb/alta-auto";
import { asegurarTarifa } from "@/lib/tarifa";
import { herramientaAplicar } from "@/lib/oficios";
import { nacerSalud } from "@/lib/salud-pro";
import { altaCatalogo, AltaCatNo, catalogoOn, datosAltaCat } from "@/lib/onb/alta-catalogo";
import { guardarTrans, recalcularFiltrosTrans } from "@/lib/transporte";
import { sigueDe } from "@/lib/onb/alta-sigue";
import { aplicarRespuestas } from "@/lib/onb/alta-respuestas";
import { altaLista } from "@/lib/onb/alta-lista";
import { revisarEscritos, type Revisado } from "@/lib/escrito-a-mano";
import { controlAlta } from "@/lib/onb/sugerencias";
import { CHIP_ESP, zonaAuto, type Sigue } from "@/lib/onb/alta-auto-comun";
import { SERVICIOS_CONTADOS } from "@/lib/visible-publico";
import { fechaEn } from "@/lib/zona";
import { idioma } from "@/lib/idioma";

/* Publica tu negocio v2: el borrador vive en el servidor (onboarding_drafts) para seguir desde otro teléfono. La
   pantalla lo guarda solo, con pausas; el servidor valida tamaño y forma. Las fotos nunca van aquí (son media). */

const PASOS = new Set(["A1", "B1", "C1", "D1", "E1", "F1", "H1"]);
const MAX = 64 * 1024;

// solo lectura
export async function leerBorrador() {
  const me = await yo();
  if (!me) return null;
  const r = (await db().query<{ step: string; answers: Record<string, unknown>; business_id: string | null }>(
    `select step, answers, business_id from onboarding_drafts where user_id = $1`, [me.id])).rows[0];
  return r ? { paso: r.step, d: r.answers, negocio: r.business_id } : null;
}

export async function guardarBorrador(paso: string, d: Record<string, unknown>) {
  if (!(await mismoOrigen())) return { ok: false as const };
  const me = await yo();
  if (!me) return { ok: false as const };
  if (!PASOS.has(paso) || typeof d !== "object" || d === null || Array.isArray(d)) return { ok: false as const };
  const json = JSON.stringify(d);
  // Nada de imágenes en el borrador (el prototipo guardaba data: URLs): las fotos son filas de media.
  if (json.length > MAX || /data:image\//.test(json)) return { ok: false as const };
  await db().query(
    `insert into onboarding_drafts (user_id, step, answers) values ($1, $2, $3::jsonb)
     on conflict (user_id) do update set step = excluded.step, answers = excluded.answers
      where onboarding_drafts.completed_at is null`, [me.id, paso, json]);
  return { ok: true as const };
}

/* «Emergencias 24 horas» y la zona que se marcaron en el alta quedan guardadas (Auto las guarda altaAuto). Hogar: con la función del panel
   (herramientaAplicar, lib/oficios.ts). La zona que el panel no ofrece (5 millas) y la de las demás categorías con «¿Hasta dónde vas?» (Fiestas) van
   directo a service_radius_mi: el insert solo la pone a quien va a domicilio. El «24 horas» de Transporte ya queda con su etiqueta al crear el negocio. */
async function altaZonaY24(c: PoolClient, x: { cat: string; negocio: string; actor: string; zona: number | null; tool: { h24?: boolean; zone?: number | null } | undefined }) {
  if (x.cat === "NEG-AUTO") return;
  const z = Number(x.tool?.zone) || 0, panel = x.cat === "NEG-HOGAR" && [10, 15, 20, 30].includes(z);
  if (x.cat === "NEG-HOGAR") {
    const r = await herramientaAplicar(c, x.negocio, x.cat, { h24: !!x.tool?.h24, ...(panel ? { zone: z } : {}) }, x.actor);
    if (!r.ok) throw new AltaCatNo(r.es, r.en, "C1");
  }
  if (!panel && z > 0 && x.zona == null) await c.query(`update businesses set service_radius_mi = $2 where id = $1`, [x.negocio, Math.min(100, Math.round(z))]);
}

/* 9n-7 · «Publicar otro negocio» (ONB-NEG-A1 publicado; LAUNCH L49 (11)): el borrador publicado se guarda tal cual en onboarding_drafts_done
   (nada se borra; Analítica lo sigue contando) y el de la persona vuelve a empezar en B1, sin nada del negocio anterior. El panel ya maneja
   varios negocios por cuenta. Tope: NEGOCIOS_POR_CUENTA activos como dueña (antiabuso; más, por Soporte). */
const NEGOCIOS_POR_CUENTA = 5;
export async function publicarOtro() {
  if (!(await mismoOrigen())) return { ok: false as const, mensaje: { es: "No permitido.", en: "Not allowed." } };
  const me = await yo();
  if (!me) return { ok: false as const, mensaje: { es: "Entra para publicar.", en: "Sign in to publish." } };
  const n = (await db().query<{ n: number }>(`select count(*)::int as n from businesses where owner_user_id = $1 and status = 'active'`, [me.id])).rows[0]?.n ?? 0;
  if (n >= NEGOCIOS_POR_CUENTA) return { ok: false as const, mensaje: { es: `Ya tienes ${n} negocios. Para publicar otro, escríbele a Soporte.`, en: `You already have ${n} businesses. To list another, write to Support.` } };
  const ok = await tx(async (c) => {
    const r = (await c.query(
      `insert into onboarding_drafts_done (user_id, step, answers, imported_from, promo_code, started_at, completed_at, business_id)
       select user_id, step, answers, imported_from, promo_code, started_at, completed_at, business_id from onboarding_drafts
        where user_id = $1 and completed_at is not null for update`, [me.id])).rowCount;
    if (!r) return false;
    await c.query(`update onboarding_drafts set step = 'B1', answers = '{}'::jsonb, imported_from = null, promo_code = null, started_at = now(), completed_at = null, business_id = null
                    where user_id = $1 and completed_at is not null`, [me.id]);
    return true;
  });
  return ok ? { ok: true as const } : { ok: false as const, mensaje: { es: "Todavía no has publicado un negocio.", en: "You have not listed a business yet." } };
}

/* Empezar de nuevo: el borrador se reemplaza (es trabajo en curso de la persona, no un registro publicado). */
export async function empezarDeNuevo() {
  if (!(await mismoOrigen())) return { ok: false as const };
  const me = await yo();
  if (!me) return { ok: false as const };
  await db().query(`update onboarding_drafts set step = 'B1', answers = '{}'::jsonb, started_at = now() where user_id = $1 and completed_at is null`, [me.id]);
  return { ok: true as const };
}

const N = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/* ¿Ya hay un negocio con ese nombre en la ciudad? (B1: «Ya hay un … en To'Latino. ¿Es tuyo?») */
// solo lectura
export async function negocioIgual(nombre: string) {
  const n = N(String(nombre ?? "").slice(0, 60));
  if (n.length < 3) return null;
  const me = await yo(), loc = await ubicacion(me);
  const r = await db().query<{ id: string; name: string }>(
    `select id, name from businesses
      where city_id = $1 and status in ('active', 'temp_closed')
        and trim(regexp_replace(lower(unaccent(name)), '[^a-z0-9]+', ' ', 'g')) = $2 limit 1`, [loc.ciudad, n]);
  return r.rows[0] ?? null;
}

/* E1 · rento espacio: los negocios de la ciudad donde podría estar (por nombre; de su categoría primero). */
// solo lectura
export async function anfitriones(q: string, cat: string | null) {
  const me = await yo(), loc = await ubicacion(me);
  const t = N(String(q ?? "").slice(0, 40));
  const r = await db().query<{ id: string; name: string; address: string | null; foto: string | null }>(
    `select b.id, b.name, b.address,
            (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as foto
       from businesses b
      where b.city_id = $1 and b.status = 'active' and b.geo is not null and not b.works_from_home
        and ($2 = '' or lower(unaccent(b.name)) like '%' || $2 || '%')
      order by (b.category_id = $3) desc, b.name limit $4`, [loc.ciudad, t, cat, t ? 6 : 4]);
  return r.rows.map((x) => ({ id: x.id, name: x.name, addr: (x.address ?? "").replace(/, Hazleton.*$/i, ""), foto: x.foto }));
}

/* El punto de la dirección del alta: uno solo para publicar y para avisar en E1. Null = no se ubica; «otro» = está en otro estado que su ciudad (0788). */
async function puntoDelAlta(c: { query: PoolClient["query"] }, centro: { lat: number; lng: number; state: string }, x: { addr: string; zip?: unknown; pin?: unknown }): Promise<{ lat: number; lng: number; estado: string | null } | "otro" | null> {
  const zip = /^\d{5}$/.test(String(x.zip ?? "")) ? String(x.zip) : null;
  const pin = Array.isArray(x.pin) && x.pin.length === 2 ? { lat: Number(x.pin[0]), lng: Number(x.pin[1]) } : null;
  if (zip) { const u = await puntoFinal(c, x.addr, zip, pin); return u.error ? null : u.estado && u.estado !== centro.state ? "otro" : u.lat != null && u.lng != null ? { lat: u.lat, lng: u.lng, estado: u.hallada ? u.estado : null } : null; }
  const s = (await sugerir(x.addr, { lat: centro.lat, lng: centro.lng, estado: centro.state }, 1))[0];
  return s && s.calidad !== "calle" && s.estado === centro.state ? { lat: s.lat, lng: s.lng, estado: s.estado } : null;
}
/* E1 · ¿La dirección que escribió se ubica? (con la misma regla de publicar). Sin sesión o corta, no se avisa nada. */
// solo lectura
export async function direccionSeUbica(addr: string, zip: string | null, pin: [number, number] | null): Promise<boolean> {
  const a = String(addr ?? "").replace(/\s+/g, " ").trim().slice(0, 120), me = a.length >= 4 ? await yo() : null;
  if (!me) return true;
  return !!(await puntoDelAlta(db(), (await ubicacion(me)).c, { addr: a, zip, pin }));
}

/* ── Publicar ── El servidor vuelve a pasar TODAS las reglas del diseño (las mismas de la pantalla, lib/onb + logica) y
   crea el negocio en una sola transacción: negocio, plan Pro de prueba, dueño, horario, fotos (pasan de la persona al
   negocio) y, si renta espacio, la solicitud al local. Nada se borra: el borrador queda completado. */

// 9h · Los códigos (HZL30 y los de cada promotor) viven en promo_codes (0138) y se administran en Super Admin › Crecimiento › Promotores.
const NN = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const hhmm = (h: number) => { const H = ((Math.round(h * 2) / 2) % 24 + 24) % 24; return `${String(Math.floor(H)).padStart(2, "0")}:${H % 1 ? "30" : "00"}`; };

export type RespPublicar =
  | { ok: true; negocio: { id: string; nombre: string; minutos: number; hasta: string; items: number; fotos: number; sigue?: Sigue[] } }
  | { ok: false; mensaje: { es: string; en: string }; paso?: string; campo?: "promo" };

class FotoNoAdjunta extends Error {} // lanzada dentro de la transacción: deshace todo el pedido (ni negocio ni plan ni nada)
// E-1 (cambio 11) · Otro toque ya lo publicó (se vio dentro de la transacción, con el candado de la persona): se devuelve ese negocio, no un error.
class YaPublicado extends Error {}
/* Lo que muestra «PUBLICADA» de un negocio ya publicado por esta persona (el mismo cálculo que page.tsx). */
async function publicadoDe(userId: string): Promise<RespPublicar> {
  const r = (await db().query<{ id: string; name: string; items: number; fotos: number; hasta: string | null; tz: string; minutos: number | null }>(
    `select b.id, b.name, ${SERVICIOS_CONTADOS("b")} as items, coalesce(s.photo_count, 0) as fotos, b.category_attrs->'onb'->'trial'->>'until' as hasta, zona_negocio(b.id) as tz,
            extract(epoch from (o.completed_at - o.started_at))::int / 60 as minutos
       from onboarding_drafts o join businesses b on b.id = o.business_id left join business_stats_cache s on s.business_id = b.id
      where o.user_id = $1 and o.completed_at is not null`, [userId])).rows[0];
  if (!r) return { ok: false, mensaje: { es: "No se pudo publicar.", en: "Couldn’t publish." } };
  // La fecha como la escribe publicar() (en el idioma de quien publica).
  const hasta = r.hasta ? fechaEn(r.hasta, (await idioma()) === "es", r.tz, { day: "numeric", month: "short" }).replace(".", "") : "";
  return { ok: true, negocio: { id: r.id, nombre: r.name, minutos: r.minutos ?? 0, hasta, items: r.items, fotos: r.fotos, sigue: await sigueDe(r.id) } };
}
export async function publicar(dIn: Borrador): Promise<RespPublicar> {
  const no = (es: string, en: string, paso?: string, campo?: "promo"): RespPublicar => ({ ok: false, mensaje: { es, en }, paso, ...(campo ? { campo } : {}) });
  if (!(await mismoOrigen())) return no("No permitido.", "Not allowed.");
  const me = await yo();
  if (!me) return no("Entra para publicar.", "Sign in to publish.", "A1");
  const prev = (await db().query<{ business_id: string | null }>(`select business_id from onboarding_drafts where user_id = $1 and completed_at is not null`, [me.id])).rows[0];
  if (prev?.business_id) return publicadoDe(me.id); // E-1 (cambio 11) · el segundo toque recibe el negocio ya publicado, no un error
  if (!dIn || typeof dIn !== "object" || JSON.stringify(dIn).length > MAX) return no("No se pudo publicar.", "Couldn’t publish.");
  const corto = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const d = { ...dIn, name: corto(dIn.name, 48), addr: corto(dIn.addr, 120), ref: corto(dIn.ref, 50), joinName: corto(dIn.joinName, 60),
    subs: (Array.isArray(dIn.subs) ? dIn.subs : []).slice(0, TOPE_SUBS).map((s) => corto(s, 80)),
    cust: (Array.isArray(dIn.cust) ? dIn.cust : []).slice(0, 60).map((c) => ({ n: corto(c?.n, 60), p: typeof c?.p === "string" ? c.p.slice(0, 20) : Number(c?.p ?? 0), u: "fijo", dur: 0 })).filter((c) => c.n.length >= 2),
    join: typeof dIn.join === "string" && /^[a-z0-9-]{2,80}$/.test(dIn.join) ? dIn.join : null } as Borrador;
  // 9n · La categoría tiene que estar activa en la ciudad de quien publica (Super Admin › Catálogo › activa por ciudad) y, si no tocó su
  // horario, empieza con la plantilla del Catálogo (la misma que vio en la pantalla).
  const loc = await ubicacion(me);
  const kc = d.cat ? (await db().query<{ ok: boolean; h: PlantillaCat["horario"] }>(
    `select status = 'on' and not ($2 = any(off_cities)) as ok, onb->'horario' as h from categories where id = $1`, [d.cat, loc.ciudad])).rows[0] : null;
  if (d.cat && !kc?.ok) return no("Esa categoría no está disponible en tu ciudad. Elige otra.", "That category isn’t available in your city. Pick another one.", "B1");
  if (!Array.isArray(d.days) && d.cat === "NEG-TRANS" && d.own?.h24) d.days = horasDe(d.cat, d.own); // «24 horas» abre de verdad las 24 horas (TR-2, regla 10)
  if (!Array.isArray(d.days) && d.cat && d.cat !== "NEG-FE") d.days = plantillaHoras(kc?.h) ?? null;
  // CA-5 · Una categoría (que no es Auto) con el catálogo encendido: sus artículos son filas reales de items (lib/onb/alta-catalogo.ts), no la lista de
  // datos.ts; D1 lo revisa el alta común con las plantillas de la base. Dentro de la transacción se vuelve a leer «for share»: si cambió, no se publica.
  const catOn = !!d.cat && d.cat !== "NEG-AUTO" && (await catalogoOn(db(), d.cat));
  d.altaCat = catOn; // lo decide el servidor (nunca lo que mande la pantalla): D1 lo revisa okAuto y, al publicar, altaCatalogo con la base
  d.own = d.cat ? limpiasC1(d) : {}; // solo respuestas que la pregunta ofrece, y solo de las preguntas que se le hacen
  d.control = d.cat ? (await controlAlta([d.cat]))[d.cat] : undefined; // igual: qué sugerencias están retenidas lo dice la base, nunca la pantalla
  const malP = precioMal(d); // un precio mal escrito se dice; antes contaba $0
  if (malP) return no(malP.es, malP.en, "D1");
  for (const p of SEQ) if (!okPaso(p, d)) return no(falta(p, d)!.es, falta(p, d)!.en, p);
  // Br-2 · Bienes Raíces: el nombre y lo que escribe a mano siguen la ley de vivienda justa desde el alta; cada uno vuelve a su paso.
  if (d.cat === "NEG-INMUEBLE") {
    const { frenoViviendaDe } = await import("@/lib/vivienda-textos");
    for (const [ts, paso] of [[[d.name], "B1"], [d.cust.map((x) => x.n), "D1"]] as const) { const vj = await frenoViviendaDe(d.cat, [...ts]); if (vj) return no(vj.es, vj.en, paso); }
  }
  const op = opOf(d), dv = derive(d), o = d.own, its = itemsDe(d);
  // Fotos: tienen que ser de esta persona, subidas por ella y visibles.
  const pedidas = [...new Set([d.cover, ...(Array.isArray(d.gallery) ? d.gallery : [])].filter((x): x is string => typeof x === "string" && x !== ""))];
  const fotos = pedidas.filter((x) => /^[0-9a-f-]{36}$/.test(x));
  if (!fotos.length || fotos[0] !== d.cover) return no("Falta tu foto.", "Your photo is missing.", "F1");
  // Todo o nada: una foto que no es un id, o de más (el tope son 13), no se descarta en silencio.
  if (fotos.length !== pedidas.length || fotos.length > 13) return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again.", "F1");
  const mias = (await db().query<{ id: string }>(`select id::text from media where id = any($1::uuid[]) and owner_kind = 'user' and owner_id = $2 and status = 'visible' and not rev_sin_c2 and not private`, [fotos, me.id])).rows.map((r) => r.id);
  if (!mias.includes(d.cover!)) return no("Vuelve a subir tu foto.", "Upload your photo again.", "F1");
  // Todo o nada: si alguna de las otras no se puede adjuntar (no es suya, no está visible, es privada o está en revisión) no se publica nada; la persona queda en este paso con lo demás.
  if (mias.length !== fotos.length) return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again.", "F1");
  const subs = (await db().query<{ id: string; es: string }>(`select id, name->>'es' as es from subcategorias_vivas v where category_id = $1 and ${SIN_ABOGADO("v.id")}`, [d.cat])).rows;
  const subIds = d.subs.map((s) => subs.find((x) => NN(x.es) === NN(s))?.id).filter((x): x is string => !!x);
  // E-1 (cambio 3) · Un taller de Auto que no resuelve ninguna especialidad viva no se publica (quedaría sin servicios).
  const auto = d.cat === "NEG-AUTO", autoCasa = auto && op === "casa", hogarCasa = d.cat === "NEG-HOGAR" && op === "casa", conBase = autoCasa || hogarCasa;
  if (auto && !subIds.length) return no("Elige qué hace tu taller.", "Pick what your shop does.", "B1");
  // 9h · El código (si lo trae): sus días de prueba; el de un promotor no vale para su propia cuenta ni para alguien de su mismo dispositivo (antiabuso 5d).
  const dev = await dispositivo(false);
  // 21 nov · Lo ESCRITO manda, aplicado o no (antes solo contaba si la pantalla decía «aplicado»: quien escribía su código y tocaba «Publicar» sin
  // tocar «Aplicar», o antes de que «Aplicar» contestara, publicaba sin el código y sin enterarse: el promotor perdía su negocio traído y el dueño
  // sus días; así falló cre9h una vez en el CI 44856657972). Y un código escrito que no vale no se ignora callado: no se publica y se dice.
  const escrito = String(d.promo ?? "").trim();
  const promo = escrito ? await codigoVivo(escrito) : null;
  const promoOk = !!promo && (await tx((c) => codigoPermitido(c, promo, me.id, dev)));
  if (escrito && !promoOk) return no("Ese código no existe o ya venció. Corrígelo o bórralo para publicar.", "That code does not exist or has expired. Fix it or clear it to publish.", "F1", "promo");
  const dias = promoOk ? promo!.dias : 30;
  const fin = new Date(Date.now() + dias * 864e5);
  const hasta = fechaEn(fin, (await idioma()) === "es", loc.c.tz, { day: "numeric", month: "short" }).replace(".", "");
  const tel = (await db().query<{ phone: string }>(`select phone from users where id = $1`, [me.id])).rows[0]?.phone ?? null;
  const operacion = op === "casa" ? "casa" : op === "ambos" ? "ambos" : op === "rento" ? "rento" : "local";
  // E-1 (cambio 5) y 23 dic · Ninguna categoría escribe ya lo que vende en category_attrs.items (no salía en la página ni se podía editar): son filas reales de items (lib/onb/alta-auto.ts, alta-catalogo.ts y alta-lista.ts).
  const deAlta = d.cat === "NEG-PRO" && !catOn;
  const attrs = { onb: { op, own: o, tool: dv.tool ?? {}, cx: dv.cx ?? {}, mods: dv.mods ?? {}, via: d.via, trial: { until: fin.toISOString(), days: dias, promo: promoOk ? promo!.code : null } } };
  // E-1 · La zona de un taller va de 10 a 30 millas (las del panel, Tu herramienta).
  const zona = needZone(op) ? (auto ? zonaAuto(zoneOf(d)) : Math.max(1, Math.min(100, zoneOf(d)))) : null;
  const base = NN(d.name).replace(/ /g, "-").slice(0, 60) || "negocio";
  const nombreYo = [me.first_name, me.last_name].filter(Boolean).join(" ") || me.nick || "Dueño";
  const minutos = d.t0 ? Math.max(1, Math.round((Date.now() - Number(d.t0)) / 60000)) : 0;
  const acepta = await contextoAceptar();
  let id: string, creados = 0, escritos: Revisado["ocultos"] = [];
  try { // E-1 · fuera del de las fotos: «ya publicado» (otro toque) y el alta de Auto que no se pudo hacer (todo se deshizo)
  try { id = await tx(async (c) => {
    // E-1 (cambio 11) · Un candado por persona: dos toques de «Publicar» no crean dos negocios; el segundo ve el primero y lo devuelve.
    await c.query(`select pg_advisory_xact_lock(hashtext('publicar:' || $1::text))`, [me.id]);
    if ((await c.query(`select 1 from onboarding_drafts where user_id = $1 and completed_at is not null and business_id is not null for update`, [me.id])).rowCount) throw new YaPublicado();
    if (d.cat && !auto && (await catalogoOn(c, d.cat, true)) !== catOn) throw new AltaCatNo("Tu categoría cambió mientras publicabas. Revisa lo que vendes.", "Your category changed while you were publishing. Check what you sell.", "D1");
    let slug = base;
    for (let i = 2; (await c.query(`select 1 from businesses where id = $1`, [slug])).rowCount; i++) slug = `${base}-${i}`;
    await c.query(
      `insert into businesses (id, city_id, category_id, subcategory_ids, name, status, origin, owner_user_id, operation, hosted_at_business_id,
                               address, address_ref, works_from_home, service_radius_mi, phone, filter_values, amenities, modules_on, category_attrs)
       values ($1, $2, $3, $4, $5, 'active', 'self', $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::jsonb)`,
      [slug, loc.ciudad, d.cat, subIds, d.name, me.id, operacion, op === "rento" && d.join ? d.join : null,
        op === "casa" ? null : d.addr.trim() || null, op === "rento" && d.joinName && !d.join ? `Dentro de ${d.joinName}` : conBase ? null : d.ref?.trim() || null,
        // E-1 (cambio 1) · Un taller que va a domicilio no tiene local: su punto base es su casa. Se guarda como «desde casa» (works_from_home).
        // H-3 · Lo mismo el oficio de Hogar que va a la casa del cliente: su calle no se guarda (la cita confirmada se la daría al cliente).
        // Sin dirección, su punto público sale redondeado a la celda de ~500 m (0491) en la ficha, el mapa y las millas, también si después lo cambia en el panel.
        op === "home" || conBase, zona, tel,
        (dv.tags ?? []) as string[], ((dv.amen ?? []) as string[]).filter((x) => !(auto && Object.hasOwn(CHIP_ESP, x))).map(claveAmenidad), Object.keys(dv.mods ?? {}), JSON.stringify(attrs)]);
    // B-0 · Belleza: «A comisión» se elige en el alta y se guardaba solo en el borrador (el negocio nacía «Empleados»). «Rentan su silla» espera a que se pueda invitar a quien
    // renta con su propia cuenta de cobro (B-1): sin eso su depósito iría a la cuenta del local.
    if (d.cat === "NEG-BELL" && op !== "rento" && o?.team === "comm") await c.query(`update businesses set svc_model = 'comm' where id = $1`, [slug]);
    await asegurarTarifa(c, slug); // Auto y Hogar, con o sin catálogo encendido: su tarifa por hora nace guardada (la de fábrica); otra categoría, nada
    if (d.cat === "NEG-SALUD") await nacerSalud(c, slug, me.id, (dv.tool ?? null) as Parameters<typeof nacerSalud>[3]); // DO-1 · sus seguros y su precio sin seguro
    // 9dd-6 (BP) · Quien cocina en casa aceptó la línea «cumplo las leyes de comida de mi estado»: queda en la auditoría (solo inserción), con el negocio.
    if (cocinaCasa(d)) await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, 'negocio.leyes_comida', 'business', $2, $3, $4::jsonb)`,
      [me.id, slug, loc.ciudad, JSON.stringify({ linea: "cumplo las leyes de comida de mi estado", via: "publica" })]);
    // 9m · El punto del negocio (L49 (1), decisión AC): la dirección elegida con su código postal (la casa, el tramo o la calle) y el pin que ajustó;
    // sin código postal, la primera sugerencia con número de su estado cerca del centro de su ciudad. Sin punto, no sale como pin (como antes).
    if ((op !== "casa" || conBase) && op !== "truck" && d.addr.trim().length >= 4) {
      const pt = await puntoDelAlta(c, loc.c, { addr: d.addr, zip: dIn.zip, pin: dIn.pin });
      if (pt === "otro") throw new AltaCatNo("Esa dirección está en otro estado que tu ciudad. Todavía no podemos cobrar bien ahí: escríbele a Soporte.", "That address is in a different state than your city. We can’t charge correctly there yet: write to Support.", "E1"); // 0788 · la base también lo corta
      // H-3 · Un oficio a domicilio sin punto no se publica callado: sin él no se sabe hasta dónde llega. Se dice y se corrige ahí mismo.
      if (hogarCasa && !pt) throw new AltaCatNo("No encontramos tu punto base en el mapa. Revisa la calle, el número y el código postal, o toca «Usar mi ubicación».", "We could not find your home base on the map. Check the street, number and ZIP code, or tap “Use my location”.", "E1");
      if (pt) await c.query(`update businesses set geo = st_setsrid(st_point($2::float8, $3::float8), 4326)::geography, state = coalesce(state, $4::text) where id = $1`, [slug, pt.lng, pt.lat, pt.estado]); // 0782 · el taller a domicilio no guarda dirección: su estado lo pone el servidor
    }
    await c.query(`insert into business_stats_cache (business_id, plan, photo_count) values ($1, 'pro', $2)`, [slug, fotos.length]);
    // La prueba Pro (Cobros y plan): 30 días (o 60 con HZL30). El día 30 sigue con tarjeta o pasa a Free (lib/suscripcion.ts).
    await c.query(`insert into subscriptions (business_id, status, trial_started_at, trial_ends_at, promo_code, payer_user_id) values ($1, 'trial', now(), $2, $3, $4)`,
      [slug, fin.toISOString(), promoOk ? promo!.code : null, me.id]);
    // 9h · El negocio que trajo un promotor queda como su referido (o «rechazado» si es suyo: antiabuso).
    if (promo) await anotarReferido(c, promo, slug, loc.ciudad, me.id, dev);
    await c.query(`insert into subscription_events (business_id, kind, actor_id, note) values ($1, 'trial_start', $2, $3::jsonb)`, [slug, me.id, JSON.stringify({ dias })]);
    // Revisión ligera del equipo (Super Admin › Colas › Negocios nuevos). El negocio ya sale; esto no lo detiene.
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('nuevo', 'business', $1, $1, $2) on conflict do nothing`, [slug, loc.ciudad]);
    // Si vino de una semilla («Reclámalo gratis»): la semilla queda reclamada y la recomendación del vecino, enlazada.
    if (typeof d.semilla === "string" && /^\d{1,18}$/.test(d.semilla)) {
      const sd = (await c.query<{ recommendation_id: string }>(
        `update seed_listings set status = 'claimed', business_id = $2, claimed_at = now() where id = $1::bigint and status = 'shown' and city_id = $3 returning recommendation_id::text`,
        [d.semilla, slug, loc.ciudad])).rows[0];
      if (sd) {
        await c.query(`update recommendations set status = 'joined', business_id = $2 where id = $1::bigint`, [sd.recommendation_id, slug]);
        await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, 'semilla.reclamada', 'business', $2, $3, $4::jsonb)`,
          [me.id, slug, loc.ciudad, JSON.stringify({ semilla: d.semilla })]);
      }
    }
    // Licencias que marcó (Trámites y profesionales): «en revisión» en su ficha Licencia y un caso en la cola Licencias.
    const lics = Array.isArray(dv.cx?.lic) ? (dv.cx.lic as unknown[]).filter((k): k is string => typeof k === "string" && /^[a-z]{2,12}$/.test(k)).slice(0, 10) : [];
    if (lics.length) {
      await c.query(
        `with ins as (
           insert into licenses (business_id, city_id, kind, title, can, cannot, issuer, registry_url, status, source, sort)
           select $1, $2, k.key, k.title, k.can, coalesce(k.cannot, '[]'::jsonb), k.issuer->>'es', k.registry_url, 'review', 'publica', o.n
             from unnest($3::text[]) with ordinality o(key, n) join license_kinds k on k.key = o.key and exists (select 1 from license_kind_categories kc where kc.kind = k.key and kc.category_id = $4)
           on conflict do nothing returning id, business_id, city_id)
         insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) select 'lic', 'license', id::text, business_id, city_id from ins`,
        [slug, loc.ciudad, lics, d.cat]);
    }
    await c.query(`insert into business_members (business_id, user_id, kind, display_name, phone, panel_access) values ($1, $2, 'owner', $3, $4, '{all}')`, [slug, me.id, nombreYo, tel]);
    // 9e · «Al publicar aceptas los Términos y la Privacidad … para negocios»: queda anotado (la versión vigente, por esta persona y este negocio).
    await aceptarEn(c, me.id, ACEPTABLES, { via: "publica", businessId: slug, app: acepta.app, ipHash: acepta.ipHash });
    const D = daysOf(d);
    for (let i = 0; i < 7; i++) {
      const x = D[i]!;
      await c.query(`insert into business_hours (business_id, weekday, open, ranges) values ($1, $2, $3, $4::jsonb)`,
        [slug, (i + 1) % 7, !!x.on, JSON.stringify(x.on ? [[hhmm(x.a), hhmm(x.b)]] : [])]);
    }
    // Las fotos pasan de la persona al negocio; se cuentan contra las pedidas y, si una no se adjunta (cambió entre la revisión y ahora), se deshace todo.
    let puestas = 0;
    for (let i = 0; i < fotos.length; i++)
      puestas += (await c.query(`update media set owner_kind = 'business', owner_id = $1, sort = $2 where id = $3::uuid and owner_kind = 'user' and owner_id = $4 and status = 'visible' and not rev_sin_c2 and not private`, [slug, i, fotos[i], me.id])).rowCount ?? 0;
    if (puestas !== fotos.length) throw new FotoNoAdjunta();
    // E-1 · Auto: los servicios reales (sin precio y sin vender), su sección, trade_settings, booking_policies y las preguntas del perfil.
    // «Sala de espera» y «Te llevan» (chips de C1) van a esp si su especialidad los pide, nunca a amenities (cambio 4; el filtro está en el insert).
    if (auto) {
      const own0 = (o ?? {}) as Record<string, unknown>;
      await altaAuto(c, { negocio: slug, ciudad: loc.ciudad, actor: me.id, op, zona, tpls: dIn.tpls, cust: d.cust.map((x) => ({ n: x.n })), esp: dIn.esp, tool: dIn.tool,
        tiene: Array.isArray(own0.has) ? (own0.has as unknown[]).map(String) : [] });
    }
    // CA-5 · Otra categoría encendida: sus sugeridos y lo que agregó, filas reales sin precio y sin vender (el mismo alta común).
    if (catOn) creados = await altaCatalogo(c, { cat: d.cat!, negocio: slug, ciudad: loc.ciudad, actor: me.id, op: op ?? "local", tpls: dIn.tpls, cust: d.cust.map((x) => ({ n: x.n, p: pesos(x.p) })) });
    // PR-2a F · Profesionales con el catálogo apagado: lo de la lista son servicios de verdad, con su precio y sin vender (pro_servicios_de_alta, 1185 y 1321), también lo que el catálogo retiene.
    if (deAlta) {
      creados = (await c.query<{ n: number }>(`select pro_alta_con_lista($1, $2::jsonb) as n`, [slug, JSON.stringify([...its, ...guardadas(d)].map((it) => ({ name: it.n[0], ne: it.n[1], price: Number(it.p) || 0, unit: it.u || "fijo", dur: Number(it.dur) || 0, desc: descEs(it) })))])).rows[0]?.n ?? 0;
      if (creados) await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, 'alta.servicios', 'business', $2, $3, $4::jsonb)`, [me.id, slug, loc.ciudad, JSON.stringify({ filas: creados, sin_vender: true })]);
      creados = 0; // «Publicada» cuenta lo que ya sale: estos están guardados y «Lo que sigue» dice cuántos faltan por poner
    }
    await altaZonaY24(c, { cat: d.cat!, negocio: slug, actor: me.id, zona, tool: dv.tool as { h24?: boolean; zone?: number | null } | undefined });
    // FI-1a (D1) · El depósito que contestó en el alta queda donde lo leen su panel, su página y la reserva (fiesta_settings, en centavos y de $50 en $50).
    if (d.cat === "NEG-FIESTA") {
      const dep = Math.min(1000, Math.max(0, Math.round((Number((dv.tool as { dep?: unknown } | undefined)?.dep) || 0) / 50) * 50));
      await c.query(`insert into fiesta_settings (business_id, deposit_cents, updated_by) values ($1, $2, $3) on conflict (business_id) do nothing`, [slug, dep * 100, me.id]);
    }
    if (d.cat && !auto && !catOn && !deAlta) creados = await altaLista(c, { cat: d.cat, negocio: slug, ciudad: loc.ciudad, actor: me.id, its: [...its, ...guardadas(d).map((it) => ({ ...it, ret: true }))].map((it) => ({ ret: "ret" in it, n: it.n, u: it.u, p: Number(it.p) || 0, dur: Number(it.dur) || 0, desc: descEs(it), cust: !!it.cust, bind: it.bind, oc: !!it.oc })), resp: d.own });
    // 1146 (IX) · Lo que escribió él («Agregar otro»), contra el catálogo: la misma función que el panel. Lo que lo dice tal cual queda oculto y se le avisa.
    if (d.cust.length) escritos = (await revisarEscritos(c, slug, (await c.query<{ id: string }>(`select id::text from items where business_id = $1 and template_id is null and name->>'es' = any($2::text[])`, [slug, d.cust.map((x) => x.n)])).rows.map((x) => x.id))).ocultos;
    // Lo que contestó en el paso 2, en la herramienta de su categoría (lib/onb/alta-respuestas.ts): su página y su panel lo dicen desde el primer minuto.
    if (d.cat) await aplicarRespuestas(c, { cat: d.cat, negocio: slug, ciudad: loc.ciudad, actor: me.id, op: op ?? null, resp: d.own });
    if (d.cat === "NEG-HOGAR") await confianzaDelAlta(c, slug, me.id, dv.cx); // H-3 · su seguro y su garantía, como declarados
    // TR-2 (regla 6) · «Asiento de niño» del alta queda encendido de verdad (Tu herramienta, la reserva y el filtro), y los filtros salen de lo guardado.
    if (d.cat === "NEG-TRANS") {
      if ((o as Record<string, unknown> | null)?.silla === true && ["van", "priv"].includes(String((o as Record<string, unknown>).kind))) await guardarTrans(c, slug, { nino: true }, me.id);
      await recalcularFiltrosTrans(c, slug);
    }
    if (op === "rento" && d.join)
      await c.query(`insert into business_members (business_id, user_id, kind, display_name, status, phone) select $1, $2, 'renter', $3, 'requested', $4 where exists (select 1 from businesses where id = $1 and status = 'active')`, [d.join, me.id, d.name, tel]);
    await c.query(
      `insert into onboarding_drafts (user_id, step, answers, promo_code, completed_at, business_id) values ($1, 'H1', $2::jsonb, $3, now(), $4)
       on conflict (user_id) do update set step = 'H1', answers = excluded.answers, promo_code = excluded.promo_code, completed_at = now(), business_id = excluded.business_id`,
      [me.id, JSON.stringify({ ...d, cover: null, gallery: [] }), promoOk ? promo!.code : null, slug]);
    return slug;
  }); } catch (e) { if (e instanceof FotoNoAdjunta) return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again.", "F1"); throw e; }
  } catch (e) { if (e instanceof YaPublicado) return publicadoDe(me.id); if (e instanceof AltaAutoNo || e instanceof AltaCatNo) return no(e.es, e.en, e.paso); throw e; }
  for (const x of escritos.slice(0, 3)) await (await import("@/lib/avisos")).avisarNegocio(id, "biz_mano_espera", { item: `«${x.nombre}»` }, { href: `/panel/${id}/vendes` }).catch(() => undefined);
  await evento("publicar_negocio", { ref: id, ciudad: loc.ciudad, userId: me.id, props: { cat: d.cat } });
  // 9n-2 · Quien pidió rentar un espacio: el dueño se entera (Lo que te avisamos › Equipo) para aceptarlo o no desde Tu página › Equipo.
  if (op === "rento" && d.join) await (await import("@/lib/avisos")).avisarNegocio(d.join, "biz_equipo_pide", { nombre: d.name }, { href: `/panel/${d.join}/pagina/equipo`, ref: ["business", d.join] });
  return { ok: true, negocio: { id, nombre: d.name, minutos, hasta, items: creados, fotos: fotos.length, sigue: await sigueDe(id) } };
}

/* E-1 · Las especialidades de Auto con su perfil y sus servicios sugeridos (Catálogo › Experiencia y servicios): la pantalla los pide al elegir Auto. */
// solo lectura
export async function sugeridosAuto() {
  return datosAlta();
}
/* CA-5 · Lo mismo para cualquier categoría: null si no tiene el catálogo encendido (la pantalla sigue con la lista de siempre). */
// solo lectura
export async function sugeridosCatalogo(cat: string) {
  if (typeof cat !== "string" || !/^NEG-[A-Z]+$/.test(cat)) return null;
  return datosAltaCat(cat, (await ubicacion(await yo())).ciudad);
}

/* Código de promotor (F1): lo valida el servidor (promo_codes, 9h). El de un promotor no vale para su propia cuenta. */
// solo lectura
export async function probarPromo(codigo: string) {
  const k = await codigoVivo(String(codigo ?? ""));
  if (!k) return { ok: false as const };
  const me = await yo();
  if (me && k.kind === "promotor" && k.promotor === me.id) return { ok: false as const };
  // El mismo antiabuso que al publicar (alguien del mismo teléfono que el promotor): la pantalla nunca promete días que el servidor no va a dar.
  const dev = await dispositivo(false);
  if (me && !(await tx((c) => codigoPermitido(c, k, me.id, dev)))) return { ok: false as const };
  return { ok: true as const, dias: k.dias };
}
