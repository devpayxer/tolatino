import "server-only";
import type { PoolClient } from "pg";
import { qAcceso, txAcceso } from "./acceso-db";
import { valores } from "./config";
import { db, tx } from "./db";
import { errorFogon, leerLineas, productosDe, puedeVender, vencerFogon, ventaDe, type LineaF, type LineaIn, type NoFogon } from "./fogon";

/* F-2 · La lista de espera de una venta con fecha y el cambio de hora de un pedido (1403). Comparado con Hotplate (lista de espera por producto) y Eventbrite (oferta con reloj a la siguiente persona).
   - La fila es por producto y en orden. Se anota lo que se quiere entero (cantidad, opciones, sabores): cuando le toca, queda apartado a su nombre y solo falta escoger la hora y pagar.
   - Lo que vuelve se ofrece primero a la fila: antes de que alguien aparte, al subir una cantidad y cada minuto. La base decide a quién (fogon_ofrecer). Nada se promete antes de apartarlo. */
type Bi = { es: string; en: string };
const ID = /^\d{1,18}$/;
const no = (es: string, en: string): NoFogon => ({ ok: false, msg: { es, en } });
const queDe = (l: LineaF): Bi => (l.q === 1 ? l.n : { es: `${l.q} × ${l.n.es}`, en: `${l.q} × ${l.n.en}` });

