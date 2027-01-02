import "server-only";
import { DE_ANTES } from "./de-quien-sql";
import { randomInt } from "node:crypto";
import type { PoolClient } from "pg";
import { esSuPersona } from "./su-persona";
import { ponerAcceso, qAcceso, txAcceso, type Acceso } from "./acceso-db";
import { avisar, avisarNegocio } from "./avisos";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import { cfgSql } from "./config";
import { db } from "./db";
import { diasEspeciales, rangosDia, type DiasEsp, type Semana } from "./dias-especiales";
import { diaTexto, masDias, momentoTexto } from "./encargos-comun";
import { primerNombre } from "./nombre";
import { notaLinea } from "./nota-linea";
import { abiertoAhora, APARTAR_DIAS, CANT_MAX, estaSemana, LINEAS_MAX, MOTIVOS, MOTIVOS_CANCELAR, PAGOS, POR, PRECIO_PUESTO, TOPE_PUESTO, type Bi, type Dia, type EstadoApartado, type Programas } from "./puestos-comun";
import { leerDinero, leerEntero, pideConfirmar, type CambioPrecio } from "./dinero-comun";

/* P-3 (plan docs/diseno/plan/productos-p3.md, «Los cambios de la revisión» A1 a A5) · Los puestos de un mercado de agricultores (NEG-MERC-18).
   - Un puesto vive dentro del mercado. Lo lleva su vendedor (una persona invitada por teléfono) o, sin vendedor, el mercado.
   - Apartar es reservar para el próximo día y pagar en el puesto: tablas propias, sin dinero en la app. Guardián puestoSinCobro.
   - Quién puede: cada función del vendedor abre su transacción con SU identidad (la base solo le deja ver su puesto) y además pide que hoy lo lleve; quitarlo
     corta el acceso en ese momento. Del cliente recibe el nombre de pila, lo apartado y su nota; nunca el teléfono ni el id de la cuenta. Guardián puestoSoloSuyo.
   - Un solo final: el estado cambia con la fila tomada y solo desde donde toca; el aviso queda anotado en la misma transacción y se manda una vez.
   - Candados, siempre en este orden: la persona, el día del mercado, el puesto, los productos (por id), el apartado. */
type Q = Pick<PoolClient, "query">;
type No = { ok: false; msg: Bi; confirma?: CambioPrecio[] /* diez veces o más: se confirma */ };
export type ResP = { ok: true } | No;
const no = (es: string, en: string): No => ({ ok: false, msg: { es, en } });
const ID = /^\d{1,18}$/, NEG = /^[a-z0-9-]{1,80}$/, NUM = /^PU-\d{1,12}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NO_PUESTO = no("Ese puesto no existe o ya no lo llevas.", "That stall does not exist or you no longer run it.");
const NO_APARTADO = no("Ese apartado no existe.", "That reservation does not exist.");
const CAMBIO = no("Este apartado ya cambió. Actualiza la pantalla.", "This reservation already changed. Refresh the screen.");
const NO_PRODUCTO = no("Ese producto ya no está en la lista.", "That item is no longer on the list.");
const LUEGO = no("Apartar en puestos todavía no está disponible en tu ciudad.", "Reserving at stalls is not available in your city yet.");
const SIS: Acceso = { sistema: "puestos" };
const VIVOS = "('pendiente', 'aceptado')";

/* Lo que rechaza la base, en palabras. null = no es de los puestos (sigue siendo un error). */
const BASE: Record<string, Bi> = {
  puesto_restringido: { es: "El alcohol, el tabaco y el cannabis no van en los puestos de To’Latino.", en: "Alcohol, tobacco and cannabis are not allowed at To’Latino stalls." },
  puesto_mercado: { es: "Los puestos son para mercados de agricultores.", en: "Stalls are for farmers markets." },
  puesto_no_esta: { es: "Ese puesto no viene ese día.", en: "That stall is not coming that day." },
  puesto_corte: { es: "Ya pasó la hora para apartar. Puedes comprarlo en el mercado.", en: "It is too late to reserve. You can still buy it at the market." },
  puesto_pendientes: { es: "Tienes varios apartados sin contestar. Espera la respuesta o cancela uno.", en: "You have several unanswered reservations. Wait for an answer or cancel one." },
  puesto_dia_puesto: { es: "Ya apartaste varias veces en este puesto hoy. Prueba mañana o cómpralo en el mercado.", en: "You already reserved at this stall several times today. Try tomorrow or buy it at the market." },
  puesto_dia: { es: "Hiciste muchos apartados hoy. Prueba mañana o cómpralo en el mercado.", en: "You made many reservations today. Try tomorrow or buy it at the market." },
  puesto_producto: { es: "Un producto cambió o ya no está para ese día. Revisa tu apartado.", en: "An item changed or is not available for that day. Check your reservation." },
  puesto_tope: { es: "No queda tanto para ese día.", en: "There is not that much left for that day." },
  puesto_propio: { es: "Este puesto lo llevas tú: no hace falta apartar en él.", en: "You run this stall: there is no need to reserve at it." },
  puesto_fijo: { es: "Eso ya no se puede cambiar. Actualiza la pantalla.", en: "That can no longer be changed. Refresh the screen." },
  puesto_paso: { es: "Este apartado ya cambió. Actualiza la pantalla.", en: "This reservation already changed. Refresh the screen." },
  puesto_del_equipo: { es: "Eso lo decide el equipo de To’Latino.", en: "The To’Latino team decides that." },
  puesto_invitacion: { es: "Ese código ya no sirve. Crea uno nuevo.", en: "That code no longer works. Create a new one." },
  puesto_no_borrar: { es: "Eso no se borra. Actualiza la pantalla.", en: "That cannot be deleted. Refresh the screen." },
  puesto_del_mercado: { es: "Eso lo cambia el mercado.", en: "The market changes that." },
};
export function errorPuestos(e: unknown): Bi | null { const h = (e as { hint?: string })?.hint; return (h && BASE[h]) || null; }
const conBase = async <T extends { ok: boolean }>(f: () => Promise<T>): Promise<T | No> => { try { return await f(); } catch (e) { const m = errorPuestos(e); if (m) return { ok: false, msg: m }; throw e; } };

/* Quién pide: el vendedor (su cuenta) o el mercado (el panel, que ya comprobó a la persona: actor). */
export type Quien = { vendedor: string } | { negocio: string; actor: string };
const accesoDe = (q: Quien): Acceso => ("vendedor" in q ? { usuario: q.vendedor } : { negocio: q.negocio });
const actorDe = (q: Quien) => ("vendedor" in q ? q.vendedor : q.actor);
const porDe = (q: Quien) => ("vendedor" in q ? "puesto" : "mercado");
type Puesto = { id: string; negocio: string; ciudad: string; nombre: string; lugar: string | null; dias: number[]; no_va: string[]; vendedor: string | null; status: string; foto: string | null };
/* El puesto de quien pide, con su fila tomada. La base ya solo deja ver el suyo; aquí se pide otra vez, con nombre. */
async function tomarPuesto(c: Q, q: Quien, id: unknown): Promise<Puesto | null> {
  if (!ID.test(String(id ?? ""))) return null;
  const mio = "vendedor" in q;
  return (await c.query<Puesto>(
    `select p.id::text, p.business_id as negocio, p.city_id as ciudad, p.nombre, p.lugar, p.dias, p.no_va::text[], p.vendedor_id::text as vendedor, p.status, p.foto_media::text as foto
       from mercado_puestos p where p.id = $1::bigint and p.removed_at is null and case when $2::boolean then p.vendedor_id = $3::uuid else p.business_id = $4 end for update of p`,
    [id, mio, mio ? q.vendedor : null, mio ? null : q.negocio])).rows[0] ?? null;
}
const auditar = (c: Q, actor: string, action: string, p: { negocio: string; ciudad: string }, before: unknown, after: unknown) =>
  c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [actor, action, p.negocio, p.ciudad, JSON.stringify(before ?? null), JSON.stringify(after ?? null)]);
/* ── El mercado: sus reglas, su reloj y sus días ── */
type Reglas = { id: string; nombre: string; ciudad: string; tz: string; activo: boolean; on: boolean; apartar: boolean; corteH: number; corteSuyo: number | null; responderH: number; pagos: string[]; snap: boolean; wic: boolean; mayores: boolean; confirmado: string | null; fecha: string; hora: string };
/* programas_at de hace 12 meses o más no se lee: sin confirmar, el dato no sale. El día es el de la ciudad del mercado. */
const VIGENTE = (x: string, tz: string) => `(${x}.programas_at > ((now() at time zone ${tz})::date - interval '12 months')::date)`;
async function reglas(c: Q, negocio: string): Promise<Reglas | null> {
  if (!NEG.test(negocio)) return null;
  return (await c.query<Reglas>(
    `select b.id, b.name as nombre, b.city_id as ciudad, ci.timezone as tz, b.status = 'active' as activo, flag_en_ciudad('mercados.puestos', b.city_id) as on,
            coalesce(a.apartar, true) and not (coalesce(b.modules_off, '{}'::jsonb) ?| array['menu', 'pedidos']) and (${cfgSql("puestos_pide_pro")}::int = 0 or coalesce(s.plan, 'free') = 'pro') as apartar,
            coalesce(a.corte_h, ${cfgSql("puestos_corte_h")})::int as "corteH", a.corte_h::int as "corteSuyo", ${cfgSql("puestos_responder_h")}::int as "responderH", coalesce(a.pagos, '{}') as pagos,
            coalesce(a.snap, false) as snap, coalesce(a.wic, false) as wic, coalesce(a.mayores, false) as mayores, case when ${VIGENTE("a", "ci.timezone")} then a.programas_at::text end as confirmado,
            to_char(now() at time zone ci.timezone, 'YYYY-MM-DD') as fecha, to_char(now() at time zone ci.timezone, 'HH24:MI') as hora
       from businesses b join cities ci on ci.id = b.city_id left join puestos_ajustes a on a.business_id = b.id left join business_stats_cache s on s.business_id = b.id
      where b.id = $1 and es_mercado_agricultores(b.id)`, [negocio])).rows[0] ?? null;
}
const programas = (x: { snap: boolean; wic: boolean; mayores: boolean; confirmado: string | null }): Programas | null => (x.confirmado && (x.snap || x.wic || x.mayores) ? { snap: x.snap, wic: x.wic, mayores: x.mayores, confirmado: x.confirmado } : null);

/* El primer día abierto que todavía no cierra: hoy cuenta hasta que cierra, y el de anoche que pasa de medianoche, también. Mira el horario de la semana, los
   días especiales y la temporada. Con `dias` y `noVa`, el próximo de un puesto. Pura: la fecha y la hora son las de la ciudad del mercado. */
