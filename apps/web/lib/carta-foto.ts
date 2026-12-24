import "server-only";
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { qAcceso, txAcceso } from "./acceso-db";
import { Fallos, porTandas } from "./barrido-uno";
import { esClaseImpuesto } from "./clases-impuesto";
import { leerFotos, motorCarta } from "./compa/carta-lectura";
import { cfgSql } from "./config";
import { db } from "./db";
import { leerDinero, LIM_NUM } from "./dinero-comun";
import { borrarObjeto, guardarObjeto, leerObjeto, mediosListos } from "./medios";
import { revisarEscritos } from "./escrito-a-mano";
import { menuPanel } from "./menu";
import { editorDe } from "./modulos-editor";
import { catalogoOn } from "./onb/alta-catalogo";

/* C-6, pieza 8 · Leer la carta de una foto (docs/diseno/plan/c6-menu-y-alergias.md, reglas 2 y 14; tablas, tope e interruptor en 0856).
   Comparado (regla 4): Toast, Uber Eats y DoorDash dejan que el negocio mande su carta y se revisa antes de publicar. Aquí igual, y la revisa el propio dueño.
   - Quien llama ya comprobó «Lo que vendes» (accesoPanel 'cat'); la base vuelve a mirar el negocio (RLS «negocio»).
   - Las fotos viven en privado/carta/, fuera de media: ni galería, ni revisión de fotos públicas. Se borran al cerrar la lectura, y a las 24 h si nadie las mandó a leer.
   - Lo que devuelve el modelo no es de fiar: limpiarLectura arma el borrador campo por campo, con sus largos, sus cantidades y sus precios. Lo que no está en la lista no pasa:
     ni alérgenos, ni «vegano», ni «sin gluten». Si la carta lo trae escrito en la descripción, se queda como texto de la descripción.
   - Aplicar escribe lo que el dueño revisó, otra vez validado: categorías nuevas OCULTAS y platos sin vender. Lo publica él desde su menú. */
type Bi = { es: string; en: string };
export type OpcionCarta = { n: string; cents: number | null };
export type FaltaCarta = "nombre" | "desc" | "precio";
export type PlatoCarta = { k: string; nombre: string; desc: string; cents: number | null; tamanos: OpcionCarta[]; opciones: OpcionCarta[]; nl: FaltaCarta[] };
export type BorradorCarta = { secciones: { nombre: string; platos: PlatoCarta[] }[]; sinLeer: number[]; cortado: boolean };
export type EstadoCarta = "leyendo" | "lista" | "fallo" | "aplicada" | "descartada";
export type MotivoCarta = "sin_servicio" | "tope" | "error" | "nada" | "caducada" | "vencida";
export type VistaCarta = { on: boolean; clase: boolean; quedan: number; lectura: { id: string; estado: EstadoCarta; motivo: MotivoCarta | null; borrador: BorradorCarta | null; ya: string[]; prueba: boolean; vence: string | null; agregados: number | null } | null };

export const FOTOS_MAX = 6, PLATOS_MAX = 300, PRECIO_MAX = 100_000;
const SECCIONES_MAX = 40, TAMANOS_MAX = 8, OPCIONES_MAX = 15, CADUCA_MIN = 5, GUARDA_DIAS = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SISTEMA = { sistema: "barrido-carta" };
const no = (es: string, en: string) => ({ ok: false as const, mensaje: { es, en } });
export type NoCarta = ReturnType<typeof no>;

