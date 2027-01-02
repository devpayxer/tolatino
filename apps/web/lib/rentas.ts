import { YA_ERA_DE_OTRO } from "./de-quien-sql";
import { yaEraDeOtro } from "./de-quien";
import { soloCobros } from "./aviso-dinero";
import { DE_DIA, SILENCIO } from "./silencio";
import { VE_LA_CASA } from "./lugar-pedido";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import { fijarTarjeta, noEstaGuardada, TARJETA_QUITADA, tarjetaParaCobrar } from "./tarjeta-viva";
import { tomarFotoNueva } from "./foto-nueva";
import { msgDuda, type Duda } from "./cobro-queda";
import { FOTO_ITEM } from "./foto-se-ve";
import { cuentaDeOperacion } from "./cuenta-cobro-dueno";
import "server-only";
import { formaExigir } from "./formas-lugar";
import { FORMA_CERRADA } from "./formas-lugar-comun";
import { millasVistas, montoVisto } from "./monto-visto";
import { RENTA_CAMBIO, VISTO_RENTA_SQL } from "./visto-colas";
import { esSuPersona } from "./su-persona";
import { contestarAdelanto, proponerAdelanto, yaEsHora } from "./ya-es-hora";
import { diasEspeciales, rangosDia } from "./dias-especiales";
import type { PoolClient } from "pg";
import { db, tx, type AlGuardar } from "./db";
import { cuentaActiva, depositoVisible } from "./cuenta-activa";
import { hayAcceso, ponerAcceso, qAcceso } from "./acceso-db";
import { alertarNoSeCobra, anotarRentaDeMas, CAPTURA_TERMINAL, comision, repararRentasDeMas, soltarSuelta, SU_LLAVE, terminarRentaDeMas, VUELVE, type ContextoSuelta, type FinDeMas, type Suelta } from "./cobros";
import { YA_NO_SE_COBRA } from "./cobro-freno";
import { sinParte } from "./partes-vivas";
import { esCobroRenta, pasarela } from "./pagos/pasarela";
import { usd as money } from "./dinero-comun";
import { CONTROL_OK } from "./visible-publico";

/* Renta de herramienta (Fase 4 · bloque 4f-2). Diseño: neg-hogar-plan.js (rentForm / rentStatus) y la pestaña Tienda de la
   ficha (neg-hogar-book.js › V.shop).
   - Apartar: días (1, 2, 3 o la semana, que paga 5) + el día que pasa a recoger. Hoy no se cobra nada; baja una unidad y se
     guarda 48 horas desde el día de recoger. Pide sesión y una tarjeta guardada (se cobra al recoger, fuera de sesión).
   - La recogió (el negocio): se retiene el depósito y se cobra la renta, con la comisión «renta» y el resto al negocio. Si el
     banco no deja, no se cobra nada y se le pide cambiar la tarjeta.
   - «Un día más» (el cliente, mientras la tiene): se cobra un día y se corre la fecha de devolver.
   - Seguridad · S-86 · «Ya la devolví» (el cliente, con foto) para la cuenta ese día; el negocio dice qué día la recibió. Los días tarde (hasta el menor de los dos
     días) se piden, no se cobran al marcar: el cliente tiene 24 h desde que su aviso salió. Si no está de acuerdo, o los dos días no coinciden, lo decide To'Latino.
     Tope: el depósito; sin depósito, lo que costó la renta. «No me la han devuelto», o 48 h sin que el negocio conteste: la cierra To'Latino.
   - Un daño: el negocio lo enseña con foto y monto (hasta lo que queda del depósito). El cliente acepta (se descuenta) o no
     (lo decide To'Latino; sin respuesta en 72 h, también). El depósito se cobra UNA vez, con todo resuelto; mientras tanto sigue retenido (se renueva).
   - El barrido (al abrir la renta o el panel): vencen los apartados de más de 48 h (vuelve la unidad), se avisa una vez cuando
     se pasa del día de devolver, se renuevan los depósitos de más de 6 días y 20 horas, y los daños sin respuesta suben.
   - 4y-4 · Vehículos (Transporte): antes de «La recogió», el negocio confirma que revisó la licencia y la edad (21+) y anota las
     millas al salir; al volver anota las millas (nunca menos). Las millas de más (sobre las incluidas por día) se descuentan del
     depósito por el camino del daño, con la foto del odómetro: el cliente la ve antes. */
type Bi = { es: string; en: string };
/* 29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · verificar: el banco pidió autenticar «un día más» y la hoja se abre en la app (la
   pantalla, al confirmar, solo vuelve a leer la renta: NUNCA vuelve a mandar la acción, que con otra clave sería otro día); banco: el cobro de los días tarde espera que el cliente lo confirme con su banco (el aviso
   con el enlace ya salió). */
type Res<T = object> = ({ ok: true } & T) | { ok: false; msg: Bi; tarjeta?: boolean; cambio?: true; enCamino?: boolean; verificar?: import("./pagos/pasarela").Verificar; banco?: true };
const no = (es: string, en: string, x: { tarjeta?: boolean } = {}): { ok: false; msg: Bi; tarjeta?: boolean } => ({ ok: false, msg: { es, en }, ...x });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, YMD = /^\d{4}-\d{2}-\d{2}$/, NUM = /^T-\d{1,10}$/, ID = /^\d{1,18}$/;
export const DIAS_RENTA = [1, 2, 3, 7] as const;
export const costoRenta = (precio: number, dias: number) => (dias >= 7 ? precio * 5 : precio * dias);
const d2s = (d: Date) => d.toISOString().slice(0, 10);
const s2d = (s: string) => new Date(`${s}T12:00:00Z`);
const addD = (s: string, n: number) => { const d = s2d(s); d.setUTCDate(d.getUTCDate() + n); return d2s(d); };
const diasEntre = (a: string, b: string) => Math.round((s2d(b).getTime() - s2d(a).getTime()) / 86400000);
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MES_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/* El día corto en los dos idiomas («15 mar» · «Mar 15»): avisos › avisar pone el de quien lo recibe. */
const diaCorto = (f: string): Bi => { const d = s2d(f); return { es: `${d.getUTCDate()} ${MES[d.getUTCMonth()]}`, en: `${MES_EN[d.getUTCMonth()]} ${d.getUTCDate()}` }; };
const mins = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));

/* 24 dic (1144) · Los días de más de una renta van a la cuenta que ya la cobró (también tras un cambio de dueño); si esa ya no cobra, nadie: se arregla en el local. */
async function cuentaDeRenta(op: string, negocio: string): Promise<string | null> {
  const s = await cuentaDeOperacion(db(), op);
  return s ? (s.cobra ? s.cuenta : null) : cuentaDe(db(), negocio);
}
async function cuentaDe(c: PoolClient | ReturnType<typeof db>, negocio: string): Promise<string | null> {
  const a = (await c.query<{ acct: string }>(`select cuenta as acct from negocio_cuenta_cobro($1) where cobra`, [negocio])).rows[0]?.acct ?? null;
  return pasarela.cuentaUsable(a); // 9 dic (modo por cuenta) · la simulada fuera de producción aunque haya clave; la real, con la clave
}
const ahoraDe = async (city: string) => (await db().query<{ h: string; m: number }>(`select (now() at time zone timezone)::date::text as h, extract(hour from now() at time zone timezone)::int * 60 + extract(minute from now() at time zone timezone)::int as m from cities where id = $1`, [city])).rows[0]!;

/* ── La tienda en la ficha (por ahora, lo que se renta; lo que se vende llega con el apartado de Tiendas) ── */
export type ArticuloRenta = { id: string; n: Bi; d: Bi; precio: number; dep: number; foto: string | null; quedan: number;
  veh: { mpd: number | null; mi: number | null } | null }; // 4y-4: vehículo (licencia y 21+, millas incluidas por día y la milla de más)
export async function tiendaPublica(negocio: string): Promise<ArticuloRenta[]> {
  const activa = await cuentaActiva(negocio); // IV (POR-6) · sin cuenta de cobro no se aparta en la app: su depósito no se anuncia
  return (await db().query<ArticuloRenta>(
    `select i.id::text, i.name as n, i.descr as d, i.price_cents as precio, i.deposit_cents as dep, i.photos[1] as foto, greatest(i.stock_left, 0) as quedan,
            case when b.category_id = 'NEG-TRANS' then jsonb_build_object('mpd', (i.svc_attrs->>'mpd')::int, 'mi', (i.svc_attrs->>'mi')::int) end as veh
       from items i join businesses b on b.id = i.business_id
      where i.business_id = $1 and i.module = 'renta' and i.removed_at is null and i.sell and i.status = 'live' and ${CONTROL_OK("i")} and b.status = 'active' and 'renta' = any(b.modules_on) and not (b.modules_off ? 'renta')
        and (coalesce(i.deposit_cents, 0) = 0 or forma_abierta('renta_deposito', b.id)) -- DI · con depósito, solo donde está abierta
      order by i.sort, i.id limit 60`, [negocio])).rows.map((x) => ({ ...x, dep: depositoVisible(x.dep, activa), d: { es: x.d?.es ?? "", en: x.d?.en ?? "" } }));
}

/* ── 9n-16 · Lo que se renta, para el editor del panel: las unidades = las libres (stock_left) + las que la gente tiene apartadas o
   fuera (rentals vivas); el panel nunca deja bajar de esas. Vehículo (Transporte): millas incluidas por día y la milla de más. ── */
export type ArtPanel = { id: string; n: Bi; d: Bi; p: number; dep: number; libres: number; vivas: number; fotos: string[]; on: boolean; adm: string | null; veh: boolean; mpd: number | null; mi: number | null };
export async function articulosRentaPanel(negocio: string): Promise<ArtPanel[]> {
  return (await db().query<ArtPanel>(
    `select i.id::text, i.name as n, coalesce(i.descr, '{}'::jsonb) as d, i.price_cents as p, i.deposit_cents as dep, greatest(i.stock_left, 0) as libres,
            (select count(*)::int from rentals r where r.item_id = i.id and r.status in ('held', 'out')) as vivas, coalesce(i.photos, '{}') as fotos, i.sell as on, case when i.status = 'hidden' then coalesce(i.hidden_reason, '') end as adm,
            b.category_id = 'NEG-TRANS' as veh, (i.svc_attrs->>'mpd')::int as mpd, (i.svc_attrs->>'mi')::int as mi
       from items i join businesses b on b.id = i.business_id
      where i.business_id = $1 and i.module = 'renta' and i.removed_at is null order by i.sort, i.id limit 60`, [negocio])).rows
    .map((x) => ({ ...x, d: { es: x.d?.es ?? "", en: x.d?.en ?? "" } }));
}

/* ── Opciones para apartar: el artículo, los días para recoger (hoy si sigue abierto, mañana y el sábado) ── */
export type DiaRecoger = { f: string; k: "hoy" | "man" | "dia"; a: string; z: string; h24: boolean };
export type OpcionesRenta = { art: ArticuloRenta; dias: DiaRecoger[]; tarjeta: boolean; negocio: { id: string; nombre: string; dir: string; alConfirmar: boolean } };
export async function opcionesRenta(negocio: string, itemId: string): Promise<OpcionesRenta | null> {
  if (!ID.test(String(itemId))) return null;
  const art = (await tiendaPublica(negocio)).find((x) => x.id === itemId);
  if (!art) return null;
  const b = (await db().query<{ nombre: string; dir: string; alConfirmar: boolean; city: string }>(`select name as nombre, coalesce(case when works_from_home then null else address end, '') as dir, (works_from_home and address is not null) as "alConfirmar", city_id as city from businesses where id = $1`, [negocio])).rows[0]!;
  const H = (await db().query<{ weekday: number; open: boolean; ranges: [string, string][] }>(`select weekday, open, ranges from business_hours where business_id = $1 and module = ''`, [negocio])).rows;
  const now = await ahoraDe(b.city), dias: DiaRecoger[] = [];
  const de = await diasEspeciales(db(), negocio, now.h, 8); // 9n-10 · feriados, días propios y temporada
  for (let i = 0; i < 8 && dias.length < 3; i++) {
    const f = addD(now.h, i), dow = s2d(f).getUTCDay(), rg = rangosDia(H, de, f);
    if (!rg.length) continue;
    const a = rg[0]![0], z = rg[rg.length - 1]![1], h24 = a === "00:00" && (z === "24:00" || z === "23:59" || z === "00:00");
    if (i === 0 && !h24 && now.m > mins(z === "00:00" ? "24:00" : z) - 30) continue; // hoy ya cierra
    const k: DiaRecoger["k"] = i === 0 ? "hoy" : i === 1 ? "man" : "dia";
    // Como el diseño: hoy, mañana y el sábado; si alguno no abre, el siguiente día que abre.
    if (k === "dia" && dow !== 6 && H.find((x) => x.weekday === 6)?.open && !dias.some((d) => s2d(d.f).getUTCDay() === 6)) continue;
    dias.push({ f, k, a, z, h24 });
  }
  return { art, dias, tarjeta: !!(await cuentaDe(db(), negocio)), negocio: { id: negocio, nombre: b.nombre, dir: b.dir, alConfirmar: b.alConfirmar } };
}