export function proximoDia(H: Semana, de: DiasEsp, ahora: { fecha: string; hora: string }, o: { dias?: number[]; noVa?: string[]; max?: number } = {}): Dia | null {
  for (let i = -1; i <= (o.max ?? 366); i++) {
    const fecha = masDias(ahora.fecha, i), R = rangosDia(H, de, fecha);
    if (!R.length || (o.dias?.length && !o.dias.includes(new Date(`${fecha}T12:00:00Z`).getUTCDay())) || o.noVa?.includes(fecha)) continue;
    const abre = R[0]![0], cierra = R[R.length - 1]![1], cruza = cierra <= abre;
    if (i === -1 && !(cruza && ahora.hora < cierra)) continue;
    if (i === 0 && !cruza && ahora.hora >= cierra) continue;
    return { fecha, abre, cierra, cruza };
  }
  return null;
}
async function calendario(c: Q, r: { id: string; fecha: string }): Promise<{ H: Semana; de: DiasEsp }> {
  const H = (await c.query<Semana[number]>(`select weekday, open, ranges from business_hours where business_id = $1 and module = '' order by weekday`, [r.id])).rows;
  return { H, de: await diasEspeciales(c as PoolClient, r.id, masDias(r.fecha, -1), 370) };
}
/* La hora de pared de un día de mercado, en instantes (la base hace el cambio de hora): cuándo abre, cuándo cierra, el corte y hasta cuándo contesta el puesto. */
export type Momentos = { abre: Date; cierra: Date; corte: Date; responde: Date; corteTxt: string; respondeTxt: string; aTiempo: boolean };
export async function momentos(c: Q, d: Dia, r: Reglas): Promise<Momentos> {
  return (await c.query<Momentos>(
    `select x.*, to_char(x.corte at time zone $4, 'YYYY-MM-DD HH24:MI') as "corteTxt", to_char(x.responde at time zone $4, 'YYYY-MM-DD HH24:MI') as "respondeTxt", x.corte > now() as "aTiempo"
       from (select y.abre, y.cierra, y.abre - make_interval(hours => $5::int) as corte, least(now() + make_interval(hours => $6::int), y.abre) as responde
               from (select ($1::date + $2::time) at time zone $4 as abre, ($1::date + case when $7::boolean then 1 else 0 end + $3::time) at time zone $4 as cierra) y) x`,
    [d.fecha, d.abre, d.cierra, r.tz, r.corteH, r.responderH, d.cruza])).rows[0]!;
}
const cerca = (d: Dia | null, hoy: string): d is Dia => !!d && d.fecha <= masDias(hoy, APARTAR_DIAS);

/* ── La ficha pública ── */
export type ProductoPuesto = { id: string; nombre: Bi; detalle: Bi; por: string; cents: number; foto: string | null; quedan: number | null };
export type ProximoPuesto = { fecha: string; dia: Bi; abre: string; cierra: string; corte: Bi; apartar: boolean };
export type PuestoPublico = { id: string; nombre: string; lugar: string | null; vende: Bi; foto: string | null; pagina: { id: string; nombre: string } | null; dias: number[]; pagos: string[]; programas: Programas | null;
  proximo: ProximoPuesto | null; semana: ProductoPuesto[]; suele: ProductoPuesto[] };
export type MercadoPuestos = { negocio: { id: string; nombre: string }; abierto: boolean; proximo: (Dia & { dia: Bi }) | null; horario: { dia: number; abre: string; cierra: string }[];
  temporada: { desde: string; hasta: string; dentro: boolean; vuelve: string | null } | null; pagos: string[]; programas: Programas | null; apartar: boolean; corteH: number; puestos: PuestoPublico[] };
type FilaPuesto = { id: string; nombre: string; lugar: string | null; vende: Bi; foto: string | null; pagina: string | null; paginaNombre: string | null; dias: number[]; no_va: string[]; pagos: string[]; snap: boolean; wic: boolean; mayores: boolean; confirmado: string | null };
type FilaProd = { id: string; puesto: string; nombre: Bi; detalle: Bi; por: string; cents: number; foto: string | null; foto_media: string | null; hasta: string | null; tope: number | null; status: string; motivo: string | null };
/* La foto sale solo mientras su fila en media siga visible: si la revisión la quita, deja de salir aquí también. */
const FOTO = (id: string) => `(select m.url from media m where m.id = ${id} and m.status = 'visible' and not m.private and not m.rev_sin_c2)`;
const PRODUCTOS = `select i.id::text, i.puesto_id::text as puesto, i.nombre, i.detalle, i.por, i.price_cents as cents, ${FOTO("i.foto_media")} as foto, i.foto_media::text, i.hasta::text, i.tope::int, i.status, i.hidden_reason as motivo
   from puesto_productos i`;
const EN_LISTA = "and i.removed_at is null order by i.puesto_id, i.sort, i.id limit 3000";
/* Cuánto hay apartado de cada producto por día (lo que cuenta contra el tope: lo mismo que mira la base al apartar). */
const APARTADO = `select l.producto_id::text as p, a.fecha::text as f, sum(l.qty)::int as n from puesto_apartado_lineas l join puesto_apartados a on a.id = l.apartado_id
   where a.business_id = $1 and a.fecha >= $2::date - 1 and a.estado in ('pendiente', 'aceptado', 'recogido') and not l.falta group by 1, 2`;

/* null = no es un mercado de agricultores activo, o los puestos no están encendidos en su ciudad. */
export async function mercadoPuestos(negocio: string): Promise<MercadoPuestos | null> {
  return txAcceso(SIS, async (c) => {
    const r = await reglas(c, negocio);
    if (!r || !r.activo || !r.on) return null;
    const { H, de } = await calendario(c, r), prox = proximoDia(H, de, r);
    const P = (await c.query<FilaPuesto>(
      `select p.id::text, p.nombre, p.lugar, p.vende, ${FOTO("p.foto_media")} as foto, b.id as pagina, b.name as "paginaNombre", p.dias, p.no_va::text[], p.pagos, p.snap, p.wic, p.mayores, case when ${VIGENTE("p", "$2")} then p.programas_at::text end as confirmado
         from mercado_puestos p left join businesses b on b.id = p.pagina_id and b.status = 'active' where p.business_id = $1 and p.removed_at is null and p.status = 'live' order by p.nombre, p.id limit 200`, [negocio, r.tz])).rows;
    const I = (await c.query<FilaProd>(`${PRODUCTOS} where i.business_id = $1 and i.status = 'live' ${EN_LISTA}`, [negocio])).rows;
    const T = new Map((await c.query<{ p: string; f: string; n: number }>(APARTADO, [negocio, r.fecha])).rows.map((x) => [`${x.p}|${x.f}`, x.n]));
    const M = new Map<string, Momentos>(), de1 = async (d: Dia) => { const k = d.fecha, m = M.get(k) ?? (await momentos(c, d, r)); M.set(k, m); return m; };
    const puestos: PuestoPublico[] = [];
    for (const p of P) {
      const d = proximoDia(H, de, r, { dias: p.dias, noVa: p.no_va }), m = d ? await de1(d) : null, mios = I.filter((x) => x.puesto === p.id);
      const ver = (x: FilaProd): ProductoPuesto => ({ id: x.id, nombre: x.nombre, detalle: x.detalle, por: x.por, cents: x.cents, foto: x.foto, quedan: x.tope == null || !d ? null : Math.max(0, x.tope - (T.get(`${x.id}|${d.fecha}`) ?? 0)) });
      puestos.push({ id: p.id, nombre: p.nombre, lugar: p.lugar, vende: p.vende, foto: p.foto, pagina: p.pagina ? { id: p.pagina, nombre: p.paginaNombre ?? "" } : null, dias: p.dias, pagos: p.pagos, programas: programas(p),
        proximo: d && m ? { fecha: d.fecha, dia: diaTexto(d.fecha), abre: d.abre, cierra: d.cierra, corte: momentoTexto(m.corteTxt), apartar: r.apartar && cerca(d, r.fecha) && m.aTiempo } : null,
        semana: mios.filter((x) => estaSemana(x.hasta, d?.fecha ?? null)).map(ver), suele: mios.filter((x) => !estaSemana(x.hasta, d?.fecha ?? null)).map((x) => ({ ...ver(x), quedan: null })) });
    }
    const t = de.temporadas.find((x) => x.desde <= r.fecha && r.fecha <= x.hasta) ?? [...de.temporadas].sort((a, b) => a.desde.localeCompare(b.desde)).find((x) => x.desde > r.fecha) ?? de.temporadas[0] ?? null;
    const dentro = !!t && t.desde <= r.fecha && r.fecha <= t.hasta;
    return { negocio: { id: r.id, nombre: r.nombre }, abierto: abiertoAhora(prox, r), proximo: prox ? { ...prox, dia: diaTexto(prox.fecha) } : null,
      horario: H.filter((x) => x.open && x.ranges?.length).map((x) => ({ dia: x.weekday, abre: x.ranges![0]![0], cierra: x.ranges![x.ranges!.length - 1]![1] })),
      temporada: t ? { desde: t.desde, hasta: t.hasta, dentro, vuelve: !dentro && prox ? prox.fecha : null } : null, pagos: [...new Set([...r.pagos, ...P.flatMap((p) => p.pagos)])], programas: programas(r), apartar: r.apartar, corteH: r.corteH, puestos };
  });
}

