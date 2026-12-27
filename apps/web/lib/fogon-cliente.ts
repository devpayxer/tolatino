import "server-only";
import { cache } from "react";
import { qAcceso } from "./acceso-db";
import { db } from "./db";
import { apartarFogon, carritoFogon, cuentaAlRecoger, horasDe, leerLineas, productosDe, puedeVender, soltarFogon, vencerFogon, ventaDe, type EntregaIn, type HoraF, type LineaF, type LineaIn, type NoFogon, type ProductoF, type VentaFila } from "./fogon";
import { cambiarHoraFogon, misEsperas } from "./fogon-espera";
import { CONTROL_OK, SECCION_MENU_VISIBLE } from "./visible-publico";

/* F-3 (plan docs/diseno/plan/fogon-f3.md) · Lo que leen y hacen las pantallas del cliente: la pieza de la ficha, la venta, el carrito con reloj, la hora, el pago y el pedido confirmado. Quien decide es
   lib/fogon.ts y la base; aquí solo se arma lo que se ve. La dirección de una cocina en casa no sale de aquí: solo la zona. */
type Bi = { es: string; en: string };
const no = (es: string, en: string): NoFogon => ({ ok: false, msg: { es, en } });
const ID = /^\d{1,18}$/;

/* ── La pieza de la ficha ── La venta abierta y pública que cierra primero. Sin ella, la ficha no cambia. */
export type FogonFicha = { enlace: string; titulo: Bi; foto: string | null; quedan: number; cierra: string; tz: string; dias: string[]; recoge: boolean; lleva: boolean };
export async function fogonDeFicha(negocio: string): Promise<FogonFicha | null> {
  const f = (await db().query<{ id: string }>(
    `select f.id::text from fogones f where f.business_id = $1 and f.estado = 'programada' and not f.privada and f.abre_at <= now() and f.cierra_at > now() and flag_en_ciudad('comida.fogon', f.city_id)
        and exists (select 1 from fogon_horas h where h.fogon_id = f.id and not h.off and fogon_limite(h.id) > now()) order by f.cierra_at, f.id limit 1`, [negocio])).rows[0];
  if (!f || !(await puedeVender(db(), negocio)).ok) return null;
  const v = await ventaDe(db(), { id: f.id });
  if (v?.estado !== "abierta") return null;
  const [H, q] = [await horasDe(db(), f.id), (await db().query<{ q: number }>(`select fogon_quedan_total($1::bigint) as q`, [f.id])).rows[0]!.q];
  return { enlace: v.enlace, titulo: v.titulo, foto: v.foto, quedan: q, cierra: new Date(v.cierra).toISOString(), tz: v.tz, dias: diasDe(H), recoge: v.recoge, lleva: v.lleva };
}
/* Solo los días que todavía se pueden pedir: nunca uno pasado. */
const diasDe = (H: HoraF[]) => [...new Set(H.filter((h) => h.puede).map((h) => h.fecha))];