/* ── Apartar ── */
/* visto (S-48): la renta de esos días y el depósito que la pantalla enseñó, en centavos; se cobran al recoger y quedan fijados aquí. En un vehículo, también las millas incluidas y la de más. */
export type RentaIn = { negocio: string; item: string; dias: number; recoger: string; pm: string; clave: string; visto?: { total: number; deposito: number; mpd?: number | null; mi?: number | null } };
export async function apartarRenta(userId: string, f: RentaIn, entorno: string): Promise<Res<{ numero: string }>> {
  if (!UUID.test(String(f?.clave)) || !ID.test(String(f?.item)) || !YMD.test(String(f?.recoger)) || typeof f.negocio !== "string") return no("Revisa tu renta y vuelve a intentarlo.", "Check your rental and try again.");
  const dias = Number(f.dias);
  if (!(DIAS_RENTA as readonly number[]).includes(dias)) return no("Elige cuántos días.", "Pick how many days.");
  if (!/^pm_[A-Za-z0-9_]{3,200}$/.test(String(f.pm))) return no("Elige la tarjeta.", "Choose the card.", { tarjeta: true });
  // Seguridad · S-65
  const ya0 = (await db().query<{ number: string }>(`select number from operations where user_id = $1 and client_key = $2::uuid`, [userId, f.clave])).rows[0];
  if (ya0) return { ok: true, numero: ya0.number };
  const o = await opcionesRenta(f.negocio, f.item);
  if (!o) return no("Ese artículo ya no se renta.", "That item is no longer for rent.");
  if (!o.tarjeta) return no("Este negocio todavía no renta en la app. Llámalo para apartarla.", "This business does not take rentals in the app yet. Call them to hold it.");
  if (!o.dias.some((d) => d.f === f.recoger)) return no("Elige uno de los días para recoger.", "Pick one of the pickup days.");
  let aviso: { art: Bi; nombre: string; cliente: string | Bi } | null = null;
  const r = await tx(async (c): Promise<Res<{ numero: string }>> => {
    // De uno en uno por persona, ANTES de mirar la clave (como apartados.ts): dos toques a la vez son la misma renta.
    await c.query(`select pg_advisory_xact_lock(hashtextextended('rentar:' || $1::text, 0))`, [userId]);
    await c.query(`select pg_advisory_xact_lock(hashtextextended('intento:' || $1::text || ':' || lower($2::text), 0))`, [userId, f.clave]); // Seguridad · S-65
    const ya = (await c.query<{ number: string }>(`select number from operations where user_id = $1 and client_key = $2::uuid`, [userId, f.clave])).rows[0];
    if (ya) return { ok: true, numero: ya.number };
    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId }); // Seguridad · S-65 · la llave tiene RLS
    { const cb = await llaveCambiada(c, userId, f.clave, "renta", `${f.negocio}:${f.item}`); if (cb) return no(cb.es, cb.en); } // Seguridad · S-65
    const tv = await tarjetaParaCobrar(userId, f.pm);
    if (!tv.ok) return no(tv.mensaje.es, tv.mensaje.en);
    // Seguridad · S-02 (0466) · tarjeta_viva pregunta por la persona: la transacción la declara si aún no declara a nadie (nunca cambia otra declaración).
    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId });
    const own = (await c.query<{ v: boolean }>(`select tarjeta_viva($1::uuid, $2) as v`, [userId, f.pm])).rows[0]?.v;
    if (!own && pasarela.modo() !== "simulador") return no("Esa tarjeta no es tuya.", "That card is not yours.", { tarjeta: true });
    // La unidad se toma con el artículo bloqueado: dos personas a la vez por la última → una se la lleva. El candado en su propia sentencia; después se lee.
    await c.query(`select 1 from items i where i.id = $1::bigint and i.business_id = $2 and ${CONTROL_OK("i")} for update`, [f.item, f.negocio]);
    const it = (await c.query<{ n: Bi; p: number; dep: number; left: number; mode: string; city: string; tz: string; bname: string; veh: { mpd: number | null; mi: number | null } | null }>(
      `select case when b.category_id = 'NEG-TRANS' then jsonb_build_object('mpd', (i.svc_attrs->>'mpd')::int, 'mi', (i.svc_attrs->>'mi')::int) end as veh, i.name as n, i.price_cents as p, i.deposit_cents as dep, i.stock_left as left, i.stock_mode as mode, b.city_id as city, ci.timezone as tz, b.name as bname
         from items i join businesses b on b.id = i.business_id join cities ci on ci.id = b.city_id
        where i.id = $1::bigint and i.business_id = $2 and i.module = 'renta' and i.removed_at is null and i.sell and i.status = 'live' and ${CONTROL_OK("i")} for update of i`, [f.item, f.negocio])).rows[0];
    if (!it) return no("Ese artículo ya no se renta.", "That item is no longer for rent.");
    // DI (0787) · Con depósito, solo donde esa forma está abierta. Aquí, antes de guardar nada: recoger, devolver y «un día más» de lo ya apartado no preguntan.
    if (it.dep > 0 && !(await formaExigir(c, "renta_deposito", f.negocio))) return { ok: false, msg: FORMA_CERRADA };
    if (it.mode === "qty" && it.left < 1) return no("Ya no quedan para rentar. Mira otro día o llama al negocio.", "None left to rent. Try another day or call the business.");
    if ((await c.query(`select 1 from rentals where user_id = $1 and item_id = $2::bigint and status in ('held', 'out')`, [userId, f.item])).rowCount) return no("Ya tienes esta herramienta apartada o rentada.", "You already have this tool on hold or rented.");
    // Seguridad · S-48 · Lo que vio, antes de tomar la unidad o de guardar nada.
    const rent = costoRenta(it.p, dias);
    const vio = montoVisto(f.visto, { total: rent, deposito: it.dep }, { total: { es: "la renta es", en: "the rental is" }, deposito: { es: "el depósito es", en: "the deposit is" } });
    if (!vio.vale) return { ok: false, msg: vio.msg, cambio: true };
    const km = millasVistas(f.visto, it.veh);
    if (!km.vale) return { ok: false, msg: km.msg, cambio: true };
    const fj = await fijarTarjeta(c, userId, f.pm); // POR-2 · tomada hasta guardar la renta
    if (!fj.ok) return no(fj.mensaje.es, fj.mensaje.en, { tarjeta: true });
    if (it.mode === "qty") await c.query(`update items set stock_left = stock_left - 1, updated_at = now() where id = $1::bigint`, [f.item]);
    const cliente = (await c.query<{ n: string }>(`select nullif(first_name, '') as n from users where id = $1`, [userId])).rows[0]?.n || { es: "Un cliente", en: "A customer" };
    const numero = `T-${(await c.query<{ n: string }>(`select nextval('rental_seq')::text as n`)).rows[0]!.n}`;
    const due = addD(f.recoger, dias);
    const det = { ...(vio.bajo ? { bajo: true } : {}), art: it.n, itemId: f.item, dias, recoger: f.recoger, devolver: due, ...(it.veh ? { veh: it.veh } : {}) };
    const op = (await c.query<{ id: string }>(
      `insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
       values ($1, 'rental', $2, $3, $4, 'confirmed', ($5::date)::timestamp at time zone $6, $7::jsonb, $8, $8, $9, 'app', now(), now(), $10::uuid, $11) returning id::text`,
      [numero, it.city, f.negocio, userId, f.recoger, it.tz, JSON.stringify(det), rent, it.dep, f.clave, entorno !== "produccion"])).rows[0]!.id;
    await c.query(
      `insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, week, rent_cents, pick_on, due_on, expires_at, payment_method)
       values ($1::bigint, $2, $3, $4, $5::bigint, $6::jsonb, $7, $8, $9, $10, $11, $12::date, $13::date, (($12::date + 2)::timestamp at time zone $14), $15)`,
      [op, f.negocio, userId, it.city, f.item, JSON.stringify(it.n), it.p, it.dep, dias, dias >= 7, rent, f.recoger, due, it.tz, f.pm]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'sent', 'user', $2, $3::jsonb)`, [op, userId, JSON.stringify({ es: "Apartó la herramienta", en: "Put the tool on hold" })]);
    await cerrarLlave(c, userId, f.clave, "renta", `${f.negocio}:${f.item}`, { numero }); // Seguridad · S-65
    aviso = { art: it.n, nombre: it.bname, cliente };
    return { ok: true, numero };
  }).catch(sinParte("cliente")); // Decisión DE
  if (r.ok && aviso) {
    const a = aviso as { art: Bi; nombre: string; cliente: string | Bi }, av = await import("./avisos"), dr = diaCorto(f.recoger);
    await av.avisar(userId, "renta_apartada", { articulo: a.art, negocio: a.nombre, dia: dr }, { href: `/renta/${r.numero}`, ref: ["renta", r.numero] });
    await av.avisarNegocio(f.negocio, "biz_renta", { cliente: a.cliente, que: { es: `apartó para recoger el ${dr.es}`, en: `put it on hold for pickup on ${dr.en}` }, articulo: a.art }, { href: `/panel/${f.negocio}/hoy?det=renta:${r.numero}`, ref: ["renta", r.numero] });
  }
  return r;
}

/* ── Seguridad · S-70 · La entrega no se marca antes de su día ──
   «La recogió» vale desde que empieza el día de recoger, a la hora del lugar (lib/ya-es-hora.ts: la renta no tiene hora, así que su momento es el día entero). Antes, solo con el sí
   de la persona en la app, para ese día y esa entrega. Lo marcado antes de tiempo se deshace (deshacerRecogida). Cada vez que se deshace, la entrega que sigue es otra: otro paso
   para el sí y otro propósito (y otra llave) para el cobro; ni el sí ni el cobro de antes valen para ella. */
const pasoEntrego = (des: number) => (des ? `entrego-${des + 1}` : "entrego");
const paraRecoger = (des: number) => (des ? `recoger-${des + 1}` : "recoger");
/* La renta y su operación, tomadas en ese orden y en su propia sentencia (el de cancelar, devolver y el cierre del cobro); lo que decide se lee después. */
type Tomada = { id: string; st: Fila["st"]; pick: string; dias: number; des: number; rent: number; dep: number; tz: string; enCamino: boolean;
  // S-86 · Lo que se lee bajo el candado: el día de hoy y el de la entrega en la ciudad, lo que dijo el cliente, y cómo va cada asunto.
  p: number; due: string; hoy: string; salio: string | null; dicho: string | null; revisa: boolean; negado: boolean; lateSt: LateSt; lateCalla: boolean; dif: boolean; dmgSt: string | null; dmgCalla: boolean; fijo: boolean };
type LateSt = "asked" | "accepted" | "disputed" | "charged" | "waived" | "failed" | null;
async function tomarRenta(c: PoolClient, x: { rid: string; op: string }): Promise<Tomada> {
  await c.query(`select 1 from rentals where id = $1::bigint for update`, [x.rid]);
  await c.query(`select 1 from operations where id = $1::bigint for no key update`, [x.op]);
  return (await c.query<Tomada>(
    `select o.id::text, r.status as st, r.pick_on::text as pick, r.days as dias, coalesce((o.details->>'deshechas')::int, 0) as des, r.rent_cents as rent, r.deposit_cents as dep, ci.timezone as tz,
            r.price_cents as p, r.due_on::text as due, (now() at time zone ci.timezone)::date::text as hoy, (r.out_at at time zone ci.timezone)::date::text as salio, r.said_on::text as dicho, r.review_at is not null as revisa, r.not_back_at is not null as negado,
            r.late_status as "lateSt", coalesce(r.late_answer_by = 'silence', false) as "lateCalla", (r.gap_cents > 0 and r.gap_decided_cents is null) as dif, r.damage_status as "dmgSt", r.damage_timeout_at is not null as "dmgCalla", r.settle_cents is not null as fijo,
            exists (select 1 from offsession_charges q where q.kind = 'renta' and q.ref_id = r.id::text and q.status = 'pending') as "enCamino"
       from rentals r join operations o on o.id = r.operation_id join cities ci on ci.id = o.city_id where r.id = $1::bigint`, [x.rid])).rows[0]!;
}

/* ── Lectura ── */
type Fila = { rid: string; op: string; numero: string; biz: string; uid: string; city: string; st: "held" | "out" | "back" | "cancelled" | "expired"; n: Bi; p: number; dep: number; dias: number; week: boolean; rent: number;
  des: number; // S-70 · cuántas veces se deshizo su entrega antes de tiempo (0 casi siempre)
  bajo: boolean; // S-48 · al apartarla costaba menos de lo que la persona vio
  pick: string; due: string; exp: string; pm: string; cardFailed: boolean; lateD: number; lateC: number; dmgC: number | null; dmgNota: string | null; dmgFoto: string | null; dmgSt: string | null; dmgAt: string | null;
  outAt: string | null; backAt: string | null; at: string; cxBy: string | null; foto: string | null; fotoPanel: string | null; itemId: string; bname: string; dir: string; alConfirmar: boolean; tel: string | null; close: string | null; cliente: string | null; tz: string;
  // 4y-4: vehículo (Transporte): millas incluidas por día, precio de la milla de más, licencia revisada y odómetro.
  vehiculo: boolean; mpd: number | null; mi: number | null; lic: boolean; odoOut: number | null; odoIn: number | null;
  // 27 nov (LAUNCH 9q) · Apartada y esperando que el cliente confirme el depósito con su banco (3-D Secure al recoger): el intento y los minutos que le quedan.
  // 28 nov (LAUNCH 9q) · que: qué confirma, el depósito o el COBRO de la renta (el banco pidió autenticarlo después de retener el depósito).
  // 29 nov (LAUNCH 9q) · O «un día más» (la tiene: la hoja se abre en la app) o los días tarde (ya volvió: el aviso con el enlace).
  banco: { pi: string; min: number; que: "deposito" | "renta" | "dia" | "tarde" } | null;
  // S-86 · dicho: el día que el cliente dijo que la devolvió (con su foto y, en vehículos, las millas que escribió); recibida: el que dijo el negocio. lateAsk: lo pedido por los días tarde
  // y lateSt cómo va (lateC, lo aprobado). dif: lo de la diferencia entre los dos días, que decide el equipo (difD, lo que decidió). calla: pasó al equipo porque nadie contestó.
  dicho: string | null; dichoFoto: string | null; dichoMi: number | null; negado: boolean; revisa: boolean; recibida: string | null; perdida: boolean; lateAsk: number; lateSt: LateSt; lateAt: string | null; lateRec: string | null; lateCalla: boolean;
  dif: number; difD: number | null; dmgCalla: boolean; dmgDec: number | null; fijo: number | null; sinDep: boolean };
/* Las millas incluidas y la milla de más son las que la persona aceptó: quedan fijas al apartar (operations.details.veh). El negocio puede cambiar las del artículo; valen para la
   renta que sigue. Una renta de antes, sin ellas, lee las del artículo hasta que se recoge (cierreRecoger las fija). */
const VEH_MPD = `(case when o.details ? 'veh' then o.details->'veh'->>'mpd' else i.svc_attrs->>'mpd' end)::int`;
const VEH_MI = `(case when o.details ? 'veh' then o.details->'veh'->>'mi' else i.svc_attrs->>'mi' end)::int`;
// Seguridad · S-84 · `foto`: a quien renta, mientras se ve (lib/foto-se-ve.ts); `fotoPanel`: al negocio, siempre (la ve por su ruta). vista() no saca fotoPanel.
const SEL = `select r.id::text as rid, r.operation_id::text as op, o.number as numero, r.business_id as biz, r.user_id::text as uid, r.city_id as city, r.status as st, r.item_name as n, r.price_cents as p, r.deposit_cents as dep,
    r.days as dias, r.week, r.rent_cents as rent, r.pick_on::text as pick, r.due_on::text as due, r.expires_at as exp, r.payment_method as pm, r.card_failed as "cardFailed", r.late_days as "lateD", r.late_cents as "lateC",
    coalesce((o.details->>'bajo')::boolean, false) as bajo, coalesce((o.details->>'deshechas')::int, 0) as des, r.damage_cents as "dmgC", r.damage_note as "dmgNota", m.url as "dmgFoto", r.damage_status as "dmgSt", r.damage_asked_at as "dmgAt", r.out_at as "outAt", r.back_at as "backAt", r.created_at as at, r.cancelled_by as "cxBy",
    ${FOTO_ITEM("i")} as foto, i.photos[1] as "fotoPanel", r.item_id::text as "itemId", b.name as bname, coalesce(case when b.works_from_home and not ${VE_LA_CASA("o")} then null else b.address end, '') as dir, (b.works_from_home and b.address is not null and o.status not in ('confirmed', 'done')) as "alConfirmar", b.phone as tel, ci.timezone as tz,
    (select h.ranges->-1->>1 from business_hours h where h.business_id = r.business_id and h.module = '' and h.weekday = extract(dow from r.due_on)::int and h.open) as close,
    nullif(u.first_name, '') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') as cliente,
    b.category_id = 'NEG-TRANS' as vehiculo, ${VEH_MPD} as mpd, ${VEH_MI} as mi, r.license_checked_at is not null as lic, r.odometer_out as "odoOut", r.odometer_in as "odoIn",
    (select jsonb_build_object('pi', pa.pi, 'min', greatest(1, ceil(extract(epoch from pa.expires_at - now()) / 60))::int, 'que', case when pa.base_idem not like '%-cobro' then 'deposito'
              else coalesce((select q.detail->>'que' from offsession_charges q where q.idem_key = left(pa.base_idem, -6) and q.detail->>'que' in ('dia', 'tarde')), 'renta') end) from payment_actions pa
      where r.status in ('held', 'out', 'back') and pa.operation_id = r.operation_id and pa.kind = 'renta' and pa.status = 'pendiente' and pa.expires_at > now() order by pa.created_at desc limit 1) as banco,
    r.said_on::text as dicho, ms.url as "dichoFoto", r.said_miles as "dichoMi", r.not_back_at is not null as negado, r.review_at is not null as revisa, r.received_on::text as recibida, r.lost_at is not null as perdida,
    r.late_asked_cents as "lateAsk", r.late_status as "lateSt", r.late_asked_at as "lateAt", r.late_reminded_at as "lateRec", coalesce(r.late_answer_by = 'silence', false) as "lateCalla", r.gap_cents as dif, r.gap_decided_cents as "difD",
    r.damage_timeout_at is not null as "dmgCalla", r.damage_decided_cents as "dmgDec", r.settle_cents as fijo, r.hold_lost_at is not null as "sinDep"
  from rentals r join operations o on o.id = r.operation_id join items i on i.id = r.item_id join businesses b on b.id = r.business_id join cities ci on ci.id = r.city_id join users u on u.id = r.user_id
  left join media m on m.id = r.damage_photo and m.status = 'visible' left join media ms on ms.id = r.said_photo and ms.status = 'visible'`;
/* S-86 · Lo que todavía espera a alguien (con esto abierto no se cobra ni se suelta el depósito) y lo que le toca al equipo (un caso por renta en su cola). */
const ABIERTA = `(coalesce(r.late_status in ('asked', 'disputed'), false) or (r.gap_cents > 0 and r.gap_decided_cents is null) or coalesce(r.damage_status in ('asked', 'disputed'), false))`;
const APROBADO = `(coalesce(r.late_status = 'accepted', false) or coalesce(r.gap_decided_cents, 0) > 0 or coalesce(r.damage_status = 'accepted', false))`;
/* La renta devuelta antes de S-86 trae sus días tarde sin respuesta (late_status vacío) y se cerraba como aceptada. Si su retención ya no está, se escribe así: sin eso el equipo no recibía el caso que se le promete al cliente. */
const TARDE_DE_ANTES = `late_asked_cents = case when status = 'back' and late_status is null and late_cents > 0 then late_cents else late_asked_cents end,
  late_status = case when status = 'back' and late_status is null and late_cents > 0 then 'accepted' else late_status end`;
const DEL_EQUIPO = `((r.status = 'out' and r.review_at is not null) or (r.status = 'back' and (coalesce(r.late_status = 'disputed', false) or (r.gap_cents > 0 and r.gap_decided_cents is null) or coalesce(r.damage_status = 'disputed', false)
    or (r.hold_lost_at is not null and r.settle_cents is null and r.deposit_cents > 0 and not ${ABIERTA} and ${APROBADO}))))`;
/* El último día que cuenta para lo tarde: el que dijo el cliente, si ya lo dijo; si no, hoy. */
const hasta = (dicho: string | null, hoy: string) => (dicho && dicho < hoy ? dicho : hoy);
/* Tope de lo que se cobra al cerrar: el depósito; sin depósito, lo que costó la renta. Lo que pase no se cobra en la app. */
const topeDe = (x: { dep: number; rent: number }) => x.dep || x.rent;
const HORAS_TARDE = 24, HORAS_TARDE_AVISO = 12, HORAS_TARDE_TRAS = 6, HORAS_TARDE_EQUIPO = 72, HORAS_DICHO = 48, HORAS_DICHO_AVISO = 24, HORAS_DANO = 72, HORAS_DANO_AVISO = 48;
/* Qué pasa si la persona no contesta la cuenta: queda aceptada; pero si se revisaba si volvió, la decide el equipo. */
const siCalla = (revisa: boolean): Bi => (revisa ? { es: "lo decide To'Latino y mientras tanto no se cobra nada", en: "To'Latino decides and nothing is charged meanwhile" } : { es: "queda aceptada y se cobra", en: "it counts as accepted and is charged" });
/* Por qué se cobra al cerrar: los días tarde o, si el equipo la cerró sin que volviera, que no volvió. */
const porQue = (perdida: boolean): Bi & { que: Bi; cobro: Bi; sin: Bi } => (perdida ? { es: "porque no volvió", en: "because it did not come back", que: { es: "No volvió", en: "Did not come back" }, cobro: { es: "el cobro de la renta que no volvió", en: "the charge for the rental that did not come back" }, sin: { es: "Sin cobrar lo de la renta que no volvió", en: "Rental that did not come back, not charged" } }
  : { es: "por los días tarde", en: "for the late days", que: { es: "Días tarde", en: "Late days" }, cobro: { es: "el cobro de los días tarde", en: "the late-days charge" }, sin: { es: "Días tarde sin cobrar", en: "Late days not charged" } });
const nDias = (n: number): Bi => ({ es: `${n} ${n === 1 ? "día" : "días"}`, en: `${n} ${n === 1 ? "day" : "days"}` });

/* S-86 · Hasta cuándo se puede contestar la cuenta de los días tarde: 24 horas desde que salió y, además, 6 desde su recordatorio, que sale a las 12 horas y nunca en las horas de silencio
   de la ciudad (silencio › DE_DIA). Si el recordatorio no ha salido, se cuenta desde la primera hora en que puede salir: el plazo de verdad nunca es antes de lo que se dijo. */
const enZona = (t: number, tz: string, o: Intl.DateTimeFormatOptions, l = "en-US") => new Date(t).toLocaleString(l, { timeZone: tz, ...o });
function hastaTarde(pedida: string | number | Date, recordada: string | null, tz: string): Bi {
  const H = 3600000, p = new Date(pedida).getTime();
  let rec = recordada ? new Date(recordada).getTime() : Math.max(p + HORAS_TARDE_AVISO * H, Date.now());
  const noche = (t: number) => { const h = Number(enZona(t, tz, { hour: "2-digit", hourCycle: "h23" })); return h < DE_DIA[0] || h > DE_DIA[1]; };
  if (!recordada) while (noche(rec)) rec = (Math.floor(rec / H) + 1) * H;
  const t = Math.max(p + HORAS_TARDE * H, rec + HORAS_TARDE_TRAS * H), hora = enZona(t, tz, { hour: "numeric", minute: "2-digit" }).replace(/\s/g, " "), f = diaCorto(enZona(t, tz, { year: "numeric", month: "2-digit", day: "2-digit" }, "en-CA"));
  return { es: `${hora.startsWith("1:") ? "la" : "las"} ${hora} del ${f.es}`, en: `${hora} on ${f.en}` };
}

export type DepositoSt = "recoger" | "soltando" | "retenido" | "liberado" | "descontado" | "parcial" | "no_retenido" | "devuelto" | "revisa";
export type RentaVista = Omit<Fila, "fotoPanel" | "rid" | "op" | "uid" | "city" | "pm" | "tz" | "exp" | "dmgAt" | "lateAt" | "lateRec" | "cliente"> & { cliente: string; tarjeta: string | null; sinTarjeta: boolean; depSt: DepositoSt; depCobrado: number; /* S-82 · cancelada o vencida con algo cobrado: qué pasó con eso (null: no se cobró nada) */ cobro: Bi | null; hoy: string; tardeHoy: number; vence: string; dmgEsperaH: number | null;
  // S-70 · antes: todavía no llega su día. adelanto: lo que el negocio propuso para entregarla antes, para este día. puedeDeshacer: se entregó antes de su día y todavía no llega.
  antes: boolean; adelanto: { id: string; st: "open" | "accepted" | "declined"; detalle: Bi } | null; puedeDeshacer: boolean;
  // vuelta: lo cobrado por una entrega que se deshizo, ¿ya volvió? (null si no se deshizo ninguna, o si se entregó otra vez).
  vuelta: Vuelta | null;
  // S-86 · abierta: algo espera respuesta (el depósito sigue retenido). lateHasta: hasta cuándo puede contestar la cuenta, con su hora (null si su aviso todavía no sale). tope: lo más que se
  // cobra al cerrar. difDias: los días entre lo que dijo cada uno. perdido: hay algo aprobado y la retención ya no está (lo cierra el equipo). cambiaTarjeta: por cobrar, sin depósito.
  abierta: boolean; lateHasta: Bi | null; tope: number; difDias: number; perdido: boolean; cambiaTarjeta: boolean; salio: string | null };

/* S-82 (24 dic) · El que se le devuelve solo porque no se debía (cobros › anotarRentaDeMas) no es el de la renta: manda otro, si hay; si no, y la renta ya
   cerró, «vuelve a tu tarjeta» si de verdad vuelve (en camino, hecha o resuelta por el equipo) y «lo revisa To'Latino» si no (Stripe la rechazó, hay una
   disputa), nunca «se descontaron» de quien no debía nada. */
async function depositoDe(x: Fila): Promise<{ st: DepositoSt; cobrado: number }> {
  const P = (await qAcceso<{ status: string; amt: number; held: number | null; deMas: boolean; vuelve: boolean }>({ sistema: "rentas" }, `select p.status, p.amount_cents as amt, p.held_cents as held,
      exists (select 1 from refunds d where d.payment_id = p.id and ${SU_LLAVE}) as "deMas", (${VUELVE} or coalesce(p.failure_code, '') = 'dispute_lost') as vuelve from payments p where p.operation_id = $1::bigint and p.kind = 'security' order by "deMas", p.seq desc limit 1`, [x.op])).rows[0];
  const cerrada = !["held", "out"].includes(x.st), nadaDebe = x.st !== "back" || (!x.lateC && !x.difD && !["asked", "disputed"].includes(x.lateSt ?? "") && !(x.dif > 0 && x.difD == null) && (!x.dmgSt || x.dmgSt === "waived"));
  if (!P || (P.deMas && !cerrada)) return { st: "recoger", cobrado: 0 };
  if (cerrada && nadaDebe && ["captured", "partially_refunded", "refunded"].includes(P.status)) return { st: P.vuelve ? "devuelto" : "revisa", cobrado: 0 };
  if (P.status === "held") return { st: "retenido", cobrado: 0 };
  if (P.status === "released") return { st: "liberado", cobrado: 0 };
  if (P.status === "failed") return { st: "no_retenido", cobrado: 0 };
  return { st: P.amt >= (P.held ?? P.amt) ? "descontado" : "parcial", cobrado: P.amt };
}
/* S-82 (24 dic) · Lo que se cobró de una renta que nadie se llevó, y dónde está: devuelto, volviendo, o todavía sin volver (lo revisa To'Latino). null: de
   verdad no se cobró nada. Lo dicen su pantalla, la del negocio y los avisos de la cancelación. */
async function cobroDe(op: string, quien: "cliente" | "negocio"): Promise<Bi | null> {
  const z = (await qAcceso<{ t: number; hecho: number; camino: number }>({ sistema: "rentas" }, `select coalesce(sum(p.amount_cents), 0)::int as t,
      coalesce(sum(case when p.failure_code = 'dispute_lost' then p.amount_cents else least(p.amount_cents, cobro_devuelto(p.id) - d.camino + d.resuelto) end), 0)::int as hecho, coalesce(sum(d.camino), 0)::int as camino
    from payments p cross join lateral (select coalesce(sum(b.amount_cents) filter (where b.status = 'pending' and b.manual_at is null), 0)::int as camino,
      coalesce(sum(b.amount_cents) filter (where b.status not in ('done', 'pending') and (b.manual_at is not null or b.outside_at is not null or b.chargeback_at is not null)), 0)::int as resuelto from refunds b where b.payment_id = p.id) d
    where p.operation_id = $1::bigint and p.kind in ('rental', 'security') and p.status in ('captured', 'partially_refunded', 'refunded')`, [op])).rows[0];
  if (!z?.t) return null;
  const c = quien === "cliente", falta = z.t - z.hecho - z.camino, m = money(z.t);
  if (falta > 0) return { es: `Se cobraron ${m} y ${falta < z.t ? `${money(falta)} ` : ""}todavía no ${c ? "se te devuelven" : "se le devuelven al cliente"}: lo revisa To'Latino.`, en: `${m} was charged and ${falta < z.t ? `${money(falta)} ` : ""}has not been refunded ${c ? "to you" : "to the customer"} yet: To'Latino is reviewing it.` };
  return z.camino > 0 ? { es: `Se cobraron ${m} y ${c ? "se te están devolviendo" : "se le están devolviendo al cliente"}.`, en: `${m} was charged and is being refunded ${c ? "to you" : "to the customer"}.` }
    : { es: `Se cobraron ${m} y ya ${c ? "se te devolvieron" : "se le devolvieron al cliente"}.`, en: `${m} was charged and has already been refunded ${c ? "to you" : "to the customer"}.` };
}
const NADA_COBRADO: Bi = { es: "No se cobró nada.", en: "Nothing was charged." };
async function vista(x: Fila, quien: "cliente" | "negocio"): Promise<RentaVista> {
  const t = (await db().query<{ marca: string; l4: string; activa: boolean }>(`select marca, l4, activa and not tarjeta_ajena($1, $2::uuid) as activa from tarjeta_resumen($1) limit 1`, [x.pm, x.uid])).rows[0];
  const sim = /^pm_sim_(visa|mc|amex|disc)_(\d{4})/.exec(x.pm);
  const tarjeta = t ? `${t.marca.toUpperCase()} ·· ${t.l4}` : sim ? `${sim[1]!.toUpperCase()} ·· ${sim[2]}` : null;
  const d = await depositoDe(x), now = await ahoraDe(x.city), cobro = ["cancelled", "expired"].includes(x.st) ? await cobroDe(x.op, quien) : null;
  const tardeHoy = x.st === "out" ? Math.max(0, diasEntre(x.due, hasta(x.dicho, now.h))) : 0;
  const antes = now.h < x.pick, adelanto = antes && x.st === "held" ? (await db().query<{ id: string; st: "open" | "accepted" | "declined"; detalle: Bi }>(
    `select e.id::text, e.status as st, e.detail as detalle from early_requests e where e.operation_id = $1::bigint and e.step = $2 and e.starts_at = inicio_de($3::date, 0, $4) and e.status <> 'withdrawn' order by e.id desc limit 1`,
    [x.op, pasoEntrego(x.des), x.pick, x.tz])).rows[0] ?? null : null;
  // Apartada (o cerrada sin entregarse) con el depósito de una entrega deshecha: el que todavía no se suelta, o el que Stripe cobró, se dice; el ya suelto no cuenta.
  const sinEntregar = x.st === "held" || x.st === "cancelled" || x.st === "expired", vuelta = x.des && sinEntregar ? await vueltaDe(x.op) : null;
  const depSt: DepositoSt = !sinEntregar ? d.st : d.st === "retenido" ? "soltando" : x.st === "held" && d.st !== "descontado" && d.st !== "parcial" ? "recoger" : d.st;
  const { rid: _r, op: _o, uid: _u, city: _c, pm: _p, tz: _t, fotoPanel: _f, exp, dmgAt, lateAt, lateRec, ...pub } = x;
  const difP = x.dif > 0 && x.difD == null, lateV = x.lateSt === "asked" || x.lateSt === "disputed", abierta = lateV || difP || x.dmgSt === "asked" || x.dmgSt === "disputed";
  const aprobado = x.lateSt === "accepted" || (x.difD ?? 0) > 0 || x.dmgSt === "accepted";
  // POR-2 · La que se quitó de la cuenta ya no se nombra mientras la renta tenga algo por cobrar: «Sin tarjeta: elige una».
  return { ...pub, cliente: x.cliente ?? "Cliente", tarjeta, sinTarjeta: !!t && !t.activa && (x.st === "held" || x.st === "out"), depSt, depCobrado: d.cobrado, cobro, vuelta, hoy: now.h, tardeHoy, antes, adelanto, puedeDeshacer: antes && x.st === "out" && !x.dicho, vence: new Date(exp).toISOString(),
    abierta, lateHasta: x.lateSt === "asked" && lateAt ? hastaTarde(lateAt, lateRec, x.tz) : null, tope: topeDe(x), difDias: x.dif && x.recibida ? Math.max(0, diasEntre(x.due, x.recibida)) - x.lateD : 0,
    perdido: x.st === "back" && x.dep > 0 && x.sinDep && x.fijo == null && (abierta || aprobado), cambiaTarjeta: x.st === "back" && !x.dep && x.fijo == null && (lateV || difP || aprobado),
    salio: x.outAt ? new Date(x.outAt).toLocaleDateString("en-CA", { timeZone: x.tz }) : null,
    dmgEsperaH: x.dmgSt === "asked" && dmgAt ? Math.max(0, HORAS_DANO - Math.floor((Date.now() - new Date(dmgAt).getTime()) / 3600000)) : null };
}
export async function rentaVista(userId: string, numero: string): Promise<RentaVista | null> {
  if (!NUM.test(String(numero))) return null;
  await barrerRentas({ numero });
  const x = (await db().query<Fila>(`${SEL} where o.number = $1 and r.user_id = $2`, [numero, userId])).rows[0];
  return x ? vista(x, "cliente") : null;
}
export async function rentaPanel(negocio: string, numero: string): Promise<RentaVista | null> {
  if (!NUM.test(String(numero))) return null;
  await barrerRentas({ numero });
  if (await yaEraDeOtro(negocio, numero)) return null;
  const x = (await db().query<Fila>(`${SEL} where o.number = $1 and r.business_id = $2`, [numero, negocio])).rows[0];
  // El intento de la verificación es del cliente (solo él la abre): al negocio, solo que la espera y cuánto le queda.
  return x ? vista({ ...x, foto: x.fotoPanel, banco: x.banco ? { pi: "", min: x.banco.min, que: x.banco.que } : null }, "negocio") : null;
}
/* Las rentas del negocio para Hoy: apartadas, las que tienen fuera y las devueltas con algo pendiente o de los últimos 2 días. Lo aprobado cuenta como pendiente mientras el cierre no está fijado;
   ya fijado, se ve 2 días más y sale de aquí aunque nunca llegue a «cobrado»: no le quita el lugar a las demás. */
export type RentaFila = { numero: string; st: Fila["st"]; n: Bi; cliente: string; pick: string; due: string; tarde: number; dmgSt: string | null; cardFailed: boolean; banco: boolean; dicho: boolean; revisa: boolean; lateSt: LateSt; dif: boolean; perdida: boolean };
export async function rentasNegocio(negocio: string): Promise<RentaFila[]> {
  await barrerRentas({ negocio });
  const L = (await db().query<Fila>(`${SEL} where r.business_id = $1 and (r.status in ('held', 'out') or (r.status = 'back' and (${ABIERTA} or (r.settle_cents is null and ${APROBADO}) or greatest(r.back_at, case when r.late_status = 'accepted' then r.updated_at end) > now() - interval '2 days'))) and not ${YA_ERA_DE_OTRO()}
    order by case when r.status = 'out' then 0 when r.status = 'held' then 1 when ${ABIERTA} then 2 else 3 end, r.due_on, r.pick_on limit 40`, [negocio])).rows;
  const out: RentaFila[] = [];
  for (const x of L) { const now = await ahoraDe(x.city); out.push({ numero: x.numero, st: x.st, n: x.n, cliente: x.cliente ?? "Cliente", pick: x.pick, due: x.due, tarde: x.st === "out" ? Math.max(0, diasEntre(x.due, hasta(x.dicho, now.h))) : 0, dmgSt: x.dmgSt, cardFailed: x.cardFailed, banco: !!x.banco,
    dicho: !!x.dicho, revisa: x.revisa, lateSt: x.lateSt, dif: x.dif > 0 && x.difD == null, perdida: x.perdida }); }
  return out;
}
/* Mi cuenta: las rentas de la persona. */
export async function misRentas(userId: string): Promise<{ numero: string; st: Fila["st"]; n: Bi; negocio: string; due: string; pick: string; at: string }[]> {
  await barrerRentas({ userId });
  return (await db().query<{ numero: string; st: Fila["st"]; n: Bi; negocio: string; due: string; pick: string; at: string }>(
    `select o.number as numero, r.status as st, r.item_name as n, b.name as negocio, r.due_on::text as due, r.pick_on::text as pick, r.created_at as at
       from rentals r join operations o on o.id = r.operation_id join businesses b on b.id = r.business_id where r.user_id = $1 order by r.created_at desc limit 30`, [userId])).rows;
}

/* ── Dinero ── */
async function ev(c: PoolClient | ReturnType<typeof db>, op: string, kind: string, actor: "user" | "business" | "system" | "admin", actorId: string | null, note: Bi) {
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [op, kind, actor, actorId, JSON.stringify(note)]);
}
const seqDe = async (c: PoolClient | ReturnType<typeof db>, op: string, kind: string) => Number((await c.query<{ n: number }>(`select coalesce(max(seq), 0)::int + 1 as n from payments where operation_id = $1::bigint and kind = $2`, [op, kind])).rows[0]!.n);

/* ── 9t4 · Los cobros con la tarjeta guardada de una renta (al recoger, un día más, los días tarde), con su intención anotada antes (lib/cobro-fuera.ts).
   terminarCobroRenta: pasos 2 y 3, desde el toque o desde el barrido (barrerCobrosFuera). Sin respuesta de Stripe, el estado de la renta no cambia y quien
   tocó lee «quedó en camino, no lo repitas»; un «no» del banco deja la intención rechazada (el siguiente toque es otra llave). ── */
const CAMINO_OTRO: Bi = { es: "Hay otro cobro de esta renta en camino: se termina solo en unos minutos. Vuelve a intentarlo después.", en: "Another charge for this rental is on its way: it finishes by itself in a few minutes. Try again afterwards." };
/* 29 nov (LAUNCH 9q «"Se termina solo en unos minutos" cuando el cobro de la renta está atascado», segunda revisión de Fable de 10bd5c9) · CAMINO_OTRO es
   cierto solo los primeros minutos: si Stripe no contesta, el cobro (o la renovación del depósito) sigue en camino con el barrido reintentando con su llave
   y, pasado el día, con su alerta al equipo de dinero hasta que alguien decide (cobro-fuera › VIEJO). Pasada la gracia (CAMINO_GRACIA_MIN desde que se
   anotó), quien quiere cambiar la tarjeta, cancelar, «un día más» o tocar «La recogió» lee lo que pasa de verdad: Stripe todavía no contesta y se sigue
   intentando solo (CAMINO_LENTO), o el equipo ya tiene la alerta y lo revisa (CAMINO_REVISA). Nunca se cobra dos veces (una intención por llave). */
export const CAMINO_GRACIA_MIN = 10;
const CAMINO_LENTO: Bi = { es: "Hay otro cobro de esta renta que Stripe todavía no contesta. Se sigue intentando solo, sin cobrar dos veces, y si no se resuelve lo revisa To'Latino. Vuelve a intentarlo más tarde.",
  en: "Another charge for this rental has not been answered by Stripe yet. It keeps being retried by itself, never charged twice, and if it does not resolve, To'Latino reviews it. Try again later." };
const CAMINO_REVISA: Bi = { es: "Hay otro cobro de esta renta sin respuesta de Stripe: lo revisa To'Latino. No se cobra dos veces; vuelve a intentarlo cuando se resuelva.",
  en: "Another charge for this rental has no answer from Stripe: To'Latino reviews it. Nothing is charged twice; try again once it is resolved." };
/* Lo que lee quien encuentra otro cobro de la renta en camino (la intención de un cobro o la renovación del depósito, 'pending'): CAMINO_OTRO dentro de la
   gracia; pasada, CAMINO_REVISA si el equipo ya tiene su alerta (offsession_stuck por la llave de la intención, hold_stuck por la renovación) o la intención
   pasó HORAS_LLAVE (la alerta se abre en ese barrido), y si no CAMINO_LENTO. Lo más avanzado de lo que haya en camino manda. */
async function caminoOtro(rid: string): Promise<{ ok: false; msg: Bi }> {
  const HL = (await import("./cobros")).HORAS_LLAVE_STRIPE;
  const s = (await qAcceso<{ lento: boolean | null; revisa: boolean | null }>({ sistema: "rentas" }, 
    `select bool_or(x.lento) as lento, bool_or(x.revisa) as revisa from (
       select q.created_at < now() - make_interval(mins => $2::int) as lento,
              q.created_at <= now() - make_interval(hours => $3::int) or exists (select 1 from money_alerts m where m.kind = 'offsession_stuck' and m.subject_id = q.idem_key) as revisa
         from offsession_charges q where q.kind = 'renta' and q.ref_id = $1::text and q.status = 'pending'
       union all
       select h.created_at < now() - make_interval(mins => $2::int), exists (select 1 from money_alerts m where m.kind = 'hold_stuck' and m.subject_id = h.id::text)
         from hold_renewals h join payments p on p.id = h.payment_id join rentals r on r.operation_id = p.operation_id where r.id = $1::bigint and h.status = 'pending') x`,
    [rid, CAMINO_GRACIA_MIN, HL])).rows[0];
  const m = s?.revisa ? CAMINO_REVISA : s?.lento ? CAMINO_LENTO : CAMINO_OTRO;
  return no(m.es, m.en);
}
const CAMINO_RENTA: Bi = { es: "Stripe no contestó. El cobro de la renta quedó en camino y se termina solo en unos minutos: no lo repitas. Te avisamos cuando se cobre.", en: "Stripe did not answer. The rental charge is on its way and finishes by itself in a few minutes: do not repeat it. We will let you know once it is charged." };
const CAMINO_DIA: Bi = { es: "Stripe no contestó. El cobro del día de más quedó en camino y se termina solo en unos minutos: no lo repitas.", en: "Stripe did not answer. The extra day charge is on its way and finishes by itself in a few minutes: do not repeat it." };
type Intencion = import("./cobro-fuera").Intencion;
const cobroEnCamino = async (rid: string) => !!(await db().query(`select 1 from offsession_charges where kind = 'renta' and ref_id = $1 and status = 'pending'`, [rid])).rowCount;
async function pagoRenta(c: PoolClient, a: Intencion, pi: string, marca: string | null, l4: string | null) {
  // Seguridad · S-02 (0471) · Corre en la transacción de cobro-fuera (que no declara): el cobro de la renta lo anota el sistema si nadie declaró.
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "rentas" });
  await c.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, captured_at, simulated, payment_method)
                 values ($1::bigint, $2, $3, $4, 'rental', $5, 'card', $6, $7, $7, $8, 'captured', $9, $10, now(), $11, $12) on conflict (stripe_payment_intent) do nothing`,
    [a.op, a.payer, a.negocio, a.ciudad, await seqDe(c, a.op!, "rental"), pi, a.monto, a.fee, marca, l4, pi.startsWith("pi_sim_"), a.pm]);
}
/* Un «no» del banco al recoger: la renta sigue apartada, se le pide a la persona cambiar la tarjeta. 28 nov (LAUNCH 9q, 0232) · Por pedirTarjeta, una vez por
   intención (la que el banco rechazó, ya con su card_ask 'owed'). neg: lo que pasó, para el aviso al negocio cuando no fue él quien tocó (la hoja, el
   webhook, el barrido); pedirTarjeta le suma lo que se hizo («ya le pedimos cambiar la tarjeta» o «ya la había cambiado»). Sin neg, quien tocó fue el
   negocio y lo lee aquí.
   29 nov (LAUNCH 9q «dos detalles del "cambia la tarjeta"» (a), 0241) · Lo que lee el negocio es lo que pedirTarjeta hizo: si el cliente ya había cambiado la
   tarjeta mientras su banco esperaba (no se le pide otra), que vuelva a tocar «La recogió» para cobrar con la nueva; si la renta ya no lo esperaba, solo
   que no se cobró nada (nada de «ya le pedimos cambiarla»). */
/* 29 nov (LAUNCH 9q «Rentas: "no se cobró nada" al negocio que tocó aunque el depósito no se haya podido soltar», revisión de Fable de 21392bd) · dep: el
   depósito que quedó retenido para ESTA intención y lo que contestó Stripe al soltarlo (cobro-fuera › soltarDepositoDe; s null = lo tomó otro antes: el
   flujo de otra pestaña o el barrido). Sin dep, no se retuvo ninguno. La respuesta dice lo que pasó con el dinero (nadaDe), no «no se cobró nada» a ciegas. */
async function falloRecoger(x: Fila, a: Intencion, m: Bi, neg: Bi | null = null, dep?: DepFallo): Promise<{ ok: false; msg: Bi }> {
  const v = await pedirTarjeta(a.id, false, { m, neg });
  const n = nadaDe(dep);
  if (v === "cambiada") return no(`La tarjeta anterior de ${x.cliente ?? "Cliente"} no pasó: ${n.es}. Ya la había cambiado por otra: vuelve a tocar «La recogió» para cobrar con la nueva.`, `${x.cliente ?? "Customer"}'s previous card did not go through: ${n.en}. They had already changed it: tap «Picked up» again to charge the new one.`);
  if (v === "nada") return no(`La tarjeta de ${x.cliente ?? "Cliente"} no pasó: ${n.es}.`, `${x.cliente ?? "Customer"}'s card did not go through: ${n.en}.`);
  return no(`La tarjeta de ${x.cliente ?? "Cliente"} no pasó: ${n.es}. Ya le pedimos cambiarla; cuando lo haga, te avisamos.`, `${x.cliente ?? "Customer"}'s card did not go through: ${n.en}. We asked them to change it and will let you know.`);
}
/* 29 nov (LAUNCH 9q) · Lo que pasó con el dinero cuando el cobro de la renta al recogerla no se hizo, para el negocio (la respuesta de su toque y los avisos
   que le llegan después): sin depósito retenido, «no se cobró nada»; con él, como depDicho en la alerta: soltado · todavía en su tarjeta (con la alerta al
   equipo, o se vuelve a intentar solo) · ya cobrado por Stripe (con lo que capturó) · lo suelta otro. Guardián tresDSecureEnTodos. */
type DepFallo = { s: Suelta | null; monto: number };
function nadaDe(dep: DepFallo | undefined): Bi {
  if (!dep) return { es: "no se cobró nada", en: "nothing was charged" };
  const m = money(dep.monto), s = dep.s;
  if (!s) return { es: `no se cobró la renta; el depósito de ${m} que quedó retenido se está soltando aparte`, en: `the rent was not charged; the ${m} deposit that was held is being released separately` };
  if (s.e === "cobrada" && s.sola) return { es: `no se cobró la renta; al soltar el depósito Stripe ya lo había cobrado (${money(s.cobrado)}): se le devuelve solo al cliente`,
    en: `the rent was not charged; when releasing the deposit Stripe had already charged it (${money(s.cobrado)}): it is refunded to the customer automatically` };
  if (s.e === "liberada") return { es: `no se cobró nada y se soltó el depósito de ${m}`, en: `nothing was charged and the ${m} deposit was released` };
  if (s.e === "cobrada") return { es: `no se cobró la renta, pero al soltar el depósito Stripe ya lo había cobrado${s.cobrado > 0 ? ` (${money(s.cobrado)})` : ""}: el equipo de To'Latino ya tiene el aviso y lo revisa`,
    en: `the rent was not charged, but when releasing the deposit Stripe had already charged it${s.cobrado > 0 ? ` (${money(s.cobrado)})` : ""}: the To'Latino team already has the alert and reviews it` };
  return s.alertada ? { es: `no se cobró la renta; el depósito de ${m} todavía no se soltó de su tarjeta: el equipo de To'Latino ya tiene el aviso`, en: `the rent was not charged; the ${m} deposit has not come off their card yet: the To'Latino team already has the alert` }
    : { es: `no se cobró la renta; el depósito de ${m} todavía no se soltó de su tarjeta y se vuelve a intentar solo`, en: `the rent was not charged; the ${m} deposit has not come off their card yet and it is retried automatically` };
}
/* 28 nov (LAUNCH 9q «Rentas: el "cambia la tarjeta" de un cobro de renta no confirmado cuando el proceso se cortó», 0232) · Lo de un «no» del banco al recoger
   (card_failed, el «no pasó» en la línea de tiempo, el aviso «cambia la tarjeta» al cliente y, si no tocó él, al negocio) lo aplicaba quien rechazaba la
   intención DESPUÉS de rechazarla y de soltar el depósito: si el proceso se cortaba en medio, nadie lo aplicaba y la renta seguía apartada sin decir nada.
   Ahora lo que se debe (card_ask 'owed') entra en la MISMA sentencia que rechaza la intención (cobro-fuera › rechazarSinCobro, soltarSinMandar, terminarCobro)
   y se aplica aquí UNA vez, desde el flujo (justo después) o desde el barrido (barrerCobrosFuera, pasada la gracia):
   1. Con la intención tomada (for update) y después la renta (el mismo orden que el cierre de «La recogió»): si la renta ya no lo espera (no está apartada, o
      hubo otro cobro de ella después de este), «skipped» y nada se toca. Si lo espera: card_failed, el «no pasó» y «marked», en ESA transacción.
   2. Los avisos, cada uno con su llave (avisos › unaVez: si el proceso se corta y se reintenta, nunca dos), solo si la renta sigue apartada con la tarjeta
      sin cambiar (si el cliente ya la cambió, no se le pide otra vez). 3. «done» cuando quedaron. Si un aviso no quedó, sigue «marked»: el barrido lo
      reintenta (desde el barrido, la tarea sale fallida diciendo cuál). Desde el barrido el negocio siempre recibe el suyo: nadie más se lo dijo.
   28 nov (LAUNCH 9q «"Cambia la tarjeta" (0232): un aviso que falla siempre deja la tarea en rojo sin tope», 0236) · Un aviso que no quedaba nunca (avisos ›
   avisar dice false para siempre: la plantilla o la persona ya no están, o falla siempre igual) dejaba la intención «marked» y la tarea roja en cada vuelta,
   sin fin. Ahora cada intento que no queda se cuenta (card_ask_tries, una vez por intento: solo si nadie lo contó desde que se leyó) y el barrido lo
   reintenta pasada su espera (cobro-fuera › TARJETA_ESPERA_MIN), no en cada vuelta. El que no queda con todos los reintentos gastados abre la alerta
   tarjeta:<intención> (notice_stuck, «un aviso que no llegó», desde 0239; una vez; ANTES de cerrar: si se corta en medio, el siguiente no abre otra) y deja
   la intención en «unsent» (final, en la misma sentencia que cuenta ese intento): el barrido ya no la toma y la tarea no sale roja por ella. Lo que ya quedó
   de un aviso (su marca unaVez) no se repite en ningún reintento. Si el que abrió la alerta se cortó antes de «unsent» y un reintento después sí queda, la
   alerta se cierra sola (cerrarTarjeta; si eso falla, el barrido de las alertas: dinero-alertas › cerrarAlertasResueltas).
   29 nov (LAUNCH 9q «dos detalles del "cambia la tarjeta" que no son del corte» (a) y «el reintento desde el barrido le avisa al negocio aunque él tocó», 0241):
   (a) Si al aplicarlo la renta ya tiene OTRA tarjeta que la de la intención (el cliente la cambió mientras su banco esperaba confirmar, o mientras el cobro
       iba en camino), la que el banco rechazó ya no es la suya: ni card_failed ni el aviso «cambia la tarjeta»; el «no pasó» dice que fue con la anterior y
       el negocio (si no tocó él) lee que ya la había cambiado y que vuelva a tocar «La recogió». Se compara con la renta tomada (for update: el cambio de
       tarjeta del cliente toma la misma fila) y se anota en la MISMA sentencia que «marked» (card_ask_changed), así el reintento del barrido dice lo mismo.
   (2) Quien tocó «La recogió» lo lee en la respuesta (falloRecoger sin neg): si un aviso no quedó, se anota que el negocio ya lo sabe (card_ask_biz_told)
       en la MISMA sentencia que cuenta ese intento, y el reintento del barrido (que lo lee con la intención tomada) ya no le manda el suyo. Si esa sentencia
       no queda o el proceso se corta antes, no queda anotado y el barrido sí se lo manda (de más, nunca de menos); la ventana que queda es solo entre esa
       sentencia y la respuesta que recibe el negocio.
   Devuelve lo que se hizo (para la respuesta de falloRecoger): «pedida» (se le pidió cambiarla), «cambiada» (ya la había cambiado) o «nada» (la renta ya no
   lo esperaba: tampoco cuando ya estaba aplicado de antes, así el negocio no lee «ya le pedimos cambiarla» de una renta que ya no está apartada). */
