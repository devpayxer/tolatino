import { FALTA_COBROS } from "./devolucion-cancelar";
import "server-only";
import { qAcceso, txAcceso } from "./acceso-db";
import { errorCamion, ID, seguir, VISTA, type NoCamion } from "./camion";
import { CUPO_MAX, LUGAR_MAX, MOTIVO_MAX, type ParadaVista } from "./camion-comun";
import { db } from "./db";
import { diaReal } from "./fecha-real";

/* C-9 (LM; plan docs/diseno/plan/comida-parte-2.md, T3 a T12) · Lo que hace el camión desde su panel. Quien llama ya comprobó «Hoy y pedidos» (T11). Lo que se puede y cuándo lo dice la base; aquí se pide y, si
   salió, se sigue enseguida con los avisos y las devoluciones (camion › seguir), que el barrido repite si algo se corta. */
export type R = { ok: true } | NoCamion;
const no = (es: string, en: string): NoCamion => ({ ok: false, msg: { es, en } });
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
async function correr<T>(f: () => Promise<T>): Promise<T | NoCamion> {
  try { return await f(); } catch (e) { const m = errorCamion(e); if (m) return { ok: false, msg: m }; throw e; }
}
export type ParadaPanel = ParadaVista & { n: number; faltan: number; cupo: number; repite: boolean; pregunta: string | null; puedeLlegar: boolean; antes: boolean /* todavía no empieza su hora */; irse: boolean /* T12 · puede irse con pedidos por recoger */; vuelven: number /* a cuántos se les devolvería si se fuera ahora */; reloj: string };
export type QuienRecoge = { num: string; nombre: string; hora: string; espera: boolean; vuelve: boolean /* si se fuera ahora */; listo: boolean };
export type PanelCamion = { encendido: boolean; permiso: { al: boolean; vence: string | null }; paradas: ParadaPanel[]; recoge: QuienRecoge[]; centro: { lat: number; lng: number }; hoy: string };
export async function panelCamion(negocio: string, una: string | null = null /* de cuál se pide quién recoge; si no, la primera */): Promise<PanelCamion | null> {
  const b = (await db().query<{ encendido: boolean; al: boolean; vence: string | null; lat: number; lng: number; hoy: string }>(
    `select camion_encendido(b.id) as encendido, camion_permiso(b.id) as al, (select max(l.expires_on)::text from licenses l where l.business_id = b.id and l.kind in ('comida_movil', 'comida_ambulante')) as vence,
            st_y(c.center::geometry) as lat, st_x(c.center::geometry) as lng, (now() at time zone c.timezone)::date::text as hoy from businesses b join cities c on c.id = b.city_id where b.id = $1`, [negocio])).rows[0];
  if (!b) return null;
  const paradas = (await qAcceso<ParadaPanel>({ negocio }, `select ${VISTA}, p.cupo::int as cupo, coalesce((select s.activa from camion_series s where s.id = p.serie), false) as repite, camion_faltan(p.id) as faltan,
      (select count(*)::int from camion_pedidos q join operations o on o.id = q.operation_id where q.parada_id = p.id and (camion_vivo(o.status) or o.status = 'done')) as n, now() < p.desde as antes, camion_irse(p.id) as irse, camion_vuelven(p.id) as vuelven, to_char(now() at time zone c.timezone, 'HH24:MI') as reloj,
      case when p.estado = 'publicada' and p.pregunta_at is not null and p.tarde_at is null then to_char((p.pregunta_at + interval '10 minutes') at time zone c.timezone, 'HH24:MI') end as pregunta,
      p.estado = 'publicada' and now() >= p.desde - interval '60 minutes' and now() < p.hasta as "puedeLlegar"
    from camion_paradas p join cities c on c.id = p.city_id where p.business_id = $1 and p.estado in ('publicada', 'aqui') and p.hasta > now() order by p.desde limit 60`, [negocio])).rows;
  const cual = una ? paradas.find((x) => x.id === una) : paradas[0];
  const recoge = cual ? (await qAcceso<QuienRecoge>({ negocio }, `select o.number as num, coalesce(nullif(btrim(u.first_name || ' ' || left(coalesce(u.last_name, ''), 1)), ''), '—') as nombre, to_char(q.hora at time zone c.timezone, 'HH24:MI') as hora, q.vez < p.vez as espera, camion_le_toca(q.hora, now(), q.vez >= p.vez) as vuelve, o.stage = 'ready' as listo
    from camion_pedidos q join camion_paradas p on p.id = q.parada_id join operations o on o.id = q.operation_id join users u on u.id = o.user_id join cities c on c.id = q.city_id where q.parada_id = $1::bigint and camion_vivo(o.status) order by q.hora, o.id limit 100`, [cual.id])).rows : [];
  return { encendido: b.encendido, permiso: { al: b.al, vence: b.vence }, paradas, recoge, centro: { lat: b.lat, lng: b.lng }, hoy: b.hoy };
}