/* ── La venta ── */
export type ProductoV = Pick<ProductoF, "id" | "nombre" | "descr" | "foto" | "precio" | "opciones" | "piezas" | "sabores" | "suelto" | "quedan"> & { sec: string };
export type CestaV = { segundos: number; pagando: boolean; lineas: { p: string; q: number; n: Bi; cents: number; ops: Bi[]; sabores: { n: Bi; q: number }[]; nota: string }[]; entra: LineaIn[]; sub: number };
export type VentaV = {
  enlace: string; titulo: Bi; nota: Bi; foto: string | null; estado: VentaFila["estado"]; vende: boolean /* false: el negocio no está vendiendo ahora */; abre: string; cierra: string; tz: string; recoge: boolean; lleva: boolean; topePersona: number | null; relojMin: number;
  negocio: { id: string; nombre: string; zona: string; casa: boolean; direccion: string | null /* null = cocina en casa */ }; horario: { fecha: string; desde: string; hasta: string }[];
  privada: boolean; avisame: boolean; previo: { menu: boolean; quedan: boolean; hora: boolean } | null /* todavía no abre: lo que el negocio deja ver */; secciones: { id: string; n: Bi }[]; productos: ProductoV[]; esperas: { producto: string; estado: "waiting" | "offered"; lugar: number }[];
};
export async function ventaVista(enlace: string, userId: string | null): Promise<(VentaV & { id: string }) | null> {
  const v = await ventaDe(db(), { enlace });
  if (!v || v.estado === "borrador") return null;
  const b = (await db().query<{ nombre: string; zona: string; casa: boolean; dir: string | null; ciudad: boolean }>(
    `select b.name as nombre, c.name as zona, b.works_from_home as casa, case when b.works_from_home then null else b.address end as dir, flag_en_ciudad('comida.fogon', b.city_id) and negocio_recibe(b.id) as ciudad from businesses b join cities c on c.id = b.city_id where b.id = $1`, [v.biz])).rows[0];
  if (!b?.ciudad) return null;
  const vende = (await puedeVender(db(), v.biz)).ok, abierta = v.estado === "abierta" && vende, previo = v.estado === "programada" ? { menu: v.antesMenu, quedan: v.antesQuedan, hora: v.antesHora } : null;
  const [P, S, H, E, av] = await Promise.all([
    abierta || previo?.menu && vende ? productosDe(db(), v.id) : Promise.resolve([] as ProductoF[]),
    db().query<{ p: string; s: string; n: Bi }>(`select p.id::text as p, s.id::text as s, s.name as n from fogon_productos p join items i on i.id = p.item_id and ${CONTROL_OK("i")} join item_sections s on s.id = i.section_id and ${SECCION_MENU_VISIBLE("s")} where p.fogon_id = $1::bigint order by s.sort, s.id`, [v.id]),
    db().query<{ fecha: string; desde: string; hasta: string }>(`select d.fecha::text as fecha, to_char(min(h.inicio) at time zone $2, 'HH24:MI') as desde, to_char(max(h.inicio + make_interval(mins => d.cada_min)) at time zone $2, 'HH24:MI') as hasta
        from fogon_dias d join fogon_horas h on h.dia_id = d.id and not h.off where d.fogon_id = $1::bigint group by d.id, d.fecha having max(fogon_limite(h.id)) > now() or $3 order by d.fecha`, [v.id, v.tz, v.estado !== "abierta"]),
    userId && abierta ? misEsperas(userId, v.id) : Promise.resolve([]),
    userId ? avisameDe(userId, v.biz) : Promise.resolve(false),
  ]);
  const sec = new Map(S.rows.map((r) => [r.p, r.s])), vende1 = P.filter((p) => !p.off && p.suelto || P.some((c) => c.piezas && !c.off && c.sabores.includes(p.id)));
  return {
    id: v.id, enlace: v.enlace, titulo: v.titulo, nota: v.nota, foto: v.foto, estado: v.estado, vende, abre: new Date(v.abre).toISOString(), cierra: new Date(v.cierra).toISOString(), tz: v.tz, recoge: v.recoge, lleva: v.lleva, topePersona: v.topePersona, relojMin: v.relojMin,
    negocio: { id: v.biz, nombre: b.nombre, zona: b.zona, casa: b.casa, direccion: b.dir }, horario: previo && !previo.hora ? [] : H.rows, privada: v.privada, avisame: av, previo,
    secciones: [...new Map(S.rows.filter((r) => vende1.some((p) => p.id === r.p && p.suelto)).map((r) => [r.s, { id: r.s, n: r.n }])).values()],
    productos: vende1.map((p) => ({ id: p.id, nombre: p.nombre, descr: p.descr, foto: p.foto, precio: p.precio, opciones: p.opciones, piezas: p.piezas, sabores: p.sabores, suelto: p.suelto, quedan: p.off || previo && !previo.quedan ? 0 : p.quedan, sec: sec.get(p.id) ?? "" })),
    esperas: E.map((e) => ({ producto: e.producto, estado: e.estado, lugar: e.lugar })),
  };
}