export type Pedida = "pedida" | "cambiada" | "nada";
type PorAvisar = { x: Fila; err: string | null; n: number; monto: number; cliente: boolean; negocio: boolean; cambiada: boolean; sabe: boolean; espera: boolean; dep: DepBarrido };
/* 29 nov (LAUNCH 9q) · El depósito retenido para la intención y lo que se anotó al soltarlo (hold_end: released, alert, booked o null si todavía no), para
   lo que dice el aviso al negocio desde el barrido. null = la intención no retuvo depósito. */
type DepBarrido = { fin: string | null; monto: number; vuelve?: boolean } | null;
export async function pedirTarjeta(id: string, barrido = false, o: { m?: Bi; neg?: Bi | null } = {}): Promise<Pedida> {
  if (!ID.test(String(id))) return "nada";
  const k = await tx(async (c): Promise<Pedida | PorAvisar> => {
    if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "rentas" }); // «vuelve» lee el libro
    const y = (await c.query<{ ask: string | null; err: string | null; rid: string; otro: boolean; n: number; monto: number; pm: string; cambiada: boolean | null; sabe: boolean; dep: DepBarrido }>(
      `select c.card_ask as ask, c.last_error as err, c.ref_id as rid, c.card_ask_tries::int as n, c.amount_cents::int as monto, c.pm, c.card_ask_changed as cambiada, c.card_ask_biz_told as sabe,
              case when c.hold_pi is not null then jsonb_build_object('fin', c.hold_end, 'monto', coalesce((c.detail->>'dep')::int, 0)) end as dep,
              exists (select 1 from offsession_charges n where n.kind = 'renta' and n.ref_id = c.ref_id and n.id > c.id) as otro
         from offsession_charges c where c.id = $1::bigint and c.kind = 'renta' for update`, [id])).rows[0];
    if (!y?.ask || y.ask === "skipped") return "nada";
    // S-82 (24 dic) · El depósito que salió cobrado en vez de soltarse (el retenido, o el que esperaba al banco): si vuelve solo, el negocio lo lee; nunca «no se cobró nada».
    const z = y.dep && y.dep.fin !== "alert" ? undefined : (await c.query<{ monto: number; vuelve: boolean }>(
      `select p.amount_cents as monto, ${VUELVE} as vuelve from offsession_charges q join payments p on p.operation_id = q.operation_id and p.kind = 'security' and p.status in ('captured', 'partially_refunded', 'refunded')
          and (p.stripe_payment_intent = q.hold_pi or exists (select 1 from payment_actions v where v.pi = p.stripe_payment_intent and v.kind = 'renta' and v.base_idem = q.idem_key || '-dep')) where q.id = $1::bigint limit 1`, [id])).rows[0];
    const dep: DepBarrido = z ? { fin: "alert", monto: z.monto, vuelve: z.vuelve } : y.dep;
    const r = (await c.query<{ st: string; cf: boolean; pm: string | null }>(`select status as st, card_failed as cf, payment_method as pm from rentals where id = $1::bigint for update`, [y.rid])).rows[0];
    const espera = !!r && r.st === "held" && !y.otro;
    // Ya terminado por otro (done, unsent): lo que se hizo, si la renta todavía lo espera.
    if (y.ask !== "owed" && y.ask !== "marked") return !espera ? "nada" : y.cambiada ? "cambiada" : "pedida";
    if (y.ask === "owed") {
      if (!espera) { await c.query(`update offsession_charges set card_ask = 'skipped' where id = $1::bigint and card_ask = 'owed'`, [id]); return "nada"; }
      const x = (await c.query<Fila>(`${SEL} where r.id = $1::bigint`, [y.rid])).rows[0]!, m = o.m ?? motivoTarjeta(y.err);
      const cambiada = !!r.pm && r.pm !== y.pm;
      if (!cambiada) await c.query(`update rentals set card_failed = true, updated_at = now() where id = $1::bigint and status = 'held'`, [y.rid]);
      await ev(c, x.op, "payment_failed", "system", null, cambiada ? { es: `El banco no dejó cobrar al recoger con la tarjeta anterior (${m.es}); ya la había cambiado por otra`, en: `Declined at pickup with the previous card (${m.en}); they had already changed it` }
        : { es: `El banco no dejó cobrar al recoger (${m.es})`, en: `Declined at pickup (${m.en})` });
      await c.query(`update offsession_charges set card_ask = 'marked', card_ask_changed = $2::boolean where id = $1::bigint and card_ask = 'owed'`, [id, cambiada]);
      return { x, err: y.err, n: y.n, monto: y.monto, cliente: !cambiada, negocio: true, cambiada, sabe: false, espera, dep };
    }
    // Ya aplicado (marked): lo que falta, si la renta todavía lo espera. Pedida: solo si la tarjeta sigue siendo la que no pasó (si la cambió después, el
    // negocio ya recibió «cambió la tarjeta»). Cambiada: al cliente nada; al negocio, que vuelva a tocar.
    const cambiada = !!y.cambiada;
    return { x: (await c.query<Fila>(`${SEL} where r.id = $1::bigint`, [y.rid])).rows[0]!, err: y.err, n: y.n, monto: y.monto,
      cliente: espera && !cambiada && !!r?.cf, negocio: espera && (cambiada || !!r?.cf), cambiada, sabe: y.sabe, espera, dep };
  });
  if (typeof k === "string") return k;
  // revisión de 21392bd · Si la renta ya no lo espera (marked que llega tarde), «nada»: el negocio no lee «ya le pedimos cambiarla».
  const { x } = k, hecho: Pedida = !k.espera ? "nada" : k.cambiada ? "cambiada" : "pedida";
  // El negocio que tocó lo lee en la respuesta (lee) o ya lo leyó (sabe): su aviso no va. Desde el barrido, lo de siempre por el motivo anotado.
  const lee = !barrido && !o.neg, que = !k.negocio || lee || k.sabe ? null : barrido ? negocioTarjeta(k.err, k.dep) : o.neg!;
  const falta: Bi[] = [];
  if (k.cliente || que) {
    const av = await import("./avisos"), neg = que ? negocioDice(que, k.cambiada) : null;
    if (k.cliente && (await av.avisar(x.uid, "renta_tarjeta", { articulo: x.n, negocio: x.bname }, { href: `/renta/${x.numero}`, ref: ["renta", x.numero], unaVez: `renta_tarjeta:${id}` })) === false) falta.push({ es: "al cliente", en: "the customer" });
    if (neg && (await av.avisarNegocio(x.biz, "biz_renta", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: soloCobros(neg, k.cambiada ? { es: "ya cambió la tarjeta · vuelve a tocar «La recogió»", en: "already changed the card · tap «Picked up» again" } : NO_LA_ENTREGUES), articulo: x.n }, { ...hrefNeg(x), unaVez: `renta_tarjeta_neg:${id}` })) === false) falta.push({ es: "al negocio", en: "the business" });
  }
  if (falta.length) {
    // 0236 · Este intento no quedó: se cuenta (una vez) y, si era el último, primero la alerta y después «unsent» con él.
    // 0241 (revisión de 21392bd) · Y en la MISMA sentencia, si quien tocó fue el negocio (lee: el flujo le va a contestar), que ya lo sabe. Antes iba en su
    // propia sentencia ANTES de contar: si el conteo lanzaba o el proceso moría ahí, quedaba «ya lo sabe» sin que el negocio leyera nada y el barrido no le
    // avisaba. Si otro contó este intento primero, no queda (y el barrido le avisa de más, nunca de menos). La base solo lo deja con el intento contado.
    const ESPERA = (await import("./cobro-fuera")).TARJETA_ESPERA_MIN, ult = k.n >= ESPERA.length;
    if (ult) await alertarTarjeta(x, id, k.monto, k.n + 1, falta, k.cambiada);
    await db().query(`update offsession_charges set card_ask_tries = card_ask_tries + 1, card_ask = case when $3::boolean then 'unsent' else card_ask end, card_ask_biz_told = card_ask_biz_told or $4::boolean
                       where id = $1::bigint and card_ask = 'marked' and card_ask_tries = $2::int`, [id, k.n, ult, lee]);
    if (barrido && !ult) throw new Error(`el aviso «cambia la tarjeta» de la renta ${x.numero} no quedó (${falta.map((f) => f.es).join(", ")}; intento ${k.n + 1}): se reintenta en ${ESPERA[k.n]} min`);
    return hecho;
  }
  const u = await db().query(`update offsession_charges set card_ask = 'done' where id = $1::bigint and card_ask = 'marked'`, [id]);
  // 0236 (revisión de 6efa1e5) · Un intento anterior abrió la alerta tarjeta:<id> y se cortó antes de «unsent», y este sí quedó: su alerta (si sigue abierta)
  // se cierra sola. Si no se puede cerrar aquí, al registro, y la cierra el barrido de las alertas (cerrarAlertasResueltas mira la intención en «done»; 0239).
  if (u.rowCount && k.n > 0) await cerrarTarjeta(id).catch((e) => console.error(`[rentas] la alerta tarjeta:${id} no se cerró sola: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  return hecho;
}
/* 28 nov (0236) · La alerta del «cambia la tarjeta» que no quedó con todos sus reintentos (tarjeta:<intención>, una vez por intención; como cobros ›
   alertarAvisoTarde con aviso:<cobro>): la renta sigue apartada con la tarjeta que no pasó y el cliente (o el negocio) no lo sabe por la app. Con la
   intención en «unsent» no se cierra sola (el barrido ya no lo manda): quien se lo dijo la marca resuelta con su nota (docs/ayuda/admin-conciliacion.md).
   Si no se anota, lanza: la intención sigue «marked» con ese intento sin contar y el barrido la retoma.
   28 nov (0239) · Su tipo es notice_stuck («un aviso que no llegó»; antes hold_stuck, «una retención atascada», que no decía lo que pasó).
   29 nov (0241) · cambiada: el cliente ya había cambiado la tarjeta (no se le pidió nada); el que no llegó es el del negocio: que vuelva a tocar «La recogió». */
async function alertarTarjeta(x: Fila, id: string, monto: number, n: number, falta: Bi[], cambiada = false) {
  const a: Bi = falta.length > 1 ? { es: "ni al cliente ni al negocio", en: "the customer or the business" } : falta[0]!;
  await (await import("./dinero-alertas")).alertar("notice_stuck", `tarjeta:${id}`, { monto, negocio: x.biz, ciudad: x.city, detalle: cambiada ? {
    es: `${x.numero}: el banco no dejó cobrar al recogerla con la tarjeta anterior (el cliente ya la había cambiado) y el aviso no le llegó ${a.es} después de ${n} intentos; el barrido ya no lo manda. La renta sigue apartada con la tarjeta nueva: dile al negocio que vuelva a tocar «La recogió».`,
    en: `${x.numero}: the bank declined at pickup with the previous card (the customer had already changed it) and the notice did not reach ${a.en} after ${n} attempts; the sweep no longer sends it. The rental is still on hold with the new card: tell the business to tap «Picked up» again.` } : {
    es: `${x.numero}: el banco no dejó cobrar al recogerla y el aviso «cambia la tarjeta» no le llegó ${a.es} después de ${n} intentos; el barrido ya no lo manda. La renta sigue apartada con la tarjeta que no pasó: díselo tú.`,
    en: `${x.numero}: the bank declined at pickup and the «change your card» notice did not reach ${a.en} after ${n} attempts; the sweep no longer sends it. The rental is still on hold with the card that did not go through: tell them yourself.` } });
}
/* 0236 (revisión de 6efa1e5) · La alerta tarjeta:<id> que se abrió y cuyo intento se cortó antes de «unsent» (sigue «marked»): si un reintento después SÍ
   manda los avisos, se cierra sola (nota 'resuelta_sola', una vez), solo si sigue abierta (ni resuelta ni cerrada sola: lo que el equipo ya decidió no se
   pisa; cerrarAlertaSola lo vuelve a mirar bajo su candado). Con ninguna alerta, nada.
   0239 · Su tipo es notice_stuck; una de antes de 0239 que se reabrió sigue hold_stuck: se busca por su sujeto en los dos. La nota es la misma que pone el
   barrido si esto falla (dinero-alertas › CERRADA_TARJETA). */
async function cerrarTarjeta(id: string) {
  const sujeto = `tarjeta:${id}`;
  const k = (await db().query<{ kind: "notice_stuck" | "hold_stuck" }>(`select a.kind from money_alerts a where a.kind in ('notice_stuck', 'hold_stuck') and a.subject_id = $1
      and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta_sola', 'resuelta', 'resuelta_a_mano')
      order by a.id desc limit 1`, [sujeto])).rows[0]?.kind;
  if (k) { const A = await import("./dinero-alertas"); await A.cerrarAlertaSola(k, sujeto, A.CERRADA_TARJETA); }
}
/* Lo que se dice desde el barrido (quien rechazó se cortó: su motivo exacto se perdió con él), por el motivo anotado en la intención. */
const motivoTarjeta = (err: string | null): Bi => err === "renta_sin_verificar" ? { es: "no confirmó el cobro de la renta con su banco", en: "the rent charge was not confirmed with the bank" }
  : err === "deposito_sin_verificar" ? { es: "no confirmó el depósito con su banco", en: "the deposit was not confirmed with the bank" }
  : err === "deposito_rechazado" ? { es: "el depósito no quedó retenido", en: "the deposit was not held" }
  : noEstaGuardada(err ?? undefined) ? { es: "la tarjeta ya no está guardada", en: "the card is no longer saved" }
  : { es: "la tarjeta no pasó", en: "the card did not go through" };
/* Lo que pasó, para el aviso al negocio (biz_renta {que}); negocioDice le suma lo que se hizo. 29 nov (0241) · El depósito rechazado tiene el suyo (antes
   caía en «la tarjeta no pasó»). 29 nov (LAUNCH 9q «"no se cobró nada" aunque el depósito no se haya podido soltar») · Con el depósito que la intención
   retuvo (dep), lo que se anotó al soltarlo (depNegocio), nunca «no se cobró nada» a ciegas; sin él (el depósito que nunca se retuvo), «no se cobró nada». */
const negocioTarjeta = (err: string | null, dep: DepBarrido = null): Bi => err === "renta_sin_verificar"
  ? { es: `no confirmó el cobro de la renta con su banco · ${dep ? depNegocio(dep).es : "no se cobró la renta"}`, en: `did not confirm the rent charge with their bank · ${dep ? depNegocio(dep).en : "the rent was not charged"}` }
  : err === "deposito_sin_verificar" ? { es: `no confirmó el depósito con su banco · ${depNegocio(dep).es}`, en: `did not confirm the deposit with their bank · ${depNegocio(dep).en}` }
  : err === "deposito_rechazado" ? { es: "el depósito no quedó retenido al recogerla · no se cobró nada", en: "the deposit was not held at pickup · nothing was charged" }
  : noEstaGuardada(err ?? undefined) ? { es: `su tarjeta ya no está guardada · ${depNegocio(dep).es}`, en: `their card is no longer saved · ${depNegocio(dep).en}` }
  : { es: `la tarjeta no pasó al recogerla · ${depNegocio(dep).es}`, en: `the card did not go through at pickup · ${depNegocio(dep).en}` };
/* Lo anotado del depósito (hold_end) en palabras, para el aviso al negocio desde el barrido. */
const depNegocio = (dep: DepBarrido): Bi => !dep ? { es: "no se cobró nada", en: "nothing was charged" }
  : dep.fin === "released" ? { es: `no se cobró nada y se soltó el depósito de ${money(dep.monto)}`, en: `nothing was charged and the ${money(dep.monto)} deposit was released` }
  : dep.vuelve ? { es: `no se cobró la renta; el depósito de ${money(dep.monto)} salió cobrado al soltarlo y se le devuelve solo al cliente`, en: `the rent was not charged; the ${money(dep.monto)} deposit was charged when releasing it and is refunded to the customer automatically` }
  : dep.fin === "alert" ? { es: `no se cobró la renta; el depósito de ${money(dep.monto)} no se pudo soltar y el equipo de To'Latino ya tiene el aviso`, en: `the rent was not charged; the ${money(dep.monto)} deposit could not be released and the To'Latino team already has the alert` }
  : { es: `no se cobró la renta; el depósito de ${money(dep.monto)} que quedó retenido se está soltando aparte`, en: `the rent was not charged; the ${money(dep.monto)} deposit that was held is being released separately` };
/* 29 nov (LAUNCH 9q «dos detalles del "cambia la tarjeta"» (a), 0241) · Lo que se hizo, después de lo que pasó: se le pidió cambiar la tarjeta, o ya la había
   cambiado (no se le pide otra: el negocio vuelve a tocar «La recogió» y se cobra con la nueva). */
const negocioDice = (que: Bi, cambiada: boolean): Bi => cambiada
  ? { es: `${que.es}; ya había cambiado la tarjeta: vuelve a tocar «La recogió» para cobrar con la nueva`, en: `${que.en}; they had already changed the card: tap «Picked up» again to charge the new one` }
  : { es: `${que.es}; ya le pedimos cambiar la tarjeta`, en: `${que.en}; we asked them to change the card` };
/* 27 nov (LAUNCH 9q «Rentas: 3-D Secure al recogerlas») · La verificación del banco del depósito de ESTA intención (su base es la llave del depósito).
   Una por intento: la última manda. */
const verifDeposito = async (base: string) => (await db().query<{ pi: string; st: string; viva: boolean; vence: string }>(
  `select pi, status as st, expires_at > now() as viva, to_char(expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence
     from payment_actions where base_idem = $1::text and kind = 'renta' order by created_at desc limit 1`, [base])).rows[0] ?? null;
type Origen = boolean | "banco";
/* {que} de biz_renta para quien no lleva Cobros: qué le toca hacer, sin lo cobrado ni lo retenido (lo que falta cobrar en el local sí lo lee). */
const NO_LA_ENTREGUES: Bi = { es: "no la entregues todavía: el cobro no está confirmado", en: "do not hand it over yet: the payment is not confirmed" }, YA_PAGO: Bi = { es: "ya pagó lo que faltaba", en: "already paid what was owed" };
const hrefNeg = (x: Fila) => ({ href: `/panel/${x.biz}/hoy?det=renta:${x.numero}`, ref: ["renta", x.numero] as [string, string] });
/* 27 nov (LAUNCH 9q) · El banco pide que el cliente confirme el depósito al recogerla (fuera de sesión). Ya no se suelta ni se le pide otra tarjeta: la
   renta sigue apartada y la intención en camino SIN mandarse (no se cancela ni vence el apartado) hasta que lo confirme (la hoja de /pago/verificar o el
   webhook: trasVerificacionRenta) o venza en verificacion_min (Configuración › Dinero; vencerVerificaciones). El aviso con el enlace sale UNA vez por
   verificación: la primera vez que se ve, con su evento en la línea de tiempo de la operación (verify_requested, con candado por intento). */
/* 28 nov (LAUNCH 9q «3-D Secure en el cobro de la RENTA al recoger») · que = "renta": el banco pidió autenticar el COBRO de la renta (con el depósito de esta
   intención ya retenido, que se queda retenido mientras espera). El mismo camino que el depósito: la verificación a nombre del cliente con su operación, su
   aviso renta_verify_cobro con el enlace a la hoja UNA vez por intento (su evento verify_requested con el candado) y el negocio que espera. */
/* 29 nov (LAUNCH 9q «Cobros 0245: lo que dejó la revisión de Fable» (2), la misma clase) · El aviso (y el del negocio, desde el barrido) va dentro de
   cobro-fuera › verificacionNueva, ANTES del evento y cada uno con su llave (unaVez): antes, si el proceso se cortaba entre el evento y el aviso, el evento
   decía «ya salió» y el cliente no recibía el enlace nunca. El candado y el evento son los mismos (renta-verifica:<pi>, verify_requested). */
async function esperaBanco(x: Fila, a: Intencion, v: { pi: string; vence: string }, nueva: boolean, desdeBarrido: Origen, que: "deposito" | "renta" = "deposito"): Promise<Res> {
  const dep = Number(a.detalle.dep ?? 0), cobro = que === "renta";
  if (nueva) {
    const CF = await import("./cobro-fuera");
    await CF.verificacionNueva(x.op, v.pi, cobro ? { es: `El banco pidió que el cliente confirme el cobro de la renta de ${money(a.monto)}: se le mandó el aviso con el enlace${dep ? ` (el depósito de ${money(dep)} sigue retenido)` : ""}`, en: `The bank asked the customer to confirm the ${money(a.monto)} rent charge: the notice with the link was sent${dep ? ` (the ${money(dep)} deposit stays held)` : ""}` }
      : { es: `El banco pidió que el cliente confirme el depósito de ${money(dep)}: se le mandó el aviso con el enlace`, en: `The bank asked the customer to confirm the ${money(dep)} deposit: the notice with the link was sent` }, async () => {
      const av = await import("./avisos"), min = Math.max(1, Math.round((new Date(v.vence).getTime() - Date.now()) / 60000));
      const cl = !cobro ? await av.avisar(x.uid, "renta_verify", { articulo: x.n, negocio: x.bname, monto: money(dep), min: String(min) }, { href: `/pago/verificar?pi=${encodeURIComponent(v.pi)}`, ref: ["renta", x.numero], unaVez: `renta_verify:${v.pi}` })
        : await av.avisar(x.uid, "renta_verify_cobro", { articulo: x.n, negocio: x.bname, monto: money(a.monto), min: String(min) }, { href: `/pago/verificar?pi=${encodeURIComponent(v.pi)}`, ref: ["renta", x.numero], unaVez: `renta_verify_cobro:${v.pi}` });
      const ng = desdeBarrido ? await av.avisarNegocio(x.biz, "biz_renta", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: cobro
        ? { es: "su banco pide que confirme el cobro de la renta · le mandamos el aviso; no la entregues todavía", en: "their bank asks them to confirm the rent charge · we sent them the notice; do not hand it over yet" }
        : { es: "su banco pide que confirme el depósito · le mandamos el aviso; no la entregues todavía", en: "their bank asks them to confirm the deposit · we sent them the notice; do not hand it over yet" }, articulo: x.n }, { ...hrefNeg(x), unaVez: `renta_verify_neg:${v.pi}` }) : true;
      return cl === false || ng === false ? false : true;
    });
  }
  if (cobro) return no(`El banco de ${x.cliente ?? "Cliente"} pide que confirme el cobro de la renta de ${money(a.monto)}. Ya le mandamos el aviso con el enlace: cuando lo confirme, la renta queda cobrada y te avisamos.${dep ? ` El depósito de ${money(dep)} sigue retenido.` : ""} No la entregues todavía.`,
    `${x.cliente ?? "Customer"}'s bank asks them to confirm the ${money(a.monto)} rent charge. We sent them the notice with the link: once they confirm, the rent is charged and we let you know.${dep ? ` The ${money(dep)} deposit stays held.` : ""} Do not hand it over yet.`);
  return no(`El banco de ${x.cliente ?? "Cliente"} pide que confirme el depósito de ${money(dep)}. Ya le mandamos el aviso con el enlace: cuando lo confirme, se cobra la renta sola y te avisamos. No la entregues todavía.`,
    `${x.cliente ?? "Customer"}'s bank asks them to confirm the ${money(dep)} deposit. We sent them the notice with the link: once they confirm, the rent is charged by itself and we let you know. Do not hand it over yet.`);
}
/* 27 nov (LAUNCH 9q) · El cliente no confirmó el depósito con su banco (lo rechazó en la hoja, venció, o el intento ya no está retenido): lo de siempre cuando
   el banco no deja (falloRecoger: cambia la tarjeta). El intento del depósito se suelta por la regla (soltarSuelta) y la intención, que nunca se mandó,
   queda rechazada una vez (quien la suelta); el siguiente «La recogió» es otra intención con otra llave (y, si el banco vuelve a pedir, otra verificación). */
async function noVerifico(x: Fila, a: Intencion, pi: string, dep: number, desdeBarrido: Origen): Promise<Res> {
  const CF = await import("./cobro-fuera");
  const s = await soltarSuelta(pi, depSuelto(x, dep, { es: "el cliente no confirmó el depósito con su banco", en: "the customer did not confirm the deposit with their bank" }));
  // S-82 (24 dic) · Ya estaba cobrado y su devolución no quedó anotada: la intención sigue y el barrido vuelve a pasar por aquí.
  if (s.e === "cobrada" && s.falta) { await CF.anotarIntento(a.id, "deposito_sin_verificar"); return { ...no(CAMINO_RENTA.es, CAMINO_RENTA.en), enCamino: true }; }
  await db().query(`update payment_actions set status = 'vencida' where pi = $1::text and status = 'pendiente' and expires_at < now()`, [pi]);
  if (!(await CF.soltarSinMandar(a.id, "deposito_sin_verificar", true))) {
    if ((await CF.intencion(a.id))?.st !== "pending") return no("Ya no espera la confirmación del banco.", "It is no longer waiting for the bank confirmation.");
    await CF.anotarIntento(a.id, "deposito_sin_verificar");
    return { ...no(CAMINO_RENTA.es, CAMINO_RENTA.en), enCamino: true };
  }
  return falloRecoger(x, a, { es: "no confirmó el depósito con su banco", en: "the deposit was not confirmed with the bank" }, !desdeBarrido ? null : s.e === "cobrada" ? { es: `no confirmó el depósito con su banco · ${nadaDe({ s, monto: dep }).es}`, en: `did not confirm the deposit with their bank · ${nadaDe({ s, monto: dep }).en}` } : negocioTarjeta("deposito_sin_verificar"), s.e === "cobrada" ? { s, monto: dep } : undefined);
}
/* 27 nov (LAUNCH 9q) · Después de la verificación del depósito (confirmada, rechazada o vencida; desde la hoja, el webhook o el barrido): la renta sigue
   por su mismo cierre (terminarCobroRenta), que lee la verificación y no la repite. Quien llega segundo encuentra la intención ya cerrada. */
/* 28 nov (LAUNCH 9q) · También la del COBRO de la renta (base «-cobro»): la renta sigue por el mismo cierre, que lee esa verificación y lo que dice Stripe
   (cobroDelBanco) antes de nada. Si su intención ya no espera y la verificación sigue pendiente (no pasa: el cierre la anota antes), se cierra sola
   mirando a Stripe (cobroHuerfano): nunca queda un intento que el cliente todavía pueda confirmar sin su renta. */
export async function trasVerificacionRenta(pi: string): Promise<void> {
  const v = (await db().query<{ base: string; st: string }>(`select base_idem as base, status as st from payment_actions where pi = $1::text and kind = 'renta'`, [pi])).rows[0];
  const idem = !v ? null : v.base.endsWith("-dep") ? v.base.slice(0, -4) : esCobroRenta(v.base) ? v.base.slice(0, -"-cobro".length) : null;
  if (!v || !idem) return;
  const id = (await db().query<{ id: string }>(`select id::text from offsession_charges where kind = 'renta' and idem_key = $1 and status = 'pending'`, [idem])).rows[0]?.id;
  const CF = await import("./cobro-fuera"), a = id ? await CF.intencion(id) : null;
  if (a?.st === "pending") await terminarCobroRenta(a, "banco");
  else if (esCobroRenta(v.base) && v.st === "pendiente") await cobroHuerfano(pi, idem);
}
/* 28 nov (LAUNCH 9q) · La verificación del cobro de la renta de ESTA intención (base: su llave + «-cobro»). 29 nov (LAUNCH 9q «3-D Secure en los demás
   cobros fuera de sesión») · La misma para «un día más» y los días tarde, y para el mes del plan del Hogar: vive en cobro-fuera (verifCobro, cobroDelBanco,
   cerrarVerif) y aquí la llama cada cobro de la renta con lo que dice su alerta si Stripe no suelta el intento. */
type VerifC = import("./cobro-fuera").VerifC;
const verifCobro = async (idem: string): Promise<VerifC | null> => (await import("./cobro-fuera")).verifCobro(idem);
/* 28 nov (LAUNCH 9q) · Qué pasó con el cobro de la renta que el banco pidió autenticar, MIRADO en Stripe (cobro-fuera › cobroDelBanco: hecho · espera ·
   calla · no). 29 nov · que: de qué cobro de la renta es (al recogerla, un día más, los días tarde), para la alerta si Stripe no suelta su intento y para la
   nota con la que se cierra sola si al soltarlo ya estaba cobrado. forzar: la renta ya no lo espera (no se queda esperando). */
type CobroBanco = import("./cobro-fuera").CobroBanco;
const QUE_COBRO: Record<"renta" | "dia" | "tarde", (n: string) => Bi> = {
  renta: (n) => ({ es: `Cobro de la renta ${n}`, en: `Rent charge of rental ${n}` }), dia: (n) => ({ es: `Cobro del día de más de la renta ${n}`, en: `Extra day charge of rental ${n}` }),
  tarde: (n) => ({ es: `Cobro al cerrar la renta ${n}`, en: `Closing charge of rental ${n}` }),
};
/* 29 nov (LAUNCH 9q, revisión de 0243 (1)) · Los días tarde (quien paga no está; su verificación vive horas) se miran en Stripe una vez cada MIRAR_BANCO_MIN
   mientras esperan (espaciar); la renta al recogerla y «un día más» (minutos, con quien paga delante), en cada vuelta, como siempre. */
async function cobroDelBanco(x: { numero: string; uid: string; biz: string; city: string }, monto: number, V: VerifC, forzar = false, que: "renta" | "dia" | "tarde" = "renta"): Promise<CobroBanco> {
  const q = QUE_COBRO[que](x.numero);
  return (await import("./cobro-fuera")).cobroDelBanco(V, { que: { es: `${q.es} que el cliente no confirmó con su banco`, en: `${q.en} the customer did not confirm with their bank` }, monto, persona: x.uid, negocio: x.biz, ciudad: x.city,
    cerrada: { es: `Cerrada sola: el cliente confirmó con su banco en ese momento (${q.es}); la renta siguió con ese cobro.`, en: `Closed by itself: the customer confirmed with their bank at that moment (${q.en}); the rental continued with that charge.` } }, forzar, que === "tarde");
}
/* 28 nov (LAUNCH 9q) · La verificación que se cierra ANTES que su intención (cobro-fuera › cerrarVerif). */
const cerrarVerif = async (pi: string, confirmada: boolean) => (await import("./cobro-fuera")).cerrarVerif(pi, confirmada);
/* 28 nov (LAUNCH 9q) · El cliente no confirmó el cobro de la renta con su banco y su intento ya está cancelado en Stripe (cobroDelBanco «no»): lo de siempre
   cuando el banco no deja (falloRecoger: cambia la tarjeta), y el depósito retenido para ESTA intención se suelta UNA vez: solo quien cierra la intención
   (rechazarSinCobro, where pending) lo suelta y avisa; quien llega segundo (la hoja, el webhook, el barrido, otro toque) lee que ya no espera. */
async function noConfirmoCobro(x: Fila, a: Intencion, pi: string, desdeBarrido: Origen): Promise<Res> {
  const CF = await import("./cobro-fuera");
  await cerrarVerif(pi, false);
  if (!(await CF.rechazarSinCobro(a.id, "renta_sin_verificar", true))) return no("Ya no espera la confirmación del banco.", "It is no longer waiting for the bank confirmation.");
  // 28 nov (LAUNCH 9q «Rentas 3-D Secure: dos detalles» (B)) · Por cobro-fuera › soltarDepositoDe: lo toma y lo suelta una vez; si el proceso se corta aquí
  // (la intención ya rechazada, el depósito todavía retenido), el barrido lo suelta pasada la gracia (barrerCobrosFuera › depositoSinSoltar).
  const sd = a.hold ? await CF.soltarDepositoDe(a.id, a.hold, depSuelto(x, Number(a.detalle.dep ?? 0), { es: "el cliente no confirmó el cobro de la renta con su banco", en: "the customer did not confirm the rent charge with their bank" })) : null;
  // 28 nov (LAUNCH 9q, 0232) · «Cambia la tarjeta» (y lo del negocio) una vez: lo que se debe entró con el rechazo; si el proceso se corta antes, el barrido.
  // 29 nov (LAUNCH 9q) · Al negocio que tocó y al que no, lo que pasó con el depósito (nadaDe): soltado, todavía en su tarjeta o ya cobrado por Stripe.
  const dep: DepFallo | undefined = a.hold ? { s: sd, monto: Number(a.detalle.dep ?? 0) } : undefined, n = nadaDe(dep);
  return falloRecoger(x, a, { es: "no confirmó el cobro de la renta con su banco", en: "the rent charge was not confirmed with the bank" }, !desdeBarrido ? null
    : { es: `no confirmó el cobro de la renta con su banco · ${n.es}`, en: `did not confirm the rent charge with their bank · ${n.en}` }, dep);
}
/* 28 nov (LAUNCH 9q) · Una verificación del cobro de la renta pendiente cuya intención ya no espera (otra la cerró): no debería pasar (el cierre la anota
   antes). Se cierra mirando a Stripe: si no se cobró, el intento se cancela (nadie lo puede confirmar ya); si se cobró y su intención no quedó hecha con
   ESE intento, el equipo de dinero decide (offsession_unapplied, una vez). */
async function cobroHuerfano(pi: string, idem: string): Promise<void> {
  const CF = await import("./cobro-fuera");
  const id = (await db().query<{ id: string }>(`select id::text from offsession_charges where kind = 'renta' and idem_key = $1`, [idem])).rows[0]?.id;
  const a = id ? await CF.intencion(id) : null;
  const x = a ? (await db().query<Fila>(`${SEL} where r.id = $1::bigint`, [a.ref])).rows[0] : null;
  const V = await verifCobro(idem);
  if (!a || !x || !V || V.pi !== pi) return;
  const q = await cobroDelBanco(x, a.monto, V, true);
  if (q.e === "calla" || q.e === "espera") return;
  // S-82 (24 dic) · Su intención ya se había cerrado sin cobro y la renta no salió con ella: al libro y, en la misma transacción, su devolución (la renta
  // sigue apartada o ya se canceló). Si salió o ya volvió, sigue siendo del equipo: ese cobro no entra solo al libro.
  if (q.e === "hecho" && a.st === "failed" && ["held", "cancelled", "expired"].includes(x.st)) await tx(async (c) => {
    if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "rentas" });
    if (!(await c.query(`select 1 from rentals where id = $1::bigint and status in ('held', 'cancelled', 'expired') and out_at is null for update`, [x.rid])).rowCount) return;
    await pagoRenta(c, a, pi, q.marca, q.l4);
    const sola = await anotarRentaDeMas(c, pi, "tarde");
    await ev(c, x.op, "payment_captured", "system", null, deMas({ es: `El cliente confirmó la renta de ${money(a.monto)} cuando ya no se esperaba`, en: `The customer confirmed the ${money(a.monto)} rent when it was no longer expected` }, sola));
  });
  await cerrarVerif(pi, q.e === "hecho");
  if (q.e === "hecho" && !(a.st === "done" && a.pi === pi)) await CF.alertaSinAplicar(a, { es: `el cliente confirmó el cobro de la renta ${x.numero} con su banco cuando ese cobro ya no se esperaba (${a.st}).`, en: `the customer confirmed the rent charge of rental ${x.numero} with their bank when that charge was no longer expected (${a.st}).` });
  if (q.e === "hecho") await terminarRentaDeMas(a.id);
}
/* S-82 (24 dic) · Lo que la línea de tiempo dice de un cobro que la renta ya no esperaba: se devuelve solo, o lo revisa el equipo. */
const deMas = (que: Bi, sola: string | null): Bi => (sola ? { es: `${que.es}: se le devuelve solo al cliente`, en: `${que.en}: it is refunded to the customer automatically` } : { es: `${que.es}: lo revisa To'Latino`, en: `${que.en}: To'Latino reviews it` });
/* El cobro de una renta que ya no lo espera (cobro-fuera › noAplica, cerrarConfirmado), en la transacción que lo cierra: al libro y, si el cliente no debía
   nada, su devolución anotada ahí mismo. Declara quién pide: la transacción es de cobro-fuera. */