/* Un texto que vino de fuera: una línea, sin controles ni marcas invisibles o que voltean el texto, y con su tope (sin partir una letra en dos). */
const linea = (v: unknown, max: number) => (typeof v === "string" ? [...v.slice(0, 2000).replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim()].slice(0, max).join("").trim() : "");
const lista = (v: unknown, max: number): Record<string, unknown>[] => (Array.isArray(v) ? v.slice(0, max).filter((x) => x && typeof x === "object" && !Array.isArray(x)) : []);
const centavos = (v: unknown, min: number) => (typeof v === "number" && Number.isInteger(v) && v >= min && v <= PRECIO_MAX ? v : null);
export const mismoNombre = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/* PURA · Del JSON del modelo (cualquier cosa) al borrador. null en una página = no se pudo leer. */
export function limpiarLectura(paginas: unknown[]): BorradorCarta {
  const secciones: BorradorCarta["secciones"] = [], sinLeer: number[] = [];
  let n = 0, cortado = false;
  paginas.slice(0, FOTOS_MAX).forEach((p, i) => {
    const S = p && typeof p === "object" ? (p as { secciones?: unknown }).secciones : null;
    if (!Array.isArray(S)) { sinLeer.push(i + 1); return; }
    if (S.length > SECCIONES_MAX) cortado = true;
    for (const s of lista(S, SECCIONES_MAX)) {
      const nombre = linea(s.nombre, 40), platos: PlatoCarta[] = [];
      if (Array.isArray(s.platos) && s.platos.length > PLATOS_MAX) cortado = true;
      for (const x of lista(s.platos, PLATOS_MAX)) {
        const nom = linea(x.nombre, 60), desc = linea(x.descripcion, 140);
        const con = (v: unknown, max: number, min: number) => lista(v, max).map((o) => ({ n: linea(o.nombre, 40), cents: centavos(o.precio_centavos, min) })).filter((o) => o.n);
        let tamanos = con(x.tamanos, TAMANOS_MAX, 1), cents = centavos(x.precio_centavos, 1);
        const opciones = con(x.opciones, OPCIONES_MAX, 0);
        // Un tamaño con precio y sin nombre no desaparece callado: el que queda no pasa a ser el precio del plato (se pide), y con varios se avisa que falta algo.
        const leidos = Array.isArray(x.tamanos) ? x.tamanos.length : 0, perdido = leidos > tamanos.length && lista(x.tamanos, TAMANOS_MAX).some((o) => !linea(o.nombre, 40) && centavos(o.precio_centavos, 1) !== null);
        if (leidos > TAMANOS_MAX || (Array.isArray(x.opciones) && x.opciones.length > OPCIONES_MAX) || (perdido && tamanos.length > 1)) cortado = true;
        if (perdido && tamanos.length < 2) { cents = null; tamanos = []; }
        if (tamanos.length === 1) { cents = cents ?? tamanos[0]!.cents; tamanos = []; }
        if (tamanos.length) cents = null;
        const nl: FaltaCarta[] = [];
        if (nom.length < 2) nl.push("nombre");
        if (!tamanos.length && cents === null) nl.push("precio");
        if (x.ilegible === true && !desc && !nl.length) nl.push("desc");
        if (!nom && !desc && cents === null && !tamanos.length && x.ilegible !== true) continue;   // nada que enseñar
        if (n >= PLATOS_MAX) { cortado = true; break; }
        platos.push({ k: `p${++n}`, nombre: nom, desc, cents, tamanos, opciones, nl });
      }
      if (!platos.length) continue;
      // La misma sección que sigue en la foto de al lado es una sola; y nunca más de SECCIONES_MAX (lo de más cae en la última).
      const ya = secciones.find((y) => nombre && mismoNombre(y.nombre) === mismoNombre(nombre)) ?? (secciones.length >= SECCIONES_MAX ? secciones[secciones.length - 1] : undefined);
      if (ya) ya.platos.push(...platos); else secciones.push({ nombre, platos });
    }
  });
  return { secciones, sinLeer, cortado };
}