/* ── Apartar ── */
export type ApartarIn = { puesto: string; fecha: string; clave: string; lineas: { producto: string; q: number; visto: number }[]; nota?: string };
export type ApartarOut = { ok: true; numero: string } | (No & { precio?: { producto: string; cents: number }[]; fecha?: true; producto?: string; quedan?: number; entrar?: true });
class Alto extends Error { constructor(readonly r: Exclude<ApartarOut, { ok: true }>) { super("alto"); } }
export async function apartar(userId: string, p: ApartarIn): Promise<ApartarOut> {
  if (!UUID.test(userId) || !p || !ID.test(String(p.puesto ?? "")) || !UUID.test(String(p.clave ?? "")) || !Array.isArray(p.lineas)) return no("No se pudo apartar. Recarga la página.", "Could not reserve. Reload the page.");
  if (!p.lineas.length || p.lineas.length > LINEAS_MAX) return no(`Elige de 1 a ${LINEAS_MAX} productos.`, `Choose 1 to ${LINEAS_MAX} items.`);
  const vistos = new Set<string>();
  for (const l of p.lineas) {
    if (!l || !ID.test(String(l.producto ?? "")) || vistos.has(String(l.producto))) return no("Revisa tu apartado: hay un producto repetido o que no existe.", "Check your reservation: an item is repeated or does not exist.");
    if (!Number.isInteger(l.q) || l.q < 1 || l.q > CANT_MAX) return no(`La cantidad va de 1 a ${CANT_MAX}.`, `The quantity goes from 1 to ${CANT_MAX}.`);
    vistos.add(String(l.producto));
  }
  const nota = notaLinea(p.nota);
  if (!nota.ok) return nota;
  let hecho: { id: string; numero: string; nuevo: boolean };
  try {
    hecho = await txAcceso(SIS, async (c) => {
      const alto = (r: Exclude<ApartarOut, { ok: true }>): never => { throw new Alto(r); };
      await c.query(`select pg_advisory_xact_lock(hashtextextended('puestos-persona:' || $1::uuid::text, 0))`, [userId]);
      const ya = (await c.query<{ id: string; numero: string }>(`select id::text, numero from puesto_apartados where user_id = $1::uuid and clave = $2::uuid`, [userId, p.clave])).rows[0];
      if (ya) return { ...ya, nuevo: false };
      { const cb = await llaveCambiada(c, userId, p.clave, "puesto", String(p.puesto)); if (cb) return alto({ ok: false, msg: cb }); } // Seguridad · S-65
      const donde = (await c.query<{ negocio: string }>(`select business_id as negocio from mercado_puestos where id = $1::bigint`, [p.puesto])).rows[0];
      if (!donde) return alto(no("Ese puesto ya no está en el mercado.", "That stall is no longer at the market."));
      // Contra «Hoy no abrimos» y «No voy»: con el día y el puesto tomados se vuelve a mirar el calendario.
      await c.query(`select pg_advisory_xact_lock_shared(hashtextextended('puestos-dia:' || $1::text, 0))`, [donde.negocio]);
      const s = (await c.query<{ nombre: string; lugar: string | null; dias: number[]; no_va: string[]; vendedor: string | null; vivo: boolean }>(
        `select nombre, lugar, dias, no_va::text[], vendedor_id::text as vendedor, status = 'live' and removed_at is null as vivo from mercado_puestos where id = $1::bigint for share`, [p.puesto])).rows[0]!;
      const r = await reglas(c, donde.negocio);
      if (!r || !r.activo || !s.vivo) return alto(no("Ese puesto ya no está en el mercado.", "That stall is no longer at the market."));
      if (!r.on) return alto(LUEGO);
      if (!r.apartar) return alto(no("Este mercado no aparta por la app. Puedes comprarlo allá.", "This market does not take reservations in the app. You can buy it there."));
      if (s.vendedor === userId) return alto({ ok: false, msg: BASE.puesto_propio! });
      const { H, de } = await calendario(c, r), d = proximoDia(H, de, r, { dias: s.dias, noVa: s.no_va });
      if (!cerca(d, r.fecha)) return alto({ ...no("El mercado no abre en estos días.", "The market is not open in the coming days."), fecha: true });
      if (d.fecha !== p.fecha) { const t = diaTexto(d.fecha); return alto({ ...no(`Se aparta para el próximo día de mercado: ${t.es}. Revisa y vuelve a intentar.`, `You reserve for the next market day: ${t.en}. Check and try again.`), fecha: true }); }
      const m = await momentos(c, d, r);
      if (!m.aTiempo) return alto({ ok: false, msg: BASE.puesto_corte!, fecha: true });
      const u = (await c.query<{ nombre: string | null }>(`select first_name as nombre from users where id = $1::uuid and status in ('active', 'muted') and delete_at is null`, [userId])).rows[0];
      if (!u) return alto({ ...no("Entra para seguir.", "Sign in to continue."), entrar: true });
      const I = (await c.query<{ id: string; nombre: Bi; detalle: Bi; por: string; cents: number; hasta: string | null; tope: number | null; ap: number }>(
        `select i.id::text, i.nombre, i.detalle, i.por, i.price_cents as cents, i.hasta::text, i.tope::int, 0 as ap from puesto_productos i
          where i.puesto_id = $1::bigint and i.id = any($2::bigint[]) and i.status = 'live' and i.removed_at is null order by i.id for update of i`, [p.puesto, [...vistos]])).rows;
      const T = new Map((await c.query<{ p: string; n: number }>(
        `select l.producto_id::text as p, sum(l.qty)::int as n from puesto_apartado_lineas l join puesto_apartados a on a.id = l.apartado_id
          where l.producto_id = any($1::bigint[]) and a.fecha = $2::date and a.estado in ('pendiente', 'aceptado', 'recogido') and not l.falta group by 1`, [[...vistos], d.fecha])).rows.map((x) => [x.p, x.n]));
      const cambio: { producto: string; cents: number }[] = [];
      let total = 0;
      for (const l of p.lineas) {
        const it = I.find((x) => x.id === String(l.producto));
        if (!it || !estaSemana(it.hasta, d.fecha)) return alto({ ok: false, msg: it ? { es: `«${it.nombre.es}» no está para ese día.`, en: `“${it.nombre.en}” is not available that day.` } : NO_PRODUCTO.msg, producto: String(l.producto) });
        const quedan = it.tope == null ? null : Math.max(0, it.tope - (T.get(it.id) ?? 0));
        if (quedan != null && l.q > quedan) return alto({ ok: false, producto: it.id, quedan, msg: quedan ? { es: `De «${it.nombre.es}» solo quedan ${quedan} para ese día.`, en: `Only ${quedan} of “${it.nombre.en}” left for that day.` } : { es: `«${it.nombre.es}» ya está todo apartado para ese día.`, en: `“${it.nombre.en}” is fully reserved for that day.` } });
        if (l.visto !== it.cents) cambio.push({ producto: it.id, cents: it.cents });
        total += it.cents * l.q;
      }
      if (cambio.length) return alto({ ...no("Cambió un precio. Revísalo y vuelve a apartar.", "A price changed. Check it and reserve again."), precio: cambio });
      const a = (await c.query<{ id: string; numero: string }>(
        `insert into puesto_apartados (puesto_id, business_id, city_id, user_id, clave, nombre, puesto_nombre, puesto_lugar, fecha, abre_at, cierra_at, corte_at, responde_antes, total_cents, nota)
         values ($1::bigint, $2, $3, $4::uuid, $5::uuid, $6, $7, $8, $9::date, $10, $11, $12, $13, $14, $15) returning id::text, numero`,
        [p.puesto, r.id, r.ciudad, userId, p.clave, primerNombre(u.nombre).slice(0, 40) || "Cliente", s.nombre, s.lugar, d.fecha, m.abre, m.cierra, m.corte, m.responde, total, nota.nota])).rows[0]!;
      for (const it of I) await c.query(`insert into puesto_apartado_lineas (apartado_id, producto_id, city_id, nombre, detalle, por, price_cents, qty) values ($1::bigint, $2::bigint, $3, $4::jsonb, $5::jsonb, $6, $7, $8)`,
        [a.id, it.id, r.ciudad, JSON.stringify(it.nombre), JSON.stringify(it.detalle), it.por, it.cents, p.lineas.find((l) => String(l.producto) === it.id)?.q ?? 0]);
      await cerrarLlave(c, userId, p.clave, "puesto", String(p.puesto), { numero: a.numero, ref: `puesto_apartados:${a.id}` }); // Seguridad · S-65
      return { ...a, nuevo: true };
    });
  } catch (e) {
    if (e instanceof Alto) return e.r;
    const b = errorPuestos(e);
    if (b) return { ok: false, msg: b };
    throw e;
  }
  if (hecho.nuevo) await avisarPuesto(hecho.id, "nuevo");
  return { ok: true, numero: hecho.numero };
}

/* ── Los avisos ──
   El del cliente queda anotado (aviso_pendiente) en la transacción que cambió el estado; aquí se manda y se quita la marca. Si algo se cae en medio, lo manda el barrido.
   La llave de una vez es del apartado y del aviso: la persona nunca lo recibe dos veces. */
type ParaAviso = { id: string; numero: string; uid: string; cliente: string; puesto: string; vendedor: string | null; negocio: string; negocioNombre: string; pid: string; fecha: string; motivo: string | null; aviso: string | null; responde: string; faltan: Bi[] | null };
const leerAviso = async (ids: string[]) => (await qAcceso<ParaAviso>(SIS,
  `select a.id::text, a.numero, a.user_id::text as uid, a.nombre as cliente, a.puesto_nombre as puesto, p.vendedor_id::text as vendedor, a.business_id as negocio, b.name as "negocioNombre", a.puesto_id::text as pid, a.fecha::text, a.motivo, a.aviso_pendiente as aviso,
          to_char(a.responde_antes at time zone ci.timezone, 'YYYY-MM-DD HH24:MI') as responde, (select json_agg(l.nombre order by l.id) from puesto_apartado_lineas l where l.apartado_id = a.id and l.falta) as faltan
     from puesto_apartados a join mercado_puestos p on p.id = a.puesto_id join businesses b on b.id = a.business_id join cities ci on ci.id = a.city_id where a.id = any($1::bigint[]) order by a.id`, [ids])).rows;
async function mandarPendientes(ids: string[]): Promise<void> {
  if (!ids.length) return;
  for (const a of await leerAviso(ids)) {
    if (!a.aviso) continue;
    // La cuenta que se borró canceló lo suyo (users_puestos_soltar): se le dice al puesto, no a la persona, y sin decir por qué.
    if (a.aviso === "pst_cx_vend") { if ((await avisarPuesto(a.id, "cancelado")) !== false) await qAcceso(SIS, `update puesto_apartados set aviso_pendiente = null where id = $1::bigint and aviso_pendiente = $2`, [a.id, a.aviso]); continue; }
    const que = { es: (a.faltan ?? []).map((x) => x.es).join(", "), en: (a.faltan ?? []).map((x) => x.en).join(", ") };
    const vez = a.aviso === "pst_falta" ? `${a.aviso}:${a.id}:${(a.faltan ?? []).length}` : `${a.aviso}:${a.id}`;
    const motivo = MOTIVOS[a.motivo ?? "otro"] ?? MOTIVOS.otro!;
    const r = await avisar(a.uid, a.aviso, { puesto: a.puesto, negocio: a.negocioNombre, num: a.numero, dia: diaTexto(a.fecha), motivo, que }, { href: `/puesto/apartado/${a.numero}`, ref: ["puesto", a.numero], unaVez: vez });
    if (r !== false) await qAcceso(SIS, `update puesto_apartados set aviso_pendiente = null where id = $1::bigint and aviso_pendiente = $2`, [a.id, a.aviso]);
  }
}
/* A quien lleva el puesto: el vendedor o, si no hay, el mercado. */
async function avisarPuesto(id: string, que: "nuevo" | "cancelado"): Promise<unknown> {
  const a = (await leerAviso([id]))[0];
  if (!a) return;
  const v = { cliente: a.cliente, puesto: a.puesto, num: a.numero, dia: diaTexto(a.fecha), responde: momentoTexto(a.responde) }, ref: [string, string] = ["puesto", a.numero];
  return a.vendedor ? avisar(a.vendedor, que === "nuevo" ? "pst_nuevo" : "pst_cx_vend", v, { href: `/puesto/${a.pid}`, ref, unaVez: `pst-${que}:${a.id}` })
    : avisarNegocio(a.negocio, que === "nuevo" ? "biz_pst_nuevo" : "biz_pst_cx", v, { href: `/panel/${a.negocio}/puestos`, ref, unaVez: `pst-${que}:${a.id}` });
}

/* Cancelar varios de una vez (el día no abre, el puesto no va, To'Latino lo ocultó): cada fila pasa una sola vez y con su aviso anotado. */
async function cancelarVarios(c: Q, donde: { puesto: string; fecha?: string } | { negocio: string; fecha: string }, por: "puesto" | "mercado", motivo: keyof typeof MOTIVOS): Promise<string[]> {
  const p = "puesto" in donde ? donde.puesto : null, n = "negocio" in donde ? donde.negocio : null;
  return (await c.query<{ id: string }>(
    `update puesto_apartados set estado = 'cancelado', por = $4, motivo = $5, cerrado_at = now(), aviso_pendiente = 'pst_cx'
      where estado in ${VIVOS} and ($1::bigint is null or puesto_id = $1::bigint) and ($2::text is null or business_id = $2) and ($3::date is null or fecha = $3::date) and num_nonnulls($1::bigint, $2::text) = 1 returning id::text`,
    [p, n, donde.fecha ?? null, por, motivo])).rows.map((x) => x.id);
}

/* ── Quien apartó ── */
export type ApartadoCliente = { numero: string; estado: EstadoApartado; negocio: { id: string; nombre: string }; puesto: { id: string; nombre: string; lugar: string | null }; fecha: string; dia: Bi; abre: string; cierra: string; corte: Bi; responde: Bi; cancelable: boolean; motivo: Bi | null; por: string | null;
  total: number; nota: string | null; lineas: { nombre: Bi; detalle: Bi; por: string; cents: number; q: number; falta: boolean }[] };