async function cobroNoAplica(c: PoolClient, a: Intencion, pi: string, por: "siempre" | "dia") {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "rentas" });
  await pagoRenta(c, a, pi, null, null);
  const sola = await anotarRentaDeMas(c, pi, por);
  await ev(c, a.op!, "payment_captured", "system", null, deMas(por === "dia" ? { es: `Un día más de ${money(a.monto)} cobrado cuando la renta ya había cambiado`, en: `Extra day of ${money(a.monto)} charged after the rental changed` }
    : { es: `Renta de ${money(a.monto)} cobrada cuando ya no estaba apartada`, en: `Rent of ${money(a.monto)} charged when it was no longer on hold` }, sola));
}
/* Lo que lee quien tocó cuando el cobro salió y ya no tocaba. */
const YA_NO_APARTADA = (monto: number, fin: FinDeMas): { ok: false; msg: Bi } => (fin === "no" ? no(`Ya no está apartada: no la entregues. Los ${money(monto)} de la renta salieron cobrados y la devolución al cliente no salió: la revisa To'Latino.`, `It is no longer on hold: do not hand it over. The ${money(monto)} rent was charged and the refund to the customer did not go through: To'Latino is reviewing it.`)
  : fin ? no(`Ya no está apartada: no la entregues. Los ${money(monto)} de la renta salieron cobrados y se le devuelven solos al cliente.`, `It is no longer on hold: do not hand it over. The ${money(monto)} rent was charged and is refunded to the customer automatically.`)
  : no("Ya no está apartada.", "It is no longer on hold."));
const DIA_NO_APLICA = (monto: number, fin: FinDeMas): { ok: false; msg: Bi } => (fin === "no" ? no(`Ya la devolviste: el día de más no cuenta. Los ${money(monto)} salieron cobrados y la devolución no salió: la revisa To'Latino.`, `You already returned it: the extra day does not count. The ${money(monto)} was charged and the refund did not go through: To'Latino is reviewing it.`)
  : fin ? no(`Ya la devolviste: el día de más no cuenta y los ${money(monto)} vuelven solos a tu tarjeta.`, `You already returned it: the extra day does not count and the ${money(monto)} goes back to your card automatically.`)
  : no("Solo mientras la tienes.", "Only while you have it."));
/* 26 nov (LAUNCH «el dinero dice lo que pasó» (1)) · El depósito de una renta que se suelta sin su operación con regla (cobros › soltarSuelta): de quién es,
   cuánto y por qué, para la alerta al equipo de dinero si Stripe no lo suelta o ya lo había cobrado. */
const depSuelto = (x: { numero: string; uid: string; biz: string; city: string }, monto: number, por: Bi): ContextoSuelta =>
  ({ que: { es: `Depósito de la renta ${x.numero} (${por.es})`, en: `Deposit of rental ${x.numero} (${por.en})` }, monto, persona: x.uid, negocio: x.biz, ciudad: x.city });
/* Lo que pasó con el depósito, para el texto de la alerta de la renta que no se aplicó. */
const depDicho = (s: Suelta | null): Bi => !s ? { es: "", en: "" } : s.e === "liberada" ? { es: "; el depósito se soltó", en: "; the deposit was released" }
  : s.e === "cobrada" && s.sola ? { es: "; el depósito ya estaba cobrado en Stripe y también se devuelve solo (tiene su propia alerta)", en: "; the deposit had already been charged in Stripe and is refunded automatically too (it has its own alert)" }
  : s.e === "cobrada" ? { es: "; el depósito ya estaba cobrado en Stripe (tiene su propia alerta)", en: "; the deposit had already been charged in Stripe (it has its own alert)" }
  : { es: "; el depósito no se pudo soltar (tiene su propia alerta)", en: "; the deposit could not be released (it has its own alert)" };
/* El cierre de «La recogió», en la transacción que marca la intención hecha (una vez): la renta sale, la renta cobrada y el depósito retenido en el libro.
   ap.v: si la renta todavía estaba apartada (se aplicó). 28 nov · Fuera de terminarCobroRenta: el mismo cierre para la renta que contestó la pasarela y para
   la que el cliente confirmó con su banco (cerrarConfirmado). */
type Retenido = { pi: string; marca: string | null; ultimos4: string | null } | null;
function cierreRecoger(x: Fila, a: Intencion, hold: Retenido, ap: { v: boolean }) {
  const d = a.detalle as { dep?: number; actor?: string; toque?: string; lic?: boolean; odo?: number | null };
  return async (c: PoolClient, h: { pi: string; marca: string | null; l4: string | null }) => {
    if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "rentas" }); // Seguridad · S-02 (0471)
    const u = await c.query(`update rentals set status = 'out', out_at = now(), card_failed = false, updated_at = now(),
                             license_checked_by = case when $2 then $3::uuid else license_checked_by end, license_checked_at = case when $2 then now() else license_checked_at end, odometer_out = coalesce($4::int, odometer_out)
                             where id = $1::bigint and status = 'held'`, [x.rid, !!d.lic, d.actor ?? null, d.odo ?? null]);
    ap.v = !!u.rowCount;
    await pagoRenta(c, a, h.pi, h.marca, h.l4);
    if (!ap.v) { const sola = await anotarRentaDeMas(c, h.pi); await ev(c, x.op, "payment_captured", "system", null, deMas({ es: `Renta de ${money(a.monto)} cobrada cuando ya no estaba apartada`, en: `Rent of ${money(a.monto)} charged when it was no longer on hold` }, sola)); return; }
    if (hold) await c.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method, cuenta_cobro)
                   values ($1::bigint, $2, $3, $4, 'security', $5, 'card', $6, $7, $7, 0, 'held', $8, $9, now(), $10, $11, $12) on conflict (stripe_payment_intent) do nothing`,
      [x.op, x.uid, x.biz, x.city, await seqDe(c, x.op, "security"), hold.pi, d.dep, hold.marca, hold.ultimos4, hold.pi.startsWith("pi_sim_"), a.pm, a.destino]); // 24 dic (1144) · la cuenta a la que salió esta intención
    // 28 nov (LAUNCH 9q (B), revisión) · El depósito de esta intención queda en el libro de la renta (lo suelta o lo cobra su cierre, liquidarDeposito): se
    // anota «booked» en ESTA transacción, y ni el flujo ni el barrido lo vuelven a tomar para soltarlo (cobro-fuera › soltarDepositoDe, depositoSinSoltar).
    if (hold) await c.query(`update offsession_charges set hold_end = 'booked' where id = $1::bigint and hold_pi = $2::text and hold_end is null`, [a.id, hold.pi]);
    // Un vehículo apartado antes de que se fijaran sus millas: quedan las de este momento.
    await c.query(`update operations set stage = 'picked_up', pay_status = $2, details = case when $3::jsonb is null or details ? 'veh' then details else details || jsonb_build_object('veh', $3::jsonb) end, updated_at = now() where id = $1::bigint`,
      [x.op, hold ? "held" : "captured", x.vehiculo ? JSON.stringify({ mpd: x.mpd, mi: x.mi }) : null]);
    await ev(c, x.op, "payment_captured", "business", d.actor ?? null, { es: `La recogió: renta ${money(a.monto)}${d.dep ? ` · depósito ${money(d.dep)} retenido` : ""}`, en: `Picked up: rent ${money(a.monto)}${d.dep ? ` · ${money(d.dep)} deposit held` : ""}` });
  };
}
/* Lo que sigue a la renta de «La recogió» según lo que contestó (hecha, en camino o un «no»). porCobro (28 nov): la hecha es la que el cliente confirmó con
   su banco (el aviso al negocio lo dice); solo quien la cerró (no `ya`) avisa. */
async function trasRecoger(x: Fila, a: Intencion, hold: Retenido, r: import("./cobro-fuera").Cobrado, ap: { v: boolean }, desdeBarrido: Origen, porCobro: boolean): Promise<Res> {
  const CF = await import("./cobro-fuera"), av = await import("./avisos"), dep = Number(a.detalle.dep ?? 0);
  const hrefN = hrefNeg(x), hrefC = { href: `/renta/${x.numero}`, ref: ["renta", x.numero] as [string, string] };
  if (r.ok) {
    if (r.ya) return { ok: true };
    if (!ap.v) {
      // 26 nov · Lo que pasó con el depósito, como pasó (antes decía «el depósito se soltó» sin mirar a la pasarela).
      const sd = hold ? await CF.soltarDepositoDe(a.id, hold.pi, depSuelto(x, dep, { es: "la renta dejó de estar apartada", en: "the rental stopped being on hold" })) : null;
      await CF.alertaSinAplicar(a, { es: `la renta ${x.numero} dejó de estar apartada en ese momento${depDicho(sd).es}.`, en: `rental ${x.numero} stopped being on hold at that moment${depDicho(sd).en}.` });
      return YA_NO_APARTADA(a.monto, await terminarRentaDeMas(a.id));
    }
    await av.avisar(x.uid, "renta_recogida", { articulo: x.n, monto: money(a.monto), deposito: money(dep), dia: diaCorto(x.due) }, hrefC);
    if (desdeBarrido) await av.avisarNegocio(x.biz, "biz_renta", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: soloCobros(desdeBarrido !== "banco"
      ? { es: "la renta que quedó en camino ya se cobró · ya la tiene", en: "the rental that was in progress has been charged · they already have it" }
      : porCobro ? { es: `confirmó el cobro de la renta con su banco · renta cobrada${dep ? " y depósito retenido" : ""}: ya puedes entregarla`, en: `confirmed the rent charge with their bank · rent charged${dep ? " and deposit held" : ""}: you can hand it over now` }
      : { es: "confirmó el depósito con su banco · renta cobrada y depósito retenido: ya puedes entregarla", en: "confirmed the deposit with their bank · rent charged and deposit held: you can hand it over now" }, desdeBarrido !== "banco" ? { es: "ya tiene la renta", en: "already has the rental" } : { es: "confirmó con su banco · ya puedes entregarla", en: "confirmed with their bank · you can hand it over now" }), articulo: x.n }, hrefN);
    return { ok: true };
  }
  if (r.enCamino) {
    // 9t5 · Nunca llegó a Stripe (la consulta): nada se cobró y el depósito se soltó; la renta sigue apartada y puede volver a tocarse «La recogió».
    // 9t6 · O el equipo decidió que ninguno de los cobros que halló Stripe vale (salió de más): se devuelve y no queda nada cobrado.
    if (r.noLlego && desdeBarrido) await av.avisarNegocio(x.biz, "biz_renta", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: soloCobros(r.devuelto ? { es: "el cobro que quedó en camino salió de más en Stripe y se devuelve · no quedó nada cobrado: vuelve a tocar «La recogió»", en: "the charge that was in progress was taken in excess in Stripe and is being refunded · nothing was charged: tap «Picked up» again" }
      : { es: "el cobro que quedó en camino nunca llegó a Stripe · no se cobró nada: vuelve a tocar «La recogió»", en: "the charge that was in progress never reached Stripe · nothing was charged: tap «Picked up» again" }, { es: "el cobro no se hizo: vuelve a tocar «La recogió»", en: "the charge was not made: tap «Picked up» again" }), articulo: x.n }, hrefN);
    return { ...no(r.msg === CF.EN_CAMINO ? CAMINO_RENTA.es : r.msg.es, r.msg === CF.EN_CAMINO ? CAMINO_RENTA.en : r.msg.en), enCamino: true };
  }
  // 28 nov (LAUNCH 9q (B)) · Una vez, quien lo toma (si el proceso se corta antes, lo suelta el barrido).
  // 29 nov (LAUNCH 9q «"no se cobró nada" al negocio que tocó aunque el depósito no se haya podido soltar») · Lo que contestó Stripe va en la respuesta y en el
  // aviso al negocio (nadaDe), nunca «no se cobró nada» sin mirarlo.
  const sd = hold ? await CF.soltarDepositoDe(a.id, hold.pi, depSuelto(x, dep, { es: "la renta no se cobró", en: "the rent was not charged" })) : null;
  const dp: DepFallo | undefined = hold ? { s: sd, monto: dep } : undefined, n = nadaDe(dp);
  return falloRecoger(x, a, r.msg, desdeBarrido ? { es: `la tarjeta no pasó al terminar el cobro en camino · ${n.es}`, en: `the card did not go through when finishing the in-progress charge · ${n.en}` } : null, dp);
}
export async function terminarCobroRenta(a: Intencion, desdeBarrido: Origen = false): Promise<Res> {
  const CF = await import("./cobro-fuera");
  // 29 nov (LAUNCH 9q) · El mismo toque de «un día más» que su banco no confirmó lee eso (no «tu banco ya rechazó»: no lo rechazó, no se confirmó).
  if (a.st === "failed") return a.err === "dia_sin_verificar" ? no(DIA_SIN_VERIFICAR.es, DIA_SIN_VERIFICAR.en) : no(CF.YA_RECHAZADO.es, CF.YA_RECHAZADO.en, { tarjeta: true });
  const x = (await db().query<Fila>(`${SEL} where r.id = $1::bigint`, [a.ref])).rows[0];
  if (!x) return no("Esa renta no existe.", "That rental does not exist.");
  const d = a.detalle as { que: "recoger" | "dia" | "tarde"; dias?: number; dep?: number; actor?: string; toque?: string; lic?: boolean; odo?: number | null };
  // 9t5 · Ya cobrado (hecho) y la renta TODAVÍA lo espera (sigue apartada al recoger, o con los mismos días en «un día más»): en el flujo normal no pasa
  // (el cierre y el cambio de la renta van en la misma transacción); si pasa (un arreglo a mano, un fallo) no se contesta «listo» en silencio ni se cobra
  // otra vez: el equipo de dinero decide (offsession_unapplied, una vez) y quien tocó lo lee. La renta no se cambia sola: no sabemos si se entregó.
  if (a.st === "done") {
    const espera = (d.que === "recoger" && x.st === "held" && a.para === paraRecoger(x.des)) || (d.que === "dia" && x.st === "out" && x.dias === d.dias);
    if (!espera) return { ok: true };
    await CF.alertaSinAplicar(a, { es: `la renta ${x.numero} seguía esperando ese cobro (${x.st}) aunque ya estaba hecho.`, en: `rental ${x.numero} was still waiting for that charge (${x.st}) although it was already done.` });
    return no("Ese cobro ya se hizo y no se aplicó: lo revisa To'Latino. No lo repitas.", "That charge was already made and was not applied: To'Latino reviews it. Do not repeat it.");
  }
  const av = await import("./avisos"), hrefN = { href: `/panel/${x.biz}/hoy?det=renta:${x.numero}`, ref: ["renta", x.numero] as [string, string] }, hrefC = { href: `/renta/${x.numero}`, ref: ["renta", x.numero] as [string, string] };

  if (d.que === "recoger") {
    // 28 nov (LAUNCH 9q «3-D Secure en el cobro de la RENTA al recoger») · Si el cobro de la renta de ESTA intención ya pidió autenticar al banco, nadie vuelve
    // a la pasarela con su llave (Stripe contestaría lo mismo, aunque el cliente ya lo hubiera confirmado): otro toque, otra pestaña, el barrido, la hoja y el
    // webhook leen su verificación y lo que dice Stripe (cobroDelBanco). El depósito de esta intención ya quedó retenido (hold_pi) antes de mandar la renta.
    const VC = await verifCobro(a.idem);
    // S-70 · Lo que nunca se mandó (ni el depósito) y todavía no es su día se suelta: nada salió. Lo que ya se mandó se termina siempre (el dinero pudo moverse).
    if (x.st === "held" && !a.enviada && !a.hold && !VC && !(await verifDeposito(`${a.idem}-dep`))) {
      const h = await yaEsHora(db(), { op: x.op, paso: pasoEntrego(x.des), que: "hecho", cuando: { ymd: x.pick, m: null } });
      if (!h.vale && (await CF.soltarSinMandar(a.id, "antes_de_su_dia"))) return { ok: false, msg: h.msg };
    }
    if (x.st !== "held") {
      if (VC) {
        // No pasa (con la intención en camino la renta no se cancela ni vence). Si pasa, la renta ya no lo espera: nada se queda esperando al banco.
        const q = await cobroDelBanco(x, a.monto, VC, true);
        if (q.e === "calla" || q.e === "espera") return { ...no(CAMINO_RENTA.es, CAMINO_RENTA.en), enCamino: true };
        await cerrarVerif(VC.pi, q.e === "hecho");
        const yo = q.e === "hecho" ? await CF.cerrarConfirmado(a, q, (c, h) => cobroNoAplica(c, a, h.pi, "siempre")).then((h) => h.ok && !h.ya) : await CF.rechazarSinCobro(a.id, "renta_no_apartada");
        if (yo && q.e === "hecho") await CF.alertaSinAplicar(a, { es: `la renta ${x.numero} ya no estaba apartada (${x.st}) cuando el cliente confirmó el cobro con su banco.`, en: `rental ${x.numero} was no longer on hold (${x.st}) when the customer confirmed the charge with their bank.` });
        if (yo) await CF.soltarDeposito(a, { es: `la renta ${x.numero} ya no estaba apartada`, en: `rental ${x.numero} was no longer on hold` });
        if (yo && q.e === "hecho") await terminarRentaDeMas(a.id);
        return q.e === "hecho" ? { ok: true } : no("Ya no está apartada.", "It is no longer on hold.");
      }
      // La renta ya no está apartada (venció, se canceló o ya salió): lo retenido se suelta y, si la renta se cobró, lo decide el equipo de dinero.
      const r = await CF.noAplica(a, "renta_no_apartada", { es: `la renta ${x.numero} ya no estaba apartada (${x.st}).`, en: `rental ${x.numero} was no longer on hold (${x.st}).` }, (c, h) => cobroNoAplica(c, a, h.pi, "siempre"));
      await CF.soltarDeposito(a, { es: `la renta ${x.numero} ya no estaba apartada`, en: `rental ${x.numero} was no longer on hold` });
      await terminarRentaDeMas(a.id);
      return r ? { ok: true } : no("Ya no está apartada.", "It is no longer on hold.");
    }
    if (VC) {
      const q = await cobroDelBanco(x, a.monto, VC);
      if (q.e === "espera") return esperaBanco(x, a, VC, true, desdeBarrido, "renta"); // true: si el primero cayó antes de avisar, el aviso sale ahora (el candado y el evento por pi lo dejan en uno)
      if (q.e === "calla") return { ...no(CAMINO_RENTA.es, CAMINO_RENTA.en), enCamino: true };
      // Rechazada o vencida, con su intento ya cancelado en Stripe: lo de siempre (falloRecoger) y el depósito se suelta, una vez.
      if (q.e === "no") return noConfirmoCobro(x, a, VC.pi, desdeBarrido);
      // Confirmada (Stripe lo cobró): la renta sigue por el MISMO cierre con ESE intento y el depósito retenido para esta intención, una vez.
      await cerrarVerif(VC.pi, true);
      const held = a.hold ? { pi: a.hold, marca: q.marca, ultimos4: q.l4 } : null, ap = { v: false };
      return trasRecoger(x, a, held, await CF.cerrarConfirmado(a, q, cierreRecoger(x, a, held, ap)), ap, desdeBarrido, true);
    }
    // 1. El depósito (retenido, sin comisión), con la llave de esta intención. 2. La renta (cobrada). Si la renta no pasa, se suelta el depósito.
    let hold: { pi: string; marca: string | null; ultimos4: string | null } | null = null;
    // 9t5 · Una intención de más de HORAS_LLAVE no vuelve a la pasarela con su llave, tampoco la del depósito (podría retenerlo dos veces): el depósito es
    // el que ya quedó anotado, si quedó; la renta se cierra con lo que contestó la consulta (terminarCobro).
    if (a.vieja) hold = a.hold ? { pi: a.hold, marca: null, ultimos4: null } : null;
    else if ((d.dep ?? 0) > 0) {
      // 27 nov (LAUNCH 9q «Rentas: 3-D Secure al recogerlas») · Si el banco pide verificar el depósito, la verificación queda a nombre del cliente (con la
      // operación) y le llega el aviso con el enlace a la hoja (esperaBanco); nadie vuelve a la pasarela con esta llave mientras tanto: otro toque, el
      // barrido, la hoja o el webhook leen la verificación de ESTE depósito. Confirmada (Stripe dice retenido: se mira, no se supone) → el depósito es ESE
      // intento y la renta sigue; rechazada, vencida o ya no retenida → se suelta y falloRecoger (noVerifico).
      const V = await verifDeposito(`${a.idem}-dep`);
      let dep: import("./pagos/pasarela").Retencion;
      if (V && ((V.st === "pendiente" && V.viva) || V.st === "verificada")) {
        const s = await pasarela.intento(V.pi);
        if (!s && V.st === "verificada") return { ...no(CAMINO_RENTA.es, CAMINO_RENTA.en), enCamino: true };
        if (s?.estado !== "requires_capture") return V.st === "pendiente" ? esperaBanco(x, a, V, true, desdeBarrido) : noVerifico(x, a, V.pi, d.dep!, desdeBarrido);
        await db().query(`update payment_actions set status = 'verificada' where pi = $1::text and status = 'pendiente'`, [V.pi]);
        dep = { ok: true, pi: V.pi, estado: "retenido", marca: s.marca, ultimos4: s.ultimos4 };
      } else if (V) return noVerifico(x, a, V.pi, d.dep!, desdeBarrido);
      else {
        const destino = a.destino!, cliente = await pasarela.cliente(x.uid, a.pm).catch(() => null);
        // La primera vez que sale, la tarjeta sigue guardada; si no, es el «no» de siempre (falloRecoger pide otra).
        const viva = !a.enviada && !a.hold && a.n === 0 ? await tarjetaParaCobrar(x.uid, a.pm) : { ok: true as const };
        dep = !viva.ok ? viva : await pasarela.retener({ centavos: d.dep!, comision: 0, destino, pm: a.pm, cliente, idem: `${a.idem}-dep`, meta: { rental: x.numero, business_id: x.biz, kind: "security" }, fuera: true,
          usuario: { id: x.uid, negocio: x.biz, ciudad: x.city }, verif: { kind: "renta", op: x.op } })
          .catch(() => ({ ok: false as const, codigo: "error", mensaje: CF.EN_CAMINO }));
        const pv = dep.ok ? (await import("./pagos/verificacion")).pideVerificar(dep) : null;
        if (pv) return esperaBanco(x, a, pv.verificar, true, desdeBarrido);
      }
      if (!(dep.ok && dep.estado === "retenido")) {
        if (!dep.ok && CF.SIN_RESPUESTA.has(String(dep.codigo))) { await CF.anotarIntento(a.id, `deposito_${dep.codigo}`); return { ...no(CAMINO_RENTA.es, CAMINO_RENTA.en), enCamino: true }; }
        // Sin verificación a nombre del cliente (no pasa: siempre va con él), lo que quedó a medias se suelta por la regla.
        if (dep.ok) await soltarSuelta(dep.pi, depSuelto(x, d.dep!, { es: "el depósito no quedó retenido", en: "the deposit was not held" }));
        // La renta nunca se mandó: la intención se suelta (nada salió).
        // Si ya se había mandado (otro toque o el barrido), la renta pudo salir: sigue en camino y la termina quien la mandó.
        if (!(await CF.soltarSinMandar(a.id, "deposito_rechazado", true))) { await CF.anotarIntento(a.id, "deposito_rechazado"); return { ...no(CAMINO_RENTA.es, CAMINO_RENTA.en), enCamino: true }; }
        // 29 nov (LAUNCH 9q «dos detalles del "cambia la tarjeta"» (b)) · Desde el barrido (el primer intento quedó en camino: el negocio leyó «te avisamos
        // cuando se cobre») el negocio recibe su aviso, como en noVerifico y trasRecoger.
        return falloRecoger(x, a, dep.ok ? { es: "el depósito no quedó retenido", en: "the deposit was not held" } : dep.mensaje,
          desdeBarrido ? { es: "el depósito que quedó en camino no quedó retenido · no se cobró nada", en: "the deposit that was in progress was not held · nothing was charged" } : null);
      }
      hold = dep;
      await CF.anotarRetencion(a.id, dep.pi);
    }
    // 28 nov (LAUNCH 9q) · La renta va con quien paga, su operación y la base de su verificación: si el banco pide autenticar este cobro, la verificación
    // queda a nombre del cliente y se espera (esperaBanco «renta»: el aviso con el enlace a la hoja), con el depósito retenido, ANTES de soltar nada o
    // pedir otra tarjeta: no es un «no» del banco.
    const ap = { v: false };
    const r = await CF.terminarCobro(a, cierreRecoger(x, a, hold, ap), { verif: { usuario: { id: x.uid, negocio: x.biz, ciudad: x.city }, op: x.op, base: `${a.idem}-cobro` } });
    if (!r.ok && !r.enCamino && r.verificar) return esperaBanco(x, a, r.verificar, true, desdeBarrido, "renta");
    return trasRecoger(x, a, hold, r, ap, desdeBarrido, false);
  }

  if (d.que === "dia") {
    const espera = x.st === "out" && x.dias === d.dias;
    let aplicado = false;
    const cierre = async (c: PoolClient, h: { pi: string; marca: string | null; l4: string | null }) => {
      if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "rentas" }); // Seguridad · S-65 · la llave tiene RLS
      const u = await c.query(`update rentals set days = days + 1, due_on = due_on + 1, rent_cents = rent_cents + price_cents, late_noticed_on = null, updated_at = now() where id = $1::bigint and status = 'out' and days = $2`, [x.rid, d.dias]);
      aplicado = !!u.rowCount;
      await pagoRenta(c, a, h.pi, h.marca, h.l4);
      if (!aplicado) { const sola = await anotarRentaDeMas(c, h.pi, "dia"); await ev(c, x.op, "payment_captured", "system", null, deMas({ es: `Un día más de ${money(a.monto)} cobrado cuando la renta ya había cambiado`, en: `Extra day of ${money(a.monto)} charged after the rental changed` }, sola)); return; }
      await c.query(`update operations set subtotal_cents = subtotal_cents + $2, total_cents = total_cents + $2, details = jsonb_set(jsonb_set(details, '{dias}', to_jsonb($3::int)), '{devolver}', to_jsonb($4::text)), updated_at = now() where id = $1::bigint`, [x.op, a.monto, d.dias! + 1, addD(x.due, 1)]);
      await ev(c, x.op, "payment_captured", "user", d.actor ?? null, { es: `Un día más: ${money(a.monto)}`, en: `One more day: ${money(a.monto)}` });
      await cerrarLlave(c, d.actor ?? null, d.toque ?? "", "renta_dia", x.numero, { numero: x.numero }); // Seguridad · S-65
    };
    // 29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · «Un día más» lo toca el cliente en la app: si el banco pide autenticar el cobro,
    // la verificación queda a su nombre (con la operación y la base «-cobro», como la renta al recoger) y la hoja se abre ahí mismo (esperaDia: la pantalla
    // solo vuelve a leer la renta al confirmar: NUNCA vuelve a mandar la acción, que con otra clave cobraría otro día); nunca «prueba con otra tarjeta». Otro toque, la hoja, el webhook y el barrido leen ESA
    // verificación (verifCobro) y lo que dice Stripe (cobroDelBanco) antes de volver a la pasarela; confirmada, el día se aplica por el MISMO cierre; si
    // no la confirma (rechazada o vencida, con su intento ya cancelado en Stripe), no se cobró nada y la fecha no se mueve, una vez (quien la rechaza).
    const VC = await verifCobro(a.idem);
    let r: import("./cobro-fuera").Cobrado;
    if (VC) {
      const q = await cobroDelBanco(x, a.monto, VC, !espera, "dia");
      if (q.e === "espera") return esperaDia(a, VC, q.secreto);
      if (q.e === "calla") return { ...no(CAMINO_DIA.es, CAMINO_DIA.en), enCamino: true };
      await cerrarVerif(VC.pi, q.e === "hecho");
      if (q.e === "no") {
        if (!(await CF.rechazarSinCobro(a.id, "dia_sin_verificar"))) return no("Ya no espera la confirmación del banco.", "It is no longer waiting for the bank confirmation.");
        await falloRenta(a.id, desdeBarrido);
        return no(DIA_SIN_VERIFICAR.es, DIA_SIN_VERIFICAR.en);
      }
      r = await CF.cerrarConfirmado(a, q, cierre);
    } else {
      if (!espera) {
        const z = await CF.noAplica(a, "renta_cambio", { es: `la renta ${x.numero} ya no esperaba ese día de más (${x.st}, ${x.dias} días).`, en: `rental ${x.numero} no longer expected that extra day (${x.st}, ${x.dias} days).` }, (c, h) => cobroNoAplica(c, a, h.pi, "dia"));
        await terminarRentaDeMas(a.id);
        return z ? { ok: true } : no("Solo mientras la tienes.", "Only while you have it.");
      }
      r = await CF.terminarCobro(a, cierre, { verif: { usuario: { id: x.uid, negocio: x.biz, ciudad: x.city }, op: x.op, base: `${a.idem}-cobro`, que: "dia" } });
      if (!r.ok && !r.enCamino && r.verificar) return esperaDia(a, r.verificar, r.verificar.secreto);
    }
    if (r.ok) {
      if (r.ya) return { ok: true };
      if (!aplicado) { await CF.alertaSinAplicar(a, { es: `la renta ${x.numero} cambió en ese momento.`, en: `rental ${x.numero} changed at that moment.` }); return DIA_NO_APLICA(a.monto, await terminarRentaDeMas(a.id)); }
      await av.avisarNegocio(x.biz, "biz_renta", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: ((d) => ({ es: `se la queda un día más · la devuelve el ${d.es}`, en: `keeping it one more day · returning it on ${d.en}` }))(diaCorto(addD(x.due, 1))), articulo: x.n }, hrefN);
      return { ok: true };
    }
    if (r.enCamino) return { ...no(r.msg === CF.EN_CAMINO ? CAMINO_DIA.es : r.msg.es, r.msg === CF.EN_CAMINO ? CAMINO_DIA.en : r.msg.en), enCamino: true };
    // 29 nov (0249) · Su renglón, una vez por intención (falloRenta): el «no» lo dejó debido en la misma sentencia que la rechazó.
    await falloRenta(a.id, desdeBarrido);
    return no(r.msg.es, r.msg.en, { tarjeta: true });
  }

  // Los días tarde (sin depósito): la renta ya volvió; el cierre anota lo cobrado.
  const por = porQue(x.perdida), TARDE_SIN_VERIFICAR = tardeSinVerificar(x.perdida);
  const cierreT = async (c: PoolClient, h: { pi: string; marca: string | null; l4: string | null }) => {
    await pagoRenta(c, a, h.pi, h.marca, h.l4);
    await c.query(`update rentals set late_cents = $2, late_status = case when late_status is null then null else 'charged' end, updated_at = now() where id = $1::bigint`, [x.rid, a.monto]);
    await ev(c, x.op, "payment_captured", "system", null, { es: `${por.que.es}: ${money(a.monto)}`, en: `${por.que.en}: ${money(a.monto)}` });
  };
  // 29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · Los días tarde se cobran sin el cliente delante (el negocio tocó «La devolvió»): si
  // el banco pide autenticar, la verificación queda a su nombre (VERIFICAR_FUERA_MIN: horas, se le manda el aviso) y le llega renta_verify_tarde con el
  // enlace a la hoja, una vez por verificación (esperaTarde); nunca «prueba con otra tarjeta» ni «se arregla en el local» mientras espera. Confirmada, se
  // cobra por el MISMO cierre (cliente y negocio lo saben); si no la confirma, no se cobró nada y se arregla en el local, una vez (quien la rechaza).
  const VT = await verifCobro(a.idem);
  if (VT) {
    const q = await cobroDelBanco(x, a.monto, VT, false, "tarde");
    if (q.e === "espera") return esperaTarde(x, a, VT, desdeBarrido);
    if (q.e === "calla") return { ...no(CF.EN_CAMINO.es, CF.EN_CAMINO.en), enCamino: true };
    await cerrarVerif(VT.pi, q.e === "hecho");
    if (q.e === "no") {
      if (!(await CF.rechazarSinCobro(a.id, "tarde_sin_verificar"))) return no("Ya no espera la confirmación del banco.", "It is no longer waiting for the bank confirmation.");
      await falloRenta(a.id, desdeBarrido);
      return no(TARDE_SIN_VERIFICAR.es, TARDE_SIN_VERIFICAR.en);
    }
    const h = await CF.cerrarConfirmado(a, q, cierreT);
    if (h.ok && !h.ya) {
      await av.avisar(x.uid, "renta_devuelta", { articulo: x.n, que: { es: `Confirmaste el cobro con tu banco: se cobraron ${money(a.monto)} ${por.es}.`, en: `You confirmed the charge with your bank: ${money(a.monto)} was charged ${por.en}.` } }, hrefC);
      await av.avisarNegocio(x.biz, "biz_renta", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: { es: `confirmó con su banco ${por.cobro.es} · se cobraron ${money(a.monto)}`, en: `confirmed ${por.cobro.en} with their bank · ${money(a.monto)} was charged`, sin: YA_PAGO }, articulo: x.n }, hrefN);
    }
    return { ok: true };
  }
  const r = await CF.terminarCobro(a, cierreT, { verif: { usuario: { id: x.uid, negocio: x.biz, ciudad: x.city }, op: x.op, base: `${a.idem}-cobro`, que: "tarde", minutos: CF.VERIFICAR_FUERA_MIN } });
  if (!r.ok && !r.enCamino && r.verificar) return esperaTarde(x, a, r.verificar, desdeBarrido);
  if (r.ok) {
    if (!r.ya && desdeBarrido) {
      await av.avisar(x.uid, "renta_devuelta", { articulo: x.n, que: { es: `Se cobraron ${money(a.monto)} ${por.es}.`, en: `${money(a.monto)} was charged ${por.en}.` } }, hrefC);
      await av.avisarNegocio(x.biz, "biz_renta", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: { es: `se cobraron ${money(a.monto)} ${por.es}`, en: `${money(a.monto)} was charged ${por.en}`, sin: YA_PAGO }, articulo: x.n }, hrefN);
    }
    return { ok: true };
  }
  // 9t5 · Los días tarde que nunca llegaron a Stripe (la consulta): nadie más los vuelve a anotar; otra intención, con otra llave.
  if (r.enCamino && r.noLlego) return terminarCobroRenta(await CF.reanotar(a), desdeBarrido);
  if (r.enCamino) return { ...no(r.msg.es, r.msg.en), enCamino: true };
  // 29 nov (0249) · «Sin cobrar, se arregla en el local», su renglón y (desde el barrido) el aviso al cliente, una vez por intención (falloRenta).
  await falloRenta(a.id, desdeBarrido);
  return no(r.msg.es, r.msg.en);
}
/* 29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · «Un día más» que el banco pide autenticar: la hoja se abre en la app con ESTA
   verificación (la que acaba de quedar a nombre del cliente o la que ya esperaba: otro toque, la pantalla que se recargó). La pantalla, al confirmarla,
   solo vuelve a leer la renta (el día ya lo aplicó el cierre de la verificación): NUNCA vuelve a mandar la acción, que con otra clave (otro toque, la
   pantalla recargada) cobraría otro día. Guardián diaMasConToque. */
const DIA_SIN_VERIFICAR: Bi = { es: "Tu banco no confirmó el día de más: no se cobró nada y la fecha de devolver no cambia.", en: "Your bank did not confirm the extra day: nothing was charged and the return date does not change." };
function esperaDia(a: Intencion, v: { pi: string; vence: string }, secreto: string | null | undefined): Res {
  return { ...no("Tu banco pide confirmar el día de más. Confírmalo y seguimos; no se cobró nada todavía.", "Your bank asks you to confirm the extra day. Confirm it and we continue; nothing was charged yet."),
    verificar: { pi: v.pi, secreto: secreto ?? "", monto: a.monto, pm: a.pm, vence: v.vence, renovacion: false, renta: true, cobro: true, que: "dia" } };
}
/* 29 nov (LAUNCH 9q) · Los días tarde que el banco pide autenticar: el aviso renta_verify_tarde con el enlace a la hoja sale UNA vez por verificación (su
   evento verify_requested en la operación, con el candado por intento: cobro-fuera › verificacionNueva); si el primero se cortó antes de avisar, el
   barrido lo manda (el candado y el evento lo dejan en uno). Desde el barrido el negocio también lo sabe (cuando tocó «La devolvió» no se lo dijo nadie:
   su pantalla lo lee en la renta). La renta ya volvió: no hay nada que entregar ni esperar en el local.
   29 nov (LAUNCH 9q «Cobros 0245: lo que dejó la revisión de Fable» (2)) · Los avisos van dentro de verificacionNueva, antes del evento y cada uno con su llave
   (unaVez): si el proceso se corta en medio, el barrido de los cobros lo ve sin evento y los vuelve a pedir en la siguiente vuelta, y la llave no deja salir
   dos veces el que ya salió. */
async function esperaTarde(x: Fila, a: Intencion, v: { pi: string; vence: string }, desdeBarrido: Origen): Promise<Res> {
  const CF = await import("./cobro-fuera"), { cobro } = porQue(x.perdida);
  await CF.verificacionNueva(x.op, v.pi, { es: `El banco pidió que el cliente confirme ${cobro.es} (${money(a.monto)}): se le mandó el aviso con el enlace`, en: `The bank asked the customer to confirm ${cobro.en} (${money(a.monto)}): the notice with the link was sent` }, async () => {
    const av = await import("./avisos");
    const cl = await av.avisar(x.uid, "renta_verify_tarde", { articulo: x.n, negocio: x.bname, monto: money(a.monto), horas: CF.horasDe(v.vence) }, { href: `/pago/verificar?pi=${encodeURIComponent(v.pi)}`, ref: ["renta", x.numero], unaVez: `renta_verify_tarde:${v.pi}` });
    const ng = desdeBarrido ? await av.avisarNegocio(x.biz, "biz_renta", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: { es: `su banco pide que confirme ${cobro.es} (${money(a.monto)}) · le mandamos el aviso con el enlace`, en: `their bank asks them to confirm ${cobro.en} (${money(a.monto)}) · we sent them the notice with the link`, sin: { es: `su banco pide que confirme ${cobro.es} · le mandamos el aviso con el enlace`, en: `their bank asks them to confirm ${cobro.en} · we sent them the notice with the link` } }, articulo: x.n }, { ...hrefNeg(x), unaVez: `renta_verify_tarde_neg:${v.pi}` }) : true;
    return cl === false || ng === false ? false : true;
  });
  return { ...no(`El banco de ${x.cliente ?? "Cliente"} pide que confirme ${cobro.es} (${money(a.monto)}). Le mandamos el aviso con el enlace: si lo confirma, queda cobrado; si no, se arregla en el local.`,
    `${x.cliente ?? "Customer"}'s bank asks them to confirm ${cobro.en} (${money(a.monto)}). We sent them the notice with the link: if they confirm, it is charged; otherwise it is settled in person.`), banco: true };
}
/* 29 nov (LAUNCH 9q) · El cliente no confirmó con su banco el cobro de los días tarde (rechazada o vencida, con su intento ya cancelado en Stripe): no se
   cobró nada y se arregla en el local, con su renglón en la línea de tiempo; el cliente y el negocio lo saben (nadie estaba mirando).
   29 nov (LAUNCH 9q «La misma clase del corte (1) en el plan del Hogar», 0249) · falloRenta: lo que el «no» de los días tarde o de «un día más» deja en la
   renta, UNA vez por intención. El rechazo deja lo que se debe (fail_step 'owed', cobro-fuera › DEBE_FALLO_SQL) en su misma sentencia; aquí, en una
   transacción con la intención tomada: los días tarde «sin cobrar» (late_cents a 0) y su renglón, o el renglón de «un día más». Lo aplica quien la rechazó,
   justo después, o barrerCobrosFuera pasada la gracia si el proceso se cortó en medio (antes se perdían el renglón y los avisos, y late_cents seguía
   diciendo lo que no se cobró); dos que llegan a la vez (el toque y el barrido, otro toque), uno solo. Los días tarde de un «no» del banco: el aviso al
   cliente solo desde el barrido (quien tocó «La devolvió» se lo dice en su aviso de la devolución); los de no confirmarlo con su banco, al cliente y al
   negocio siempre. Si ya hubo otro cobro de los días tarde después (otra intención), se salta ('skipped').
   29 nov (revisión de Fable de 7e9b28f, 0251) · Los avisos salen DESPUÉS de la transacción que lo decide: quedan anotados en ella (cobro-fuera ›
   aplicarFallo, 'applied', cada uno con la llave de la intención) y los manda avisarFallo; si el proceso se corta entre confirmar y avisar, barrerCobrosFuera.
   Antes salían primero, con lo leído sin candado. Guardián falloUnaVez; al revés alrevesFalloUnaVez; din9t4 (11). */