/* ── El carrito ── Uno por persona y venta. Lo guardado lleva los nombres; para cambiarlo se vuelve a lo que se pidió. */
type Vivo = { id: string; lineas: LineaF[]; notas: string[] | null; sub: number; hora: string; modo: "pickup" | "delivery"; puesta: boolean; s: number; pagando: boolean };
const vivoDe = async (userId: string, venta: string): Promise<Vivo | undefined> => (await db().query<Vivo>(
  `select a.id::text, a.lineas, a.notas, a.subtotal_cents as sub, a.hora_id::text as hora, a.modo, a.hora_puesta as puesta, greatest(0, ceil(extract(epoch from a.expires_at - clock_timestamp())))::int as s, coalesce(a.pagando_hasta > clock_timestamp(), false) as pagando
     from fogon_apartados a where a.fogon_id = $1::bigint and a.user_id = $2::uuid and a.status = 'held' and (a.expires_at > clock_timestamp() or coalesce(a.pagando_hasta > clock_timestamp(), false))`, [venta, userId])).rows[0];
function entraDe(L: LineaF[], notas: string[] | null, P: ProductoF[]): LineaIn[] {
  return L.map((l, i) => {
    const p = P.find((x) => x.id === l.p), ch: Record<string, number[]> = {};
    for (const o of l.ops) {
      const g = p?.opciones.find((x) => x.name.es === o.g.es && x.o.some((y) => y.es === o.o.es && y.cents === o.cents)), k = g ? g.o.findIndex((y) => y.es === o.o.es && y.cents === o.cents) : -1;
      if (g && k >= 0) (ch[g.id] ??= []).push(k);
    }
    return { p: l.p, q: l.q, ...(Object.keys(ch).length ? { ch } : {}), ...(l.s.length ? { s: l.s.map((s) => ({ p: s.p, q: s.q })) } : {}), ...(notas?.[i] ? { nota: notas[i] } : {}) };
  });
}
const cestaDe = (a: Vivo, P: ProductoF[]): CestaV => ({ segundos: a.s, pagando: a.pagando, sub: a.sub, entra: entraDe(a.lineas, a.notas, P),
  lineas: a.lineas.map((l, i) => ({ p: l.p, q: l.q, n: l.n, cents: l.unit * l.q, ops: l.ops.map((o) => o.o), sabores: l.s.map((s) => ({ n: s.n, q: s.q })), nota: a.notas?.[i] ?? "" })) });
export async function cestaFogon(userId: string, enlace: string): Promise<CestaV | null> {
  const v = await ventaDe(db(), { enlace }), a = v ? await vivoDe(userId, v.id) : undefined;
  return v && a ? cestaDe(a, await productosDe(db(), v.id)) : null;
}
/* Se acabó el reloj: lo que tenía, lo que queda ahora de cada cosa y, listo para volver a apartarse, lo que todavía alcanza. Solo el último carrito y solo por un día. */
export type VencidoV = { lineas: (CestaV["lineas"][number] & { quedan: number; caben: number })[]; entra: LineaIn[]; cuenta: { sub: number; tax: number; servicio: number; total: number } | null /* a domicilio, o sin nada que alcance */; caben: CestaV["lineas"] };
export async function vencidoFogon(userId: string, enlace: string): Promise<VencidoV | null> {
  const v = await ventaDe(db(), { enlace });
  if (!v || v.estado !== "abierta" || (await vivoDe(userId, v.id))) return null;
  const a = (await db().query<Vivo & { st: string }>(`select a.id::text, a.status as st, a.lineas, a.notas, a.subtotal_cents as sub, a.hora_id::text as hora, a.modo, a.hora_puesta as puesta, 0 as s, false as pagando from fogon_apartados a
      where a.fogon_id = $1::bigint and a.user_id = $2::uuid and a.expires_at > now() - interval '1 day' order by a.created_at desc, a.id desc limit 1`, [v.id, userId])).rows[0];
  if (!a || a.st !== "expired" && a.st !== "held") return null;
  // Lo suyo vuelve antes de contar: el barrido pasa cada minuto y, hasta entonces, sus propias piezas saldrían como de otra persona.
  await vencerFogon({ venta: v.id });
  const P = await productosDe(db(), v.id), L = cestaDe(a, P).lineas, E = entraDe(a.lineas, a.notas, P), usado = new Map<string, number>();
  const caben = L.map((l) => { const p = P.find((x) => x.id === l.p), n = Math.min(l.q, Math.max(0, (p && !p.off ? p.quedan : 0) - (usado.get(l.p) ?? 0))); usado.set(l.p, (usado.get(l.p) ?? 0) + n); return n; });
  const entra = E.flatMap((e, i) => (caben[i] ? [{ ...e, q: caben[i]! }] : [])), l = entra.length ? leerLineas(P, entra) : null;
  return { lineas: L.map((x, i) => ({ ...x, quedan: P.find((p) => p.id === x.p && !p.off)?.quedan ?? 0, caben: caben[i]! })), entra, caben: L.flatMap((x, i) => (caben[i] ? [{ ...x, q: caben[i]!, cents: Math.round(x.cents / x.q) * caben[i]! }] : [])),
    cuenta: l?.ok && a.modo === "pickup" ? await cuentaAlRecoger(db(), v.city, l.L, l.sub) : null };
}
/* Poner el carrito entero, cada vez. La primera vez todavía no hay hora: se guarda en la que tenga más lugar, marcada como puesta por el sistema, y la persona elige la suya antes de pagar.
   Con cantidades por día, si en uno no alcanza se prueba el siguiente. */