/* ── Las fotos ── */
export const cartaOn = async (ciudad: string): Promise<boolean> => (await db().query<{ on: boolean }>(`select flag_en_ciudad('carta_foto', $1) as on`, [ciudad])).rows[0]?.on === true;
/* La foto ya rehecha por la ruta (sin metadatos). Primero la fila: si el archivo queda a medias, el barrido sabe cuál borrar. */
export async function guardarFotoCarta(negocio: string, persona: string, foto: Buffer): Promise<string> {
  const id = randomUUID(), clave = `privado/carta/${id}.jpg`;
  await qAcceso({ negocio }, `insert into menu_reading_photos (id, business_id, object_key, uploaded_by) values ($1::uuid, $2, $3, $4::uuid)`, [id, negocio, clave, persona]);
  await guardarObjeto(clave, foto, "image/jpeg");
  return id;
}
async function borrarFoto(a: { negocio: string } | { sistema: string }, f: { id: string; clave: string }): Promise<void> {
  if (!f.clave.startsWith("privado/carta/")) return;
  // borde: privado — la foto de una carta vive en privado/carta/: nunca se sirve por /medios/.
  await borrarObjeto(f.clave);
  await qAcceso(a, `update menu_reading_photos set purged_at = now() where id = $1::uuid and purged_at is null`, [f.id]);
}
/* Al cerrar una lectura. Lo que el almacén no deje borrar lo reintenta el barrido. */
async function borrarFotosDe(negocio: string, lectura: string): Promise<void> {
  const L = (await qAcceso<{ id: string; clave: string }>({ negocio }, `select id::text, object_key as clave from menu_reading_photos where reading_id = $1::uuid and business_id = $2 and purged_at is null`, [lectura, negocio])).rows;
  for (const f of L) await borrarFoto({ negocio }, f).catch((e) => console.error(`[carta] la foto ${f.id} queda para el barrido: ${String((e as Error)?.message ?? e).slice(0, 120)}`));
}

/* ── Empezar: una a la vez por negocio, con su tope del día ── */
const HOY_NEGOCIO = `created_at >= date_trunc('day', now() at time zone zona_negocio($1)) at time zone zona_negocio($1)
  and (reason is null or reason not in ('sin_servicio', 'tope'))`;   // lo que no llegó a llamar al modelo no cuenta
const caducar = (c: PoolClient, negocio: string) => c.query(`update menu_readings set status = 'fallo', reason = 'caducada' where business_id = $1 and status = 'leyendo' and created_at < now() - make_interval(mins => $2)`, [negocio, CADUCA_MIN]);