const tardeSinVerificar = (perdida: boolean): Bi => { const { cobro } = porQue(perdida); return { es: `Tu banco no confirmó ${cobro.es}: no se cobró nada y se arregla en el local.`, en: `Your bank did not confirm ${cobro.en}: nothing was charged and it is settled in person.` }; };
export async function falloRenta(id: string, desdeBarrido: Origen = false): Promise<void> {
  const CF = await import("./cobro-fuera");
  const a = await CF.intencion(id);
  const d = (a?.detalle ?? {}) as { que?: string };
  if (a?.kind === "renta" && (d.que === "tarde" || d.que === "dia")) await tx(async (c) => {
    if (!(await CF.tomarFallo(c, id))) return;
    const x = (await c.query<Fila>(`${SEL} where r.id = $1::bigint`, [a.ref])).rows[0];
    if (!x) { await CF.cerrarFallo(c, id, false); return; }
    const sinVerificar = a.err === "tarde_sin_verificar" || a.err === "dia_sin_verificar";
    if (d.que === "dia") {
      await ev(c, x.op, "payment_failed", "system", null, sinVerificar ? { es: `Un día más: no se confirmó con el banco (${money(a.monto)}); no se cobró nada`, en: `One more day: not confirmed with the bank (${money(a.monto)}); nothing was charged` }
        : { es: `Un día más: el banco no dejó (${money(a.monto)})`, en: `One more day: declined (${money(a.monto)})` });
      await CF.cerrarFallo(c, id, true);
      return;
    }
    // Los días tarde: si ya hubo otro cobro de ellos después (otra intención), ese manda: nada que aplicar.
    if ((await c.query(`select 1 from offsession_charges where kind = 'renta' and ref_id = $1 and purpose = $2 and id > $3::bigint`, [a.ref, a.para, id])).rowCount) { await CF.cerrarFallo(c, id, false); return; }
    const por = porQue(x.perdida);
    await c.query(`update rentals set late_cents = 0, late_status = case when late_status is null then null else 'failed' end, updated_at = now() where id = $1::bigint`, [x.rid]);
    await ev(c, x.op, "payment_failed", "system", null, sinVerificar ? { es: `${por.sin.es} (${money(a.monto)}): el cliente no confirmó el cobro con su banco; se arregla en el local`, en: `${por.sin.en} (${money(a.monto)}): the customer did not confirm the charge with their bank; settled in person` }
      : { es: `${por.sin.es} (${money(a.monto)}): se arregla en el local`, en: `${por.sin.en} (${money(a.monto)}): settled in person` });
    const llave = `renta_tarde_fallo:${id}`, hrefC = `/renta/${x.numero}`, hn = hrefNeg(x), ref: [string, string] = ["renta", x.numero];
    const cliente: import("./cobro-fuera").AvisoDebido = sinVerificar
      ? { a: "u", quien: x.uid, tpl: "renta_devuelta", v: { articulo: x.n, que: { es: `Tu banco no confirmó el cobro de ${money(a.monto)} ${por.es}: no se cobró nada y se arregla en el local.`, en: `Your bank did not confirm the ${money(a.monto)} charge ${por.en}: nothing was charged and it is settled in person.` } }, href: hrefC, ref, unaVez: llave }
      : { a: "u", quien: x.uid, tpl: "renta_devuelta", v: { articulo: x.n, que: { es: `No se pudo cobrar ${money(a.monto)} ${por.es}: se arregla en el local.`, en: `${money(a.monto)} could not be charged ${por.en}: it is settled in person.` } }, href: hrefC, ref, unaVez: llave };
    const negocio: import("./cobro-fuera").AvisoDebido = { a: "b", quien: x.biz, tpl: "biz_renta", v: { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: soloCobros(sinVerificar ? { es: `no confirmó con su banco ${por.cobro.es} (${money(a.monto)}) · no se cobró nada: se arregla en el local`, en: `did not confirm ${por.cobro.en} (${money(a.monto)}) with their bank · nothing was charged: settle it in person` }
        : { es: `su tarjeta no dejó cobrar ${money(a.monto)} ${por.es} · no se cobró nada: se arregla en el local`, en: `their card did not allow charging ${money(a.monto)} ${por.en} · nothing was charged: settle it in person` }, { es: `falta cobrar ${money(a.monto)} ${por.es}: se arregla en el local`, en: `${money(a.monto)} is still owed ${por.en}: settle it in person` }), articulo: x.n }, href: hn.href, ref: hn.ref, unaVez: llave };
    await CF.aplicarFallo(c, id, sinVerificar || desdeBarrido ? [cliente, negocio] : [negocio]); // S-86 · el negocio lo sabe siempre: marcar «La devolvió» ya no cobra, nadie lo leyó en su pantalla
  });
  await CF.avisarFallo(id);
}

/* ── Seguridad · S-86 · El cierre ──
   Nada se cobra al marcar «La devolvió»: lo que se cobra (los días tarde aprobados, lo que el equipo decidió de la diferencia entre los dos días y el daño aprobado) se fija UNA vez, con la
   renta tomada y sin nada abierto, en settle_cents, ANTES de llamar a la pasarela; el depósito se captura una sola vez por ese monto y el resto se suelta. Sin depósito, en la misma
   transacción se anota la intención con su tarjeta. Con otro cobro de la renta en camino no se fija: lo vuelve a intentar el barrido. */
type Cierre = { op: string; numero: string; uid: string; biz: string; bname: string; city: string; n: Bi; hubo: boolean; tarde: number; dano: number; perdida: boolean;
  que: { e: "deposito"; pago: string; pi: string; held: number; monto: number } | { e: "tarjeta"; a: Intencion } | { e: "sin_cuenta" } | { e: "perdido" } };
async function fijarCierre(rid: string): Promise<Cierre | null> {
  const x = (await db().query<{ rid: string; op: string; numero: string; uid: string; biz: string; bname: string; city: string; n: Bi; pm: string }>(
    `select r.id::text as rid, r.operation_id::text as op, o.number as numero, r.user_id::text as uid, r.business_id as biz, b.name as bname, r.city_id as city, r.item_name as n, r.payment_method as pm
       from rentals r join operations o on o.id = r.operation_id join businesses b on b.id = r.business_id where r.id = $1::bigint and r.status = 'back'`, [rid])).rows[0];
  if (!x) return null;
  const destino = await cuentaDeRenta(x.op, x.biz), CF = await import("./cobro-fuera");
  return tx(async (c): Promise<Cierre | null> => {
    if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "rentas" });
    const y = await tomarRenta(c, x);
    const r = (await c.query<{ abierta: boolean; pide: number; tarde: number; dif: number; dano: number; perdido: boolean; fijo: number | null; hubo: boolean; pm: string; lateD: number; perdida: boolean }>(
      `select ${ABIERTA} as abierta, r.late_asked_cents as pide, case when r.late_status in ('waived', 'failed') then 0 else r.late_cents end as tarde, coalesce(r.gap_decided_cents, 0) as dif,
              case when r.damage_status in ('accepted', 'charged') then coalesce(r.damage_decided_cents, r.damage_cents) else 0 end as dano, r.hold_lost_at is not null as perdido, r.settle_cents as fijo,
              (r.late_status is not null or r.gap_cents > 0 or r.damage_status is not null) as hubo, r.payment_method as pm, r.late_days as "lateD", r.lost_at is not null as perdida from rentals r where r.id = $1::bigint`, [rid])).rows[0]!;
    if (y.st !== "back" || r.abierta) return null;
    await c.query(`select 1 from payments where operation_id = $1::bigint and kind = 'security' order by id for update`, [x.op]);
    const tarde = r.fijo == null ? r.tarde + r.dif : r.tarde, base = { op: x.op, numero: x.numero, uid: x.uid, biz: x.biz, bname: x.bname, city: x.city, n: x.n, hubo: r.hubo, dano: r.dano, perdida: r.perdida };
    const P = (await c.query<{ id: string; pi: string; held: number }>(`select id::text, stripe_payment_intent as pi, coalesce(held_cents, amount_cents) as held from payments where operation_id = $1::bigint and kind = 'security' and status = 'held'
                  and not exists (select 1 from hold_renewals h where h.payment_id = payments.id and h.status in ('done', 'failed')) order by seq desc limit 1`, [x.op])).rows[0];
    // La diferencia que aprobó el equipo entra en lo aprobado de los días tarde, una vez: aquí, en la misma escritura que fija el cierre.
    const fijar = (monto: number, late: number) => c.query(`update rentals set settle_cents = $2, late_cents = $3, late_asked_cents = case when $4::int > 0 then greatest(late_asked_cents, $3) else late_asked_cents end,
        late_status = case when $4::int > 0 then 'accepted' else late_status end, updated_at = now() where id = $1::bigint and settle_cents is null`, [rid, monto, late, r.dif]);
    if (y.dep) {
      const total = tarde + r.dano;
      if (P) {
        const monto = r.fijo ?? Math.min(P.held, total);
        if (r.fijo == null) await fijar(monto, Math.min(tarde, monto));
        return { ...base, tarde: Math.min(tarde, monto), que: { e: "deposito", pago: P.id, pi: P.pi, held: P.held, monto } };
      }
      if (r.fijo != null && !r.perdido) return null;
      if (r.fijo == null && (total <= 0 || (await c.query(`select 1 from payments where operation_id = $1::bigint and kind = 'security' and status in ('captured', 'partially_refunded', 'refunded')`, [x.op])).rowCount)) { await fijar(0, r.tarde); return null; }
      if (r.fijo != null) return null;
      await c.query(`update rentals set hold_lost_at = coalesce(hold_lost_at, now()), ${TARDE_DE_ANTES}, updated_at = now() where id = $1::bigint`, [rid]);
      await caso(c, rid);
      return { ...base, tarde, que: { e: "perdido" } };
    }
    if (r.fijo != null || y.enCamino) return null;
    if (tarde <= 0) { await fijar(0, 0); return null; }
    // Una renta de antes de S-86 sin depósito ya cobró (o no) sus días tarde al devolverla: aquí no se cobra otra vez.
    if (y.lateSt == null && !r.dif) { await fijar(0, r.tarde); return null; }
    if (!destino) {
      await c.query(`update rentals set settle_cents = 0, late_status = 'failed', late_asked_cents = greatest(late_asked_cents, $2), late_cents = 0, updated_at = now() where id = $1::bigint`, [rid, tarde]);
      await ev(c, x.op, "payment_failed", "system", null, { es: `${porQue(r.perdida).sin.es} (${money(tarde)}): se arregla en el local`, en: `${porQue(r.perdida).sin.en} (${money(tarde)}): settled in person` });
      return { ...base, tarde, que: { e: "sin_cuenta" } };
    }
    await fijar(tarde, tarde);
    const fee = Math.min(await comision(c, "renta", tarde), tarde);
    const a = await CF.anotarCobro({ kind: "renta", ref: rid, para: "tarde", op: x.op, negocio: x.biz, ciudad: x.city, payer: x.uid, monto: tarde, fee, destino, pm: r.pm,
      idem: (k) => `renta-${rid}-tarde-i${k}`, detalle: { meta: { rental: x.numero, business_id: x.biz }, que: "tarde", dias: r.lateD } }, c);
    if (a.para !== "tarde") throw new Error(`renta ${x.numero}: otro cobro en camino al cerrar`); // todo o nada: el barrido lo vuelve a intentar
    return { ...base, tarde, que: { e: "tarjeta", a } };
  });
}
/* La retención del depósito ya no está (no se pudo renovar, o la pasarela dice que se soltó): se anota, con la renta ya tomada, y si había algo aprobado pasa al equipo. */
async function sinRetencion(c: PoolClient, rid: string) {
  await c.query(`update rentals set hold_lost_at = coalesce(hold_lost_at, now()), ${TARDE_DE_ANTES}, updated_at = now() where id = $1::bigint and status in ('out', 'back')`, [rid]);
  await caso(c, rid);
}
async function liquidarDeposito(rid: string): Promise<void> {
  const x = await fijarCierre(rid);
  if (!x) return;
  const av = await import("./avisos"), hc = { href: `/renta/${x.numero}`, ref: ["renta", x.numero] as [string, string] }, hn = { href: `/panel/${x.biz}/hoy?det=renta:${x.numero}`, ref: ["renta", x.numero] as [string, string] };
  const q = x.que;
  if (q.e === "tarjeta") { await terminarCobroRenta(q.a, true); return; } // el cliente sabe lo que pasó con el cobro (y el negocio, si su banco pide confirmarlo)
  if (q.e === "sin_cuenta") {
    const por = porQue(x.perdida);
    await av.avisar(x.uid, "renta_devuelta", { articulo: x.n, que: { es: `No se pudo cobrar ${money(x.tarde)} ${por.es}: se arregla en el local.`, en: `${money(x.tarde)} could not be charged ${por.en}: it is settled in person.` } }, hc);
    await av.avisarNegocio(x.biz, "biz_renta", { cliente: "To'Latino", que: { es: `no se pudieron cobrar ${money(x.tarde)} ${por.es}: tu cuenta de cobro no está lista · se arregla en el local`, en: `${money(x.tarde)} could not be charged ${por.en}: your payout account is not ready · settle it in person`, sin: { es: `falta cobrar ${money(x.tarde)} ${por.es}: se arregla en el local`, en: `${money(x.tarde)} is still owed ${por.en}: settle it in person` } }, articulo: x.n }, { ...hn, unaVez: `renta_sin_cuenta:${rid}` });
    return;
  }
  const perdido = async () => {
    const monto = money(x.tarde + x.dano);
    await av.avisar(x.uid, "renta_revisa", { articulo: x.n, que: { es: `La retención del depósito ya no está en tu tarjeta: no se descontaron ${monto}. Lo revisa To'Latino.`, en: `The deposit hold is no longer on your card: ${monto} was not deducted. To'Latino is reviewing it.` } }, { ...hc, unaVez: `renta_perdido:${rid}` });
    await av.avisarNegocio(x.biz, "biz_renta", { cliente: "To'Latino", que: { es: `la retención del depósito ya no está: no se descontaron ${monto} · lo revisa el equipo`, en: `the deposit hold is gone: ${monto} was not deducted · the team is reviewing it`, sin: { es: "revisa las cuentas de la renta", en: "is reviewing the rental account" } }, articulo: x.n }, { ...hn, unaVez: `renta_perdido_neg:${rid}` });
  };
  if (q.e === "perdido") { await perdido(); return; } // también si la retención se perdió antes de que hubiera algo aprobado: los dos lo saben, una vez (unaVez)
  const P = q, objetivo = q.monto;
  if (objetivo > 0) {
    const fee = Math.min(await comision(db(), "renta", Math.min(objetivo, x.tarde)), objetivo); // la comisión va sobre los días tarde (renta), no sobre el daño
    const r = await pasarela.cobrar(P.pi, objetivo, fee);
    // S-86 · La pasarela dice que la retención ya no existe: nada se descontó. El monto deja de estar fijado y lo cierra el equipo.
    if (!r.ok && r.codigo === "canceled") {
      if ((await soltarSuelta(P.pi, { ...depSuelto(x, P.held, { es: "la retención ya no estaba al cerrar la renta", en: "the hold was gone when closing the rental" }), pago: P.pago, luego: "sigue" })).e !== "liberada") return;
      const u = await tx(async (c) => {
        if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "rentas" });
        await tomarRenta(c, { rid, op: x.op });
        const v = await c.query(`update payments set status = 'released', released_at = now(), updated_at = now() where id = $1::bigint and status = 'held'`, [P.pago]);
        if (!v.rowCount) return false;
        await c.query(`update rentals set settle_cents = null, gap_decided_cents = case when gap_decided_cents is null then null else 0 end, updated_at = now() where id = $1::bigint`, [rid]);
        await sinRetencion(c, rid);
        await ev(c, x.op, "hold_failed", "system", null, { es: `La retención del depósito ya no estaba: no se descontaron ${money(objetivo)}`, en: `The deposit hold was gone: ${money(objetivo)} was not deducted` });
        return true;
      });
      await estadoDelPago(x.op);
      if (u) await perdido();
      return;
    }
    if (!r.ok) { // se reintenta en el próximo barrido, con el mismo monto; S-130 · lo que la pasarela ya no deja cobrar, no: el equipo lo sabe una vez (YA_NO_SE_COBRA)
      await qAcceso({ sistema: "rentas" }, `update payments set failure_code = $2, updated_at = now() where id = $1::bigint and status = 'held'`, [P.pago, r.codigo ?? "error"]);
      if (CAPTURA_TERMINAL.has(r.codigo ?? "")) await alertarNoSeCobra(x.op, P.pago, objetivo, r.codigo!);
      return;
    }
    // 25 nov · Ya capturado (reintento o respuesta perdida): se anota lo que Stripe capturó de verdad (r.cobrado), no lo pedido.
    const real = r.cobrado ?? objetivo;
    const tocada = await tx(async (c) => {
      if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "rentas" }); // Seguridad · S-02 (0471)
      await tomarRenta(c, { rid, op: x.op });
      const u = await c.query(`update payments set status = 'captured', amount_cents = $2, fee_cents = least($3::int, $2::int), captured_at = now(), failure_code = null, updated_at = now() where id = $1::bigint and status = 'held'`, [P.pago, real, fee]);
      if (!u.rowCount) return false;
      await c.query(`update rentals set damage_status = case when damage_status = 'accepted' then 'charged' else damage_status end, late_status = case when late_status = 'accepted' then 'charged' else late_status end, updated_at = now() where id = $1::bigint`, [rid]);
      await ev(c, x.op, "payment_captured", "system", null, { es: `Del depósito se descontaron ${money(real)}; el resto se liberó`, en: `${money(real)} taken from the deposit; the rest was released` });
      return true;
    });
    // 25 nov (revisión de 621f214) · Otro monto que el pedido (Stripe ya lo había capturado): el equipo de dinero lo sabe (dinero-alertas › alertarOtroMonto).
    if (tocada) await (await import("./dinero-alertas")).alertarOtroMontoPago(P.pago, objetivo, r.cobrado);
    if (tocada) {
      const de: Bi = x.tarde > 0 && x.dano > 0 ? { es: "los días tarde y el daño", en: "the late days and the damage" } : x.dano > 0 ? { es: "el daño", en: "the damage" } : { es: "los días tarde", en: "the late days" }, por: Bi = x.perdida ? porQue(true) : { es: `por ${de.es}`, en: `for ${de.en}` }, resto = P.held - real;
      await av.avisar(x.uid, "renta_devuelta", { articulo: x.n, que: { es: `Se descontaron ${money(real)} del depósito ${por.es}.${resto > 0 ? ` Se liberó el resto (${money(resto)}).` : ""}`, en: `${money(real)} was deducted from the deposit ${por.en}.${resto > 0 ? ` The rest (${money(resto)}) was released.` : ""}` } }, { ...hc, unaVez: `renta_cierre:${rid}` });
      await av.avisarNegocio(x.biz, "biz_renta", { cliente: "To'Latino", que: { es: `se descontaron ${money(real)} del depósito ${por.es}`, en: `${money(real)} was deducted from the deposit ${por.en}`, sin: { es: "cerró las cuentas de la renta", en: "settled the rental account" } }, articulo: x.n }, { ...hn, unaVez: `renta_cierre_neg:${rid}` });
    }
  } else {
    // 25 nov (LAUNCH g) · Se mira lo que contestó: sin soltar (o ya cobrado en Stripe) no se marca liberado; se reintenta en el próximo barrido. Guardián liberarMira.
    // 26 nov (LAUNCH (1)) · Por cobros › soltarSuelta con su fila: la cobrada queda 'captured' con lo que Stripe capturó y alerta; la que no se suelta se
    // sigue reintentando, ya no en silencio: al tope (SUELTA_INTENTOS) alerta, y la alerta se cierra sola cuando se suelta. Guardián liberarSoloPorLaRegla.
    if ((await soltarSuelta(P.pi, { ...depSuelto(x, P.held, { es: "nada que descontar al cerrar la renta", en: "nothing to deduct when closing the rental" }), pago: P.pago, luego: "sigue" })).e !== "liberada") return;
    const suelta = await tx(async (c) => {
      if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "rentas" }); // Seguridad · S-02 (0471)
      const u = await c.query(`update payments set status = 'released', released_at = now(), updated_at = now() where id = $1::bigint and status = 'held'`, [P.pago]);
      if (u.rowCount) await ev(c, x.op, "payment_released", "system", null, { es: "Se liberó el depósito", en: "The deposit was released" });
      return !!u.rowCount;
    });
    if (suelta && x.hubo) await av.avisar(x.uid, "renta_devuelta", { articulo: x.n, que: { es: `No se descontó nada: se liberó el depósito de ${money(P.held)}.`, en: `Nothing was deducted: the ${money(P.held)} deposit was released.` } }, { ...hc, unaVez: `renta_cierre:${rid}` });
  }
  await estadoDelPago(x.op);
}
/* El estado del pago de la renta, según lo que quedó en el libro: se recalcula siempre que el depósito cambia al cerrar (cobrado, soltado o perdido). */
async function estadoDelPago(op: string): Promise<void> {
  await qAcceso({ sistema: "rentas" }, `update operations set pay_status = (select case when bool_or(status = 'held') then 'held' when bool_or(status = 'captured') then 'captured' else 'released' end from payments where operation_id = $1::bigint) where id = $1::bigint`, [op]);
}