type Lugar = { lugar: string; lat: number; lng: number };
function leerLugar(x: { lugar?: unknown; lat?: unknown; lng?: unknown }): { ok: true; v: Lugar } | NoCamion {
  const lugar = String(x?.lugar ?? "").trim().replace(/\s+/g, " "), lat = Number(x?.lat), lng = Number(x?.lng);
  if (lugar.length < 3 || lugar.length > LUGAR_MAX) return no("Escribe el lugar como lo conoce la gente.", "Write the place the way people know it.");
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180) || (lat === 0 && lng === 0)) return no("Pon el punto en el mapa.", "Set the point on the map.");
  return { ok: true, v: { lugar, lat, lng } };
}
export type NuevaParada = { lugar: string; lat: number; lng: number; dia: string; desde: string; hasta: string; cupo: number; repite: boolean };
const PUNTO = "st_setsrid(st_makepoint($3::float8, $4::float8), 4326)::geography";
export async function publicarParada(negocio: string, userId: string, x: NuevaParada): Promise<R> {
  const L = leerLugar(x); if (!L.ok) return L;
  if (typeof x.dia !== "string" || !diaReal(x.dia) || !HM.test(String(x.desde)) || !HM.test(String(x.hasta))) return no("Elige el día y las horas.", "Pick the day and the times.");
  const cupo = Number(x.cupo); if (!Number.isInteger(cupo) || cupo < 1 || cupo > CUPO_MAX) return no(`Pedidos cada 15 minutos: de 1 a ${CUPO_MAX}.`, `Orders every 15 minutes: 1 to ${CUPO_MAX}.`);
  const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3)), a = min(x.desde), z = min(x.hasta), b = z <= a ? z + 1440 : z; // la de noche cruza la medianoche
  if (a % 15 || z % 15) return no("Las horas van de 15 en 15 minutos.", "Times go in 15-minute steps.");
  if (b - a < 60 || b - a > 840) return no("Una parada dura entre 1 y 14 horas.", "A stop lasts between 1 and 14 hours.");
  return correr<R>(() => txAcceso({ negocio }, async (c) => {
    const serie = x.repite ? (await c.query<{ id: string }>(`insert into camion_series (business_id, city_id, lugar, punto, dow, desde_min, hasta_min, cupo) select b.id, b.city_id, $2, ${PUNTO}, extract(dow from $5::date)::int, $6, $7, $8 from businesses b where b.id = $1 returning id::text`, [negocio, L.v.lugar, L.v.lng, L.v.lat, x.dia, a, b, cupo])).rows[0]!.id : null;
    await c.query(`insert into camion_paradas (business_id, city_id, lugar, punto, dia, desde, hasta, cupo, serie, creada_por) select b.id, b.city_id, $2, ${PUNTO}, $5::date, ($5::date + make_interval(mins => $6)) at time zone zona_ciudad(b.city_id), ($5::date + make_interval(mins => $7)) at time zone zona_ciudad(b.city_id), $8, $9::uuid, $10::uuid from businesses b where b.id = $1`,
      [negocio, L.v.lugar, L.v.lng, L.v.lat, x.dia, a, b, cupo, serie, userId]);
    return { ok: true };
  }));
}
/* Un cambio de estado de SU parada; después, lo que toca (avisos y devoluciones). */
async function cambiar(negocio: string, id: string, set: string, cuando: string, v: unknown[] = [], si: NoCamion = no("Esta parada ya cambió. Actualiza la pantalla.", "This stop already changed. Refresh the screen.")): Promise<R> {
  if (!ID.test(String(id))) return no("Esa parada no existe.", "That stop does not exist.");
  // La parada tomada en su propia sentencia: un pedido que entra a la vez ya se ve al decidir.
  // nosemgrep: tolatino-sql-con-texto-interpolado — `set` y `cuando` son texto fijo de los cuatro pasos de este archivo (Estoy aquí, Voy tarde, Me voy, Cancelar); el motivo y lo demás de afuera va en `v`, por parámetro
  const r = await correr(() => txAcceso({ negocio }, async (c) => { await c.query(`select 1 from camion_paradas where id = $1::bigint and business_id = $2 for update`, [id, negocio]); return c.query<{ id: string }>(`update camion_paradas set ${set} where id = $1::bigint and business_id = $2 and ${cuando} returning id::text`, [id, negocio, ...v]); }));
  if ("ok" in r) return r;
  if (!r.rowCount) return si;
  await seguir(id); return { ok: true };
}
export const estoyAqui = (negocio: string, id: string): Promise<R> => cambiar(negocio, id, `estado = 'aqui'`, `estado = 'publicada'`);
/* «Voy tarde»: se avisa enseguida a quien pidió, que puede cancelar gratis. */
export const voyTarde = (negocio: string, id: string): Promise<R> => cambiar(negocio, id, `tarde_at = now()`, `estado = 'publicada' and tarde_at is null and now() >= desde - interval '60 minutes' and hasta > now()`);
/* T12 · Con pedidos por recoger, irse antes de la hora publicada devuelve dinero: solo donde está encendido, confirmando a cuántos se les devuelve (si cambió, se mira otra vez) y con «Cobros». Lo demás lo dice la base. */
export const meVoy = (negocio: string, id: string, vio: unknown = null, cobros = false): Promise<R> => {
  const n = Number.isInteger(vio) ? Number(vio) : -1;
  return cambiar(negocio, id, `estado = 'terminada'`, `estado = 'aqui' and (camion_faltan(id) = 0 or not camion_irse(id) or camion_vuelven(id) = $3::int and ($4::boolean or $3::int = 0))`, [n, cobros],
    n > 0 && !cobros ? { ok: false, msg: FALTA_COBROS } : no("Cambió lo que falta por recoger. Míralo otra vez antes de irte.", "What’s left to pick up changed. Check it again before you leave."));
};
/* T4 · Con pedidos dentro devuelve dinero: lo hace quien lleva «Cobros». Se mira en la misma sentencia que la cancela. */
export async function cancelarParada(negocio: string, id: string, motivo: unknown, cobros = false): Promise<R> {
  const m = String(motivo ?? "").trim().replace(/\s+/g, " ").slice(0, MOTIVO_MAX);
  return m.length < 3 ? no("Escribe qué pasó: lo ve quien pidió.", "Write what happened: people who ordered will see it.") : cambiar(negocio, id, `estado = 'cancelada', motivo = $3`, `estado in ('publicada', 'aqui') and ($4::boolean or camion_faltan(id) = 0)`, [m, cobros], cobros ? undefined : { ok: false, msg: FALTA_COBROS });
}
export async function moverParada(negocio: string, id: string, x: Lugar): Promise<{ ok: true; preguntados: number } | NoCamion> {
  const L = leerLugar(x); if (!L.ok) return L;
  if (!ID.test(String(id))) return no("Esa parada no existe.", "That stop does not exist.");
  const r = await correr(() => qAcceso<{ n: number }>({ negocio }, `select camion_mover(p.id, $2, ${PUNTO}) as n from camion_paradas p where p.id = $1::bigint and p.business_id = $5`, [id, L.v.lugar, L.v.lng, L.v.lat, negocio]));
  if ("ok" in r) return r;
  if (!r.rows[0]) return no("Esa parada no existe.", "That stop does not exist.");
  await seguir(id); return { ok: true, preguntados: r.rows[0].n };
}
export async function dejarDeRepetir(negocio: string, id: string): Promise<R> {
  if (!ID.test(String(id))) return no("Esa parada no existe.", "That stop does not exist.");
  await qAcceso({ negocio }, `update camion_series s set activa = false from camion_paradas p where s.id = p.serie and s.activa and p.business_id = $2 and p.id = $1::bigint`, [id, negocio]);
  return { ok: true };
}