export async function ponerCesta(userId: string, enlace: string, lineas: LineaIn[]): Promise<{ ok: true; cesta: CestaV | null } | NoFogon> {
  const v = await ventaDe(db(), { enlace });
  if (!v || v.estado === "borrador") return no("Esa venta no existe.", "That sale does not exist.");
  const a = await vivoDe(userId, v.id);
  if (Array.isArray(lineas) && !lineas.length) { if (a && !(await soltarFogon(userId, a.id))) return no("Tu pago de esta venta se está procesando. Espera un momento.", "Your payment for this sale is processing. Wait a moment."); return { ok: true, cesta: null }; }
  const modo = a?.modo ?? (v.recoge ? "pickup" : "delivery");
  // Una por día: la que tiene más lugar. Así guardar no llena las primeras horas.
  const H = (await db().query<{ id: string }>(`select id from (select distinct on (h.dia_id) h.id::text as id, h.inicio from fogon_horas h where h.fogon_id = $1::bigint and not h.off and clock_timestamp() < fogon_limite(h.id) and (h.tope is null or h.apartado + h.vendido < h.tope)
      order by h.dia_id, (h.tope is null) desc, h.tope - h.apartado - h.vendido desc, h.inicio desc) x order by inicio`, [v.id])).rows.map((x) => x.id);
  const prueba = a ? (a.puesta ? [a.hora, ...H.filter((x) => x !== a.hora)] : [a.hora]) : H;
  if (!prueba.length) return no("Todas las horas de esta venta se llenaron.", "Every time in this sale is full.");
  let r: Awaited<ReturnType<typeof apartarFogon>> | undefined, primero: NoFogon | undefined;
  for (const hora of prueba.slice(0, 14)) {
    r = await apartarFogon(userId, { venta: v.id, enlace, hora, modo, lineas, puesta: a ? a.puesta : true });
    if (r.ok || (!r.agotado && !r.hora)) break;
    primero ??= r;
  }
  if (!r!.ok) return primero && (r!.agotado || r!.hora) ? primero : r!;
  const n = await vivoDe(userId, v.id);
  return { ok: true, cesta: n ? cestaDe(n, await productosDe(db(), v.id)) : null };
}
/* Paso 1: la hora y la forma de recibirlo. El mismo carrito y el mismo reloj. */
export async function elegirHoraFogon(userId: string, enlace: string, x: { hora: string; modo?: "pickup" | "delivery" }): Promise<{ ok: true } | NoFogon> {
  const v = await ventaDe(db(), { enlace }), a = v ? await vivoDe(userId, v.id) : undefined;
  if (!v || !a) return { ...no("Se acabó el tiempo de tu carrito. No se cobró nada; vuelve a elegir.", "Your cart time ran out. Nothing was charged; choose again."), vencido: true };
  if (!ID.test(String(x?.hora))) return { ...no("Elige el día y la hora.", "Pick the day and time."), hora: true };
  const r = await apartarFogon(userId, { venta: v.id, enlace, hora: x.hora, modo: x.modo === "delivery" || x.modo === "pickup" ? x.modo : a.modo, lineas: entraDe(a.lineas, a.notas, await productosDe(db(), v.id)) });
  return r.ok ? { ok: true } : r;
}