/* ── Lo que hace el cliente ── */
export type QueCliente = "cancelar" | "dia" | "tarjeta" | "dano_ok" | "dano_no" | "tarde_ok" | "tarde_no" | "adelanto_si" | "adelanto_no";
/* 9t8 · clave: la del toque («Un día más»): la pantalla la crea una vez por intento y la cambia solo cuando el servidor contestó. El mismo toque repetido (la red
   se cortó con el día ya cobrado) devuelve lo que ya pasó con ESA clave y nunca es otro día; otro toque (otra clave) sí es otro día. */
export async function rentaCliente(userId: string, numero: string, que: QueCliente, pm?: string, clave?: string, visto?: unknown, fin?: string): Promise<Res<{ ya?: true }>> {
  if (!NUM.test(String(numero))) return no("Esa renta no existe.", "That rental does not exist.");
  const x = (await db().query<Fila>(`${SEL} where o.number = $1 and r.user_id = $2`, [numero, userId])).rows[0];
  if (!x) return no("Esa renta no existe.", "That rental does not exist.");
  const av = await import("./avisos"), href = { href: `/panel/${x.biz}/hoy?det=renta:${numero}`, ref: ["renta", numero] as [string, string] };
  if (que === "cancelar") {
    const ok = await tx(async (c) => {
      if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { usuario: userId }); // Seguridad · S-02 (0471)
      await tomarRenta(c, x); // S-70 · el que espera el candado ve el cobro que acaba de anotar «La recogió»
      const u = await c.query(`update rentals set status = 'cancelled', cancelled_at = now(), cancelled_by = 'user', updated_at = now() where id = $1::bigint and status = 'held' and not exists (select 1 from offsession_charges q where q.kind = 'renta' and q.ref_id = rentals.id::text and q.status = 'pending')`, [x.rid]);
      if (!u.rowCount) return false;
      await c.query(`update items set stock_left = stock_left + 1, updated_at = now() where id = $1::bigint and stock_mode = 'qty'`, [x.itemId]);
      await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'user', updated_at = now() where id = $1::bigint`, [x.op]);
      await ev(c, x.op, "cancelled", "user", userId, { es: "Ya no la necesita", en: "No longer needed" });
      return true;
    });
    if (!ok) return (await cobroEnCamino(x.rid)) ? caminoOtro(x.rid) : no("Ya la recogiste o ya no está apartada.", "You already picked it up or it is no longer on hold.");
    await av.avisarNegocio(x.biz, "biz_renta", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: { es: "ya no la necesita · volvió a la tienda", en: "no longer needs it · it is back at the shop" }, articulo: x.n }, href);
    return { ok: true };
  }
  if (que === "tarjeta") {
    if (!/^pm_[A-Za-z0-9_]{3,200}$/.test(String(pm))) return no("Elige la tarjeta.", "Choose the card.", { tarjeta: true });
    const tv = await tarjetaParaCobrar(userId, String(pm));
    if (!tv.ok) return no(tv.mensaje.es, tv.mensaje.en);
    const own = (await qAcceso<{ v: boolean }>({ usuario: userId }, `select tarjeta_viva($1::uuid, $2) as v`, [userId, pm])).rows[0]?.v; // Seguridad · S-02 (0466): la persona, lo suyo
    if (!own && pasarela.modo() !== "simulador") return no("Esa tarjeta no es tuya.", "That card is not yours.", { tarjeta: true });
    // 29 nov (LAUNCH 9q «dos detalles del "cambia la tarjeta"» (a)) · Si la tarjeta no había pasado se lee con la renta tomada, en la transacción que la
    // cambia (antes, de la lectura de arriba, sin candado): si pedirTarjeta la marcó en ese instante, el negocio, que leyó «cuando lo haga, te avisamos»,
    // recibe su aviso; y pedirTarjeta, que toma la misma fila, ve la tarjeta nueva si este cambio llegó antes (no le pide otra).
    // 29 nov (revisión de 21392bd, decisión de dinero) · Mientras un cobro o depósito de esta renta va en camino o espera al banco, la tarjeta no se cambia
    // (la pantalla ya esconde el botón mientras espera al banco; el servidor decide): ese cobro va con la tarjeta de su intención (la confirmación del banco,
    // el reintento, reanotar) y la renta saldría pagada con la anterior y la nueva anotada. Con la renta tomada primero y después el candado de los cobros
    // de la renta (el mismo de cobro-fuera › anotarCobro, que lee la tarjeta de la renta bajo él): una intención nueva y el cambio no se cruzan, y el orden
    // (renta, candado) es el mismo de «La devolvió» (sin bloqueo mutuo).
    const antes = await tx(async (c): Promise<boolean | null | "banco" | "camino" | "quitada"> => {
      // LAUNCH 9w («rlsTablasDelicadas, más fino») · «¿hay un cobro en camino?» lee payments (RLS) por la renovación del depósito: sin declarar, la base
      // no veía el cobro y esa parte decía «no» aunque la renovación estuviera en camino. La persona, lo suyo (como su cancelación de arriba).
      if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { usuario: userId });
      const r = (await c.query<{ cf: boolean }>(`select card_failed as cf from rentals where id = $1::bigint and (status in ('held', 'out') or (status = 'back' and deposit_cents = 0 and settle_cents is null and (late_status in ('asked', 'disputed', 'accepted') or gap_cents > 0))) for update`, [x.rid])).rows[0];
      if (!r) return null;
      await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:renta:' || $1))`, [x.rid]);
      const s = (await c.query<{ banco: boolean; camino: boolean }>(
        `select exists (select 1 from payment_actions pa where pa.operation_id = r.operation_id and pa.kind = 'renta' and pa.status = 'pendiente' and pa.expires_at > now()) as banco,
                exists (select 1 from offsession_charges q where q.kind = 'renta' and q.ref_id = r.id::text and q.status = 'pending')
                  or exists (select 1 from hold_renewals h join payments p on p.id = h.payment_id where p.operation_id = r.operation_id and h.status = 'pending') as camino
           from rentals r where r.id = $1::bigint`, [x.rid])).rows[0]!;
      if (s.banco) return "banco";
      if (s.camino) return "camino";
      if (!(await fijarTarjeta(c as PoolClient, userId, String(pm))).ok) return "quitada"; // POR-2
      await c.query(`update rentals set payment_method = $2, card_failed = false, updated_at = now() where id = $1::bigint`, [x.rid, pm]);
      return r.cf;
    });
    if (antes === null) return no("Esta renta ya cerró.", "This rental is closed.");
    if (antes === "banco") return no("Tu banco está esperando que confirmes un cobro de esta renta. Confírmalo con «Confirmar con mi banco»; si no lo confirmas, no se cobra nada y después puedes cambiar la tarjeta.",
      "Your bank is waiting for you to confirm a charge for this rental. Confirm it with «Confirm with my bank»; if you do not, nothing is charged and you can change the card afterwards.");
    if (antes === "camino") return caminoOtro(x.rid);
    if (antes === "quitada") return no(TARJETA_QUITADA.es, TARJETA_QUITADA.en, { tarjeta: true });
    if (antes) await av.avisarNegocio(x.biz, "biz_renta", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: { es: "cambió la tarjeta · ya puedes entregarla", en: "changed the card · you can hand it over now" }, articulo: x.n }, href);
    return { ok: true };
  }
  if (que === "tarde_ok" || que === "tarde_no" || que === "dano_ok" || que === "dano_no") {
    const r = await contestar(x, que, userId, href, visto);
    if (r.ok) await liquidarDeposito(x.rid); // solo cobra o suelta si ya no queda nada abierto (fijarCierre)
    return r;
  }
  if (que === "dia") {
    if (!UUID.test(String(clave ?? ""))) return no("Vuelve a intentarlo.", "Try again.");
    // 9t8 · Ya hubo un cobro con esta clave del toque: lo mismo otra vez, por el mismo cierre (hecho y aplicado → listo; en camino → se termina ESE; rechazado →
    // lo que dijo el banco). Nunca otro día.
    const CF = await import("./cobro-fuera");
    const toque = async () => (await db().query<{ id: string }>(`select id::text from offsession_charges where kind = 'renta' and ref_id = $1 and detail->>'toque' = $2`, [x.rid, clave])).rows[0];
    const ya = await toque();
    if (ya) return terminarCobroRenta((await CF.intencion(ya.id))!);
    if (x.st !== "out") return no("Solo mientras la tienes.", "Only while you have it.");
    if (x.dicho || x.revisa) return no(YA_DICHO.es, YA_DICHO.en);
    // Seguridad · S-65
    if (fin !== undefined && fin < x.due) return { ok: true, ya: true };
    if (fin !== undefined && fin !== x.due) return no("La fecha cambió. Actualiza la pantalla.", "The date changed. Refresh the screen.");
    const destino = await cuentaDeRenta(x.op, x.biz);
    if (!destino) return no("Llama al negocio para quedártela un día más.", "Call the business to keep it one more day.");
    const fee = Math.min(await comision(db(), "renta", x.p), x.p);
    // 9t4 · La intención antes de la pasarela (lib/cobro-fuera.ts): el día que se agrega (dia-N) se cobra una sola vez, y el mismo toque otra vez (o con
    // Stripe sin contestar) termina ESA intención con su llave, no otra.
    // La clave del toque va con la intención (la base no deja dos con la misma: offsession_charges_toque). Dos a la vez con la misma: la segunda lee la primera.
    // S-70 · La renta tomada y leída otra vez en la transacción que lo anota: quien deshace la entrega (o la recibe de vuelta) en ese instante toma la misma fila, y uno ve al otro.
    // Seguridad · S-65 · La llave se mira en esa misma transacción, con la renta y el candado de sus cobros ya tomados (en ese orden, el de renovar-retencion).
    const p = await tx(async (c): Promise<Intencion | "no" | "cambio" | "dicho" | "pasada" | { cambio: Bi }> => {
      if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId }); // Seguridad · S-65 · la llave tiene RLS
      const y = await tomarRenta(c, x);
      await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:renta:' || $1))`, [x.rid]);
      const cb = await llaveCambiada(c, userId, String(clave), "renta_dia", numero); if (cb) return { cambio: cb };
      if (y.st !== "out") return "no";
      if (y.dicho || y.revisa) return "dicho"; // S-86
      if (y.dias !== x.dias) return "cambio";
      if (!y.enCamino && addD(y.due, 1) < y.hoy) return "pasada"; // S-86 · un día no la pone al corriente: no se vende (uno que ya iba en camino se termina)
      return CF.anotarCobro({ kind: "renta", ref: x.rid, para: `dia-${x.dias}`, op: x.op, negocio: x.biz, ciudad: x.city, payer: x.uid, monto: x.p, fee, destino, pm: x.pm,
      idem: (k) => `renta-${x.rid}-dia${x.dias}-i${k}`, detalle: { meta: { rental: numero, business_id: x.biz }, que: "dia", dias: x.dias, actor: userId, toque: clave } }, c);
    }).catch(async (e) => { const b = (e as { code?: string })?.code === "23505" ? await toque() : null; if (!b) throw e; return (await CF.intencion(b.id))!; });
    if (typeof p === "object" && "cambio" in p) return no(p.cambio.es, p.cambio.en);
    if (p === "no") return no("Solo mientras la tienes.", "Only while you have it.");
    if (p === "dicho") return no(YA_DICHO.es, YA_DICHO.en);
    if (p === "pasada") return no("Ya se pasó más de un día: agregar uno no la pone al corriente, así que no se cobró nada. Devuélvela o llama al negocio.", "It is more than one day late: adding one would not catch it up, so nothing was charged. Return it or call the business.");
    // Otro toque agregó ESE día mientras este esperaba: lo mismo que aquel, nunca otro día.
    const hecho = p === "cambio" ? (await db().query<{ id: string }>(`select id::text from offsession_charges where kind = 'renta' and ref_id = $1 and purpose = $2 and status = 'done' limit 1`, [x.rid, `dia-${x.dias}`])).rows[0] : null;
    if (p === "cambio" && !hecho) return no("El día de devolverla acaba de cambiar. Míralo y vuelve a tocar.", "The return day just changed. Check it and tap again.");
    const a = p === "cambio" ? (await CF.intencion(hecho!.id))! : p;
    if (a.para !== `dia-${x.dias}`) { await terminarCobroRenta(a); return caminoOtro(x.rid); }
    return terminarCobroRenta(a);
  }
  // S-70 · El negocio propuso entregarla antes de su día: contesta quien la rentó, una vez, para ese día (clave = la propuesta). El sí no cobra: cobra la entrega.
  if (que === "adelanto_si" || que === "adelanto_no") {
    const si = que === "adelanto_si", id = String(clave ?? ""), r = await tx(async (c) => {
      const y = await tomarRenta(c, x);
      const viva = /^\d{1,18}$/.test(id) && y.st === "held" && !y.enCamino && !!(await c.query(`select 1 from early_requests e where e.id = $1::bigint and e.operation_id = $2::bigint and e.step = $3 and e.starts_at = inicio_de($4::date, 0, $5) and now() < e.starts_at`,
        [id, x.op, pasoEntrego(y.des), y.pick, y.tz])).rowCount;
      const resp = { id, op: x.op, userId, si, viva, cuando: { ymd: y.pick, m: null } }, k = await contestarAdelanto(c, resp);
      if (k.ok) await ev(c, x.op, si ? "early_yes" : "early_no", "user", userId, si ? { es: "Aceptó que se la entreguen antes de su día", en: "Agreed to get it before its day" } : { es: "Prefiere recogerla en su día", en: "Prefers to pick it up on its day" });
      return k;
    });
    if (!r.ok) return r;
    await av.avisarNegocio(x.biz, si ? "biz_adelanto_si" : "biz_adelanto_no", { num: numero }, href);
    return { ok: true };
  }
  return no("Eso no se puede.", "That cannot be done.");
}

/* ── Seguridad · S-86 · «Ya la devolví» y la respuesta del cliente ── */
const YA_DICHO: Bi = { es: "Ya se dijo que la devolviste, o la revisa To'Latino: no se agregan días.", en: "It was already reported as returned, or To'Latino is reviewing it: no days are added." };
/* Un cobro de la renta en camino («un día más», también el que espera al banco) se termina antes de seguir: cambia el día de devolver. null = ya no hay ninguno. */
async function terminarOtro(rid: string): Promise<{ ok: false; msg: Bi } | null> {
  const a = await (await import("./cobro-fuera")).enCamino("renta", rid);
  if (!a) return null;
  const r = await terminarCobroRenta(a);
  if (!(await cobroEnCamino(rid))) return null;
  return !r.ok && r.verificar ? no("Hay un día más esperando que se confirme con el banco. Cuando se confirme o venza (unos minutos), vuelve a tocar.", "One more day is waiting for the bank confirmation. Once it is confirmed or expires (a few minutes), tap again.") : caminoOtro(rid);
}
/* Quien la rentó dice que ya la devolvió: con foto, una vez, con la hora del servidor y el día de la ciudad. No se retira. Desde ese día no suman días tarde.
   También si el negocio dijo antes que no se la han devuelto (o ya lo revisa el equipo): su versión y su foto quedan con su hora, junto a la del negocio. */
export async function rentaVolvi(userId: string, numero: string, d: { foto: string; millas?: number | null }): Promise<Res> {
  if (!NUM.test(String(numero))) return no("Esa renta no existe.", "That rental does not exist.");
  const x = (await db().query<Fila>(`${SEL} where o.number = $1 and r.user_id = $2`, [numero, userId])).rows[0];
  if (!x) return no("Esa renta no existe.", "That rental does not exist.");
  const YA = no("Ya nos dijiste que la devolviste. Falta que el negocio lo confirme.", "You already told us you returned it. The business still has to confirm."), NO_LA_TIENES = no("Solo mientras la tienes.", "Only while you have it.");
  if (x.st !== "out") return NO_LA_TIENES;
  if (x.dicho) return YA;
  if (!UUID.test(String(d?.foto))) return no("Falta la foto de dónde la dejaste.", "Add the photo of where you left it.");
  const millas = x.vehiculo && d.millas != null ? odoOk(d.millas) : null;
  if (x.vehiculo && d.millas != null && (millas == null || (x.odoOut != null && millas < x.odoOut))) return no(`Revisa las millas del tablero${x.odoOut != null ? ` (salió con ${x.odoOut.toLocaleString("en-US")})` : ""}.`, `Check the dashboard miles${x.odoOut != null ? ` (it left with ${x.odoOut.toLocaleString("en-US")})` : ""}.`);
  const otro = await terminarOtro(x.rid);
  if (otro) return otro;
  const r = await tx(async (c): Promise<"foto" | "no" | "ya" | "camino" | { dia: string; revisa: boolean }> => {
    if (!(await tomarFotoNueva(c, d.foto, userId))) return "foto";
    const y = await tomarRenta(c, x);
    if (y.st !== "out") return "no";
    if (y.dicho) return "ya";
    if (y.enCamino) return "camino";
    await c.query(`update rentals set said_at = now(), said_on = $2::date, said_photo = $3::uuid, said_miles = $4::int, updated_at = now() where id = $1::bigint and status = 'out' and said_at is null`, [x.rid, y.hoy, d.foto, millas]);
    await ev(c, x.op, "said_returned", "user", userId, { es: `Dijo que la devolvió, con foto${millas != null ? ` · ${millas.toLocaleString("en-US")} mi` : ""}`, en: `Said they returned it, with a photo${millas != null ? ` · ${millas.toLocaleString("en-US")} mi` : ""}` });
    return { dia: y.hoy, revisa: y.revisa };
  });
  if (r === "foto") return no("Vuelve a subir la foto.", "Upload the photo again.");
  if (r === "no") return NO_LA_TIENES;
  if (r === "ya") return YA;
  if (r === "camino") return caminoOtro(x.rid);
  const f = diaCorto(r.dia);
  await (await import("./avisos")).avisarNegocio(x.biz, "biz_renta", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: r.revisa ? { es: `dice que ya la devolvió el ${f.es}, con foto · lo revisa To'Latino`, en: `says they returned it on ${f.en}, with a photo · To'Latino is reviewing it` } : { es: `dice que ya la devolvió el ${f.es} · confirma qué día la recibiste`, en: `says they returned it on ${f.en} · confirm which day you received it` }, articulo: x.n }, hrefNeg(x));
  return { ok: true };
}
/* La cuenta de los días tarde y el daño: «Está bien» o «No estoy de acuerdo». Con la renta tomada: el vencimiento, el equipo y otro toque toman la misma fila. Lo que pasó al equipo porque
   no contestó todavía se puede contestar mientras el equipo no decida; quien ya dijo que no, espera la decisión. */
async function contestar(x: Fila, que: "tarde_ok" | "tarde_no" | "dano_ok" | "dano_no", userId: string, href: { href: string; ref: [string, string] }, visto?: unknown): Promise<Res> {
  const si = que === "tarde_ok" || que === "dano_ok", dano = que === "dano_ok" || que === "dano_no";
  const r = await tx(async (c): Promise<number | null | { msg: Bi }> => {
    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId });
    const y = await tomarRenta(c, x), st = dano ? y.dmgSt : y.lateSt, calla = dano ? y.dmgCalla : y.lateCalla;
    if (y.st !== "back" || !(st === "asked" || (st === "disputed" && calla))) return null;
    const monto = (await c.query<{ n: number }>(`select ${dano ? "damage_cents" : "late_asked_cents"} as n from rentals where id = $1::bigint`, [x.rid])).rows[0]!.n;
    // La cuenta de los días tarde se acepta con el monto que la pantalla enseñó (S-48): sin él, o si es otro mayor, no se acepta nada.
    if (que === "tarde_ok") { const v = montoVisto(visto, { total: monto }, { total: { es: "la cuenta de los días tarde es de", en: "the late-days bill is" } }); if (!v.vale) return { msg: v.msg }; }
    if (dano) await c.query(`update rentals set damage_status = $2, damage_timeout_at = null, damage_decided_cents = case when $2 = 'accepted' then damage_cents else null end, updated_at = now() where id = $1::bigint`, [x.rid, si ? "accepted" : "disputed"]);
    else await c.query(`update rentals set late_status = $2, late_answer_by = 'user', late_cents = case when $2 = 'accepted' then late_asked_cents else 0 end, updated_at = now() where id = $1::bigint`, [x.rid, si ? "accepted" : "disputed"]);
    await caso(c, x.rid);
    await ev(c, x.op, `${dano ? "damage" : "late"}_${si ? "accepted" : "disputed"}`, "user", userId, dano
      ? si ? { es: `Aceptó el daño de ${money(monto)}`, en: `Accepted the ${money(monto)} damage` } : { es: "No está de acuerdo con el daño: lo decide To'Latino", en: "Disagrees with the damage: To'Latino decides" }
      : si ? { es: `Aceptó ${money(monto)} por los días tarde`, en: `Accepted ${money(monto)} for the late days` } : { es: "No está de acuerdo con los días tarde: lo decide To'Latino", en: "Disagrees with the late days: To'Latino decides" });
    return monto;
  });
  if (r == null) return no("Eso ya se decidió.", "That was already decided.");
  if (typeof r !== "number") return { ok: false, msg: r.msg };
  const de: Bi = dano ? { es: "el daño", en: "the damage" } : { es: "los días tarde", en: "the late days" };
  await (await import("./avisos")).avisarNegocio(x.biz, "biz_renta", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: si ? { es: `aceptó ${de.es} (${money(r)})`, en: `accepted ${de.en} (${money(r)})`, sin: { es: `aceptó ${de.es}`, en: `accepted ${de.en}` } } : { es: `no está de acuerdo con ${de.es} · lo revisa To'Latino`, en: `disagrees with ${de.en} · To'Latino is reviewing it` }, articulo: x.n }, href);
  return { ok: true };
}
/* El aviso con la cuenta de los días tarde. Las 24 horas empiezan cuando SALIÓ (quedó en su campana), no antes; si no quedó, el barrido lo repite.
   Lo que se guarda es el instante con el que el aviso dijo la hora: guardado después, la pantalla podía decir un minuto más que el aviso. */
async function pedirTarde(rid: string): Promise<void> {
  const x = (await db().query<Fila>(`${SEL} where r.id = $1::bigint and r.status = 'back' and r.late_status = 'asked' and r.late_asked_at is null`, [rid])).rows[0];
  if (!x) return;
  const pedida = new Date();
  const salio = await (await import("./avisos")).avisar(x.uid, "renta_tarde_pide", { articulo: x.n, negocio: x.bname, monto: money(x.lateAsk), dias: nDias(x.lateD), hasta: hastaTarde(pedida, null, x.tz), calla: siCalla(x.revisa) }, { href: `/renta/${x.numero}`, ref: ["renta", x.numero], unaVez: `renta_tarde_pide:${rid}` });
  if (salio === true) await db().query(`update rentals set late_asked_at = $2::timestamptz, updated_at = now() where id = $1::bigint and late_status = 'asked' and late_asked_at is null`, [rid, pedida]);
}

/* Lo que se le debe al negocio al recibirla, con la renta tomada: tarde, hasta el MENOR de los dos días (el que dijo el cliente y el que dice el negocio); la diferencia, si el del negocio es
   posterior, queda para el equipo; y el daño, dentro de lo que deja el depósito. Nada pasa del tope. */
type CuentaDev = { dia: string; dicho: string | null; tarde: number; pide: number; dif: number };
async function cuentaDevuelta(c: PoolClient, x: { rid: string; op: string }, dia: string | null, dano: number): Promise<CuentaDev | "no" | "camino" | { msg: Bi }> {
  const y = await tomarRenta(c, x);
  if (y.st !== "out") return "no";
  if (y.enCamino) return "camino";
  const d = dia ?? y.dicho ?? y.hoy, tope = topeDe(y);
  if (d > y.hoy || (y.salio && d < y.salio)) return { msg: { es: "El día en que la recibiste va desde el día de la entrega hasta hoy.", en: "The day you received it goes from the handover day to today." } };
  const tarde = Math.min(365, Math.max(0, diasEntre(y.due, hasta(y.dicho, d)))), todos = Math.min(365, Math.max(0, diasEntre(y.due, d))), pide = Math.min(tarde * y.p, tope), queda = tope - pide;
  if (dano > queda) return { msg: queda >= 100 ? { es: `El daño va de $1 a ${money(queda)} (lo que queda del depósito).`, en: `Damage goes from $1 to ${money(queda)} (what is left of the deposit).` } : { es: "Los días tarde ya usan todo el depósito: no queda para un daño.", en: "The late days already use the whole deposit: nothing is left for damage." } };
  return { dia: d, dicho: y.dicho, tarde, pide, dif: Math.min((todos - tarde) * y.p, queda - dano) };
}
/* «Se liberó» solo si la pasarela la soltó; si no contestó, se dice que se está soltando. */
async function depLiberado(x: Fila): Promise<Bi> {
  const d = await depositoDe(x);
  return d.st === "liberado" ? { es: `Se liberó el depósito de ${money(x.dep)}.`, en: `The ${money(x.dep)} deposit was released.` } : d.st === "retenido" ? { es: `Gracias por devolverla. El depósito de ${money(x.dep)} se está soltando.`, en: `Thanks for returning it. The ${money(x.dep)} deposit is being released.` }
    : { es: "Gracias por devolverla.", en: "Thanks for returning it." };
}

/* ── Lo que hace el negocio ── */
export type QueNegocio = { que: "recogio"; lic?: boolean; odo?: number } | { que: "proponer" } | { que: "deshacer" } | { que: "devolvio"; dia?: string; odo?: number } | { que: "cancelar" } | { que: "dano"; cents: number; foto: string; nota: string; dia?: string; odo?: number }
  | { que: "no_volvio" } | { que: "sin_tarde" };
const odoOk = (v: unknown) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && n <= 2_000_000 ? n : null; };
/* Decisión DE (2) · Un negocio que se fue no entrega una renta que nadie recogió: se cancela antes de cobrar nada (con un cobro en camino, no: ese se termina). Lo ya
   recogido sigue hasta devolverse. true = se canceló aquí y el cliente ya lo sabe, sin decirle por qué. */