type FilaAp = Omit<ApartadoCliente, "dia" | "corte" | "responde" | "motivo" | "negocio" | "puesto"> & { negocio: string; negocioNombre: string; pid: string; puesto: string; lugar: string | null; corte: string; responde: string; motivo: string | null; cliente: string; vencio: boolean; empezo: boolean };
const APARTADOS = `select a.numero, a.estado, a.business_id as negocio, b.name as "negocioNombre", a.puesto_id::text as pid, a.puesto_nombre as puesto, a.puesto_lugar as lugar, a.fecha::text, a.nombre as cliente,
        to_char(a.abre_at at time zone ci.timezone, 'HH24:MI') as abre, to_char(a.cierra_at at time zone ci.timezone, 'HH24:MI') as cierra, to_char(a.corte_at at time zone ci.timezone, 'YYYY-MM-DD HH24:MI') as corte, to_char(a.responde_antes at time zone ci.timezone, 'YYYY-MM-DD HH24:MI') as responde,
        a.estado in ${VIVOS} and a.corte_at > now() as cancelable, a.estado = 'pendiente' and a.responde_antes <= now() as vencio, a.abre_at <= now() as empezo, a.motivo, a.por, (select coalesce(sum(l.price_cents * l.qty), 0)::int from puesto_apartado_lineas l where l.apartado_id = a.id and not l.falta) as total /* lo que sí hay */, a.nota,
        (select json_agg(json_build_object('nombre', l.nombre, 'detalle', l.detalle, 'por', l.por, 'cents', l.price_cents, 'q', l.qty, 'falta', l.falta) order by l.id) from puesto_apartado_lineas l where l.apartado_id = a.id) as lineas
   from puesto_apartados a join businesses b on b.id = a.business_id join cities ci on ci.id = a.city_id`;
const verCliente = (x: FilaAp): ApartadoCliente => ({ numero: x.numero, estado: x.vencio ? "vencido" : x.estado, negocio: { id: x.negocio, nombre: x.negocioNombre }, puesto: { id: x.pid, nombre: x.puesto, lugar: x.lugar }, fecha: x.fecha, dia: diaTexto(x.fecha), abre: x.abre, cierra: x.cierra,
  corte: momentoTexto(x.corte), responde: momentoTexto(x.responde), cancelable: x.cancelable && !x.vencio, motivo: x.motivo ? MOTIVOS[x.motivo] ?? null : null, por: x.por, total: x.total, nota: x.nota, lineas: x.lineas ?? [] });
/* Mis pedidos › Apartados en el mercado: primero los que siguen en pie; después, los más nuevos. */
export async function misApartados(userId: string): Promise<ApartadoCliente[]> {
  if (!UUID.test(userId)) return [];
  return (await txAcceso({ usuario: userId }, async (c) => c.query<FilaAp>(`${APARTADOS} where a.user_id = $1::uuid order by (a.estado in ${VIVOS}) desc, a.id desc limit 50`, [userId]))).rows.map(verCliente);
}
export async function miApartado(userId: string, numero: string): Promise<ApartadoCliente | null> {
  if (!UUID.test(userId) || !NUM.test(String(numero))) return null;
  const x = (await txAcceso({ usuario: userId }, async (c) => c.query<FilaAp>(`${APARTADOS} where a.user_id = $1::uuid and a.numero = $2`, [userId, numero]))).rows[0];
  return x ? verCliente(x) : null;
}
export async function cancelarMiApartado(userId: string, numero: string): Promise<ResP> {
  if (!UUID.test(userId) || !NUM.test(String(numero))) return NO_APARTADO;
  const r = await txAcceso({ usuario: userId }, async (c) => {
    const a = (await c.query<{ id: string; estado: string; aTiempo: boolean }>(`select id::text, estado, corte_at > now() as "aTiempo" from puesto_apartados where user_id = $1::uuid and numero = $2 for update`, [userId, numero])).rows[0];
    if (!a) return NO_APARTADO;
    if (a.estado !== "pendiente" && a.estado !== "aceptado") return CAMBIO;
    if (!a.aTiempo) return no("Ya pasó la hora para cancelar. Si no vas a ir, avísale al mercado.", "It is too late to cancel. If you are not going, let the market know.");
    await c.query(`update puesto_apartados set estado = 'cancelado', por = 'cliente', cerrado_at = now(), aviso_pendiente = null where id = $1::bigint`, [a.id]);
    return { ok: true as const, id: a.id };
  });
  if (!r.ok) return r;
  await avisarPuesto(r.id, "cancelado");
  return { ok: true };
}

/* Cuántos apartados de puesto tiene en Mis pedidos (los que siguen y los de antes). */
export async function contarApartados(userId: string): Promise<number> {
  return UUID.test(userId) ? (await qAcceso<{ n: number }>({ usuario: userId }, `select count(*)::int as n from puesto_apartados where user_id = $1::uuid`, [userId])).rows[0]!.n : 0;
}
/* Los que esperan respuesta en ese mercado: la cifra de Hoy. */
export async function puestosPorContestar(negocio: string): Promise<number> {
  return NEG.test(negocio) ? (await qAcceso<{ n: number }>({ negocio }, `select count(*)::int as n from puesto_apartados a where a.business_id = $1 and a.estado = 'pendiente' and a.responde_antes > now()`, [negocio])).rows[0]!.n : 0;
}

/* ── Quien lleva el puesto: el vendedor (/puesto/[id]) o el mercado (panel) ──
   ve: las partes de quien pregunta por el mercado. Sin «Hoy y pedidos» (ord) no se lee ningún apartado; sin «Lo que vendes» (cat), ni la invitación. El equipo de
   To'Latino mirando el panel no tiene ninguna de las dos. Lo que no se dice, no sale. El vendedor ve lo de su puesto. */
export type VePuestos = { cat: boolean; ord: boolean };
const NADA: VePuestos = { cat: false, ord: false };
export type ApartadoPuesto = { numero: string; estado: EstadoApartado; cliente: string; fecha: string; dia: Bi; responde: Bi; empezo: boolean; motivo: Bi | null; por: string | null; total: number; nota: string | null; lineas: ApartadoCliente["lineas"] };
export type ProductoMio = { id: string; nombre: Bi; detalle: Bi; por: string; cents: number; foto: string | null; fotoId: string | null; tope: number | null; hasta: string | null; esta: boolean; oculto: string | null };
export type MiPuesto = { id: string; nombre: string; lugar: string | null; vende: Bi; foto: string | null; fotoId: string | null; dias: number[]; pagos: string[]; programas: { snap: boolean; wic: boolean; mayores: boolean; at: string | null; vencido: boolean }; pagina: { id: string; nombre: string } | null; oculto: string | null;
  negocio: { id: string; nombre: string }; proximo: { fecha: string; dia: Bi; abre: string; cierra: string } | null; noVa: string[]; renovables: number; productos: ProductoMio[]; apartados: ApartadoPuesto[] };
export async function misPuestos(userId: string): Promise<{ id: string; nombre: string; negocio: string; pendientes: number }[]> {
  if (!UUID.test(userId)) return [];
  return (await qAcceso<{ id: string; nombre: string; negocio: string; pendientes: number }>({ usuario: userId },
    `select p.id::text, p.nombre, b.name as negocio, (select count(*)::int from puesto_apartados a where a.puesto_id = p.id and a.estado = 'pendiente' and a.responde_antes > now()) as pendientes
       from mercado_puestos p join businesses b on b.id = p.business_id where p.vendedor_id = $1::uuid and p.removed_at is null order by p.nombre, p.id limit 50`, [userId])).rows;
}
export async function miPuesto(q: Quien, id: string, ve: VePuestos = NADA): Promise<MiPuesto | null> {
  if (!ID.test(String(id))) return null;
  const mio = "vendedor" in q, conAp = mio || ve.ord === true;
  return txAcceso(accesoDe(q), async (c) => {
    const p = (await c.query<FilaPuesto & { negocio: string; negocioNombre: string; foto_media: string | null; status: string; hidden_reason: string | null; at: string | null }>(
      `select p.id::text, p.nombre, p.lugar, p.vende, ${FOTO("p.foto_media")} as foto, p.foto_media::text, p.dias, p.no_va::text[], p.pagos, p.snap, p.wic, p.mayores, p.programas_at::text as at, case when ${VIGENTE("p", "ci.timezone")} then p.programas_at::text end as confirmado,
              p.status, p.hidden_reason, p.business_id as negocio, b.name as "negocioNombre", g.id as pagina, g.name as "paginaNombre"
         from mercado_puestos p join businesses b on b.id = p.business_id join cities ci on ci.id = p.city_id left join businesses g on g.id = p.pagina_id and g.status = 'active'
        where p.id = $1::bigint and p.removed_at is null and case when $2::boolean then p.vendedor_id = $3::uuid else p.business_id = $4 end`, [id, mio, mio ? q.vendedor : null, mio ? null : q.negocio])).rows[0];
    if (!p) return null;
    const r = await reglas(c, p.negocio);
    if (!r) return null;
    const { H, de } = await calendario(c, r), d = proximoDia(H, de, r, { dias: p.dias, noVa: p.no_va });
    const I = (await c.query<FilaProd>(`${PRODUCTOS} where i.puesto_id = $1::bigint ${EN_LISTA}`, [id])).rows;
    const A = !conAp ? [] : (await c.query<FilaAp>(`${APARTADOS} where a.puesto_id = $1::bigint and (a.estado in ('pendiente', 'aceptado') or a.fecha >= $2::date - 7 and ($3::boolean or not ${DE_ANTES("coalesce(a.cerrado_at, a.updated_at)", "a.business_id")})) order by (a.estado = 'pendiente') desc, a.fecha, a.id limit 300`, [id, r.fecha, mio])).rows;
    const viejas = I.filter((x) => x.hasta && !estaSemana(x.hasta, d?.fecha ?? null)), ultima = viejas.map((x) => x.hasta!).sort().at(-1);
    return { id: p.id, nombre: p.nombre, lugar: p.lugar, vende: p.vende, foto: p.foto, fotoId: p.foto_media, dias: p.dias, pagos: p.pagos, programas: { snap: p.snap, wic: p.wic, mayores: p.mayores, at: p.at, vencido: !!p.at && !p.confirmado }, pagina: p.pagina ? { id: p.pagina, nombre: p.paginaNombre ?? "" } : null,
      oculto: p.status === "hidden" ? p.hidden_reason ?? "" : null, negocio: { id: p.negocio, nombre: p.negocioNombre }, proximo: d ? { fecha: d.fecha, dia: diaTexto(d.fecha), abre: d.abre, cierra: d.cierra } : null, noVa: p.no_va.filter((x) => x >= r.fecha).sort(), renovables: viejas.filter((x) => x.hasta === ultima).length,
      productos: I.map((x) => ({ id: x.id, nombre: x.nombre, detalle: x.detalle, por: x.por, cents: x.cents, foto: x.foto, fotoId: x.foto_media, tope: x.tope, hasta: x.hasta, esta: estaSemana(x.hasta, d?.fecha ?? null), oculto: x.status === "hidden" ? x.motivo ?? "" : null })),
      // Del cliente: su nombre de pila, lo que apartó y su nota.
      apartados: A.map((x) => ({ numero: x.numero, estado: x.vencio ? "vencido" : x.estado, cliente: x.cliente, fecha: x.fecha, dia: diaTexto(x.fecha), responde: momentoTexto(x.responde), empezo: x.empezo, motivo: x.motivo ? MOTIVOS[x.motivo] ?? null : null, por: x.por, total: x.total, nota: x.nota, lineas: x.lineas ?? [] })) };
  });
}

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max + 1) : "");
const dosTextos = (v: unknown, max: number): Bi => { const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>, es = texto(x.es, max), en = texto(x.en, max); return { es: es || en, en: en || es }; };
const sinContacto = (b: Bi) => notaLinea(b.es).ok && notaLinea(b.en).ok;
const CONTACTO = no("Aquí no van teléfonos, correos ni enlaces.", "No phone numbers, emails or links here.");
/* La foto: la que ya tenía o una que esta persona acaba de subir y que la revisión dejó visible. undefined = no vale. */
async function fotoDe(c: Q, actor: string, nueva: unknown, actual: string | null): Promise<string | null | undefined> {
  if (nueva == null || nueva === "") return null;
  if (typeof nueva !== "string" || !UUID.test(nueva)) return undefined;
  if (nueva === actual) return actual;
  return (await c.query<{ id: string }>(`select id::text from media where id = $1::uuid and owner_kind = 'user' and owner_id = $2 and uploaded_by = $3::uuid and status = 'visible' and not private and not rev_sin_c2`, [nueva, actor, actor])).rows[0]?.id;
}
const FOTO_MAL = no("Vuelve a subir la foto.", "Upload the photo again.");
const pagosDe = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && x in PAGOS))] : []);
export type ProgramasIn = { snap: boolean; wic: boolean; mayores: boolean };
const programasDe = (v: unknown): ProgramasIn => { const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>; return { snap: x.snap === true, wic: x.wic === true, mayores: x.mayores === true }; };