/* ── La pantalla de pago ── */
export type PagoV = {
  venta: { enlace: string; titulo: Bi; tz: string; recoge: boolean; lleva: boolean }; negocio: VentaV["negocio"]; horas: HoraF[]; elegida: string | null /* null: la hora la puso el sistema */; avisame: boolean; pidePropina: boolean;
  carrito: Awaited<ReturnType<typeof carritoFogon>> /* a domicilio sin dirección: ok false, con lo que falta */; apartado: string; modo: "pickup" | "delivery"; segundos: number; lineas: CestaV["lineas"]; sub: number;
};
export async function pagoFogon(userId: string, enlace: string, x: EntregaIn = {}): Promise<PagoV | null> {
  const v = await ventaDe(db(), { enlace }), a = v ? await vivoDe(userId, v.id) : undefined;
  if (!v || !a) return null;
  const [k, H, b, av] = await Promise.all([carritoFogon(userId, a.id, x), horasDe(db(), v.id),
    db().query<{ nombre: string; zona: string; casa: boolean; dir: string | null; propina: boolean }>(`select b.name as nombre, c.name as zona, b.works_from_home as casa, case when b.works_from_home then null else b.address end as dir, coalesce(d.ask_tip, false) as propina from businesses b join cities c on c.id = b.city_id left join delivery_settings d on d.business_id = b.id where b.id = $1`, [v.biz]), avisameDe(userId, v.biz)]);
  const n = b.rows[0]!;
  return { venta: { enlace: v.enlace, titulo: v.titulo, tz: v.tz, recoge: v.recoge, lleva: v.lleva }, negocio: { id: v.biz, nombre: n.nombre, zona: n.zona, casa: n.casa, direccion: n.dir }, horas: H.filter((h) => h.puede).map((h) => (h.id === a.hora ? { ...h, llena: false } : h)), /* la suya ya la cuenta */ elegida: a.puesta ? null : a.hora, avisame: av, pidePropina: a.modo === "delivery" && n.propina,
    carrito: k, apartado: a.id, modo: a.modo, segundos: a.s, lineas: cestaDe(a, []).lineas, sub: a.sub };
}