async function noRecogida(x: Fila): Promise<boolean> {
  if (!(await db().query<{ v: boolean }>(`select negocio_se_fue($1::text) as v`, [x.biz])).rows[0]?.v) return false;
  const ok = await tx(async (c) => {
    await tomarRenta(c, x);
    const u = await c.query(`update rentals set status = 'cancelled', cancelled_at = now(), cancelled_by = 'system', updated_at = now() where id = $1::bigint and status = 'held' and not exists (select 1 from offsession_charges q where q.kind = 'renta' and q.ref_id = rentals.id::text and q.status = 'pending')`, [x.rid]);
    if (!u.rowCount) return false;
    await c.query(`update items set stock_left = stock_left + 1, updated_at = now() where id = $1::bigint and stock_mode = 'qty'`, [x.itemId]);
    await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'system', updated_at = now() where id = $1::bigint`, [x.op]);
    await ev(c, x.op, "cancelled", "system", null, { es: "El negocio no está recibiendo nada nuevo: nadie la había recogido", en: "The business is not taking anything new: nobody had picked it up" });
    return true;
  });
  const n = ok ? await loCobrado(x.op) : null;
  if (n) await (await import("./avisos")).avisar(x.uid, "renta_devuelta", { articulo: x.n, que: { es: `Se canceló el apartado: el negocio no la puede entregar. ${n.es}`, en: `The hold was canceled: the business cannot hand it over. ${n.en}` } }, { href: `/renta/${x.numero}`, ref: ["renta", x.numero] });
  return ok;
}
/* 23 dic (H-1b, P2) · Lo mismo sin esperar a que el negocio toque algo: el barrido (lib/barrido.ts), antes del aviso del negocio que se fue. Cada renta por su cuenta. */
export async function barrerNoRecogidas(): Promise<void> {
  const L = (await db().query<Fila>(`${SEL} where r.status = 'held' and r.business_id in (select z.id from (select distinct business_id as id from rentals where status = 'held') z where negocio_se_fue(z.id)) order by r.expires_at, r.id limit 200`)).rows;
  await (await import("./barrido-uno")).cadaUno("rentasNoRecogidas", L, (x) => x.numero, noRecogida);
}
export async function rentaNegocio(negocio: string, numero: string, a: QueNegocio, actorId: string, alGuardar?: AlGuardar): Promise<Res<{ aviso?: Bi }>> {
  if (!NUM.test(String(numero))) return no("Esa renta no existe.", "That rental does not exist.");
  const x = (await db().query<Fila>(`${SEL} where o.number = $1 and r.business_id = $2`, [numero, negocio])).rows[0];
  if (!x) return no("Esa renta no existe.", "That rental does not exist.");
  const av = await import("./avisos"), href = { href: `/renta/${numero}`, ref: ["renta", numero] as [string, string] };
  if (a.que === "cancelar") {
    const ok = await tx(async (c) => {
      await tomarRenta(c, x);
      const u = await c.query(`update rentals set status = 'cancelled', cancelled_at = now(), cancelled_by = 'business', updated_at = now() where id = $1::bigint and status = 'held' and not exists (select 1 from offsession_charges q where q.kind = 'renta' and q.ref_id = rentals.id::text and q.status = 'pending')`, [x.rid]);
      if (!u.rowCount) return false;
      await c.query(`update items set stock_left = stock_left + 1, updated_at = now() where id = $1::bigint and stock_mode = 'qty'`, [x.itemId]);
      await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'business', updated_at = now() where id = $1::bigint`, [x.op]);
      await ev(c, x.op, "cancelled", "business", actorId, { es: "El negocio canceló el apartado", en: "The business cancelled the hold" });
      await alGuardar?.(c);
      return true;
    });
    if (!ok) return (await cobroEnCamino(x.rid)) ? caminoOtro(x.rid) : no("Ya no está apartada.", "It is no longer on hold.");
    const n = await loCobrado(x.op);
    await av.avisar(x.uid, "renta_devuelta", { articulo: x.n, que: { es: `${x.bname} canceló el apartado. ${n.es}`, en: `${x.bname} canceled the hold. ${n.en}` } }, href);
    return { ok: true };
  }
  if (a.que === "recogio") {
    if (x.st !== "held") return no("Ya no está apartada.", "It is no longer on hold.");
    if (await noRecogida(x)) return loCobrado(x.op).then((n) => ({ ...no(`Tu página no está recibiendo nada nuevo: esta renta nadie la había recogido y se canceló. ${n.es} Ya se le avisó al cliente.`, `Your page is not taking anything new: nobody had picked up this rental and it was cancelled. ${n.en} The customer was told.`), neutro: { es: "Tu página no está recibiendo nada nuevo: esta renta nadie la había recogido y se canceló. Ya se le avisó al cliente.", en: "Your page is not taking anything new: nobody had picked up this rental and it was cancelled. The customer was told." } }));
    // Vehículo: la licencia y la edad se revisan en persona; las millas al salir quedan anotadas (antes de cobrar nada).
    const odoOut = x.vehiculo && x.mpd ? odoOk(a.odo) : null;
    if (x.vehiculo && a.lic !== true) return no("Antes de entregarla, revisa la licencia y que tenga 21 años o más.", "Before handing it over, check the license and that they are 21 or older.");
    if (x.vehiculo && x.mpd && odoOut == null) return no("Anota las millas del odómetro al salir.", "Write down the odometer miles at pickup.");
    const destino = await cuentaDe(db(), negocio);
    if (!destino) return no("Tu cuenta de cobro no está lista: no se puede cobrar en la app.", "Your payout account is not ready: the app cannot charge.");
    // 9t4 · La intención del cobro de la renta ANTES de la pasarela (lib/cobro-fuera.ts), con la auditoría de quien tocó «La recogió» en su transacción y lo
    // que el cierre necesita (licencia, millas). El depósito va con la llave de ESTA intención: otro toque, o el barrido, retienen y cobran con las mismas
    // llaves (nunca dos depósitos ni dos rentas). Sin respuesta de Stripe, la renta sigue apartada y el cobro en camino.
    const CF = await import("./cobro-fuera"), fee = Math.min(await comision(db(), "renta", x.rent), x.rent);
    // S-70 · La renta y su operación tomadas, y ANTES de anotar el cobro: ¿ya es su día (o la persona dijo que sí)?, y ¿lo de una entrega deshecha ya volvió?
    const p = await tx(async (c): Promise<{ ok: true; a: Intencion } | { ok: false; msg: Bi }> => {
      if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "rentas" });
      const y = await tomarRenta(c, x);
      if (y.st !== "held") return no("Ya no está apartada.", "It is no longer on hold.");
      const h = await yaEsHora(c, { op: y.id, paso: pasoEntrego(y.des), que: "hecho", cuando: { ymd: y.pick, m: null } });
      if (!h.vale) return { ok: false, msg: h.msg };
      if (y.des && (await sinVolver(c, x.op))) return no("Lo de la entrega que se deshizo todavía no vuelve a su tarjeta: no se cobra otra vez hasta que vuelva. Prueba en unos minutos; si sigue igual, lo revisa To'Latino.", "What was charged for the undone handover has not gone back to their card yet: nothing is charged again until it does. Try in a few minutes; if it stays the same, To'Latino reviews it.");
      return { ok: true, a: await CF.anotarCobro({ kind: "renta", ref: x.rid, para: paraRecoger(y.des), op: x.op, negocio, ciudad: x.city, payer: x.uid, monto: x.rent, fee, destino, pm: x.pm,
        idem: (k) => `renta-${x.rid}-renta${y.des ? `-e${y.des + 1}` : ""}-i${k}`, detalle: { meta: { rental: numero, business_id: negocio }, que: "recoger", dep: x.dep, actor: actorId, lic: x.vehiculo, odo: odoOut } }, c, alGuardar) };
    });
    if (!p.ok) return p;
    const ia = p.a;
    if (ia.detalle.que !== "recoger") { await terminarCobroRenta(ia); return caminoOtro(x.rid); }
    return terminarCobroRenta(ia);
  }
  // S-70 · Antes de su día, el negocio lo propone y la persona contesta en su renta. El precio y el día de devolver no cambian: lo que se adelanta es la entrega y su cobro.
  if (a.que === "proponer") {
    const r = await tx(async (c): Promise<{ ok: true; detalle: Bi } | { ok: false; msg: Bi; camino?: true }> => {
      const y = await tomarRenta(c, x);
      if (y.st !== "held") return no("Ya no está apartada.", "It is no longer on hold.");
      if (y.enCamino) return { ok: false, msg: CAMINO_OTRO, camino: true }; // lo que de verdad pasa lo dice caminoOtro, fuera
      const d = diaCorto(y.pick), due = diaCorto(x.due), detalle: Bi = {
        es: `Es para entregarte ${x.n.es} desde hoy, antes del ${d.es}. Si dices que sí, al entregártela se cobran ${money(y.rent)} de renta${y.dep ? `, se retiene el depósito de ${money(y.dep)}` : ""} y ya no se cancela gratis. El precio y el día de devolverla (${due.es}) no cambian.`,
        en: `It is to hand you ${x.n.en || x.n.es} from today, before ${d.en}. If you say yes, when they hand it to you ${money(y.rent)} rent is charged${y.dep ? `, the ${money(y.dep)} deposit is held` : ""} and it can no longer be canceled for free. The price and the return day (${due.en}) do not change.` };
      const p = await proponerAdelanto(c, { op: x.op, paso: pasoEntrego(y.des), que: "hecho", cuando: { ymd: y.pick, m: null }, detalle, actorId });
      if (!p.ok) return p;
      await ev(c, x.op, "early_ask", "business", actorId, { es: "Propuso entregarla antes de su día", en: "Proposed handing it over before its day" });
      await alGuardar?.(c);
      return { ok: true, detalle };
    });
    if (!r.ok) return r.camino ? caminoOtro(x.rid) : r;
    await av.avisar(x.uid, "adelanto_pide", { negocio: x.bname, detalle: r.detalle }, href);
    return { ok: true };
  }
  if (a.que === "deshacer") return deshacerRecogida(numero, { por: "business", negocio, actorId, motivo: "El negocio deshizo una entrega marcada antes de su día" }, alGuardar);
  // S-86 · No la han devuelto (el cliente dijo que sí, o ya se pasó su día): la cierra To'Latino. Nada se cobra hasta que decida; si aparece, el negocio todavía puede marcar «La devolvió».
  if (a.que === "no_volvio") {
    const otro = await terminarOtro(x.rid);
    if (otro) return otro;
    const r = await tx(async (c): Promise<"ok" | "no" | "ya" | "temprano" | "camino"> => {
      const y = await tomarRenta(c, x);
      if (y.st !== "out") return "no";
      if (y.negado) return "ya";
      if (y.enCamino) return "camino";
      if (!y.dicho && y.hoy <= y.due) return "temprano";
      await c.query(`update rentals set review_at = coalesce(review_at, now()), not_back_at = now(), said_denied_at = case when said_at is null then null else now() end, updated_at = now() where id = $1::bigint and status = 'out'`, [x.rid]);
      await caso(c, x.rid);
      await ev(c, x.op, "not_returned", "business", actorId, { es: "Dice que no se la han devuelto: lo revisa To'Latino", en: "Says it was not returned: To'Latino is reviewing it" });
      await alGuardar?.(c);
      return "ok";
    });
    if (r === "camino") return caminoOtro(x.rid);
    if (r !== "ok") return r === "ya" ? no("Ya lo está revisando To'Latino.", "To'Latino is already reviewing it.") : r === "temprano" ? no("Todavía no pasa el día de devolverla.", "The return day has not passed yet.") : no("Todavía no la tiene o ya volvió.", "They do not have it yet or it is already back.");
    await av.avisar(x.uid, "renta_revisa", { articulo: x.n, que: { es: `${x.bname} dice que no se la has devuelto. Lo revisa To'Latino con los dos; no se cobra nada hasta que decida.`, en: `${x.bname} says you have not returned it. To'Latino is reviewing it with both of you; nothing is charged until it decides.` } }, href);
    return { ok: true };
  }
  if (a.que === "sin_tarde") {
    const ok = await tx(async (c) => {
      if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "rentas" });
      const y = await tomarRenta(c, x), pide = y.lateSt === "asked" || y.lateSt === "disputed";
      if (y.st !== "back" || y.fijo || (!pide && !y.dif)) return false;
      await c.query(`update rentals set late_status = case when late_status in ('asked', 'disputed') then 'waived' else late_status end, gap_decided_cents = case when gap_cents > 0 and gap_decided_cents is null then 0 else gap_decided_cents end, updated_at = now() where id = $1::bigint`, [x.rid]);
      await caso(c, x.rid);
      await ev(c, x.op, "late_waived", "business", actorId, { es: "Decidió no cobrar los días tarde", en: "Decided not to charge the late days" });
      await alGuardar?.(c);
      return true;
    });
    if (!ok) return no("Los días tarde ya se decidieron.", "The late days were already decided.");
    await av.avisar(x.uid, "renta_devuelta", { articulo: x.n, que: { es: `${x.bname} no te cobra los días tarde.`, en: `${x.bname} is not charging you for the late days.` } }, href);
    await liquidarDeposito(x.rid);
    return { ok: true };
  }
  if (a.que === "devolvio" || a.que === "dano") {
    if (x.st !== "out") return no("Todavía no la tiene o ya volvió.", "They do not have it yet or it is already back.");
    const odoIn = x.vehiculo && x.odoOut != null ? odoOk(a.odo) : null;
    if (x.vehiculo && x.odoOut != null && (odoIn == null || odoIn < x.odoOut)) return no(`Anota las millas al volver (desde ${x.odoOut.toLocaleString("en-US")}).`, `Write down the miles at return (from ${x.odoOut.toLocaleString("en-US")}).`);
    const dia = a.dia == null || a.dia === "" ? null : String(a.dia);
    if (dia && !(YMD.test(dia) && d2s(s2d(dia)) === dia)) return no("Elige qué día la recibiste.", "Choose which day you received it.");
    let dano: { cents: number; foto: string; nota: string } | null = null;
    if (a.que === "dano") {
      if (!x.dep) return no("Sin depósito no se descuenta un daño en la app: arréglalo con el cliente en el local.", "With no deposit, damage is not deducted in the app: settle it with the customer in person.");
      const cents = Math.round(Number(a.cents)), nota = String(a.nota ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
      if (!(cents >= 100 && cents <= x.dep)) return no(`El daño va de $1 a ${money(x.dep)} (lo que queda del depósito).`, `Damage goes from $1 to ${money(x.dep)} (what is left of the deposit).`);
      if (!UUID.test(String(a.foto))) return no("El daño va con foto: el cliente la ve antes de que se descuente.", "Damage needs a photo: the customer sees it before it is deducted.");
      if (nota.length < 4) return no("Di qué se dañó.", "Say what was damaged.");
      // F3 · La foto la subió quien la manda (con destino «privado»: el cliente y el negocio la ven por /api/medios/privada, que da permiso desde
      // rentals.damage_photo), recién subida y sin usar en otro daño: nunca la foto de otra persona u otra operación.
      if (!(await db().query(`select 1 from media m where m.id = $1::uuid and m.status = 'visible' and m.uploaded_by = $2::uuid and m.owner_kind = 'user' and m.purged_at is null
                                and not exists (select 1 from rentals r where r.damage_photo = m.id or r.said_photo = m.id)`, [a.foto, actorId])).rowCount) return no("Vuelve a subir la foto.", "Upload the photo again.");
      dano = { cents, foto: a.foto, nota };
    }
    // S-86 · «Un día más» en camino cambia el día de devolver: se termina antes.
    const otro = await terminarOtro(x.rid);
    if (otro) return otro;
    // Seguridad · S-86 · Marcar que volvió NO cobra: lo de los días tarde se pide y espera la respuesta del cliente (24 h desde que su aviso salió) o la decisión del equipo.
    let k: CuentaDev | "no" | "camino" | { msg: Bi } = "no";
    const ok = await tx(async (c) => {
      if (dano && !(await tomarFotoNueva(c, dano.foto, actorId))) return "foto" as const; // S-29 · una foto nueva para cada daño
      k = await cuentaDevuelta(c, x, dia, dano?.cents ?? 0);
      if (k === "no" || k === "camino" || "msg" in k) return false;
      const u = await c.query(`update rentals set status = 'back', back_at = now(), received_on = $2::date, late_days = $3, late_asked_cents = $4, late_status = case when $4::int > 0 then 'asked' else null end, gap_cents = $5, damage_cents = $6, damage_photo = $7::uuid, damage_note = $8,
                                 damage_status = $9, damage_asked_at = case when $9::text is null then null else now() end, odometer_in = coalesce($10::int, odometer_in), updated_at = now()
                               where id = $1::bigint and status = 'out'`, [x.rid, k.dia, k.tarde, k.pide, k.dif, dano?.cents ?? null, dano?.foto ?? null, dano?.nota ?? null, dano ? "asked" : null, odoIn]);
      if (!u.rowCount) return false;
      await c.query(`update items set stock_left = stock_left + 1, updated_at = now() where id = $1::bigint and stock_mode = 'qty'`, [x.itemId]);
      await c.query(`update operations set status = 'done', done_at = now(), updated_at = now() where id = $1::bigint`, [x.op]);
      const t = nDias(k.tarde);
      await ev(c, x.op, "returned", "business", actorId, { es: `La devolvió${k.tarde ? ` ${t.es} tarde${k.pide ? ` · pide ${money(k.pide)}` : ""}` : ""}${k.dif ? ` · ${money(k.dif)} por la diferencia entre los dos días, lo revisa To'Latino` : ""}${dano ? ` · daño de ${money(dano.cents)} enseñado con foto` : ""}`,
        en: `Returned${k.tarde ? ` ${t.en} late${k.pide ? ` · asks for ${money(k.pide)}` : ""}` : ""}${k.dif ? ` · ${money(k.dif)} for the difference between the two days, To'Latino is reviewing it` : ""}${dano ? ` · ${money(dano.cents)} damage shown with a photo` : ""}` });
      await caso(c, x.rid);
      await alGuardar?.(c);
      return true;
    });
    if (ok === "foto") return no("Vuelve a subir la foto.", "Upload the photo again.");
    const q = k as CuentaDev | "no" | "camino" | { msg: Bi };
    if (q === "camino") return caminoOtro(x.rid);
    if (q !== "no" && "msg" in q) return { ok: false, msg: q.msg };
    // S-70 · Pudo ganarle «Deshacer»: entonces no volvió, sigue apartada.
    if (!ok || q === "no") return (await db().query(`select 1 from rentals where id = $1::bigint and status = 'held'`, [x.rid])).rowCount ? no("La entrega se deshizo en este momento: sigue apartada para su día.", "The handover was undone just now: it stays on hold for its day.") : no("Ya volvió.", "It is already back.");
    // Los días tarde y el daño van cada uno con su aviso: son dos respuestas.
    if (q.pide) await pedirTarde(x.rid);
    if (dano) await av.avisar(x.uid, "renta_dano", { articulo: x.n, negocio: x.bname, monto: money(dano.cents) }, href);
    if (q.dif) { const d1 = diaCorto(q.dia), d2 = diaCorto(q.dicho ?? q.dia); await av.avisar(x.uid, "renta_revisa", { articulo: x.n, que: { es: `${x.bname} dice que la recibió el ${d1.es} y tú dijiste el ${d2.es}. La diferencia (${money(q.dif)}) la decide To'Latino; no se cobra mientras tanto.`, en: `${x.bname} says they received it on ${d1.en} and you said ${d2.en}. To'Latino decides the difference (${money(q.dif)}); it is not charged meanwhile.` } }, href); }
    await liquidarDeposito(x.rid);
    if (!q.pide && !q.dif && !dano) await av.avisar(x.uid, "renta_devuelta", { articulo: x.n, que: x.dep ? await depLiberado(x) : { es: "Gracias por devolverla.", en: "Thanks for returning it." } }, href);
    return { ok: true };
  }
  return no("Eso no se puede.", "That cannot be done.");
}

/* ── Seguridad · S-70 · Deshacer una entrega marcada antes de su día (el negocio desde su panel, el equipo desde Transacciones) ──
   Hasta que llega el día de recoger: la renta cobrada vuelve ENTERA (con los días de más y los cargos), el depósito se suelta y la renta queda apartada como estaba, con los días que la
   persona ya aceptó. Candados: negocio, persona, renta, cobros por id y operación (la renta antes que sus cobros, como la renovación del depósito); se lee otra vez, se anota, y solo entonces la pasarela. Dos toques: el segundo ya no la encuentra fuera. */
const POR_VOLVER = `select coalesce(sum(cobro_queda(p.id)), 0)::int as n, max(cobro_en_duda(p.id)) as duda
  from payments p where p.operation_id = $1::bigint and p.kind = 'rental' and p.status in ('captured', 'partially_refunded')`;
const RETENIDO = `p.kind = 'security' and p.status = 'held' and not exists (select 1 from hold_renewals h where h.payment_id = p.id and h.status in ('done', 'failed'))`;
/* Lo cobrado por una entrega deshecha (y el depósito, si Stripe lo cobró) menos lo que DE VERDAD volvió: la devolución hecha o la que se resolvió por fuera. Una en camino o rechazada sigue
   sin volver. POR_VOLVER es otra cuenta (lo que falta PEDIR): no sirve para decidir si se cobra otra vez. `sola`: lo que ninguna devolución en camino cubre, así que lo revisa el equipo. */
const SIN_VOLVER = `select coalesce(sum(greatest(0, p.amount_cents - v.volvio)), 0)::int as falta, coalesce(sum(greatest(0, cobro_queda(p.id) - v.fuera)), 0)::int as sola,
    exists (select 1 from payments p where p.operation_id = $1::bigint and ${RETENIDO}) as retenido, (select coalesce((o.details->>'deshechas')::int, 0) from operations o where o.id = $1::bigint) as des
  from payments p cross join lateral (select greatest(p.refunded_cents, coalesce(sum(q.amount_cents) filter (where q.status = 'done'), 0))
      + coalesce(sum(q.amount_cents) filter (where q.status <> 'done' and coalesce(q.manual_at, q.outside_at, q.chargeback_at) is not null), 0) as volvio,
      coalesce(sum(q.amount_cents) filter (where q.status not in ('done', 'pending') and coalesce(q.manual_at, q.outside_at, q.chargeback_at) is not null), 0) as fuera from refunds q where q.payment_id = p.id) v
  where p.operation_id = $1::bigint and p.kind in ('rental', 'security') and p.status in ('captured', 'partially_refunded')`;
type SinVolver = { falta: number; sola: number; retenido: boolean; des: number };
const sinVolver = async (c: PoolClient, op: string) => { const v = (await c.query<SinVolver>(SIN_VOLVER, [op])).rows[0]!; return v.falta > 0 || v.retenido; };
/* Lo mismo, para decirlo: null si nunca se deshizo su entrega. */
export type Vuelta = { st: "hecha" | "camino" | "revisa"; t: Bi };
async function vueltaDe(op: string): Promise<Vuelta | null> {
  const v = (await qAcceso<SinVolver>({ sistema: "rentas" }, SIN_VOLVER, [op])).rows[0]!;
  if (!v.des) return null;
  if (v.sola > 0) return { st: "revisa", t: { es: "Lo que se cobró por la entrega que se deshizo todavía no vuelve a la tarjeta: lo revisa To'Latino.", en: "What was charged for the undone handover has not gone back to the card yet: To'Latino reviews it." } };
  if (v.falta > 0 || v.retenido) return { st: "camino", t: { es: "Lo que se cobró por la entrega que se deshizo va en camino a la tarjeta.", en: "What was charged for the undone handover is on its way back to the card." } };
  return { st: "hecha", t: { es: "Lo que se cobró por la entrega que se deshizo ya se devolvió.", en: "What was charged for the undone handover was already refunded." } };
}
/* Al cancelar: «no se cobró nada» solo si es verdad. */
const loCobrado = async (op: string): Promise<Bi> => (await vueltaDe(op))?.t ?? (await cobroDe(op, "cliente").catch(() => null)) ?? NADA_COBRADO;
/* El estado del pago de la operación después de deshacer sale de todos sus cobros, no del último que contestó. */
async function pagoTrasDeshacer(op: string) {
  await qAcceso({ sistema: "rentas" }, `update operations o set pay_status = v.st, updated_at = now() from (select case when bool_or(p.status in ('captured', 'partially_refunded')) then case when bool_or(p.refunded_cents > 0) then 'partially_refunded' else 'captured' end
        when bool_or(${RETENIDO}) then 'held' when bool_or(p.status = 'refunded') then 'refunded' else 'released' end as st from payments p where p.operation_id = $1::bigint having count(*) > 0) v
      where o.id = $1::bigint and o.details ? 'deshechas' and o.stage is null and o.pay_status is distinct from v.st`, [op]);
}
export async function deshacerRecogida(numero: string, q: { por: "business" | "admin"; negocio?: string; actorId: string; motivo: string }, alGuardar?: AlGuardar): Promise<Res<{ aviso?: Bi }>> {
  if (!NUM.test(String(numero))) return no("Esa renta no existe.", "That rental does not exist.");
  const x = (await db().query<Fila>(`${SEL} where o.number = $1 and ($2::text is null or r.business_id = $2)`, [numero, q.negocio ?? null])).rows[0];
  if (!x) return no("Esa renta no existe.", "That rental does not exist.");
  // Lo suyo no lo devuelve uno mismo: ni el equipo desde Transacciones ni alguien del negocio que rentó en su propio negocio.
  if (await esSuPersona(db(), q.actorId, x.uid)) return no("Ese dinero es para tu cuenta, o para una que se juntó con la tuya: lo devuelve otra persona del equipo, o escríbele a To'Latino.", "That money goes to your account, or one merged with yours: another team member refunds it, or write to To'Latino.");
  const CO = await import("./cobros");
  const r = await tx(async (c): Promise<{ ok: true; ids: string[]; monto: number } | { ok: false; msg: Bi; camino?: true }> => {
    if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "rentas" });
    await c.query(`select 1 from businesses where id = $1 for key share`, [x.biz]);
    await c.query(`select 1 from users where id = $1::uuid for key share`, [x.uid]);
    await c.query(`select 1 from rentals where id = $1::bigint for update`, [x.rid]);
    await c.query(`select 1 from payments where operation_id = $1::bigint order by id for update`, [x.op]);
    const y = await tomarRenta(c, x);
    if (y.st !== "out") return no("Solo se deshace mientras está marcada como entregada.", "It can only be undone while it is marked as handed over.");
    if (y.dicho || y.revisa) return no("El cliente ya dijo que la devolvió, o la revisa To'Latino: la entrega no se deshace.", "The customer already said they returned it, or To'Latino is reviewing it: the handover cannot be undone."); // S-86
    const h = await yaEsHora(c, { op: y.id, paso: pasoEntrego(y.des), que: "hecho", cuando: { ymd: y.pick, m: null } });
    if (h.vale && !h.antes) return no("Ya llegó su día: la entrega no se deshace. Si la trajo de vuelta, toca «La devolvió».", "Its day has come: the handover cannot be undone. If they brought it back, tap “Returned”.");
    if (y.enCamino || (await c.query(`select 1 from hold_renewals h join payments p on p.id = h.payment_id where p.operation_id = $1::bigint and h.status = 'pending'`, [x.op])).rowCount) return { ok: false, msg: CAMINO_OTRO, camino: true };
    if ((await c.query(`select 1 from disputes d join payments p on p.id = d.payment_id where p.operation_id = $1::bigint and d.status <> 'won'`, [x.op])).rowCount) return no("El banco tiene una disputa de este cobro: no se deshace desde aquí. La revisa To'Latino.", "The bank has a dispute on this charge: it cannot be undone from here. To'Latino reviews it.");
    const { n: monto, duda } = (await c.query<{ n: number; duda: Duda }>(POR_VOLVER, [x.op])).rows[0]!;
    if (duda) return { ok: false, msg: msgDuda(duda) }; // S-95 · sin saber cuánto queda no se fija el importe ni se deshace: se vuelve a tocar en unos minutos
    const todo = { opId: x.op, centavos: monto, kinds: ["rental" as const], actorId: q.actorId, motivo: q.motivo, idem: `renta-deshacer-${x.rid}-${y.des + 1}` };
    const d = !monto ? { ok: true as const, ids: [] as string[] } : q.por === "admin" ? await CO.anotarDevolucionOperacion(c, { ...todo, por: "admin" }) : await CO.anotarDevolucionOperacion(c, { ...todo, por: "business" });
    if (!d.ok) throw new NoSeDeshace(d.msg); // todas las partes o ninguna
    await c.query(`update rentals set status = 'held', out_at = null, card_failed = false, license_checked_by = null, license_checked_at = null, odometer_out = null, late_noticed_on = null, updated_at = now() where id = $1::bigint and status = 'out'`, [x.rid]);
    await c.query(`update operations set stage = null, details = details || jsonb_build_object('deshechas', $2::int), updated_at = now() where id = $1::bigint`, [x.op, y.des + 1]);
    await ev(c, x.op, "pickup_undone", q.por, q.actorId, { es: `Se deshizo la entrega marcada antes de su día: se devuelven ${money(monto)}${y.dep ? " y se suelta el depósito" : ""}`, en: `The handover marked before its day was undone: ${money(monto)} is refunded${y.dep ? " and the deposit is released" : ""}` });
    await alGuardar?.(c);
    return { ok: true, ids: d.ids, monto };
  }).catch((e): { ok: false; msg: Bi; camino?: true } => { if (e instanceof NoSeDeshace) return { ok: false, msg: e.msg }; throw e; });
  if (!r.ok) return r.camino ? caminoOtro(x.rid) : { ok: false, msg: r.msg };
  for (const id of r.ids) await CO.ejecutarDevolucionPago(id, { nadieMira: true });
  await soltarDeshecho(x.rid);
  // Lo que pasó con el dinero, del libro: volvió, va en camino (se termina solo) o Stripe no lo hizo (lo revisa el equipo, con su alerta).
  const v = (await vueltaDe(x.op))?.st ?? "hecha", dep = x.dep ? { es: " y se suelta el depósito", en: " and the deposit released" } : { es: "", en: "" };
  const plata: Bi = v === "revisa" ? { es: "Lo que se te cobró todavía no vuelve a tu tarjeta: lo revisa To'Latino, y no se te cobra otra vez hasta que vuelva.", en: "What you were charged has not gone back to your card yet: To'Latino reviews it, and you are not charged again until it does." }
    : { es: `Se te devuelven ${money(r.monto)}${dep.es}${v === "camino" ? ": va en camino a tu tarjeta" : ""}.`, en: `${money(r.monto)} is being refunded to you${dep.en}${v === "camino" ? ": it is on its way to your card" : ""}.` };
  const av = await import("./avisos"), d = diaCorto(x.pick), quien = q.por === "admin" ? "To'Latino" : x.bname;
  await av.avisar(x.uid, "renta_devuelta", { articulo: x.n, que: { es: `${quien} deshizo la entrega que se marcó antes de su día. ${plata.es} Sigue apartada para el ${d.es}.`,
    en: `${quien} undid the handover that was marked before its day. ${plata.en} It stays on hold for ${d.en}.` } }, { href: `/renta/${numero}`, ref: ["renta", numero] });
  if (q.por === "admin") await av.avisarNegocio(x.biz, "biz_renta", { cliente: "To'Latino", que: { es: `deshizo la entrega marcada antes de su día · sigue apartada para el ${d.es}`, en: `undid the handover marked before its day · it stays on hold for ${d.en}` }, articulo: x.n }, { href: `/panel/${x.biz}/hoy?det=renta:${numero}`, ref: ["renta", numero] });
  if (v === "revisa") return { ok: true, aviso: { es: "Quedó apartada otra vez, pero su dinero no volvió a la tarjeta: lo revisa To'Latino. No se cobra otra vez hasta que vuelva.", en: "It is on hold again, but their money did not go back to the card: To'Latino reviews it. Nothing is charged again until it does." } };
  return { ok: true, ...(v === "hecha" ? {} : { aviso: { es: "Quedó apartada otra vez. Su dinero todavía va en camino a la tarjeta: se termina solo, no lo repitas.", en: "It is on hold again. Their money is still on its way to the card: it finishes by itself, do not repeat it." } }) };
}
class NoSeDeshace extends Error { constructor(public msg: Bi) { super(msg.es); } }
/* El depósito de una entrega deshecha se suelta (también desde el barrido, si Stripe no contestó): solo con la renta ya apartada otra vez, cancelada o vencida. */
async function soltarDeshecho(rid: string): Promise<void> {
  const P = (await qAcceso<{ id: string; pi: string; held: number; op: string; numero: string; uid: string; biz: string; city: string }>({ sistema: "rentas" },
    `select p.id::text, p.stripe_payment_intent as pi, coalesce(p.held_cents, p.amount_cents) as held, r.operation_id::text as op, o.number as numero, r.user_id::text as uid, r.business_id as biz, r.city_id as city
       from payments p join rentals r on r.operation_id = p.operation_id join operations o on o.id = r.operation_id where r.id = $1::bigint and r.status in ('held', 'cancelled', 'expired') and ${RETENIDO} order by p.id`, [rid])).rows;
  for (const p of P) {
    if ((await soltarSuelta(p.pi, { ...depSuelto(p, p.held, { es: "se deshizo la entrega", en: "the handover was undone" }), pago: p.id, luego: "sigue" })).e !== "liberada") continue;
    await tx(async (c) => {
      if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "rentas" });
      const u = await c.query(`update payments set status = 'released', released_at = now(), updated_at = now() where id = $1::bigint and status = 'held'`, [p.id]);
      if (u.rowCount) await ev(c, p.op, "payment_released", "system", null, { es: "Se liberó el depósito", en: "The deposit was released" });
    });
  }
  const op = (await db().query<{ op: string }>(`select operation_id::text as op from rentals where id = $1::bigint and status in ('held', 'cancelled', 'expired')`, [rid])).rows[0]?.op;
  if (op) await pagoTrasDeshacer(op);
}

/* ── La cola «Rentas» del Super Admin: UN caso por renta, con todos sus asuntos (S-86) ──
   Se abre cuando algo le toca al equipo y se cierra solo si ya nada espera respuesta (el cliente aceptó, el negocio no cobra, se marcó devuelta). Con la renta tomada. */