export async function anotarseEnEspera(userId: string, x: { venta: string; enlace?: string; linea: LineaIn; modo?: "pickup" | "delivery" }): Promise<{ ok: true; lugar: number } | NoFogon> {
  if (!ID.test(String(x?.venta))) return no("Esa venta no existe.", "That sale does not exist.");
  const v = await ventaDe(db(), { id: x.venta });
  if (!v || v.estado === "borrador" || (v.privada && x.enlace !== v.enlace)) return no("Esa venta no existe.", "That sale does not exist.");
  if (v.estado !== "abierta") return v.estado === "programada" ? no("Esta venta todavía no abre.", "This sale is not open yet.") : no("Esta venta ya cerró.", "This sale is closed.");
  const pv = await puedeVender(db(), v.biz);
  if (!pv.ok) return pv;
  await vencerFogon({ venta: x.venta }); // un carrito que ya venció no cuenta: con piezas libres se pide, no se espera
  const P = await productosDe(db(), x.venta), l = leerLineas(P, [x.linea]);
  if (!l.ok) return l;
  const L = l.L[0]!, p = P.find((y) => y.id === L.p)!, modo = x.modo === "delivery" ? "delivery" : "pickup";
  if (!(modo === "delivery" ? v.lleva : v.recoge)) return no("Esa forma de recibirlo no se ofrece en esta venta.", "This sale does not offer that way to get it.");
  if (v.topePersona != null && L.q > v.topePersona) return no(`Hasta ${v.topePersona} por persona en esta venta.`, `Up to ${v.topePersona} per person in this sale.`);
  return tx(async (c): Promise<{ ok: true; lugar: number } | NoFogon> => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended('fogon-espera-de:' || $1 || ':' || $2, 0))`, [x.venta, userId]);
    const s = (await c.query<{ abierta: boolean; quedan: number; mia: string | null; n: number }>(
      `select f.estado = 'programada' and clock_timestamp() >= f.abre_at and clock_timestamp() < f.cierra_at as abierta, fogon_quedan($2::bigint) as quedan,
              (select e.status from fogon_espera e where e.producto_id = $2::bigint and e.user_id = $3::uuid and e.status in ('waiting', 'offered')) as mia,
              (select count(*)::int from fogon_espera e where e.fogon_id = f.id and e.user_id = $3::uuid and e.status in ('waiting', 'offered')) as n from fogones f where f.id = $1::bigint`, [x.venta, L.p, userId])).rows[0]!;
    if (!s.abierta) return no("La lista de espera se abre con la venta y cierra con ella.", "The waitlist opens and closes with the sale.");
    if (s.mia === "offered") return no("Ya te guardamos uno: ábrelo y págalo antes de que venza.", "We are already holding one for you: open it and pay before it expires.");
    if (!s.mia) {
      if (s.quedan >= L.q) return no(`De «${p.nombre.es}» todavía quedan ${s.quedan}. Pídelo ahora.`, `There are still ${s.quedan} left of “${p.nombre.en || p.nombre.es}”. Order it now.`);
      if (s.n >= 10) return no("Puedes esperar hasta 10 productos de una venta.", "You can wait for up to 10 items in a sale.");
      await c.query(`insert into fogon_espera (fogon_id, producto_id, city_id, user_id, modo, lineas, cant, notas) select $1::bigint, $2::bigint, f.city_id, $3::uuid, $4, $5::jsonb, $6, $7::jsonb from fogones f where f.id = $1::bigint`, [x.venta, L.p, userId, modo, JSON.stringify([L]), L.q, l.notas]);
    }
    const lugar = (await c.query<{ n: number }>(`select count(*)::int as n from fogon_espera e, (select created_at, id from fogon_espera where producto_id = $1::bigint and user_id = $2::uuid and status = 'waiting') m where e.producto_id = $1::bigint and e.status = 'waiting' and (e.created_at, e.id) <= (m.created_at, m.id)`, [L.p, userId])).rows[0]!.n;
    return { ok: true, lugar };
  });
}
export async function salirDeEspera(userId: string, producto: string): Promise<boolean> {
  if (!ID.test(String(producto))) return false;
  return !!(await db().query(`update fogon_espera set status = 'left' where producto_id = $1::bigint and user_id = $2::uuid and status = 'waiting'`, [producto, userId])).rowCount;
}
/* Lo que esta persona espera de una venta, con su lugar o su apartado. */
export async function misEsperas(userId: string, venta: string): Promise<{ producto: string; estado: "waiting" | "offered"; lugar: number; apartado: string | null }[]> {
  if (!ID.test(String(venta))) return [];
  return (await db().query<{ producto: string; estado: "waiting" | "offered"; lugar: number; apartado: string | null }>(
    `select m.producto_id::text as producto, m.status as estado, fogon_actual(m.apartado_id)::text as apartado, (select count(*)::int from fogon_espera e where e.producto_id = m.producto_id and e.status = 'waiting' and (e.created_at, e.id) <= (m.created_at, m.id)) as lugar
       from fogon_espera m where m.fogon_id = $1::bigint and m.user_id = $2::uuid and m.status in ('waiting', 'offered') order by m.id`, [venta, userId])).rows;
}
/* Ofrece lo que quedó libre. Una consulta corta cuando nadie espera. */
export async function ofrecerFogon(venta: string): Promise<number> {
  if (!(await db().query(`select 1 from fogon_espera where fogon_id = $1::bigint and status = 'waiting' limit 1`, [venta])).rowCount) return 0;
  const v = await ventaDe(db(), { id: venta });
  if (!v || !(await puedeVender(db(), v.biz)).ok) return 0;
  const min = (await valores("espera_oferta_min")).espera_oferta_min;
  const L = await tx((c) => ofrecerEn(c, venta, min));
  await avisarOfertas(L);
  return L.length;
}
/* Dentro de la transacción de quien libera o sube la cantidad: así nadie se la lleva antes que quien esperaba. Quien llama avisa después (avisarOfertas); si se corta, lo repite el barrido. */
export async function ofrecerEn(c: PoolClient, venta: string, min: number): Promise<string[]> {
  const r = (await c.query<{ id: string; ap: string }>(`select espera_id::text as id, apartado::text as ap from fogon_ofrecer($1::bigint, $2::int)`, [venta, min])).rows;
  if (r.length) await c.query(`update fogon_apartados set hora_puesta = true where id = any($1::uuid[])`, [r.map((x) => x.ap)]); // la hora la puso el sistema: se elige antes de pagar
  return r.map((x) => x.id);
}
export async function avisarOfertas(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const L = (await db().query<{ id: string; uid: string; enlace: string; l: LineaF; negocio: string; min: number }>(
    `select e.id::text, e.user_id::text as uid, f.enlace, e.lineas->0 as l, b.name as negocio, greatest(1, round(extract(epoch from a.expires_at - e.offered_at) / 60))::int as min
       from fogon_espera e join fogon_apartados a on a.id = e.apartado_id join fogones f on f.id = e.fogon_id join businesses b on b.id = f.business_id where e.id = any($1::bigint[])`, [ids])).rows;
  const { avisar } = await import("./avisos");
  for (const x of L) await avisar(x.uid, "fog_espera", { que: queDe(x.l), negocio: x.negocio, min: String(x.min) }, { href: `/venta/${x.enlace}/pagar`, ref: ["fogon_espera", x.id], unaVez: `fog_espera:${x.id}` });
}
/* Cada minuto: las ofertas que terminaron se cierran y la fila avanza. Un aviso que no quedó escrito se repite (va una vez por oferta). */
export async function barrerEsperaFogon(): Promise<void> {
  const B = new (await import("./barrido-uno")).Fallos("fogonEspera");
  const L = (await db().query<{ id: string; uid: string; st: string; l: LineaF; negocio: string; enlace: string }>(
    `select e.id::text, e.user_id::text as uid, a.status as st, e.lineas->0 as l, b.name as negocio, f.enlace from fogon_espera e join fogon_apartados a on a.id = fogon_actual(e.apartado_id) join fogones f on f.id = e.fogon_id join businesses b on b.id = f.business_id
      where e.status = 'offered' and a.status <> 'held' order by e.id limit 200`)).rows;
  await B.cada(L, (x) => `oferta ${x.id}`, async (x) => {
    // Se mira su carrito de ahora: si le cambió la hora, su turno sigue. Solo se avisa si de verdad venció.
    const st = x.st === "converted" ? "converted" : x.st === "expired" ? "expired" : "left";
    if (!(await db().query(`update fogon_espera set status = $2 where id = $1::bigint and status = 'offered'`, [x.id, st])).rowCount || st !== "expired") return;
    await (await import("./avisos")).avisar(x.uid, "fog_espera_vence", { que: queDe(x.l), negocio: x.negocio }, { href: `/venta/${x.enlace}`, ref: ["fogon_espera", x.id], unaVez: `fog_espera_vence:${x.id}` });
  });
  await B.uno("avisos", async () => avisarOfertas((await db().query<{ id: string }>(`select e.id::text from fogon_espera e where e.status = 'offered' and e.offered_at > now() - interval '1 hour' and not exists (select 1 from notifications n where n.user_id = e.user_id and n.tpl = 'fog_espera' and n.ref_kind = 'fogon_espera' and n.ref_id = e.id::text) order by e.id limit 100`)).rows.map((x) => x.id)));
  const V = (await db().query<{ id: string }>(`select distinct e.fogon_id::text as id from fogon_espera e join fogones f on f.id = e.fogon_id where e.status = 'waiting' and f.estado = 'programada' and f.cierra_at > now() and fogon_quedan(e.producto_id) >= e.cant limit 200`)).rows;
  await B.cada(V, (x) => `venta ${x.id}`, async (x) => { await ofrecerFogon(x.id); });
  // La venta terminó: la fila también.
  await B.uno("cerrar", () => db().query(`update fogon_espera e set status = 'left' from fogones f where f.id = e.fogon_id and e.status = 'waiting' and (f.estado = 'cancelada' or f.cierra_at < now())`));
  B.fin();
}

/* ── Cambiar la hora ── El mismo día, con cupo; lo cobrado no se toca. quien: el negocio (ya con su permiso) o el cliente, hasta que cierran los pedidos. */
export async function cambiarHoraFogon(quien: { negocio: string; por: string } | { usuario: string }, numero: string, hora: string): Promise<{ ok: true; hora: Bi } | NoFogon> {
  const NO = no("Ese pedido no existe.", "That order does not exist.");
  if (!ID.test(String(numero)) || !ID.test(String(hora))) return NO;
  const deNegocio = "negocio" in quien;
  const o = (await qAcceso<{ id: string; uid: string; biz: string; negocio: string; antes: string }>(deNegocio ? { negocio: quien.negocio } : { usuario: quien.usuario },
    `select o.id::text, o.user_id::text as uid, o.business_id as biz, b.name as negocio, to_char(o.scheduled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as antes from operations o join operation_encargos e on e.operation_id = o.id and e.clase = 'fogon' join businesses b on b.id = o.business_id where o.number = $1 and ${deNegocio ? "o.business_id = $2" : "o.user_id = $2::uuid"}`,
    [numero, deNegocio ? quien.negocio : quien.usuario])).rows[0];
  if (!o) return NO;
  let r: { h: string; cambio: boolean };
  try {
    r = await txAcceso(deNegocio ? { negocio: quien.negocio } : { usuario: quien.usuario }, async (c) => {
      const x = (await c.query<{ h: string; iso: string }>(`select to_char(n.t at time zone zona_ciudad(o.city_id), 'FMHH12:MI AM') as h, to_char(n.t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as iso from operations o, lateral (select fogon_cambiar_hora(o.id, $2::bigint, $3::boolean) as t) n where o.id = $1::bigint`, [o.id, hora, deNegocio])).rows[0]!;
      if (x.iso === o.antes) return { h: x.h, cambio: false };
      await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'rescheduled', $2, $3::uuid, $4::jsonb)`, [o.id, deNegocio ? "business" : "user", deNegocio ? quien.por : quien.usuario, JSON.stringify({ es: `Nueva hora: ${x.h}`, en: `New time: ${x.h}` })]);
      return { h: x.h, cambio: true };
    });
  } catch (e) {
    const h = (e as { hint?: string })?.hint;
    if (h === "fogon_preparando") return no("Este pedido ya no se puede cambiar de hora.", "This order's time can no longer be changed.");
    if (h === "fogon_otro_dia") return no("Solo se puede cambiar a otra hora del mismo día.", "It can only move to another time on the same day.");
    const m = errorFogon(e); if (m) return m; throw e;
  }
  const bi: Bi = { es: r.h, en: r.h };
  if (r.cambio) {
    const A = await import("./avisos"), ref: [string, string] = ["order", numero];
    if (deNegocio) await A.avisar(o.uid, "ape_hora", { negocio: o.negocio, num: numero, hora: bi }, { href: `/pedido/${numero}`, ref });
    else await A.avisarNegocio(o.biz, "biz_ape_hora", { num: numero, hora: bi }, { href: `/panel/${o.biz}/hoy?det=ped:${numero}`, ref });
  }
  return { ok: true, hora: bi };
}