/* Lo que cambia quien lleva el puesto: qué vende, la foto, cómo se le paga y qué programas acepta. La fecha
   de confirmación (programas_at) solo cambia si cambian los programas o si lo confirma a propósito (confirmar). */
export async function guardarMiPuesto(q: Quien, id: string, x: { vende: Bi; foto: string | null; pagos: string[]; programas: ProgramasIn; confirmar?: boolean }): Promise<ResP> {
  const vende = dosTextos(x?.vende, 140), pagos = pagosDe(x?.pagos), g = programasDe(x?.programas);
  if (vende.es.length > 140 || vende.en.length > 140) return no("Di qué vendes en 140 letras o menos.", "Say what you sell in 140 characters or fewer.");
  if (!sinContacto(vende)) return CONTACTO;
  return conBase<ResP | No>(() => txAcceso(accesoDe(q), async (c): Promise<ResP | No> => {
    const p = await tomarPuesto(c, q, id);
    if (!p) return NO_PUESTO;
    const foto = await fotoDe(c, actorDe(q), x?.foto, p.foto);
    if (foto === undefined) return FOTO_MAL;
    await c.query(`update mercado_puestos p set vende = $2::jsonb, foto_media = $3::uuid, pagos = $4, snap = $5, wic = $6, mayores = $7, programas_at = case when not ($5::boolean or $6::boolean or $7::boolean) then null when $8::boolean or (p.snap, p.wic, p.mayores) is distinct from ($5::boolean, $6::boolean, $7::boolean) then (now() at time zone ci.timezone)::date else p.programas_at end, updated_at = now() from cities ci where p.id = $1::bigint and ci.id = p.city_id`,
      [p.id, JSON.stringify(vende), foto, pagos, g.snap, g.wic, g.mayores, x?.confirmar === true]);
    await auditar(c, actorDe(q), "puesto.editar", p, null, { puesto: p.nombre, vende, pagos, ...g, confirmar: x?.confirmar === true });
    return { ok: true };
  }));
}
/* «Ver su página»: solo un negocio del que el propio vendedor es dueño. */
export async function enlazarPagina(vendedor: string, id: string, pagina: string | null): Promise<ResP> {
  return conBase<ResP | No>(() => txAcceso({ usuario: vendedor }, async (c): Promise<ResP | No> => {
    const p = await tomarPuesto(c, { vendedor }, id);
    if (!p) return NO_PUESTO;
    if (pagina !== null && !(NEG.test(String(pagina)) && (await c.query(`select 1 from business_members m join businesses b on b.id = m.business_id where m.business_id = $1 and m.user_id = $2::uuid and m.kind = 'owner' and m.status = 'active' and b.status = 'active'`, [pagina, vendedor])).rowCount))
      return no("Solo puedes enlazar una página tuya.", "You can only link a page of yours.");
    await c.query(`update mercado_puestos set pagina_id = $2, updated_at = now() where id = $1::bigint`, [p.id, pagina]);
    await auditar(c, vendedor, "puesto.pagina", p, null, { puesto: p.nombre, pagina });
    return { ok: true };
  }));
}