/* ── Avísame de los próximos Fogones ── Apagado hasta que la persona lo marca; se quita en el mismo sitio. */
const avisameDe = async (userId: string, negocio: string) => !!(await db().query(`select 1 from fogon_avisame where business_id = $1 and user_id = $2::uuid and ended_at is null`, [negocio, userId])).rowCount;
export async function ponerAvisame(userId: string, enlace: string, si: boolean): Promise<boolean> {
  const v = await ventaDe(db(), { enlace });
  if (!v || v.estado === "borrador") return false;
  if (si) await db().query(`insert into fogon_avisame (business_id, user_id, city_id) values ($1, $2::uuid, $3) on conflict (business_id, user_id) do update set ended_at = null, created_at = case when fogon_avisame.ended_at is null then fogon_avisame.created_at else now() end`, [v.biz, userId, v.city]);
  else await db().query(`update fogon_avisame set ended_at = now() where business_id = $1 and user_id = $2::uuid and ended_at is null`, [v.biz, userId]);
  return true;
}
/* Cada minuto: al abrir una venta pública, un aviso a cada quien lo pidió, una sola vez, y como mucho uno al día por negocio. De a 200; la venta queda avisada cuando no falta nadie. */
export async function avisarFogonAbierto(): Promise<void> {
  // De a 50 y siguiendo por número: la venta de un negocio que ahora no puede vender espera sin quitarles el lugar a las demás.
  const B = new (await import("./barrido-uno")).Fallos("fogonAbre");
  for (let tras = "0"; tras;) tras = await avisarTanda(tras, B);
  B.fin();
}
async function avisarTanda(tras: string, B: InstanceType<typeof import("./barrido-uno").Fallos>): Promise<string> {
  const V = (await db().query<{ id: string; biz: string; enlace: string; titulo: Bi; negocio: string; cierra: string }>(
    `select f.id::text, f.business_id as biz, f.enlace, f.titulo, b.name as negocio, to_char(f.cierra_at at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as cierra from fogones f join businesses b on b.id = f.business_id join cities c on c.id = f.city_id
      where f.estado = 'programada' and f.avisada_at is null and not f.privada and f.abre_at <= now() and f.cierra_at > now() and flag_en_ciudad('comida.fogon', f.city_id) and f.id > $1::bigint order by f.id limit 50`, [tras])).rows;
  if (!V.length) return "";
  const { avisar } = await import("./avisos"), { momentoTexto } = await import("./encargos-comun");
  await B.cada(V, (v) => `venta ${v.id}`, async (v) => {
    if (!(await puedeVender(db(), v.biz)).ok) return;
    const L = (await db().query<{ uid: string }>(`select s.user_id::text as uid from fogon_avisame s join fogones f on f.id = $2::bigint where s.business_id = $1 and s.ended_at is null and s.created_at < f.abre_at and exists (select 1 from users u where u.id = s.user_id and u.status <> 'merged')
        and not exists (select 1 from notifications n where n.user_id = s.user_id and n.tpl = 'fog_abre' and n.ref_kind = 'fogon' and n.ref_id = $2::text)
        and not exists (select 1 from notifications n join fogones o on o.id = case when n.ref_id ~ '^[0-9]{1,18}$' then n.ref_id::bigint end and o.business_id = $1 where n.user_id = s.user_id and n.tpl = 'fog_abre' and n.ref_kind = 'fogon' and n.created_at > now() - interval '24 hours') order by s.user_id limit 201`, [v.biz, v.id])).rows;
    for (const u of L.slice(0, 200)) await avisar(u.uid, "fog_abre", { negocio: v.negocio, titulo: v.titulo, cierra: momentoTexto(v.cierra) }, { href: `/venta/${v.enlace}`, ref: ["fogon", v.id], unaVez: `fog_abre:${v.id}` });
    if (L.length <= 200) await db().query(`update fogones set avisada_at = now() where id = $1::bigint and avisada_at is null`, [v.id]);
  });
  return V.length < 50 ? "" : V[V.length - 1]!.id;
}

/* ── Mi pedido ── Lo propio de un pedido del Fogón: el código para recoger (solo mientras está en pie) y a qué horas del mismo día se puede cambiar. */
export type FogonPedido = { titulo: Bi; enlace: string; codigo: string | null; horas: HoraF[]; hora: string; cambia: boolean };
export const fogonDePedido = cache(async (userId: string, numero: string): Promise<FogonPedido | null> => {
  if (!/^\d{1,12}$/.test(numero)) return null;
  const o = (await qAcceso<{ venta: string; titulo: Bi; enlace: string; codigo: string | null; hora: string; fecha: string; cambia: boolean }>({ usuario: userId },
    `select f.id::text as venta, f.titulo, f.enlace, a.hora_id::text as hora, d.fecha::text as fecha, o.status = 'confirmed' and o.stage = 'accepted' and clock_timestamp() < fogon_limite(a.hora_id) as cambia,
            case when o.status = 'confirmed' and o.mode = 'pickup' then (select k.cliente from delivery_codes k where k.operation_id = o.id) end as codigo
       from operations o join fogon_apartados a on a.operation_id = o.id join fogones f on f.id = a.fogon_id join fogon_horas h on h.id = a.hora_id join fogon_dias d on d.id = h.dia_id where o.number = $1 and o.user_id = $2::uuid`, [numero, userId])).rows[0];
  if (!o) return null;
  return { titulo: o.titulo, enlace: o.enlace, codigo: o.codigo, hora: o.hora, cambia: o.cambia, horas: o.cambia ? (await horasDe(db(), o.venta)).filter((h) => h.fecha === o.fecha && h.puede) : [] };
});
export const cambiarMiHora = (userId: string, numero: string, hora: string) => cambiarHoraFogon({ usuario: userId }, numero, hora);