async function aCola(c: PoolClient, rid: string) {
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select 'renta', 'rental', id::text, business_id, city_id, 'normal' from rentals where id = $1::bigint on conflict do nothing`, [rid]);
}
async function caso(c: PoolClient, rid: string) {
  const r = (await c.query<{ equipo: boolean; abierta: boolean }>(`select ${DEL_EQUIPO} as equipo, ${ABIERTA} as abierta from rentals r where r.id = $1::bigint`, [rid])).rows[0];
  if (r?.equipo) await aCola(c, rid);
  else if (r && !r.abierta) await c.query(`update queue_items set status = 'decided', decision = 'resuelto', reason = 'Se resolvió sin el equipo: ya no queda nada por decidir.', decided_at = now() where queue = 'renta' and subject_kind = 'rental' and subject_id = $1 and status = 'open'`, [rid]);
}

/* ── Super Admin: decide un asunto de la renta, de $0 a lo pedido ──
   dano · tarde (el cliente no está de acuerdo, o calló y no se podía cobrar) · dif (los días entre lo que dijo cada uno) · volvio (sigue fuera: qué día volvió, o que no volvió, y cuánto) ·
   deposito (hay algo aprobado y la retención ya no está: se cierra sin cobrar en la app). enCaso cierra el caso y audita en la MISMA transacción (queda: quedan asuntos). */
export type AsuntoRenta = "dano" | "tarde" | "dif" | "volvio" | "deposito";
export type DecisionRenta = { asunto: AsuntoRenta; cents: number; dia?: string | null; visto: string | null };
class NoSeDecide extends Error { constructor(public msg: Bi) { super(msg.es); } }
export async function resolverDano(numero: string, d: DecisionRenta, adminId: string, enCaso?: (c: PoolClient, queda: boolean) => Promise<Bi | null>): Promise<Res<{ queda: boolean }>> {
  if (!NUM.test(String(numero))) return no("Esa renta no existe.", "That rental does not exist.");
  const x = (await db().query<{ rid: string; op: string; uid: string; biz: string; n: Bi; item: string }>(`select r.id::text as rid, r.operation_id::text as op, r.user_id::text as uid, r.business_id as biz, r.item_name as n, r.item_id::text as item from rentals r join operations o on o.id = r.operation_id where o.number = $1`, [numero])).rows[0];
  if (!x) return no("Esa renta no existe.", "That rental does not exist.");
  // 30 nov (0258 · cuarta revisión de Fable, I2) · Nadie del equipo decide el daño de su propia renta (su cuenta, una fusionada o la cuenta en que terminó):
  // «no descontar» le liberaba su propio depósito. La acción (decidirRenta) ya lo dijo antes; aquí, otra vez antes del update. Guardián equipoNoActuaSobreSuPersona.
  if (await esSuPersona(db(), adminId, x.uid)) return no("Esa renta es tuya (de tu cuenta o de una que se juntó con la tuya): el daño lo decide otra persona del equipo.", "That rental is yours (from your account or one merged with yours): another team member decides the damage.");
  const YA = no("Eso ya se decidió.", "That was already decided."), cents = Number(d?.cents), dia = d?.dia ? String(d.dia) : null;
  if (!Number.isInteger(cents) || cents < 0) return no("Escribe cuánto se cobra, desde $0.", "Type how much is charged, from $0.");
  let avisoDe: Bi | null = null as Bi | null, enElLocal: Bi | null = null as Bi | null;
  const r = await tx(async (c): Promise<{ ok: true; queda: boolean } | { ok: false; msg: Bi } | "camino"> => {
    if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "rentas" });
    const y = await tomarRenta(c, x);
    // Seguridad · S-141 · Con la renta bloqueada: se decide sobre lo que se miró. Guardián colasDecideLoQueVio.
    if ((await c.query<{ v: string }>(`select ${VISTO_RENTA_SQL("r")} as v from rentals r where r.id = $1::bigint`, [x.rid])).rows[0]?.v !== d?.visto) return { ok: false, msg: RENTA_CAMBIO };
    const m = (await c.query<{ dano: number | null; tarde: number; dif: number; perdido: boolean; aprobado: number }>(`select damage_cents as dano, late_asked_cents as tarde, gap_cents as dif, (${DEL_EQUIPO} and r.hold_lost_at is not null and r.status = 'back') as perdido,
        (case when late_status = 'accepted' then late_cents else 0 end + coalesce(gap_decided_cents, 0) + case when damage_status = 'accepted' then coalesce(damage_decided_cents, damage_cents) else 0 end) as aprobado from rentals r where r.id = $1::bigint`, [x.rid])).rows[0]!;
    const hasta$ = (max: number) => cents <= max ? null : no(`Va de $0 a ${money(max)}.`, `It goes from $0 to ${money(max)}.`);
    let nota: Bi, kind: string;
    if (d.asunto === "dano") {
      if (y.st !== "back" || (y.dmgSt !== "disputed" && y.dmgSt !== "asked")) return YA;
      if (y.dmgSt === "asked") return no("El cliente todavía tiene tiempo para contestar el daño.", "The customer still has time to answer about the damage.");
      const mal = hasta$(m.dano ?? 0); if (mal) return mal;
      await c.query(`update rentals set damage_status = $2, damage_decided_cents = $3, updated_at = now() where id = $1::bigint`, [x.rid, cents ? "accepted" : "waived", cents]);
      kind = cents ? "damage_charged" : "damage_waived"; nota = cents ? { es: `To'Latino decidió descontar ${money(cents)} por el daño`, en: `To'Latino decided to deduct ${money(cents)} for the damage` } : { es: "To'Latino decidió no descontar el daño", en: "To'Latino decided not to deduct the damage" };
    } else if (d.asunto === "tarde") {
      if (y.st !== "back" || y.lateSt !== "disputed") return YA;
      const mal = hasta$(m.tarde); if (mal) return mal;
      await c.query(`update rentals set late_status = $2, late_cents = $3, late_answer_by = 'admin', updated_at = now() where id = $1::bigint`, [x.rid, cents ? "accepted" : "waived", cents]);
      kind = "late_decided"; nota = cents ? { es: `To'Latino decidió cobrar ${money(cents)} por los días tarde`, en: `To'Latino decided to charge ${money(cents)} for the late days` } : { es: "To'Latino decidió no cobrar los días tarde", en: "To'Latino decided not to charge the late days" };
    } else if (d.asunto === "dif") {
      if (y.st !== "back" || !y.dif) return YA;
      const mal = hasta$(m.dif); if (mal) return mal;
      await c.query(`update rentals set gap_decided_cents = $2, updated_at = now() where id = $1::bigint`, [x.rid, cents]);
      kind = "late_decided"; nota = cents ? { es: `To'Latino decidió cobrar ${money(cents)} por la diferencia entre los dos días`, en: `To'Latino decided to charge ${money(cents)} for the difference between the two days` } : { es: "To'Latino decidió no cobrar la diferencia entre los dos días", en: "To'Latino decided not to charge the difference between the two days" };
    } else if (d.asunto === "volvio") {
      if (y.st !== "out" || !y.revisa) return YA;
      if (y.enCamino) return "camino";
      if (dia && (!YMD.test(dia) || d2s(s2d(dia)) !== dia || dia > y.hoy || (y.salio && dia < y.salio))) return no("El día en que volvió va desde el día de la entrega hasta hoy.", "The day it came back goes from the handover day to today.");
      const mal = hasta$(topeDe(y)); if (mal) return mal;
      // Volvió: la unidad regresa a la tienda, una vez (esta escritura la saca de «fuera»). Si no volvió, no hay unidad que regresar.
      await c.query(`update rentals set status = 'back', back_at = now(), received_on = $2::date, lost_at = case when $2::date is null then now() else null end, late_days = $3, late_asked_cents = $4, late_cents = $4, late_status = case when $4::int > 0 then 'accepted' else null end, late_answer_by = 'admin', updated_at = now()
                      where id = $1::bigint and status = 'out'`, [x.rid, dia, dia ? Math.min(365, Math.max(0, diasEntre(y.due, dia))) : 0, cents]);
      if (dia) await c.query(`update items set stock_left = stock_left + 1, updated_at = now() where id = $1::bigint and stock_mode = 'qty'`, [x.item]);
      await c.query(`update operations set status = 'done', done_at = now(), updated_at = now() where id = $1::bigint`, [x.op]);
      const f = dia ? diaCorto(dia) : null, cobro: Bi = cents ? { es: `se cobran ${money(cents)}`, en: `${money(cents)} is charged` } : { es: "no se cobra nada", en: "nothing is charged" };
      kind = "returned"; nota = f ? { es: `To'Latino cerró la renta: volvió el ${f.es}; ${cobro.es}`, en: `To'Latino closed the rental: it came back on ${f.en}; ${cobro.en}` } : { es: `To'Latino cerró la renta: no volvió; ${cobro.es}`, en: `To'Latino closed the rental: it did not come back; ${cobro.en}` };
    } else if (d.asunto === "deposito") {
      if (!m.perdido) return YA;
      await c.query(`update rentals set settle_cents = 0, late_status = case when late_status = 'accepted' then 'failed' else late_status end, late_cents = case when late_status = 'accepted' then 0 else late_cents end, gap_decided_cents = case when gap_decided_cents is null then null else 0 end,
                        damage_status = case when damage_status = 'accepted' then 'failed' else damage_status end, updated_at = now() where id = $1::bigint`, [x.rid]);
      kind = "hold_failed"; nota = { es: `To'Latino cerró la renta sin cobrar ${money(m.aprobado)}: la retención del depósito ya no estaba; se arregla en el local`, en: `To'Latino closed the rental without charging ${money(m.aprobado)}: the deposit hold was gone; settled in person` };
      enElLocal = { es: `falta cobrar ${money(m.aprobado)}: se arregla en el local`, en: `${money(m.aprobado)} is still owed: settle it in person` };
    } else return no("Elige qué se decide.", "Choose what to decide.");
    await ev(c, x.op, kind, "admin", adminId, nota);
    const queda = (await c.query<{ v: boolean }>(`select (${DEL_EQUIPO} or ${ABIERTA}) as v from rentals r where r.id = $1::bigint`, [x.rid])).rows[0]!.v;
    const mal = await enCaso?.(c, queda); // el caso, tomado DESPUÉS de la renta (el mismo orden que la respuesta del cliente)
    if (mal) throw new NoSeDecide(mal);
    await caso(c, x.rid);
    avisoDe = nota;
    return { ok: true, queda };
  }).catch((e): { ok: false; msg: Bi } => { if (e instanceof NoSeDecide) return { ok: false, msg: e.msg }; throw e; });
  if (r === "camino") return caminoOtro(x.rid);
  if (!r.ok) return r;
  await liquidarDeposito(x.rid);
  const av = await import("./avisos"), que = avisoDe!;
  await av.avisar(x.uid, "renta_devuelta", { articulo: x.n, que: { es: `${que.es}.`, en: `${que.en}.` } }, { href: `/renta/${numero}`, ref: ["renta", numero] });
  const corto = (t: string) => t.replace(/^To'Latino /, "");
  await av.avisarNegocio(x.biz, "biz_renta", { cliente: "To'Latino", que: soloCobros({ es: corto(que.es), en: corto(que.en) }, enElLocal ?? { es: "cerró las cuentas de la renta", en: "settled the rental account" }), articulo: x.n }, { href: `/panel/${x.biz}/hoy?det=renta:${numero}`, ref: ["renta", numero] });
  return { ok: true, queda: r.queda };
}
export async function numeroDeRenta(rid: string): Promise<string | null> {
  if (!ID.test(String(rid))) return null;
  return (await db().query<{ n: string }>(`select o.number as n from rentals r join operations o on o.id = r.operation_id where r.id = $1::bigint`, [rid])).rows[0]?.n ?? null;
}
/* ── El barrido (idempotente) ── */
export async function barrerRentas(f: { negocio?: string; userId?: string; numero?: string }): Promise<void> {
  const W = f.numero ? "o.number = $1" : f.negocio ? "r.business_id = $1" : f.userId ? "r.user_id = $1" : "true", A = f.numero ? [f.numero] : f.negocio ? [f.negocio] : f.userId ? [f.userId] : [];
  const av = await import("./avisos");
  // 9t9 · Cada paso y cada renta por su cuenta (lib/barrido-uno.ts): una que falla no deja a las demás (ni a los pasos de después) sin hacer; la tarea
  // sale fallida diciendo cuáles. Cada selección con su orden (lo más atrasado primero).
  const B = new (await import("./barrido-uno")).Fallos("rentas");
  // 1. Apartados que pasaron las 48 h: vencen y vuelve la unidad.
  const V = (await db().query<{ rid: string; op: string; item: string; uid: string; numero: string; n: Bi; bname: string; biz: string }>(
    `select r.id::text as rid, r.operation_id::text as op, r.item_id::text as item, r.user_id::text as uid, o.number as numero, r.item_name as n, b.name as bname, r.business_id as biz
       from rentals r join operations o on o.id = r.operation_id join businesses b on b.id = r.business_id where ${W} and r.status = 'held' and r.expires_at < now()
        and not exists (select 1 from offsession_charges q where q.kind = 'renta' and q.ref_id = r.id::text and q.status = 'pending') order by r.expires_at, r.id limit 50`, A)).rows;
  await B.cada(V, (x) => x.numero, async (x) => {
    const ok = await tx(async (c) => {
      // 9t4 · Un cobro al recoger que va en camino no deja vencer el apartado (la persona ya pudo llevársela): lo termina el barrido de los cobros.
      const y = await tomarRenta(c, x);
      const h = await yaEsHora(c, { op: y.id, paso: "norecogida", que: "falto", cuando: { ymd: y.pick, m: null } }); // S-70 · nunca antes de que termine su día
      if (!h.vale) return false;
      const u = await c.query(`update rentals set status = 'expired', cancelled_at = now(), cancelled_by = 'system', updated_at = now() where id = $1::bigint and status = 'held' and expires_at < now() and not exists (select 1 from offsession_charges q where q.kind = 'renta' and q.ref_id = rentals.id::text and q.status = 'pending')`, [x.rid]);
      if (!u.rowCount) return false;
      await c.query(`update items set stock_left = stock_left + 1, updated_at = now() where id = $1::bigint and stock_mode = 'qty'`, [x.item]);
      await c.query(`update operations set status = 'expired', cancelled_at = now(), cancelled_by = 'system', updated_at = now() where id = $1::bigint`, [x.op]);
      await ev(c, x.op, "expired", "system", null, { es: "Pasaron las 48 horas: volvió a la tienda", en: "48 hours passed: back on the shelf" });
      return true;
    });
    // S-70 · El aviso de siempre dice «no se cobró nada»: si se cobró por una entrega que se deshizo, dice qué pasó con eso.
    const w = await vueltaDe(x.op);
    if (ok && w) await av.avisar(x.uid, "renta_devuelta", { articulo: x.n, que: { es: `Pasaron las 48 horas y volvió a la tienda. ${w.t.es}`, en: `The 48 hours passed and it went back on the shelf. ${w.t.en}` } }, { href: `/renta/${x.numero}`, ref: ["renta", x.numero] });
    else if (ok) await av.avisar(x.uid, "renta_vence", { articulo: x.n, negocio: x.bname }, { href: `/renta/${x.numero}`, ref: ["renta", x.numero] });
  });
  // 2. Se pasó el día de devolver: un aviso (al cliente y al negocio).
  const T = (await db().query<{ rid: string; uid: string; numero: string; n: Bi; p: number; due: string; biz: string; cliente: string | null; hoy: string }>(
    `select r.id::text as rid, r.user_id::text as uid, o.number as numero, r.item_name as n, r.price_cents as p, r.due_on::text as due, r.business_id as biz, nullif(u.first_name, '') as cliente, (now() at time zone ci.timezone)::date::text as hoy
       from rentals r join operations o on o.id = r.operation_id join users u on u.id = r.user_id join cities ci on ci.id = r.city_id
      where ${W} and r.status = 'out' and r.said_at is null and r.review_at is null and r.due_on < (now() at time zone ci.timezone)::date and r.late_noticed_on is null order by r.due_on, r.id limit 50`, A)).rows;
  await B.cada(T, (x) => x.numero, async (x) => {
    const u = await db().query(`update rentals set late_noticed_on = $2::date, updated_at = now() where id = $1::bigint and late_noticed_on is null`, [x.rid, x.hoy]);
    if (!u.rowCount) return;
    await av.avisar(x.uid, "renta_tarde", { articulo: x.n, dia: diaCorto(x.due), monto: money(x.p) }, { href: `/renta/${x.numero}`, ref: ["renta", x.numero] });
    await av.avisarNegocio(x.biz, "biz_renta", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: ((d) => ({ es: `se pasó del día de devolver (${d.es})`, en: `went past the return day (${d.en})` }))(diaCorto(x.due)), articulo: x.n }, { href: `/panel/${x.biz}/hoy?det=renta:${x.numero}`, ref: ["renta", x.numero] });
  });
  // ── S-86 · Los plazos. Cada paso toma la renta y vuelve a mirar: la respuesta del cliente, del negocio o del equipo que llegó antes, gana. Los recordatorios, uno.
  // nosemgrep: tolatino-sql-con-texto-interpolado — cond y por son textos fijos de esta función (los de abajo, con horas de rentas-reglas); lo de la persona va en $n
  const lee = async (cond: string, por = "r.updated_at") => (await db().query<Fila>(`${SEL} where ${W} and ${cond} order by ${por}, r.id limit 50`, A)).rows;
  const hc = (x: Fila) => ({ href: `/renta/${x.numero}`, ref: ["renta", x.numero] as [string, string] }), quien = (x: Fila) => x.cliente ?? { es: "Cliente", en: "Customer" };
  // 3a. «Ya la devolví» sin que el negocio conteste: a las 24 h se le recuerda; a las 48 pasa al equipo.
  await B.cada(await lee(`r.status = 'out' and r.said_at < now() - interval '${HORAS_DICHO_AVISO} hours' and r.said_at >= now() - interval '${HORAS_DICHO} hours' and r.said_reminded_at is null and r.review_at is null`), (x) => x.numero, async (x) => {
    if (!(await db().query(`update rentals set said_reminded_at = now() where id = $1::bigint and status = 'out' and said_reminded_at is null and review_at is null`, [x.rid])).rowCount) return;
    await av.avisarNegocio(x.biz, "biz_renta", { cliente: quien(x), que: { es: "dice que ya la devolvió y falta tu respuesta · mañana lo revisa To'Latino", en: "says they returned it and your answer is missing · tomorrow To'Latino reviews it" }, articulo: x.n }, hrefNeg(x));
  });
  await B.cada(await lee(`r.status = 'out' and r.said_at < now() - interval '${HORAS_DICHO} hours' and r.review_at is null`), (x) => x.numero, async (x) => {
    const ok = await tx(async (c) => {
      const y = await tomarRenta(c, x);
      if (y.st !== "out" || y.revisa || !y.dicho) return false;
      await c.query(`update rentals set review_at = now(), updated_at = now() where id = $1::bigint`, [x.rid]);
      await caso(c, x.rid);
      await ev(c, x.op, "review", "system", null, { es: "El negocio no contestó en 48 horas: lo revisa To'Latino", en: "The business did not answer in 48 hours: To'Latino is reviewing it" });
      return true;
    });
    if (!ok) return;
    await av.avisar(x.uid, "renta_revisa", { articulo: x.n, que: { es: `${x.bname} no ha confirmado que la recibió: lo revisa To'Latino. No suman días tarde.`, en: `${x.bname} has not confirmed receiving it: To'Latino is reviewing it. Late days do not add up.` } }, hc(x));
    await av.avisarNegocio(x.biz, "biz_renta", { cliente: "To'Latino", que: { es: "revisa la devolución: pasaron 48 horas sin tu respuesta", en: "is reviewing the return: 48 hours passed without your answer" }, articulo: x.n }, hrefNeg(x));
  });
  // 3b. La cuenta de los días tarde: el aviso que no salió se repite; a las 24 h de que salió Y 6 h después de su recordatorio, callado = aceptada… salvo que cobrar en silencio no se
  // pueda. El recordatorio sale desde las 12 h, fuera de las horas de silencio de la ciudad; sin él (barrido parado, madrugada, no quedó) el silencio no acepta nada.
  await B.cada(await lee(`r.status = 'back' and r.late_status = 'asked' and r.late_asked_at is null`), (x) => x.numero, (x) => pedirTarde(x.rid));
  await B.cada(await lee(`r.status = 'back' and r.late_status = 'asked' and ((r.late_asked_at < now() - interval '${HORAS_TARDE} hours' and (r.late_reminded_at is null or r.late_reminded_at < now() - interval '${HORAS_TARDE_TRAS} hours')) or (r.late_asked_at is null and r.back_at < now() - interval '${HORAS_TARDE} hours'))`, "r.late_reminded_at nulls last, r.updated_at"), (x) => x.numero, async (x) => {
    const r = await tx(async (c): Promise<"cobra" | "equipo" | null> => {
      if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "rentas" });
      const y = await tomarRenta(c, x);
      if (y.st !== "back" || y.lateSt !== "asked") return null;
      // El silencio NO cobra si el aviso no salió, si en tres días no hubo cómo recordárselo, si el negocio no está activo o se fue, si la persona cerró su cuenta (o no puede entrar) o si el banco tiene una disputa abierta.
      const v = (await c.query<{ vencio: boolean; frena: boolean }>(`select coalesce(r.late_asked_at < now() - make_interval(hours => $2::int) and r.late_reminded_at < now() - make_interval(hours => $3::int), false) as vencio,
          (r.late_asked_at is null or (r.late_reminded_at is null and r.late_asked_at < now() - make_interval(hours => $4::int)) or negocio_se_fue(r.business_id) or not persona_recibe(r.user_id) or u.status not in ('active', 'muted')
            or exists (select 1 from disputes d join payments p on p.id = d.payment_id where p.operation_id = r.operation_id and d.status in ('needs_response', 'under_review'))) as frena
          from rentals r join users u on u.id = r.user_id where r.id = $1::bigint`, [x.rid, HORAS_TARDE, HORAS_TARDE_TRAS, HORAS_TARDE_EQUIPO])).rows[0]!;
      if (!v.vencio && !v.frena) return null;
      // Y si se revisaba si volvió (el negocio lo negó, o calló 48 h) y el equipo no llegó a decidir: el silencio nunca acepta. Solo el «Está bien» de la persona, o el equipo.
      const equipo = v.frena || y.revisa;
      await c.query(`update rentals set late_status = $2, late_cents = case when $2 = 'accepted' then late_asked_cents else 0 end, late_answer_by = 'silence', updated_at = now() where id = $1::bigint`, [x.rid, equipo ? "disputed" : "accepted"]);
      await caso(c, x.rid);
      await ev(c, x.op, equipo ? "late_review" : "late_accepted", "system", null, equipo ? { es: "Sin respuesta a la cuenta de los días tarde: no se cobra en silencio, lo revisa To'Latino", en: "No answer to the late-days bill: nothing is charged in silence, To'Latino is reviewing it" }
        : { es: `Pasó el plazo sin respuesta: la cuenta de los días tarde (${money(x.lateAsk)}) queda aceptada`, en: `The deadline passed without an answer: the late-days bill (${money(x.lateAsk)}) counts as accepted` });
      return equipo ? "equipo" : "cobra";
    });
    if (r === "equipo") {
      await av.avisar(x.uid, "renta_revisa", { articulo: x.n, que: { es: `La cuenta de los días tarde (${money(x.lateAsk)}) la revisa To'Latino. No se cobra nada mientras tanto.`, en: `To'Latino is reviewing the late-days bill (${money(x.lateAsk)}). Nothing is charged meanwhile.` } }, hc(x));
      await av.avisarNegocio(x.biz, "biz_renta", { cliente: "To'Latino", que: { es: "revisa la cuenta de los días tarde", en: "is reviewing the late-days bill" }, articulo: x.n }, hrefNeg(x));
    }
  });
  await B.cada(await lee(`r.status = 'back' and r.late_status = 'asked' and r.late_asked_at < now() - interval '${HORAS_TARDE_AVISO} hours' and r.late_reminded_at is null and not (${SILENCIO("ci.timezone")})`), (x) => x.numero, async (x) => {
    const hasta = hastaTarde(x.lateAt!, null, x.tz), calla = siCalla(x.revisa);
    const salio = await av.avisar(x.uid, "renta_recuerda", { articulo: x.n, que: { es: `${x.bname} pide ${money(x.lateAsk)} por los días tarde. Contesta hasta ${hasta.es}; si no, ${calla.es}.`, en: `${x.bname} asks for ${money(x.lateAsk)} for the late days. Answer until ${hasta.en}; otherwise ${calla.en}.` } }, { ...hc(x), unaVez: `renta_recuerda_tarde:${x.rid}` });
    if (salio === true) await db().query(`update rentals set late_reminded_at = now() where id = $1::bigint and late_status = 'asked' and late_reminded_at is null`, [x.rid]);
  });
  // 3c. El daño: un recordatorio a las 48 h; a las 72 sin respuesta lo decide To'Latino (y el cliente todavía puede contestar mientras no decida).
  await B.cada(await lee(`r.damage_status = 'asked' and r.damage_asked_at < now() - interval '${HORAS_DANO_AVISO} hours' and r.damage_asked_at >= now() - interval '${HORAS_DANO} hours' and r.damage_reminded_at is null`), (x) => x.numero, async (x) => {
    if (!(await db().query(`update rentals set damage_reminded_at = now() where id = $1::bigint and damage_status = 'asked' and damage_reminded_at is null`, [x.rid])).rowCount) return;
    await av.avisar(x.uid, "renta_recuerda", { articulo: x.n, que: { es: `${x.bname} pide descontar ${money(x.dmgC ?? 0)} por un daño. Mira la foto y contesta; si no, mañana lo revisa To'Latino.`, en: `${x.bname} asks to deduct ${money(x.dmgC ?? 0)} for damage. See the photo and answer; otherwise To'Latino reviews it tomorrow.` } }, hc(x));
  });
  await B.cada(await lee(`r.damage_status = 'asked' and r.damage_asked_at < now() - interval '${HORAS_DANO} hours'`), (x) => x.numero, async (x) => {
    const ok = await tx(async (c) => {
      const y = await tomarRenta(c, x);
      if (y.dmgSt !== "asked") return false;
      await c.query(`update rentals set damage_status = 'disputed', damage_timeout_at = now(), updated_at = now() where id = $1::bigint`, [x.rid]);
      await caso(c, x.rid);
      await ev(c, x.op, "damage_review", "system", null, { es: "Pasaron 72 horas sin respuesta al daño: lo revisa To'Latino", en: "72 hours passed without an answer about the damage: To'Latino is reviewing it" });
      return true;
    });
    if (!ok) return;
    await av.avisar(x.uid, "renta_revisa", { articulo: x.n, que: { es: `No contestaste a tiempo el daño de ${money(x.dmgC ?? 0)}; lo está revisando To'Latino. Todavía puedes contestar mientras no se decida.`, en: `You did not answer about the ${money(x.dmgC ?? 0)} damage in time; To'Latino is reviewing it. You can still answer until it is decided.` } }, hc(x));
    await av.avisarNegocio(x.biz, "biz_renta", { cliente: quien(x), que: { es: "no contestó el daño en 72 horas · lo revisa To'Latino", en: "did not answer about the damage in 72 hours · To'Latino is reviewing it" }, articulo: x.n }, hrefNeg(x));
  });
  // 4. Depósitos retenidos de más de 6 días y 20 horas (la tarjeta los suelta a los 7): se renuevan fuera de sesión.
  // 9t6 · Como una intención (lib/renovar-retencion.ts): «sin respuesta» no suelta la vieja ni avisa; se reintenta con la misma llave mientras se puede y
  // después se le pregunta a la pasarela. La vieja sigue retenida en el libro mientras la renovación va en camino (este paso la vuelve a recorrer); las que
  // ya se preguntaron hace menos de CADA_MIN esperan su turno sin tapar a las demás.
  const RR = await import("./renovar-retencion");
  const R = (await qAcceso<{ id: string }>({ sistema: "rentas" }, 
    `select p.id::text from payments p join rentals r on r.operation_id = p.operation_id join operations o on o.id = r.operation_id
      where ${W} and r.status in ('out', 'back') and r.settle_cents is null and p.kind = 'security' and p.status = 'held' and p.held_at < now() - make_interval(hours => ${RR.HORAS_RENOVAR}) and not ${YA_NO_SE_COBRA}
        and not exists (select 1 from hold_renewals h where h.payment_id = p.id and h.status in ('done', 'failed'))
        and not exists (select 1 from hold_renewals h join gateway_checks g on g.subject_kind = 'hold_renewals' and g.subject_id = h.id
                         where h.payment_id = p.id and h.status = 'pending' and g.at > now() - make_interval(mins => ${(await import("./consulta-pasarela")).CADA_MIN}))
      order by p.held_at limit 10`, A)).rows;
  // 9t9 · Antes el error de una renovación se tragaba (solo el registro): ahora la tarea sale fallida diciendo cuál.
  await B.cada(R, (p) => `deposito ${p.id}`, async (p) => {
    const x = await renovacionDeposito(p.id);
    if (x) await RR.renovarRetencion(x);
  });
  // 4b. S-70 · Una entrega deshecha con el depósito todavía retenido (Stripe no contestó): se sigue soltando. Y la que dice «devuelto» con un cobro que no ha vuelto: su estado se corrige.
  const Z = (await qAcceso<{ rid: string }>({ sistema: "rentas" }, `select r.id::text as rid from rentals r join operations o on o.id = r.operation_id
      where ($1::text is null or o.number = $1) and ($2::text is null or r.business_id = $2) and ($3::uuid is null or r.user_id = $3::uuid) and r.status in ('held', 'cancelled', 'expired') and (exists (select 1 from payments p where p.operation_id = r.operation_id and ${RETENIDO})
        or (o.details ? 'deshechas' and o.pay_status = 'refunded' and exists (select 1 from payments p where p.operation_id = r.operation_id and p.status in ('captured', 'partially_refunded')))) order by r.id limit 10`, [f.numero ?? null, f.negocio ?? null, f.userId ?? null])).rows;
  await B.cada(Z, (x) => `renta ${x.rid}`, async (x) => { await soltarDeshecho(x.rid); });
  // 5. Devueltas y sin nada pendiente: se cobra lo aprobado (una vez) y se suelta el resto. También lo que quedó a medias: una captura sin respuesta, u otro cobro en camino (S-86).
  // 9t6 · (Una renovación en camino no estorba: con el cierre fijado, la nueva, si salió, se suelta sola.)
  const L = (await qAcceso<{ rid: string }>({ sistema: "rentas" }, `select r.id::text as rid from rentals r join operations o on o.id = r.operation_id
      where ${W} and r.status = 'back' and not ${ABIERTA} and (exists (select 1 from payments p where p.operation_id = r.operation_id and p.kind = 'security' and p.status = 'held'
            and not exists (select 1 from hold_renewals h where h.payment_id = p.id and h.status in ('done', 'failed')))
        or (r.settle_cents is null and r.hold_lost_at is null and ${APROBADO} and not exists (select 1 from offsession_charges q where q.kind = 'renta' and q.ref_id = r.id::text and q.status = 'pending')))
        and not (coalesce(r.settle_cents, 0) > 0 and exists (select 1 from payments p where p.operation_id = o.id and p.status = 'held' and ${YA_NO_SE_COBRA})) order by r.back_at, r.id limit 20`, A)).rows;
  await B.cada(L, (x) => `renta ${x.rid}`, (x) => liquidarDeposito(x.rid));
  // 6. S-82 (24 dic) · Lo que se cobró de más y quedó sin devolver (cobros › repararRentasDeMas).
  if (!f.userId) await B.uno("de más", () => repararRentasDeMas({ negocio: f.negocio, numero: f.numero }));
  B.fin();
}
/* 26 nov (LAUNCH «el dinero dice lo que pasó» (i), Opus) · {que} de biz_renta cuando la renovación del depósito no salió: el motivo verdadero (el banco · no
   se pudo renovar) y lo que de verdad pasó con la retención vieja al soltarla (cobros › soltarSuelta): soltada · todavía en la tarjeta (el barrido la sigue
   soltando; el equipo tiene la alerta) · ya cobrada por Stripe (lo que capturó; sin cifra si no se sabe). */
function renovQue(m: import("./renovar-retencion").Motivo, s: Suelta, held: number): Bi {
  const base: Bi = m === "banco" ? { es: `el banco ya no deja retener el depósito de ${money(held)}`, en: `the bank no longer allows holding the ${money(held)} deposit` }
    : { es: `no se pudo renovar la retención del depósito de ${money(held)} (la tarjeta la suelta a los 7 días)`, en: `the hold on the ${money(held)} deposit could not be renewed (the card releases it after 7 days)` };
  if (s.e === "liberada") return m === "banco" ? base : { es: `${base.es}: ya no hay depósito retenido`, en: `${base.en}: there is no deposit held anymore` };
  if (s.e === "retenida") return { es: `${base.es}: ya no cuenta como depósito, pero la retención todavía no se soltó de su tarjeta; se sigue soltando sola y el equipo de To'Latino ya tiene el aviso`,
    en: `${base.en}: it no longer counts as a deposit, but the hold has not come off their card yet; it keeps being released automatically and the To'Latino team already has the alert` };
  const c: Bi = s.cobrado > 0 ? { es: ` (${money(s.cobrado)})`, en: ` (${money(s.cobrado)})` } : { es: "", en: "" };
  return { es: `${base.es}: al soltar la retención, Stripe ya la había cobrado${c.es} en su tarjeta; el equipo de To'Latino ya tiene el aviso y lo revisa con el cliente`,
    en: `${base.en}: when releasing the hold, Stripe had already charged it${c.en} to their card; the To'Latino team already has the alert and reviews it with the client` };
}
/* 9t6 · La renovación del depósito retenido (lib/renovar-retencion.ts), armada desde la base: la usan el paso 4 del barrido, el barrido central de las
   renovaciones, «Preguntar a Stripe ahora» y la decisión del equipo. Lo que ve el negocio dice el motivo verdadero: el banco dijo que no, o no se pudo
   renovar (Stripe no la tiene, o se soltó la que salió de más). Mientras va en camino no se le avisa nada a nadie. */
export async function renovacionDeposito(pago: string): Promise<import("./renovar-retencion").Renovar | null> {
  if (!ID.test(String(pago))) return null;
  const p = (await qAcceso<{ id: string; op: string; pi: string; held: number; pm: string | null; uid: string; biz: string; city: string; numero: string; n: Bi; cliente: string | null; rid: string; cta: string | null }>({ sistema: "rentas" }, 
    `select p.id::text, p.cuenta_cobro as cta, p.operation_id::text as op, p.stripe_payment_intent as pi, coalesce(p.held_cents, p.amount_cents) as held, r.payment_method as pm, r.user_id::text as uid, r.business_id as biz, r.id::text as rid,
            r.city_id as city, o.number as numero, r.item_name as n, nullif(u.first_name, '') as cliente
       from payments p join rentals r on r.operation_id = p.operation_id join operations o on o.id = r.operation_id join users u on u.id = r.user_id
      where p.id = $1::bigint and p.kind = 'security'`, [pago])).rows[0];
  if (!p) return null;
  const destino = p.cta ?? (await cuentaDe(db(), p.biz)); // 24 dic (1144) · la cuenta que recibió el depósito: un cambio de dueño no lo mueve ni lo suelta
  const href = { href: `/panel/${p.biz}/hoy?det=renta:${p.numero}`, ref: ["renta", p.numero] as [string, string] };
  return {
    // 29 nov (LAUNCH 9q «La renovación del depósito de una renta no toma el candado de los cobros») · renta: la renovación se anota con la renta tomada y el
    // candado de sus cobros, y lee la tarjeta bajo él (renovar-retencion › anotar), como el cambio de tarjeta y «La devolvió»: pm aquí es solo lo leído antes.
    kind: "renta", pago: p.id, pi: p.pi, op: p.op, negocio: p.biz, ciudad: p.city, uid: p.uid, monto: p.held, fee: 0, destino, pm: p.pm, idem: `renta-renov-${p.id}`, renta: p.rid,
    meta: { rental: p.numero, business_id: p.biz, kind: "security" },
    nueva: async (c, r) => {
      if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "rentas" }); // Seguridad · S-02 (0471)
      const id = (await c.query<{ id: string }>(
        `insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method, renewed_from)
         values ($1::bigint, $2, $3, $4, 'security', $5, 'card', $6, $7, $7, 0, 'held', coalesce($8, (select v.card_brand from payments v where v.id = $12::bigint)),
                 coalesce($9, (select v.card_last4 from payments v where v.id = $12::bigint)), now(), $10, $11, $12::bigint) returning id::text`,
        // La marca y los últimos 4: los que dio la pasarela; cerrada por la consulta no los trae, y es la misma tarjeta que el depósito viejo.
        // 29 nov · La tarjeta con la que se renovó: la que se leyó bajo el candado (r.pm); cerrada por la consulta no la trae, y es la de la renta (no cambia
        // mientras la renovación va en camino: rentaCliente › «camino»).
        [p.op, p.uid, p.biz, p.city, await seqDe(c, p.op, "security"), r.pi, p.held, r.marca, r.l4, r.pi.startsWith("pi_sim_"), r.pm ?? (await c.query<{ pm: string | null }>(`select payment_method as pm from rentals where id = $1::bigint`, [p.rid])).rows[0]?.pm ?? p.pm, p.id])).rows[0]!.id;
      await ev(c, p.op, "hold_renewed", "system", null, { es: `Se renovó el depósito de ${money(p.held)}`, en: `The ${money(p.held)} deposit was renewed` });
      return id;
    },
    fallo: async (c, m) => ev(c, p.op, "hold_failed", "system", null, m === "banco" ? { es: `El depósito de ${money(p.held)} no se pudo renovar: el banco no dejó`, en: `The ${money(p.held)} deposit could not be renewed: the bank declined` }
      : { es: `El depósito de ${money(p.held)} no se pudo renovar`, en: `The ${money(p.held)} deposit could not be renewed` }).then(() => sinRetencion(c, p.rid)),
    // 26 nov (LAUNCH «el dinero dice lo que pasó» (i), Opus) · «ya no hay depósito retenido» solo si Stripe soltó la vieja (s: lo que contestó); si no la
    // soltó, o ya la había cobrado, el negocio lo lee así (con lo que Stripe capturó, nunca con lo retenido como si se hubiera cobrado).
    avisar: async (m, s) => { await (await import("./avisos")).avisarNegocio(p.biz, "biz_renta", { cliente: p.cliente ?? { es: "Cliente", en: "Customer" }, articulo: p.n, que: soloCobros(renovQue(m, s, p.held), { es: "su depósito cambió · habla con quien lleva Cobros", en: "their deposit changed · talk to whoever handles Payments" }) }, href); },
  };
}