/* ── Los productos ── */
const PRODUCTOS_MAX = 60;
/* El próximo día de ESE puesto (con lo que ya se tomó). */
async function proximoDe(c: Q, p: Puesto): Promise<string | null> {
  const r = (await c.query<{ id: string; fecha: string; hora: string }>(`select b.id, to_char(now() at time zone ci.timezone, 'YYYY-MM-DD') as fecha, to_char(now() at time zone ci.timezone, 'HH24:MI') as hora from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [p.negocio])).rows[0];
  if (!r) return null;
  const { H, de } = await calendario(c, r);
  return proximoDia(H, de, r, { dias: p.dias, noVa: p.no_va })?.fecha ?? null;
}
/* esta = true: lo hay para el próximo día. false no lo baja: eso es «Ya no traigo» (hayProducto), que avisa a quien lo apartó. */
export type ProductoIn = { nombre: Bi; detalle: Bi; por: string; precio: string; foto: string | null; tope: string; esta: boolean; confirmado?: unknown };
export async function guardarProducto(q: Quien, puesto: string, producto: string | null, x: ProductoIn): Promise<ResP & { id?: string }> {
  const nombre = dosTextos(x?.nombre, 60), detalle = dosTextos(x?.detalle, 80), pr = leerDinero(x?.precio, PRECIO_PUESTO), tp = String(x?.tope ?? "").trim() ? leerEntero(x.tope, TOPE_PUESTO) : { ok: true as const, v: null };
  if (nombre.es.length < 2 || nombre.es.length > 60 || nombre.en.length < 2 || nombre.en.length > 60) return no("Escribe el nombre del producto (2 a 60 letras).", "Enter the item name (2 to 60 characters).");
  if (detalle.es.length > 80 || detalle.en.length > 80) return no("El detalle es de hasta 80 letras.", "The detail can be up to 80 characters.");
  if (!sinContacto(nombre) || !sinContacto(detalle)) return CONTACTO;
  if (typeof x?.por !== "string" || !(x.por in POR)) return no("Elige cómo se vende: cada uno, por libra, el manojo…", "Choose how it is sold: each, per pound, per bunch…");
  if (!pr.ok) return { ok: false, msg: pr.msg };
  if (!tp.ok) return { ok: false, msg: tp.msg };
  const cents = pr.v, tope = tp.v;
  if (producto !== null && !ID.test(String(producto))) return NO_PRODUCTO;
  return conBase<ResP & { id?: string } | No>(() => txAcceso(accesoDe(q), async (c): Promise<ResP & { id?: string } | No> => {
    const p = await tomarPuesto(c, q, puesto);
    if (!p) return NO_PUESTO;
    const antes = producto === null ? null : (await c.query<{ foto: string | null; hasta: string | null; nombre: Bi; cents: number }>(`select foto_media::text as foto, hasta::text, nombre, price_cents as cents from puesto_productos where id = $1::bigint and puesto_id = $2::bigint and removed_at is null for update`, [producto, p.id])).rows[0];
    if (producto !== null && !antes) return NO_PRODUCTO;
    if (!antes && (await c.query<{ n: number }>(`select count(*)::int as n from puesto_productos where puesto_id = $1::bigint and removed_at is null`, [p.id])).rows[0]!.n >= PRODUCTOS_MAX) return no(`Un puesto lleva hasta ${PRODUCTOS_MAX} productos. Quita alguno.`, `A stall holds up to ${PRODUCTOS_MAX} items. Remove one.`);
    const pide = pideConfirmar([{ campo: "precio", nombre, antes: antes?.cents, ahora: cents }], x.confirmado); // diez veces o más: se confirma
    if (pide) return { ok: false, msg: pide.mensaje, confirma: pide.confirma };
    const foto = await fotoDe(c, actorDe(q), x.foto, antes?.foto ?? null);
    if (foto === undefined) return FOTO_MAL;
    const f = x.esta === true ? await proximoDe(c, p) : null, hasta = f ?? antes?.hasta ?? null;
    const v = [JSON.stringify(nombre), JSON.stringify(detalle), x.por, cents, foto, hasta, tope];
    const id = antes ? (await c.query<{ id: string }>(`update puesto_productos set nombre = $2::jsonb, detalle = $3::jsonb, por = $4, price_cents = $5, foto_media = $6::uuid, hasta = $7::date, tope = $8, updated_at = now() where id = $1::bigint returning id::text`, [producto, ...v])).rows[0]!.id
      : (await c.query<{ id: string }>(`insert into puesto_productos (puesto_id, business_id, city_id, nombre, detalle, por, price_cents, foto_media, hasta, tope, sort) values ($1::bigint, $2, $3, $4::jsonb, $5::jsonb, $6, $7, $8::uuid, $9::date, $10, (select coalesce(max(sort), 0) + 1 from puesto_productos where puesto_id = $1::bigint)) returning id::text`, [p.id, p.negocio, p.ciudad, ...v])).rows[0]!.id;
    await auditar(c, actorDe(q), antes ? "puesto.producto.editar" : "puesto.producto.agregar", p, antes ? { producto: antes.nombre.es, precio: antes.cents } : null, { puesto: p.nombre, producto: nombre.es, precio: cents });
    return { ok: true, id };
  }));
}
/* Lo hay para el próximo día. «Ya no traigo» (hay = false) lo baja y marca lo que ya estaba apartado: si a alguien no le queda nada, su apartado se cancela. */
export async function hayProducto(q: Quien, puesto: string, producto: string, hay: boolean): Promise<ResP> { return bajarOSubir(q, puesto, producto, hay ? "hay" : "no_hay"); }
export async function quitarProducto(q: Quien, puesto: string, producto: string): Promise<ResP> { return bajarOSubir(q, puesto, producto, "quitar"); }
async function bajarOSubir(q: Quien, puesto: string, producto: string, que: "hay" | "no_hay" | "quitar"): Promise<ResP> {
  if (!ID.test(String(producto))) return NO_PRODUCTO;
  const r = await conBase<{ ok: true; avisos: string[] } | No>(() => txAcceso(accesoDe(q), async (c): Promise<{ ok: true; avisos: string[] } | No> => {
    const p = await tomarPuesto(c, q, puesto);
    if (!p) return NO_PUESTO;
    const it = (await c.query<{ nombre: Bi }>(`select nombre from puesto_productos where id = $1::bigint and puesto_id = $2::bigint and removed_at is null for update`, [producto, p.id])).rows[0];
    if (!it) return NO_PRODUCTO;
    if (que === "hay") {
      const f = await proximoDe(c, p);
      if (!f) return no("El mercado no tiene un próximo día en su horario.", "The market has no upcoming day in its hours.");
      await c.query(`update puesto_productos set hasta = $2::date, updated_at = now() where id = $1::bigint`, [producto, f]);
      await auditar(c, actorDe(q), "puesto.producto.hay", p, null, { puesto: p.nombre, producto: it.nombre.es, hasta: f });
      return { ok: true as const, avisos: [] };
    }
    await c.query(`update puesto_productos set hasta = null, removed_at = case when $2::boolean then now() end, updated_at = now() where id = $1::bigint`, [producto, que === "quitar"]);
    const A = (await c.query<{ id: string }>(`select a.id::text from puesto_apartados a where a.puesto_id = $1::bigint and a.estado in ${VIVOS} and exists (select 1 from puesto_apartado_lineas l where l.apartado_id = a.id and l.producto_id = $2::bigint and not l.falta) order by a.id for update of a`, [p.id, producto])).rows.map((x) => x.id);
    if (A.length) {
      await c.query(`update puesto_apartado_lineas set falta = true where apartado_id = any($1::bigint[]) and producto_id = $2::bigint and not falta`, [A, producto]);
      await c.query(`update puesto_apartados a set estado = 'cancelado', por = $2, motivo = 'no_hay', cerrado_at = now(), aviso_pendiente = 'pst_cx' where a.id = any($1::bigint[]) and a.estado in ${VIVOS} and not exists (select 1 from puesto_apartado_lineas l where l.apartado_id = a.id and not l.falta)`, [A, porDe(q)]);
      await c.query(`update puesto_apartados set aviso_pendiente = 'pst_falta' where id = any($1::bigint[]) and estado in ${VIVOS}`, [A]);
    }
    await auditar(c, actorDe(q), que === "quitar" ? "puesto.producto.quitar" : "puesto.producto.no_hay", p, null, { puesto: p.nombre, producto: it.nombre.es, apartados: A.length });
    return { ok: true as const, avisos: A };
  }));
  if (!r.ok) return r;
  await mandarPendientes(r.avisos);
  return { ok: true };
}
/* «Lo mismo que la semana pasada»: lo último que trajo vuelve a estar para el próximo día. */
export async function renovarLista(q: Quien, puesto: string): Promise<ResP & { n?: number }> {
  return conBase<ResP & { n?: number } | No>(() => txAcceso(accesoDe(q), async (c): Promise<ResP & { n?: number } | No> => {
    const p = await tomarPuesto(c, q, puesto);
    if (!p) return NO_PUESTO;
    const f = await proximoDe(c, p);
    if (!f) return no("El mercado no tiene un próximo día en su horario.", "The market has no upcoming day in its hours.");
    const n = (await c.query(`update puesto_productos set hasta = $2::date, updated_at = now() where puesto_id = $1::bigint and removed_at is null and status = 'live' and hasta < $2::date
        and hasta = (select max(x.hasta) from puesto_productos x where x.puesto_id = $1::bigint and x.removed_at is null and x.hasta < $2::date)`, [p.id, f])).rowCount ?? 0;
    if (!n) return no("No hay una lista anterior para repetir. Marca lo que traes.", "There is no earlier list to repeat. Mark what you are bringing.");
    await auditar(c, actorDe(q), "puesto.renovar", p, null, { puesto: p.nombre, productos: n, hasta: f });
    return { ok: true, n };
  }));
}

/* ── Contestar, recogido y no recogido ── */
export type PasoApartado = "aceptar" | "no_hay" | "cancelar" | "recogido" | "no_recogido";
export const PASOS: readonly PasoApartado[] = ["aceptar", "no_hay", "cancelar", "recogido", "no_recogido"];
export async function pasoApartado(q: Quien, puesto: string, numero: string, paso: PasoApartado, motivo?: string): Promise<ResP> {
  if (!NUM.test(String(numero)) || !PASOS.includes(paso)) return NO_APARTADO;
  if (paso === "cancelar" && !(MOTIVOS_CANCELAR as readonly string[]).includes(String(motivo))) return no("Elige el motivo.", "Choose the reason.");
  const r = await conBase<{ ok: true; id: string } | No>(() => txAcceso(accesoDe(q), async (c): Promise<{ ok: true; id: string } | No> => {
    const p = await tomarPuesto(c, q, puesto);
    if (!p) return NO_PUESTO;
    const a = (await c.query<{ id: string; estado: string; vencio: boolean; empezo: boolean; reciente: boolean }>(
      `select id::text, estado, responde_antes <= now() as vencio, abre_at <= now() as empezo, cerrado_at > now() - interval '3 days' as reciente from puesto_apartados where numero = $1 and puesto_id = $2::bigint for update`, [numero, p.id])).rows[0];
    if (!a) return NO_APARTADO;
    const poner = async (estado: EstadoApartado, aviso: string | null, m: string | null) => {
      const fin = estado !== "aceptado";
      await c.query(`update puesto_apartados set estado = $2, por = $3, motivo = $4, aviso_pendiente = $5, contestado_at = coalesce(contestado_at, now()), cerrado_at = case when $6::boolean then now() end where id = $1::bigint`, [a.id, estado, estado === "cancelado" ? porDe(q) : null, m, aviso, fin]);
      await auditar(c, actorDe(q), `puesto.apartado.${paso}`, p, { estado: a.estado }, { puesto: p.nombre, numero, estado, motivo: m });
      return { ok: true as const, id: a.id };
    };
    if (paso === "aceptar" || paso === "no_hay") {
      if (a.estado !== "pendiente") return CAMBIO;
      if (a.vencio) return no("Ya pasó el tiempo para contestar: ese apartado venció.", "The time to answer has passed: that reservation expired.");
      return paso === "aceptar" ? poner("aceptado", "pst_ok", null) : poner("cancelado", "pst_cx", "no_hay");
    }
    if (paso === "cancelar") return a.estado === "aceptado" || (a.estado === "pendiente" && !a.vencio) ? poner("cancelado", "pst_cx", String(motivo)) : CAMBIO;
    if (!a.empezo) return no("Eso se marca el día del mercado.", "You mark that on market day.");
    if (a.estado === "aceptado" || (paso === "recogido" && a.estado === "no_recogido" && a.reciente)) return poner(paso, null, null);
    return CAMBIO;
  }));
  if (!r.ok) return r;
  await mandarPendientes([r.id]);
  return { ok: true };
}

/* ── Lluvia: «No voy» (el puesto) y «Hoy no abrimos» (el mercado) ── */
export async function noVoy(q: Quien, puesto: string, fecha: string): Promise<ResP & { cancelados?: number }> {
  const r = await conBase<{ ok: true; ids: string[] } | No>(() => txAcceso(accesoDe(q), async (c): Promise<{ ok: true; ids: string[] } | No> => {
    const p = await tomarPuesto(c, q, puesto);
    if (!p) return NO_PUESTO;
    if (p.no_va.includes(fecha)) return { ok: true as const, ids: [] };
    const f = await proximoDe(c, p);
    if (!f || f !== fecha) return no("Ese ya no es tu próximo día de mercado. Actualiza la pantalla.", "That is no longer your next market day. Refresh the screen.");
    await c.query(`update mercado_puestos set no_va = array(select x from unnest(no_va) x where x >= $2::date - 14 order by x desc limit 10) || $2::date, updated_at = now() where id = $1::bigint`, [p.id, f]);
    const ids = await cancelarVarios(c, { puesto: p.id, fecha: f }, porDe(q), "no_viene");
    await auditar(c, actorDe(q), "puesto.no_voy", p, null, { puesto: p.nombre, fecha: f, apartados: ids.length });
    return { ok: true as const, ids };
  }));
  if (!r.ok) return r;
  await mandarPendientes(r.ids);
  return { ok: true, cancelados: r.ids.length };
}
/* Siempre sí: se quita el «No voy» de un día que no ha pasado. Lo que ya se canceló no vuelve. */
export async function siVoy(q: Quien, puesto: string, fecha: string): Promise<ResP> {
  return conBase<ResP | No>(() => txAcceso(accesoDe(q), async (c): Promise<ResP | No> => {
    const p = await tomarPuesto(c, q, puesto);
    if (!p) return NO_PUESTO;
    if (!p.no_va.includes(fecha)) return { ok: true };
    await c.query(`update mercado_puestos set no_va = array_remove(no_va, $2::date), updated_at = now() where id = $1::bigint`, [p.id, fecha]);
    await auditar(c, actorDe(q), "puesto.si_voy", p, null, { puesto: p.nombre, fecha });
    return { ok: true };
  }));
}
export async function hoyNoAbrimos(negocio: string, actor: string, fecha: string, motivo: "clima" | "cerrado"): Promise<ResP & { cancelados?: number }> {
  if (motivo !== "clima" && motivo !== "cerrado") return no("Elige el motivo.", "Choose the reason.");
  const r = await conBase<{ ok: true; ids: string[] } | No>(() => txAcceso({ negocio }, async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended('puestos-dia:' || $1::text, 0))`, [negocio]);
    const x = await reglas(c, negocio);
    if (!x) return { ok: false as const, msg: BASE.puesto_mercado! };
    const { H, de } = await calendario(c, x), d = proximoDia(H, de, x);
    if (!d || d.fecha !== fecha) return no("Ese ya no es tu próximo día de mercado. Actualiza la pantalla.", "That is no longer your next market day. Refresh the screen.");
    await c.query(`insert into special_hours (business_id, kind, date_from, date_to, closed, ranges, label, created_by) values ($1, 'own', $2::date, $2::date, true, '[]'::jsonb, $3::jsonb, $4::uuid)`,
      [negocio, fecha, JSON.stringify(motivo === "clima" ? { es: "No abrimos por el clima", en: "Closed because of the weather" } : { es: "No abrimos", en: "Closed" }), actor]);
    const ids = await cancelarVarios(c, { negocio, fecha }, "mercado", motivo);
    await auditar(c, actor, "puestos.no_abrimos", { negocio, ciudad: x.ciudad }, null, { fecha, motivo, apartados: ids.length });
    return { ok: true as const, ids };
  }));
  if (!r.ok) return r;
  await mandarPendientes(r.ids);
  return { ok: true, cancelados: r.ids.length };
}