export async function empezarLectura(n: { id: string; city_id: string; category_id: string }, persona: string, fotos: unknown): Promise<{ ok: true; id: string } | NoCarta> {
  const ids = Array.isArray(fotos) ? [...new Set(fotos.filter((x): x is string => typeof x === "string" && UUID.test(x)))] : [];
  if (!Array.isArray(fotos) || !ids.length || ids.length !== fotos.length) return no("Agrega al menos una foto de tu carta.", "Add at least one photo of your menu.");
  if (ids.length > FOTOS_MAX) return no(`Hasta ${FOTOS_MAX} fotos cada vez.`, `Up to ${FOTOS_MAX} photos at a time.`);
  if (editorDe(n.category_id) !== "menu") return no("Leer la carta es para negocios con menú.", "Reading a menu is for businesses with a menu.");
  if (!(await cartaOn(n.city_id))) return no("Leer tu carta de una foto todavía no está disponible. Puedes escribir tus platos a mano.", "Reading your menu from a photo is not available yet. You can type your items by hand.");
  if (!mediosListos() || !(await motorCarta())) return no("Ahora no podemos leer fotos. Puedes escribir tus platos a mano.", "We can’t read photos right now. You can type your items by hand.");
  return txAcceso({ negocio: n.id }, async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended('carta:' || $1, 0))`, [n.id]);
    await caducar(c, n.id);
    const v = (await c.query<{ viva: boolean; lista: boolean; hoy: number; tope: number }>(
      `select exists (select 1 from menu_readings where business_id = $1 and status = 'leyendo') as viva, exists (select 1 from menu_readings where business_id = $1 and status = 'lista') as lista,
              (select count(*)::int from menu_readings where business_id = $1 and ${HOY_NEGOCIO}) as hoy, ${cfgSql("carta_negocio_dia")} as tope`, [n.id])).rows[0]!;
    if (v.viva) return no("Ya estamos leyendo tu carta. Espera a que termine.", "We’re already reading your menu. Wait for it to finish.");
    if (v.lista) return no("Tienes una carta leída sin revisar. Agrégala a tu menú o descártala primero.", "You have a menu waiting for your review. Add it to your menu or discard it first.");
    if (v.hoy >= v.tope) return no("Ya leíste tu carta varias veces hoy. Prueba mañana o escribe tus platos a mano.", "You’ve had your menu read several times today. Try tomorrow or type your items by hand.");
    const id = (await c.query<{ id: string }>(`insert into menu_readings (business_id, city_id, created_by, pages_n) values ($1, $2, $3::uuid, $4) returning id::text`, [n.id, n.city_id, persona, ids.length])).rows[0]!.id;
    const u = await c.query(`update menu_reading_photos set reading_id = $1::uuid where id = any($2::uuid[]) and business_id = $3 and reading_id is null and purged_at is null`, [id, ids, n.id]);
    if (u.rowCount !== ids.length) throw new FotosIdas();   // deshace la lectura
    return { ok: true as const, id };
  }).catch((e) => { if (e instanceof FotosIdas) return no("Vuelve a subir las fotos.", "Upload the photos again."); throw e; });
}
class FotosIdas extends Error {}

/* ── Leer (después de contestar al dueño; nadie lo espera) ── Pase lo que pase, la lectura termina: con su borrador o con su motivo. */
export async function leerCarta(negocio: string, id: string, o: { esperaMs?: number } = {}): Promise<void> {
  const cerrar = async (estado: "lista" | "fallo", x: { motivo?: MotivoCarta; borrador?: BorradorCarta; motor?: string; costo?: number }) => {
    const u = await qAcceso({ negocio }, `update menu_readings set status = $3, reason = $4, draft = $5::jsonb, engine = $6, cost_microusd = $7::bigint where id = $1::uuid and business_id = $2 and status = 'leyendo'`,
      [id, negocio, estado, x.motivo ?? null, x.borrador ? JSON.stringify(x.borrador) : null, x.motor ?? null, x.costo ?? 0]);
    if (u.rowCount && estado === "fallo") await borrarFotosDe(negocio, id);
  };
  let costo = 0;
  try {
    const F = (await qAcceso<{ clave: string }>({ negocio }, `select p.object_key as clave from menu_reading_photos p join menu_readings r on r.id = p.reading_id
      where r.id = $1::uuid and r.business_id = $2 and r.status = 'leyendo' and p.purged_at is null order by p.created_at, p.id`, [id, negocio])).rows;
    if (!F.length) return await cerrar("fallo", { motivo: "error" });
    const fotos: Buffer[] = [];
    for (const f of F) fotos.push(await leerObjeto(f.clave));
    const r = await leerFotos(fotos, o);
    if (!r.ok) return await cerrar("fallo", { motivo: r.por });
    costo = r.costo;
    const b = limpiarLectura(r.paginas), hay = b.secciones.length > 0;
    await cerrar(hay ? "lista" : "fallo", { motor: r.motor, costo, ...(hay ? { borrador: b } : { motivo: b.sinLeer.length === F.length ? "error" : "nada" }) });
  } catch (e) {
    console.error(`[carta] la lectura ${id} falló: ${String((e as Error)?.message ?? e).slice(0, 160)}`);
    await cerrar("fallo", { motivo: "error", costo }).catch(() => undefined);   // si ni esto entra, caduca sola
  }
}

/* ── Ver ── */
export async function verCarta(n: { id: string; city_id: string; category_id: string }, id?: string | null): Promise<VistaCarta> {
  const on = editorDe(n.category_id) === "menu" && (await cartaOn(n.city_id)) && mediosListos() && !!(await motorCarta());
  const v = await txAcceso({ negocio: n.id }, async (c) => {
    await caducar(c, n.id);
    const r = (await c.query<{ id: string; estado: EstadoCarta; motivo: MotivoCarta | null; borrador: BorradorCarta | null; motor: string | null; vence: string | null; agregados: number | null }>(
      `select id::text, status as estado, reason as motivo, draft as borrador, engine as motor, items_added as agregados,
              case when status = 'lista' then to_char((created_at + make_interval(days => $3)) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end as vence
         from menu_readings where business_id = $1 and (id = $2::uuid or ($2::uuid is null and status in ('leyendo', 'lista'))) order by menu_readings.created_at desc limit 1`,
      [n.id, id && UUID.test(id) ? id : null, GUARDA_DIAS])).rows[0];
    const t = (await c.query<{ quedan: number }>(`select greatest(0, ${cfgSql("carta_negocio_dia")} - (select count(*) from menu_readings where business_id = $1 and ${HOY_NEGOCIO}))::int as quedan`, [n.id])).rows[0]!;
    return { on, clase: await catalogoOn(c, n.category_id), quedan: t.quedan,
      lectura: r ? { id: r.id, estado: r.estado, motivo: r.motivo, borrador: r.borrador, prueba: r.motor === "simulador", vence: r.vence, agregados: r.agregados, ya: [] as string[] } : null };
  });
  if (v.lectura?.borrador) v.lectura.ya = await repetidos(n.id, v.lectura.borrador);
  return v;
}
/* Las llaves de los platos del borrador que ya están en el menú con ese nombre. */
async function repetidos(negocio: string, b: BorradorCarta): Promise<string[]> {
  const hay = new Set((await menuPanel(negocio)).items.flatMap((x) => [x.name.es, x.name.en ?? ""]).filter(Boolean).map(mismoNombre));
  return b.secciones.flatMap((s) => s.platos).filter((p) => p.nombre && hay.has(mismoNombre(p.nombre))).map((p) => p.k);
}

/* ── Agregar al menú ── Lo que el dueño dejó marcado en la revisión, con los precios que él ve escritos. */
export type AplicarCarta = { clase?: string | null; secciones: { nombre: string; platos: { nombre: string; desc: string; precio: string; tamanos: { n: string; precio: string }[]; opciones: { n: string; precio: string }[] }[] }[] };
type Listo = { nombre: string; desc: string; cents: number; grupos: { es: string; en: string; req: boolean; max: number; o: { es: string; en: string; cents: number; on: boolean }[] }[] };
/* Un precio escrito, con el lector de toda la app: «8», «8.5», «8,50», «$8.50». Otra cosa (vacío, «1e3», «1.250») es que falta. */
const precio = (v: unknown, min: number): number | null => {
  const r = typeof v === "string" ? leerDinero(v, min === 0 ? LIM_NUM.cartaOpcion : LIM_NUM.carta) : null;
  return r?.ok ? r.v : null;
};
/* PURA · O todo está completo, o se dice qué falta y no entra nada. */
export function revisarAplicar(p: unknown): { ok: true; secciones: { nombre: string; platos: Listo[] }[]; platos: number } | NoCarta {
  const S = p && typeof p === "object" ? (p as { secciones?: unknown }).secciones : null;
  if (!Array.isArray(S) || S.length > SECCIONES_MAX) return no("No pudimos leer lo que revisaste. Vuelve a abrir tu carta.", "We couldn’t read your review. Open your menu again.");
  const out: { nombre: string; platos: Listo[] }[] = [];
  let n = 0;
  for (const s of lista(S, SECCIONES_MAX)) {
    if (!Array.isArray(s.platos) || !s.platos.length) continue;
    const platos: Listo[] = [];
    for (const x of lista(s.platos, PLATOS_MAX + 1)) {
      if (++n > PLATOS_MAX) return no(`Hasta ${PLATOS_MAX} platos cada vez.`, `Up to ${PLATOS_MAX} items at a time.`);
      const nombre = linea(x.nombre, 60), desc = linea(x.desc, 140);
      if (nombre.length < 2) return no("A un plato le falta el nombre. Escríbelo o quítalo de la lista.", "An item has no name. Type it or take it off the list.");
      const con = (v: unknown, max: number, min: number) => lista(v, max).map((o) => ({ es: linea(o.n, 40), en: "", cents: precio(o.precio, min), on: true })).filter((o) => o.es);
      const falta = no(`Escribe el precio de «${nombre}» o quítalo de la lista.`, `Type the price of “${nombre}” or take it off the list.`);
      const T = con(x.tamanos, TAMANOS_MAX, 1), O = con(x.opciones, OPCIONES_MAX, 0), grupos: Listo["grupos"] = [];
      if ([...T, ...O].some((o) => o.cents === null)) return falta;
      const base = T.length ? Math.min(...T.map((o) => o.cents!)) : precio(x.precio, 1);
      if (base === null) return falta;
      if (T.length > 1) grupos.push({ es: "Tamaño", en: "Size", req: true, max: 1, o: T.map((o) => ({ ...o, cents: o.cents! - base })) });
      if (O.length) grupos.push({ es: "Opciones", en: "Options", req: false, max: O.length, o: O.map((o) => ({ ...o, cents: o.cents! })) });
      platos.push({ nombre, desc, cents: base, grupos });
    }
    if (platos.length) out.push({ nombre: linea(s.nombre, 40), platos });
  }
  if (!n) return no("Deja al menos un plato en la lista.", "Keep at least one item on the list.");
  return { ok: true, secciones: out, platos: n };
}
const auditar = (c: PoolClient, persona: string, n: { id: string; city_id: string }, accion: string, despues: unknown) =>
  c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, null, $5::jsonb)`, [persona, accion, n.id, n.city_id, JSON.stringify(despues)]);

export async function aplicarCarta(n: { id: string; city_id: string; category_id: string }, persona: string, id: unknown, p: unknown): Promise<{ ok: true; platos: number } | NoCarta> {
  if (typeof id !== "string" || !UUID.test(id)) return no("Esa carta ya no está.", "That menu is gone.");
  if (editorDe(n.category_id) !== "menu") return no("Leer la carta es para negocios con menú.", "Reading a menu is for businesses with a menu.");
  const v = revisarAplicar(p), clase = (p as { clase?: unknown } | null)?.clase ?? null;
  if (!v.ok) return v;
  if (clase !== null && !esClaseImpuesto(clase)) return no("Vuelve a elegir qué es para el impuesto.", "Choose again what it is for tax.");
  const r = await txAcceso({ negocio: n.id }, async (c) => {
    // La fila tomada: dos toques van en fila y el segundo ya la encuentra aplicada.
    const L = (await c.query<{ estado: EstadoCarta }>(`select status as estado from menu_readings where id = $1::uuid and business_id = $2 for update`, [id, n.id])).rows[0];
    if (!L) return no("Esa carta ya no está.", "That menu is gone.");
    if (L.estado !== "lista") return L.estado === "aplicada" ? no("Esos platos ya están en tu menú.", "Those items are already on your menu.") : no("Esa carta ya no está para agregar.", "That menu can no longer be added.");
    // Como platoGuardar: donde el catálogo está encendido, lo nuevo dice qué es para el impuesto. Si no, donde no se elige, no se guarda ninguna.
    const pide = await catalogoOn(c, n.category_id);
    if (pide && clase === null) return no("Elige qué es, para el impuesto. Sin eso no se puede vender.", "Choose what it is, for tax. Without it, it cannot be sold.");
    const nombres = new Set((await c.query<{ n: string }>(`select name->>'es' as n from item_sections where business_id = $1 and module = 'menu' and removed_at is null`, [n.id])).rows.map((x) => mismoNombre(x.n)));
    const nuevos: string[] = [];
    for (const s of v.secciones) {
      const base = s.nombre.length >= 2 ? s.nombre : "De tu carta";
      let nom = base;
      for (let i = 1; nombres.has(mismoNombre(nom)); i++) nom = `${base.slice(0, 28).trim()} (carta${i > 1 ? ` ${i}` : ""})`;
      nombres.add(mismoNombre(nom));
      // OCULTA: la enciende el dueño (Menú › Categorías › «Se ve en tu página»). Una visible con el mismo nombre no se toca.
      const sec = (await c.query<{ id: string }>(`insert into item_sections (business_id, name, avail, visible, sort, module)
        values ($1, $2::jsonb, 'siempre', false, (select coalesce(max(sort), 0) + 1 from item_sections where business_id = $1), 'menu') returning id::text`, [n.id, JSON.stringify({ es: nom, en: nom === base && base === "De tu carta" ? "From your menu" : "" })])).rows[0]!.id;
      for (const [i, x] of s.platos.entries()) {
        const grupos: string[] = [];
        for (const g of x.grupos) grupos.push((await c.query<{ id: string }>(`insert into option_groups (business_id, name, required, max_pick, options) values ($1, $2::jsonb, $3, $4, $5::jsonb) returning id::text`,
          [n.id, JSON.stringify({ es: g.es, en: g.en }), g.req, g.max, JSON.stringify(g.o)])).rows[0]!.id);
        // Sin vender. Lo que lleva o es no se dice aquí: queda «no dicho» hasta que el dueño lo marque en el plato.
        nuevos.push((await c.query<{ id: string }>(`insert into items (business_id, section_id, name, descr, price_cents, sell, group_ids, module, tax_class, sort) values ($1, $2::bigint, $3::jsonb, $4::jsonb, $5, false, $6::bigint[], 'menu', $7, $8) returning id::text`,
          [n.id, sec, JSON.stringify({ es: x.nombre, en: "" }), JSON.stringify({ es: x.desc, en: "" }), x.cents, grupos, pide ? clase : null, i + 1])).rows[0]!.id);
      }
    }
    await revisarEscritos(c, n.id, nuevos); // 1146 · lo leído de la foto, contra el catálogo, como lo escrito a mano
    await c.query(`update menu_readings set status = 'aplicada', draft = null, items_added = $3, closed_by = $4::uuid where id = $1::uuid and business_id = $2`, [id, n.id, v.platos, persona]);
    await auditar(c, persona, n, "menu.carta.agregar", { platos: v.platos, categorias: v.secciones.length, ocultos: true });
    return { ok: true as const, platos: v.platos };
  });
  if (r.ok) await borrarFotosDe(n.id, id).catch(() => undefined);
  return r;
}

export async function descartarCarta(n: { id: string; city_id: string }, persona: string, id: unknown): Promise<{ ok: true } | NoCarta> {
  if (typeof id !== "string" || !UUID.test(id)) return no("Esa carta ya no está.", "That menu is gone.");
  const ok = await txAcceso({ negocio: n.id }, async (c) => {
    const u = await c.query(`update menu_readings set status = 'descartada', draft = null, closed_by = $3::uuid where id = $1::uuid and business_id = $2 and status = 'lista'`, [id, n.id, persona]);
    if (u.rowCount) await auditar(c, persona, n, "menu.carta.descartar", null);
    return !!u.rowCount;
  });
  if (!ok) return no("Esa carta ya no está para descartar.", "That menu can no longer be discarded.");
  await borrarFotosDe(n.id, id).catch(() => undefined);
  return { ok: true };
}

/* ── El barrido central (cada minuto) ── Caduca lo colgado, cuenta entera la reserva que nadie cerró, borra el borrador de 30 días y saca las fotos que ya no hacen falta. */
export async function barrerCartas(): Promise<number> {
  const B = new Fallos("cartaPurga");
  let n = 0;
  await B.uno("caducar", () => qAcceso(SISTEMA, `update menu_readings set status = 'fallo', reason = 'caducada' where status = 'leyendo' and created_at < now() - make_interval(mins => $1)`, [CADUCA_MIN]));
  await B.uno("vencer", () => qAcceso(SISTEMA, `update menu_readings set status = 'descartada', reason = 'vencida', draft = null where status = 'lista' and created_at < now() - make_interval(days => $1)`, [GUARDA_DIAS]));
  await B.uno("reservas", () => db().query(`select carta_cerrar_colgadas()`));
  if (mediosListos()) await porTandas(B, 200, async (vistos) => (await qAcceso<{ id: string; clave: string }>(SISTEMA,
    `select p.id::text, p.object_key as clave from menu_reading_photos p left join menu_readings r on r.id = p.reading_id
      where p.purged_at is null and not (p.id = any($1::uuid[])) and (r.status in ('fallo', 'aplicada', 'descartada') or (p.reading_id is null and p.created_at < now() - interval '24 hours'))
      order by p.created_at, p.id limit 200`, [vistos])).rows, (x) => x.id, async (x) => { await borrarFoto(SISTEMA, x); n++; });
  B.fin();
  return n;
}