/* ── El panel del mercado: ajustes, puestos e invitaciones ── */
export type AjustesPuestos = { apartar: boolean; corteH: number | null; pagos: string[]; programas: ProgramasIn; confirmar?: boolean };
export type PuestoPanel = { id: string; nombre: string; lugar: string | null; vende: Bi; dias: number[]; vendedor: { nombre: string; desde: string } | null; invitacion: { nombre: string; tel: string; codigo: string; vence: string } | null; invitado: boolean; productos: number; pendientes: number; proximos: number; noVa: string[]; oculto: string | null };
export type PanelPuestos = { disponible: boolean; pidePro: boolean; ajustes: Omit<AjustesPuestos, "confirmar"> & { at: string | null; vencido: boolean; corteDeFabrica: number }; proximo: (Dia & { dia: Bi }) | null; apartados: number; puestos: PuestoPanel[] };
export async function puestosPanel(negocio: string, ve: VePuestos = NADA): Promise<PanelPuestos | null> {
  if (!NEG.test(negocio)) return null;
  return txAcceso({ negocio }, async (c) => {
    const r = await reglas(c, negocio);
    if (!r) return null;
    const { H, de } = await calendario(c, r), d = proximoDia(H, de, r);
    const x = (await c.query<{ at: string | null; apartar: boolean; pide: boolean; corte: number }>(`select a.programas_at::text as at, coalesce(a.apartar, true) as apartar, ${cfgSql("puestos_pide_pro")}::int = 1 and coalesce(s.plan, 'free') <> 'pro' as pide, ${cfgSql("puestos_corte_h")}::int as corte
       from businesses b left join puestos_ajustes a on a.business_id = b.id left join business_stats_cache s on s.business_id = b.id where b.id = $1`, [negocio])).rows[0]!;
    const P = (await c.query<Omit<PuestoPanel, "vendedor" | "invitacion"> & { vend: string | null; desde: string | null; inombre: string | null; tel: string | null; codigo: string | null; vence: string | null }>(
      `select p.id::text, p.nombre, p.lugar, p.vende, p.dias, u.first_name as vend, to_char(p.vendedor_at at time zone $2, 'YYYY-MM-DD') as desde, i.id is not null as invitado, case when $4::boolean then i.nombre end as inombre, case when $4::boolean then i.telefono end as tel, case when $4::boolean then i.codigo end as codigo, to_char(i.vence_at at time zone $2, 'YYYY-MM-DD') as vence,
              (select count(*)::int from puesto_productos z where z.puesto_id = p.id and z.removed_at is null) as productos, case when $5::boolean then (select count(*)::int from puesto_apartados a where a.puesto_id = p.id and a.estado = 'pendiente' and a.responde_antes > now()) else 0 end as pendientes,
              case when $5::boolean then (select count(*)::int from puesto_apartados a where a.puesto_id = p.id and a.estado = 'aceptado' and a.cierra_at > now()) else 0 end as proximos, array(select x::text from unnest(p.no_va) x where x >= $3::date order by x) as "noVa", case when p.status = 'hidden' then coalesce(p.hidden_reason, '') end as oculto
         from mercado_puestos p left join users u on u.id = p.vendedor_id left join puesto_invitaciones i on i.puesto_id = p.id and i.estado = 'abierta' and i.vence_at > now()
        where p.business_id = $1 and p.removed_at is null order by p.nombre, p.id limit 200`, [negocio, r.tz, r.fecha, ve.cat === true, ve.ord === true])).rows;
    return { disponible: r.on, pidePro: x.pide, ajustes: { apartar: x.apartar, corteH: r.corteSuyo, pagos: r.pagos, programas: { snap: r.snap, wic: r.wic, mayores: r.mayores }, at: x.at, vencido: !!x.at && !r.confirmado, corteDeFabrica: x.corte },
      proximo: d ? { ...d, dia: diaTexto(d.fecha) } : null, apartados: P.reduce((n, p) => n + p.pendientes + p.proximos, 0),
      puestos: P.map(({ vend, desde, inombre, tel, codigo, vence, ...p }) => ({ ...p, vendedor: desde ? { nombre: primerNombre(vend), desde } : null, invitacion: codigo ? { nombre: inombre ?? "", tel: tel ?? "", codigo, vence: vence ?? "" } : null })) };
  });
}
export async function guardarAjustes(negocio: string, actor: string, x: AjustesPuestos): Promise<ResP> {
  const corte = x?.corteH == null ? null : x.corteH, g = programasDe(x?.programas), pagos = pagosDe(x?.pagos);
  if (typeof x?.apartar !== "boolean") return no("No se pudo guardar. Recarga la página.", "Could not save. Reload the page.");
  if (corte !== null && (!Number.isInteger(corte) || corte < 1 || corte > 48)) return no("El corte va de 1 a 48 horas antes de abrir.", "The cutoff goes from 1 to 48 hours before opening.");
  return conBase<ResP>(() => txAcceso({ negocio }, async (c) => {
    const r = await reglas(c, negocio);
    if (!r) return { ok: false, msg: BASE.puesto_mercado! };
    await c.query(`insert into puestos_ajustes (business_id, city_id, apartar, corte_h, pagos, snap, wic, mayores, programas_at) values ($1, $2, $3, $4, $5, $6, $7, $8, case when $6 or $7 or $8 then $9::date end)
      on conflict (business_id) do update set apartar = excluded.apartar, corte_h = excluded.corte_h, pagos = excluded.pagos, snap = excluded.snap, wic = excluded.wic, mayores = excluded.mayores,
        programas_at = case when excluded.programas_at is null or $10::boolean or (puestos_ajustes.snap, puestos_ajustes.wic, puestos_ajustes.mayores) is distinct from (excluded.snap, excluded.wic, excluded.mayores) then excluded.programas_at else puestos_ajustes.programas_at end, updated_at = now()`,
      [negocio, r.ciudad, x.apartar, corte, pagos, g.snap, g.wic, g.mayores, r.fecha, x.confirmar === true]);
    await auditar(c, actor, "puestos.ajustes", { negocio, ciudad: r.ciudad }, { corteH: r.corteSuyo, pagos: r.pagos, snap: r.snap, wic: r.wic, mayores: r.mayores }, { apartar: x.apartar, corteH: corte, pagos, ...g, confirmar: x.confirmar === true });
    return { ok: true };
  }));
}
const PUESTOS_MAX = 150;
export type PuestoIn = { nombre: string; lugar: string; dias: number[] };
export async function guardarPuesto(negocio: string, actor: string, id: string | null, x: PuestoIn): Promise<ResP & { id?: string }> {
  const nombre = texto(x?.nombre, 60), lugar = texto(x?.lugar, 30), dias = Array.isArray(x?.dias) ? [...new Set(x.dias)].sort() : [];
  if (nombre.length < 2 || nombre.length > 60) return no("Escribe el nombre del puesto (2 a 60 letras).", "Enter the stall name (2 to 60 characters).");
  if (lugar.length > 30) return no("El número o lugar es de hasta 30 letras.", "The number or spot can be up to 30 characters.");
  if (!sinContacto({ es: nombre, en: lugar })) return CONTACTO;
  if (dias.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return no("Elige los días que viene.", "Choose the days it comes.");
  if (id !== null) return conBase<ResP & { id?: string } | No>(() => txAcceso({ negocio }, async (c): Promise<ResP & { id?: string } | No> => {
    const p = await tomarPuesto(c, { negocio, actor }, id);
    if (!p) return NO_PUESTO;
    await c.query(`update mercado_puestos set nombre = $2, lugar = $3, dias = $4::smallint[], updated_at = now() where id = $1::bigint`, [p.id, nombre, lugar || null, dias]);
    await auditar(c, actor, "puesto.datos", p, { nombre: p.nombre, lugar: p.lugar, dias: p.dias }, { nombre, lugar, dias });
    return { ok: true, id: p.id };
  }));
  return conBase<ResP & { id?: string }>(() => txAcceso({ negocio }, async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended('puestos-dia:' || $1::text, 0))`, [negocio]);
    const r = await reglas(c, negocio);
    if (!r) return { ok: false, msg: BASE.puesto_mercado! };
    if (!r.on) return no("Los puestos todavía no están disponibles en tu ciudad.", "Stalls are not available in your city yet.");
    if ((await c.query<{ n: number }>(`select count(*)::int as n from mercado_puestos where business_id = $1 and removed_at is null`, [negocio])).rows[0]!.n >= PUESTOS_MAX) return no(`Un mercado lleva hasta ${PUESTOS_MAX} puestos.`, `A market holds up to ${PUESTOS_MAX} stalls.`);
    const n = (await c.query<{ id: string }>(`insert into mercado_puestos (business_id, city_id, nombre, lugar, dias) values ($1, $2, $3, $4, $5::smallint[]) returning id::text`, [negocio, r.ciudad, nombre, lugar || null, dias])).rows[0]!.id;
    await auditar(c, actor, "puesto.agregar", { negocio, ciudad: r.ciudad }, null, { nombre, lugar, dias });
    return { ok: true, id: n };
  }));
}
/* Quitar el puesto: sale de la página, su vendedor deja de llevarlo y lo apartado se cancela con aviso. Nada se borra. */
export async function quitarPuesto(negocio: string, actor: string, id: string): Promise<ResP & { cancelados?: number }> {
  const r = await conBase<{ ok: true; ids: string[]; p: Puesto } | No>(() => txAcceso({ negocio }, async (c): Promise<{ ok: true; ids: string[]; p: Puesto } | No> => {
    const p = await tomarPuesto(c, { negocio, actor }, id);
    if (!p) return NO_PUESTO;
    await c.query(`update mercado_puestos set removed_at = now(), vendedor_id = null, vendedor_at = null, pagina_id = null, updated_at = now() where id = $1::bigint`, [p.id]);
    await cerrarInvitacion(c, p.id, "anulada");
    const ids = await cancelarVarios(c, { puesto: p.id }, "mercado", "no_viene");
    await auditar(c, actor, "puesto.quitar", p, { nombre: p.nombre }, { apartados: ids.length });
    return { ok: true as const, ids, p };
  }));
  if (!r.ok) return r;
  await mandarPendientes(r.ids);
  if (r.p.vendedor) await avisarQuitado(r.p, r.p.vendedor);
  return { ok: true, cancelados: r.ids.length };
}
async function avisarQuitado(p: Puesto, vendedor: string): Promise<void> {
  const b = (await db().query<{ n: string }>(`select name as n from businesses where id = $1`, [p.negocio])).rows[0];
  await avisar(vendedor, "pst_quitado", { puesto: p.nombre, negocio: b?.n || { es: "El mercado", en: "The market" } }, { ref: ["puesto", p.id] });
}
/* Quitar al vendedor: en esta misma transacción deja de ser suyo, y la base ya no le muestra nada. El puesto lo lleva el mercado. */
export async function quitarVendedor(negocio: string, actor: string, id: string): Promise<ResP> {
  const r = await conBase<{ ok: true; p: Puesto } | No>(() => txAcceso({ negocio }, async (c): Promise<{ ok: true; p: Puesto } | No> => {
    const p = await tomarPuesto(c, { negocio, actor }, id);
    if (!p) return NO_PUESTO;
    if (!p.vendedor) return no("Ese puesto ya lo lleva el mercado.", "The market already runs that stall.");
    await c.query(`update mercado_puestos set vendedor_id = null, vendedor_at = null, pagina_id = null, updated_at = now() where id = $1::bigint`, [p.id]);
    await auditar(c, actor, "puesto.vendedor.quitar", p, null, { puesto: p.nombre });
    return { ok: true as const, p };
  }));
  if (!r.ok) return r;
  await avisarQuitado(r.p, r.p.vendedor!);
  return { ok: true };
}

/* ── La invitación: atada a un teléfono, de un uso, 7 días (como la del repartidor, lib/repartidor.ts) ── */
const ALFA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", INTENTOS = 8, INVITACIONES_DIA = 40; // sin 0/O ni 1/I/L: se dicta por teléfono sin confundir
const cerrarInvitacion = (c: Q, puesto: string, estado: "usada" | "anulada" | "vencida") =>
  c.query(`update puesto_invitaciones set estado = $2, telefono = null, codigo = null, nombre = null, cerrada_at = now() where puesto_id = $1::bigint and estado = 'abierta'`, [puesto, estado]);
/* Invitar otra vez anula la anterior. tel llega ya normalizado (+1…). */
export async function invitarVendedor(negocio: string, actor: string, id: string, nombre: string, tel: string): Promise<(ResP & { codigo?: string })> {
  const n = texto(nombre, 40);
  if (n.length < 2 || n.length > 40) return no("Escribe su nombre (2 a 40 letras).", "Write their name (2 to 40 characters).");
  if (!/^\+1\d{10}$/.test(tel)) return no("Escribe su teléfono de 10 números.", "Write their 10-digit phone.");
  for (let i = 0; i < 5; i++) {
    const codigo = Array.from({ length: 8 }, () => ALFA[randomInt(ALFA.length)]).join("");
    try {
      return await conBase<ResP & { codigo?: string } | No>(() => txAcceso({ negocio }, async (c): Promise<ResP & { codigo?: string } | No> => {
        const p = await tomarPuesto(c, { negocio, actor }, id);
        if (!p) return NO_PUESTO;
        if (p.vendedor) return no("Ese puesto ya tiene quien lo lleve. Quítalo primero.", "Someone already runs that stall. Remove them first.");
        await c.query(`select pg_advisory_xact_lock(hashtextextended('puestos-invitar:' || $1::text, 0))`, [negocio]);
        if ((await c.query<{ n: number }>(`select count(*)::int as n from puesto_invitaciones where business_id = $1 and created_at > now() - interval '1 day'`, [negocio])).rows[0]!.n >= INVITACIONES_DIA) return no("Invitaste a muchos vendedores hoy. Prueba mañana.", "You invited many vendors today. Try tomorrow.");
        await cerrarInvitacion(c, p.id, "anulada");
        await c.query(`insert into puesto_invitaciones (puesto_id, business_id, city_id, nombre, telefono, codigo) values ($1::bigint, $2, $3, $4, $5, $6)`, [p.id, p.negocio, p.ciudad, n, tel, codigo]);
        await auditar(c, actor, "puesto.invitar", p, null, { puesto: p.nombre, telefono: `··${tel.slice(-4)}` });
        return { ok: true, codigo };
      }));
    } catch (e) { const x = e as { code?: string; constraint?: string }; if (x.code !== "23505" || x.constraint !== "puesto_invitaciones_codigo_idx") throw e; }
  }
  return no("No se pudo crear el código. Prueba de nuevo.", "Could not create the code. Try again.");
}
export async function anularInvitacion(negocio: string, actor: string, id: string): Promise<ResP> {
  return conBase<ResP | No>(() => txAcceso({ negocio }, async (c): Promise<ResP | No> => {
    const p = await tomarPuesto(c, { negocio, actor }, id);
    if (!p) return NO_PUESTO;
    if ((await cerrarInvitacion(c, p.id, "anulada")).rowCount) await auditar(c, actor, "puesto.invitacion.anular", p, null, { puesto: p.nombre });
    return { ok: true };
  }));
}
/* Aceptar: con la sesión de ESE teléfono. Un código de otro teléfono se contesta igual que uno que no existe. */
export async function aceptarInvitacion(userId: string, tel: string, codigo: string): Promise<ResP & { puesto?: string }> {
  const k = String(codigo ?? "").toUpperCase().replace(/[^A-Z0-9]/g, ""), MALO = no("Ese código no sirve con tu teléfono: no existe, venció o ya se usó. Pídele al mercado uno nuevo.", "That code does not work with your phone: it does not exist, expired or was already used. Ask the market for a new one.");
  if (!UUID.test(userId)) return MALO;
  if (k.length !== 8) return no("El código tiene 8 letras y números.", "The code has 8 letters and numbers.");
  const r = await conBase<{ ok: true; puesto: string; negocio: string; nombre: string; quien: string | null } | No>(() => txAcceso(SIS, async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended('puestos-codigo:' || $1::uuid::text, 0))`, [userId]);
    if ((await c.query<{ n: number }>(`select count(*)::int as n from audit_entries where actor_id = $1 and action = 'puesto.codigo_malo' and at > now() - interval '1 hour'`, [userId])).rows[0]!.n >= INTENTOS) return no("Muchos intentos. Espera una hora o pídele al mercado un código nuevo.", "Too many tries. Wait an hour or ask the market for a new code.");
    // Primero el puesto y después la invitación, como al invitar, al anular y al quitar.
    const s = (await c.query<{ id: string; negocio: string; ciudad: string; nombre: string; vendedor: string | null }>(
      `select p.id::text, p.business_id as negocio, p.city_id as ciudad, p.nombre, p.vendedor_id::text as vendedor from mercado_puestos p where p.id = (select i.puesto_id from puesto_invitaciones i where i.codigo = $1 and i.estado = 'abierta') and p.removed_at is null for update of p`, [k])).rows[0];
    const v = s && (await c.query(`select 1 from puesto_invitaciones where puesto_id = $1::bigint and codigo = $2 and estado = 'abierta' and vence_at > now() and telefono = $3 for update`, [s.id, k, tel])).rowCount;
    const u = (await c.query<{ n: string | null }>(`select first_name as n from users where id = $1::uuid and phone = $2 and status = 'active' and delete_at is null for share`, [userId, tel])).rows[0];
    if (!s || !v || !u || s.vendedor) {
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, after) values ('user', $1, 'puesto.codigo_malo', 'puesto', '{}'::jsonb)`, [userId]);
      return MALO;
    }
    await cerrarInvitacion(c, s.id, "usada");
    await c.query(`update mercado_puestos set vendedor_id = $2::uuid, vendedor_at = now(), updated_at = now() where id = $1::bigint`, [s.id, userId]);
    await auditar(c, userId, "puesto.aceptar", s, null, { puesto: s.nombre });
    return { ok: true as const, puesto: s.id, negocio: s.negocio, nombre: s.nombre, quien: u.n };
  }));
  if (!r.ok) return r;
  await avisarNegocio(r.negocio, "biz_pst_vend", { cliente: primerNombre(r.quien), puesto: r.nombre }, { href: `/panel/${r.negocio}/puestos`, ref: ["puesto", r.puesto] });
  return { ok: true, puesto: r.puesto };
}

/* ── Super Admin ── Los puestos y productos de un mercado, para ocultarlos con motivo; cuántos apartados, sin decir de quién. */
export type PuestoAdmin = { id: string; nombre: string; lugar: string | null; conVendedor: boolean; quitado: boolean; oculto: string | null; apartados30: number; productos: { id: string; nombre: Bi; cents: number; foto: string | null; oculto: string | null }[] };
export async function puestosAdmin(staffId: string, negocio: string): Promise<PuestoAdmin[]> {
  if (!NEG.test(negocio)) return [];
  const [P, N] = [await txAcceso({ equipo: staffId }, async (c) => {
    const s = (await c.query<Omit<PuestoAdmin, "productos" | "apartados30">>(`select id::text, nombre, lugar, vendedor_id is not null as "conVendedor", removed_at is not null as quitado, case when status = 'hidden' then coalesce(hidden_reason, '') end as oculto from mercado_puestos where business_id = $1 order by removed_at is not null, nombre, mercado_puestos.id limit 300`, [negocio])).rows;
    return { s, i: (await c.query<FilaProd>(`${PRODUCTOS} where i.business_id = $1 ${EN_LISTA}`, [negocio])).rows };
  }), new Map((await qAcceso<{ p: string; n: number }>(SIS, `select puesto_id::text as p, count(*)::int as n from puesto_apartados where business_id = $1 and created_at > now() - interval '30 days' group by 1`, [negocio])).rows.map((x) => [x.p, x.n]))];
  return P.s.map((x) => ({ ...x, apartados30: N.get(x.id) ?? 0, productos: P.i.filter((i) => i.puesto === x.id).map((i) => ({ id: i.id, nombre: i.nombre, cents: i.cents, foto: i.foto, oculto: i.status === "hidden" ? i.motivo ?? "" : null })) }));
}
/* Dentro de la transacción del equipo (app/admin/acciones-negocios.ts, que ya miró su permiso, su ciudad y su motivo, y deja la auditoría). null = no está. */
export async function ocultarDelMercado(c: PoolClient, staffId: string, negocio: string, x: { puesto: string } | { producto: string }, ocultar: boolean, motivo: string): Promise<{ nombre: string; estaba: boolean; suyo?: true } | null> {
  const enPuesto = "puesto" in x, id = enPuesto ? x.puesto : x.producto;
  if (!ID.test(String(id))) return null;
  await ponerAcceso(c, { equipo: staffId });
  const a = (await c.query<{ nombre: string; oculto: boolean }>(enPuesto ? `select nombre, status = 'hidden' as oculto from mercado_puestos where id = $1::bigint and business_id = $2 and removed_at is null for update`
    : `select nombre->>'es' as nombre, status = 'hidden' as oculto from puesto_productos where id = $1::bigint and business_id = $2 and removed_at is null for update`, [id, negocio])).rows[0];
  if (!a) return null;
  // Lo que lleva su propia cuenta (o una que se juntó con la suya) lo decide otra persona del equipo.
  const v0 = (await c.query<{ v: string | null }>(`select p.vendedor_id::text as v from mercado_puestos p where p.id = (case when $2::boolean then $1::bigint else (select i.puesto_id from puesto_productos i where i.id = $1::bigint) end)`, [id, enPuesto])).rows[0]?.v;
  if (await esSuPersona(c, staffId, v0)) return { nombre: a.nombre, estaba: false, suyo: true };
  if (a.oculto === ocultar) return { nombre: a.nombre, estaba: true };
  const v = [id, ocultar ? "hidden" : "live", ocultar ? motivo : null, ocultar ? staffId : null];
  if (enPuesto) await c.query(`update mercado_puestos set status = $2, hidden_reason = $3, hidden_by = $4::uuid, updated_at = now() where id = $1::bigint`, v);
  else await c.query(`update puesto_productos set status = $2, hidden_reason = $3, hidden_by = $4::uuid, updated_at = now() where id = $1::bigint`, v);
  return { nombre: a.nombre, estaba: false };
}

/* ── El barrido ── Vence lo que nadie contestó, cancela lo de un día que ya no abre (Horarios, temporada, cierre) o de un puesto que ya no está, cierra lo que no se
   recogió, vacía las invitaciones vencidas y manda los avisos que quedaron anotados. */
export async function barrerPuestos(): Promise<void> {
  const { Fallos } = await import("./barrido-uno"), B = new Fallos("puestos");
  const avisa = (r: { rows: { id: string }[] }) => mandarPendientes(r.rows.map((x) => x.id));
  await B.uno("vencer", async () => avisa(await qAcceso<{ id: string }>(SIS, `update puesto_apartados set estado = 'vencido', cerrado_at = now(), aviso_pendiente = 'pst_exp' where id in (select x.id from puesto_apartados x where x.estado = 'pendiente' and x.responde_antes <= now() order by x.responde_antes, x.id limit 300 for update of x skip locked) and estado = 'pendiente' and responde_antes <= now() returning id::text`)));
  await B.uno("quitados", async () => avisa(await qAcceso<{ id: string }>(SIS, `update puesto_apartados a set estado = 'cancelado', por = 'mercado', motivo = case when a.fecha = any(p.no_va) then 'no_viene' else 'cerrado' end, cerrado_at = now(), aviso_pendiente = 'pst_cx' from mercado_puestos p, businesses b
     where p.id = a.puesto_id and b.id = a.business_id and a.estado in ${VIVOS} and a.cierra_at > now() and (p.status <> 'live' or p.removed_at is not null or a.fecha = any(p.no_va) or b.status <> 'active') returning a.id::text`)));
  const D = (await B.uno("dias", () => qAcceso<{ negocio: string; fecha: string }>(SIS, `select distinct business_id as negocio, fecha::text from puesto_apartados where estado in ${VIVOS} and cierra_at > now() order by 2, 1 limit 1000`)))?.rows ?? [];
  await B.cada(D, (x) => `${x.negocio} ${x.fecha}`, async (x) => {
    const ids = await txAcceso(SIS, async (c) => {
      await c.query(`select pg_advisory_xact_lock(hashtextextended('puestos-dia:' || $1::text, 0))`, [x.negocio]);
      const { H, de } = await calendario(c, { id: x.negocio, fecha: x.fecha });
      return rangosDia(H, de, x.fecha).length ? [] : cancelarVarios(c, x, "mercado", "cerrado");
    });
    await mandarPendientes(ids);
  });
  await B.uno("no recogidos", () => qAcceso(SIS, `update puesto_apartados set estado = 'no_recogido', cerrado_at = now() where estado = 'aceptado' and cierra_at <= now()`));
  await B.uno("invitaciones", () => qAcceso(SIS, `update puesto_invitaciones set estado = 'vencida', telefono = null, codigo = null, nombre = null, cerrada_at = now() where estado = 'abierta' and vence_at <= now()`));
  await B.uno("avisos", async () => mandarPendientes((await qAcceso<{ id: string }>(SIS, `select a.id::text from puesto_apartados a where a.aviso_pendiente is not null and a.updated_at < now() - interval '1 minute' order by a.updated_at, a.id limit 200`)).rows.map((x) => x.id)));
  B.fin();
}
/* Lo de un puesto que To'Latino ocultó: se cancela en el momento, sin esperar al barrido. */
export async function cancelarOcultado(puesto: string): Promise<void> {
  await mandarPendientes(await txAcceso(SIS, async (c) => {
    const p = (await c.query(`select 1 from mercado_puestos where id = $1::bigint and status = 'hidden' for update`, [puesto])).rowCount;
    return p ? cancelarVarios(c, { puesto }, "mercado", "otro") : [];
  }));
}
