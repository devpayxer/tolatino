import "server-only";
import { auditar, type Staff } from "./admin";
import { esBajoPisoCobrarAhora, pctBp, pideConfirmar, usd, type CambioPrecio } from "./dinero-comun";
import { db, tx } from "./db";
import { puntoDelRepartidor } from "./ruta";
import { rutaServidor, puntoValido, type Punto } from "./ruta-servidor";

/* 9w-1 · Tarifas de los repartidores independientes y la cotización (decisiones AZ y BA; plan repartidor-envios-mandao.md §2.3; migración 0268).
   - La tarifa es por ciudad y versionada: vale la última con effective_from <= ahora. Un cambio es una fila NUEVA con su motivo (obligatorio) y su
     AuditEntry; nada se edita ni se borra (la base lo impone: guardianes tarifaSoloInsercion y tarifaConMotivo). Las zonas y las horas pico cuelgan de
     su versión: una tarifa nueva copia las de la anterior salvo que traiga las suyas.
   - Cotizar: el servidor mide la ruta (lib/ruta-servidor.ts, OSRM propio) y la base hace la cuenta y guarda la fila (cotizar_tramo → cotizacion_calcular,
     0268). Lo que se cobra y lo que se paga sale de esa fila; una tarifa nueva no la mueve (guardián cotizacionManda). La distancia NUNCA llega del
     cliente: cotizar() recibe puntos, no millas (guardián millasDelServidor).
   - Quién cambia una tarifa: el equipo con «Planes › aprobar» (las comisiones viven ahí) en una ciudad suya. Sin pantalla todavía (Super Admin › Tarifas
     es 9w-9). */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });

export type ValoresTarifa = {
  base_cents: number; per_mile_cents: number; per_minute_on: boolean; per_minute_cents: number; floor_cents: number;
  peak_on: boolean; peak_cents: number; zone_on: boolean; rain_cents: number;
  fee_cents: number; fee_miles: number; fee_extra_cents: number; service_bp: number; service_min_cents: number;
  max_miles: number; accept_seconds: number; search_minutes: number; quote_ttl_minutes: number;
  envio_fee_cents: number; mandao_fee_cents: number; cancel_cents: number;
  cashout_fixed_cents: number; cashout_threshold_cents: number; cashout_bp: number; cashout_min_cents: number; cashout_per_day: number;
};
// Los campos y sus límites (los mismos CHECK de la base; aquí para decirlo en palabras antes de llegar a ella).
const CAMPOS: [keyof ValoresTarifa, "int" | "dec" | "bool", number, number][] = [
  ["base_cents", "int", 0, 5000], ["per_mile_cents", "int", 0, 1000], ["per_minute_on", "bool", 0, 1], ["per_minute_cents", "int", 0, 500], ["floor_cents", "int", 0, 5000],
  ["peak_on", "bool", 0, 1], ["peak_cents", "int", 0, 2000], ["zone_on", "bool", 0, 1], ["rain_cents", "int", 0, 2000],
  ["fee_cents", "int", 0, 5000], ["fee_miles", "dec", 0, 50], ["fee_extra_cents", "int", 0, 1000], ["service_bp", "int", 0, 3000], ["service_min_cents", "int", 0, 2000],
  ["max_miles", "dec", 0.5, 50], ["accept_seconds", "int", 10, 120], ["search_minutes", "int", 1, 120], ["quote_ttl_minutes", "int", 1, 1440],
  ["envio_fee_cents", "int", 0, 2000], ["mandao_fee_cents", "int", 0, 2000], ["cancel_cents", "int", 0, 2000],
  ["cashout_fixed_cents", "int", 0, 1000], ["cashout_threshold_cents", "int", 0, 100000], ["cashout_bp", "int", 0, 1000], ["cashout_min_cents", "int", 0, 10000], ["cashout_per_day", "int", 0, 10],
];
const COLS = CAMPOS.map(([k]) => k);
/* Las columnas de la tarifa para un select (texto fijo, para que la comprobación de consultas lo prepare; el guardián simuladorEsLaCotizacion y la prueba lo cotejan con CAMPOS). */
const COLS_SQL = `r.base_cents, r.per_mile_cents, r.per_minute_on, r.per_minute_cents, r.floor_cents, r.peak_on, r.peak_cents, r.zone_on, r.rain_cents, r.fee_cents, r.fee_miles::float8 as fee_miles, r.fee_extra_cents, r.service_bp, r.service_min_cents, r.max_miles::float8 as max_miles, r.accept_seconds, r.search_minutes, r.quote_ttl_minutes, r.envio_fee_cents, r.mandao_fee_cents, r.cancel_cents, r.cashout_fixed_cents, r.cashout_threshold_cents, r.cashout_bp, r.cashout_min_cents, r.cashout_per_day`;

/* 9w-9 · Los valores de una tarifa, uno por uno (la misma regla para guardar y para simular: lo que se simula es lo que se podría guardar). */
function valorMalo(v: ValoresTarifa) {
  for (const [k, t, a, b] of CAMPOS) {
    const x = v?.[k] as unknown;
    if (t === "bool" ? typeof x !== "boolean" : typeof x !== "number" || !Number.isFinite(x) || x < a || x > b || (t === "int" && !Number.isInteger(x)) || (t === "dec" && Math.round(x * 10) !== x * 10))
      return no(`El valor de «${k}» no es válido.`, `The value for “${k}” is not valid.`);
  }
  return null;
}
/* Los campos y sus límites, para que la pantalla no ofrezca lo que el servidor rechaza (el servidor los vuelve a exigir). */
export const LIMITES_TARIFA: Record<string, { tipo: "int" | "dec" | "bool"; min: number; max: number }> = Object.fromEntries(CAMPOS.map(([k, tipo, min, max]) => [k, { tipo, min, max }]));

/* 9w-9 · Una hora pico que cruza la medianoche (10 PM–2 AM) no cabe en una fila (la base exige ends > starts): se parte en dos ventanas, la de la noche
   hasta las 24:00 del día y la de la madrugada desde las 00:00 del día siguiente. Sin migración: '24:00' es una hora válida de `time`, y la cotización
   mira `hora < ends`, así que cubre hasta el último segundo. Un «hasta» igual a «desde» no es una ventana. */
export const HORA_PICO = /^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/;
export function partirPico(p: Pico): Pico[] {
  if (!Array.isArray(p?.dias) || !HORA_PICO.test(String(p?.desde)) || !HORA_PICO.test(String(p?.hasta)) || p.hasta >= p.desde) return [p];
  const noche: Pico = { dias: p.dias, desde: p.desde, hasta: "24:00" };
  if (p.hasta === "00:00") return [noche];
  return [noche, { dias: [...new Set(p.dias.map((d) => (d + 1) % 7))].sort((a, b) => a - b), desde: "00:00", hasta: p.hasta }];
}
/* Lo contrario, para enseñarla: la ventana que acaba a las 24:00 y la que empieza a las 00:00 del día siguiente vuelven a ser una («22:00–02:00»). */
export function unirPicos(picos: Pico[]): (Pico & { cruza: boolean })[] {
  const usados = new Set<number>(), fuera: (Pico & { cruza: boolean })[] = [];
  picos.forEach((n, i) => {
    if (n.hasta !== "24:00" || usados.has(i)) return;
    const sig = [...new Set(n.dias.map((d) => (d + 1) % 7))].sort((a, b) => a - b).join();
    const j = picos.findIndex((m, k) => k !== i && !usados.has(k) && m.desde === "00:00" && [...m.dias].sort((a, b) => a - b).join() === sig);
    if (j < 0) return;
    usados.add(i); usados.add(j); fuera.push({ dias: n.dias, desde: n.desde, hasta: picos[j]!.hasta, cruza: true });
  });
  return [...picos.filter((_, i) => !usados.has(i)).map((p) => ({ ...p, cruza: false })), ...fuera];
}

export type Tarifa = ValoresTarifa & { id: string; ciudad: string; desde: string; motivo: string };
export async function tarifaVigente(ciudad: string): Promise<Tarifa | null> {
  return (await db().query<Tarifa>(
    `select r.id::text, r.city_id as ciudad, to_char(r.effective_from at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as desde, r.reason as motivo,
            r.base_cents, r.per_mile_cents, r.per_minute_on, r.per_minute_cents, r.floor_cents, r.peak_on, r.peak_cents, r.zone_on, r.rain_cents, r.fee_cents, r.fee_miles::float8 as fee_miles, r.fee_extra_cents, r.service_bp, r.service_min_cents, r.max_miles::float8 as max_miles, r.accept_seconds, r.search_minutes, r.quote_ttl_minutes, r.envio_fee_cents, r.mandao_fee_cents, r.cancel_cents, r.cashout_fixed_cents, r.cashout_threshold_cents, r.cashout_bp, r.cashout_min_cents, r.cashout_per_day
       from delivery_rates r where r.city_id = $1 and r.effective_from <= now() and not exists (select 1 from delivery_rate_voids v where v.rate_id = r.id) order by r.effective_from desc, r.id desc limit 1`, [ciudad])).rows[0] ?? null;
}

export type Zona = { nombre: string; extraCents: number; poligono: Punto[] };
export type Pico = { dias: number[]; desde: string; hasta: string };
/* La última versión de la tarifa de la ciudad, contando las programadas a futuro (la que la pantalla enseña y desde la que se edita). */
export async function ultimaTarifa(ciudad: string): Promise<string | null> {
  return (await db().query<{ id: string }>(`select r.id::text from delivery_rates r where r.city_id = $1 and not exists (select 1 from delivery_rate_voids v where v.rate_id = r.id) order by r.id desc limit 1`, [ciudad])).rows[0]?.id ?? null;
}

/* Una tarifa nueva para la ciudad (vale desde ahora o desde `desde`, que no puede ser pasado). zonas/picos = null: copia las de la última versión.
   `vista`: la última versión que vio quien la cambia (ultimaTarifa; null si la ciudad no tenía). Con el candado de la ciudad, dos cambios a la vez no
   se pisan: si entretanto entró otra versión (también una programada a futuro), este no entra y se le pide volver a abrirla. */
export async function nuevaTarifa(s: Staff, ciudad: string, v: ValoresTarifa, motivo: string, vista: string | null, o: { desde?: string | null; aPartirDe?: string | null; zonas?: Zona[] | null; picos?: Pico[] | null; zonaExtraCents?: number | null; confirmado?: CambioPrecio[] | null } = {}):
  Promise<{ ok: true; id: string } | { ok: false; msg: Bi; confirma?: CambioPrecio[] }> {
  if (!s.puede("plan", "aprobar")) return no("No tienes permiso para cambiar tarifas.", "You don't have permission to change rates.");
  if (s.cities.length && !s.cities.includes(ciudad)) return no("Esa ciudad no es tuya.", "That city isn't yours.");
  const m = String(motivo ?? "").replace(/\s+/g, " ").trim();
  if (m.length < 3 || m.length > 200) return no("Escribe por qué cambia la tarifa (de 3 a 200 letras).", "Write why the rate changes (3 to 200 characters).");
  const malo = valorMalo(v);
  if (malo) return malo;
  // 10 dic (W4, LAUNCH «a partir de con el reloj de Node») · Si la fecha es pasada o lejana lo dice el reloj de la BASE (now()), dentro de la transacción: el de Node
  // puede ir adelantado o atrasado y dejaría pasar una fecha pasada (o rechazar una buena). Aquí solo se mira que sea una fecha.
  const desde = o.desde ? new Date(o.desde) : null;
  if (desde && Number.isNaN(desde.getTime())) return no("La fecha de inicio no es una fecha válida.", "The start date is not a valid date.");
  if (o.aPartirDe != null && !/^\d{1,18}$/.test(String(o.aPartirDe))) return no("Esa tarifa programada no existe.", "That scheduled rate doesn't exist.");
  for (const z of o.zonas ?? []) {
    const n = String(z?.nombre ?? "").trim();
    if (n.length < 2 || n.length > 40 || !Number.isInteger(z?.extraCents) || z.extraCents < 0 || z.extraCents > 2000 || !Array.isArray(z?.poligono) || z.poligono.length < 3 || z.poligono.length > 200 || !z.poligono.every(puntoValido))
      return no("Una zona no es válida.", "A zone is not valid.");
  }
  const picos = o.picos ? o.picos.flatMap(partirPico) : null;
  for (const p of picos ?? []) {
    if (!Array.isArray(p?.dias) || !p.dias.length || p.dias.length > 7 || !p.dias.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) || !HORA_PICO.test(String(p?.desde)) || !HORA_PICO.test(String(p?.hasta)) || p.hasta <= p.desde)
      return no("Una hora pico no es válida.", "A peak window is not valid.");
  }
  // Dos ventanas del mismo día que se pisan se enseñarían mal (unirPicos las emparejaría con la noche equivocada): no se guardan.
  for (const [i, a] of (picos ?? []).entries()) for (const b of (picos ?? []).slice(i + 1))
    if (a.dias.some((d) => b.dias.includes(d)) && a.desde < b.hasta && b.desde < a.hasta) return no("Dos horas pico se pisan el mismo día.", "Two peak windows overlap on the same day.");
  if (o.zonaExtraCents != null && (!Number.isInteger(o.zonaExtraCents) || o.zonaExtraCents < 0 || o.zonaExtraCents > 2000)) return no("El extra de la zona no es válido.", "The zone extra is not valid.");
  return tx(async (c) => {
    const cerrada = await ciudadCerrada(c, ciudad);
    if (cerrada) return cerrada;
    await c.query(`select pg_advisory_xact_lock(hashtext('tarifa:' || $1))`, [ciudad]);
    const antes = (await c.query<{ id: string } & Record<string, number>>(`select r.id::text, r.cashout_fixed_cents, r.cashout_threshold_cents, r.cashout_bp, r.cashout_min_cents, r.cashout_per_day from delivery_rates r where r.city_id = $1 and not exists (select 1 from delivery_rate_voids v where v.rate_id = r.id) order by r.id desc limit 1`, [ciudad])).rows[0] ?? null;
    if ((antes?.id ?? null) !== (vista ?? null)) return no("Alguien cambió esta tarifa mientras la editabas. Vuelve a abrirla para ver la nueva.", "Someone changed this rate while you were editing it. Open it again to see the new one.");
    // Cada zona debe ser un polígono válido para PostGIS (sin cruzarse): se dice aquí, antes de escribir (la excepción de la base sería un 500).
    for (const z of o.zonas ?? []) {
      const anillo = [...z.poligono, z.poligono[0]!].map((p) => `${p.lng} ${p.lat}`).join(", ");
      let valida = false;
      try { valida = (await c.query<{ v: boolean }>(`select coalesce(st_isvalid(st_geomfromtext($1, 4326)), false) as v`, [`POLYGON((${anillo}))`])).rows[0]?.v === true; } catch { valida = false; }
      if (!valida) return no("Una zona no es válida.", "A zone is not valid.");
    }
    // Con el reloj de la base: ni pasada, ni a más de 90 días (lo mismo exige la base: delivery_rates_tope; una fecha tecleada mal congelaría la ciudad). Guardián tarifaConMotivo (el reloj de la base, sin Date.now). «lejos» se compara con now(), como delivery_rates_tope (created_at = now()); «pasada» con clock_timestamp().
    if (desde) {
      const f = (await c.query<{ pasada: boolean; lejos: boolean }>(`select $1::timestamptz < clock_timestamp() as pasada, $1::timestamptz > now() + make_interval(days => $2::int) as lejos`, [desde.toISOString(), TOPE_DIAS])).rows[0]!;
      if (f.pasada) return no("La fecha de inicio no puede ser pasada.", "The start date can't be in the past.");
      if (f.lejos) return no(`La fecha de inicio puede ser como mucho en ${TOPE_DIAS} días.`, `The start date can be at most ${TOPE_DIAS} days ahead.`);
    }
    // Una tarifa nueva nunca empieza antes que una ya programada (la vigente es la de effective_from más reciente: quedaría tapada sin avisar).
    const prog = (await c.query<{ cuando: string | null }>(
      `select to_char(max(r.effective_from) at time zone coalesce(min(ci.timezone), 'America/New_York'), 'YYYY-MM-DD HH24:MI') as cuando
         from delivery_rates r join cities ci on ci.id = r.city_id where r.city_id = $1 and not exists (select 1 from delivery_rate_voids v where v.rate_id = r.id) having coalesce((select r2.effective_from from delivery_rates r2 where r2.id = $3::bigint and r2.city_id = $1), $2::timestamptz, now()) < max(r.effective_from)`,
      [ciudad, desde ? desde.toISOString() : null, o.aPartirDe ?? null])).rows[0];
    if (prog?.cuando) return no(`Hay una tarifa programada para el ${prog.cuando}; cámbiala a partir de esa fecha.`, `There is a rate scheduled for ${prog.cuando}; change it from that date on.`);
    // Todo se comprueba ANTES de escribir: un `return no(...)` después del insert confirmaría media tarifa (tx solo deshace con una excepción). Guardián trianguloSinMediasTarifas.
    if (antes && !s.puede("tx", "aprobar") && CASHOUT.some((k) => Number(antes[k]) !== Number(v[k]))) return no("Los montos de «Cobrar ahora» también piden «Transacciones › aprobar».", "The “Cash out now” amounts also need “Transactions › approve”.");
    // Decisión BJ (0317) · «Cobrar ahora» nunca da pérdida: el piso lo da la base (cobrar_ahora_piso, con el costo del pago al momento de Configuración ›
    // Dinero) y su trigger delivery_rates_sin_perdida lo vuelve a exigir; aquí se dice en palabras. Con 0 veces al día no hay pago al momento: no hay piso.
    // Guardián cobrarAhoraSinPerdida.
    // El candado del piso, compartido (como el trigger): entre esta pregunta y el insert nadie cambia el costo en Configuración (lo toma exclusivo).
    await c.query(`select pg_advisory_xact_lock_shared(hashtext('cobrar_ahora_piso'))`);
    const piso = (await c.query<{ fijo_min: number; bp_min: number }>(`select fijo_min, bp_min from cobrar_ahora_piso($1::integer, $2::integer)`, [v.cashout_threshold_cents, v.cashout_min_cents])).rows[0]!;
    if (v.cashout_per_day > 0 && (v.cashout_fixed_cents < piso.fijo_min || v.cashout_bp < piso.bp_min)) return noTarifaBajoPiso(piso);
    let aPartir: string | null = null;
    if (o.aPartirDe != null) {
      const pr = (await c.query<{ vigor: boolean }>(`select r.effective_from <= now() as vigor from delivery_rates r where r.id = $1::bigint and r.city_id = $2 and not exists (select 1 from delivery_rate_voids v where v.rate_id = r.id)`, [o.aPartirDe, ciudad])).rows[0];
      if (!pr) return no("Esa tarifa programada no existe o ya se anuló.", "That scheduled rate doesn't exist or was already canceled.");
      if (pr.vigor) return no("La tarifa programada ya entró en vigor: vuelve a abrir la pantalla.", "The scheduled rate already took effect: open the screen again.");
      aPartir = o.aPartirDe;
    }
    const nZonas = antes ? ((await c.query(`select 1 from delivery_rate_zones where rate_id = $1::bigint`, [antes.id])).rowCount ?? 0) : 0;
    // El extra de la zona (si la pantalla lo cambió) solo vale con UNA zona: con varias, cuál de ellas es ambiguo y esta pantalla no las edita.
    if (!o.zonas && o.zonaExtraCents != null && nZonas !== 1) return no("Solo se cambia el extra cuando la ciudad tiene una sola zona.", "The extra can only change when the city has a single zone.");
    const zAntes = antes ? (await c.query<{ nombre: string; extra: number }>(`select z.name as nombre, z.extra_cents as extra from delivery_rate_zones z where z.rate_id = $1::bigint order by z.id`, [antes.id])).rows : [];
    // Un monto ya guardado que cambia diez veces o más se confirma (la pantalla manda `confirmado`, aunque sea null): los de la tarifa y el extra de cada zona.
    const era = antes && o.confirmado !== undefined ? (await c.query<Record<string, number>>(`select ${COLS_SQL} from delivery_rates r where r.id = $1::bigint`, [antes.id])).rows[0] : null;
    const pide = !era ? null : pideConfirmar([...CAMPOS.filter(([k]) => k.endsWith("_cents")).map(([k]) => ({ campo: k as string, antes: era[k], ahora: Number(v[k]) })),
      ...(o.zonas ?? []).map((z) => ({ campo: `zona:${z.nombre.trim()}`, nombre: { es: z.nombre.trim(), en: z.nombre.trim() }, antes: zAntes.find((y) => y.nombre === z.nombre.trim())?.extra, ahora: z.extraCents })),
      ...(!o.zonas && o.zonaExtraCents != null && zAntes[0] ? [{ campo: "zona", nombre: { es: "Extra de zona", en: "Zone extra" }, antes: zAntes[0].extra, ahora: o.zonaExtraCents }] : [])], o.confirmado);
    if (pide) return { ok: false as const, msg: pide.mensaje, confirma: pide.confirma };
    const pAntes = antes ? (await c.query<{ dias: number[]; desde: string; hasta: string }>(`select k.days::int[] as dias, to_char(k.starts, 'HH24:MI') as desde, case when k.ends = time '24:00' then '24:00' else to_char(k.ends, 'HH24:MI') end as hasta from delivery_rate_peaks k where k.rate_id = $1::bigint order by k.id`, [antes.id])).rows : [];
    const id = (await c.query<{ id: string }>(
      `insert into delivery_rates (city_id, effective_from, base_cents, per_mile_cents, per_minute_on, per_minute_cents, floor_cents, peak_on, peak_cents, zone_on, rain_cents, fee_cents, fee_miles, fee_extra_cents, service_bp, service_min_cents, max_miles, accept_seconds, search_minutes, quote_ttl_minutes, envio_fee_cents, mandao_fee_cents, cancel_cents, cashout_fixed_cents, cashout_threshold_cents, cashout_bp, cashout_min_cents, cashout_per_day,
                                   created_by, reason)
       values ($1, coalesce((select r2.effective_from from delivery_rates r2 where r2.id = $31::bigint and r2.city_id = $1), $2::timestamptz, now()), $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29::uuid, $30) returning id::text`,
      [ciudad, desde ? desde.toISOString() : null, ...COLS.map((k) => v[k]), s.id, m, aPartir])).rows[0]!.id;
    if (o.zonas) {
      for (const z of o.zonas) {
        const anillo = [...z.poligono, z.poligono[0]!].map((p) => `${p.lng} ${p.lat}`).join(", ");
        await c.query(`insert into delivery_rate_zones (rate_id, name, extra_cents, area) values ($1::bigint, $2, $3, st_geogfromtext($4))`, [id, z.nombre.trim(), z.extraCents, `SRID=4326;POLYGON((${anillo}))`]);
      }
    } else if (antes) {
      await c.query(`insert into delivery_rate_zones (rate_id, name, extra_cents, area) select $1::bigint, z.name, coalesce($3::integer, z.extra_cents), z.area from delivery_rate_zones z where z.rate_id = $2::bigint order by z.id`, [id, antes.id, o.zonaExtraCents ?? null]);
    }
    if (picos) {
      for (const p of picos) await c.query(`insert into delivery_rate_peaks (rate_id, days, starts, ends) values ($1::bigint, $2::smallint[], $3::time, $4::time)`, [id, p.dias, p.desde, p.hasta]);
    } else if (antes) await c.query(`insert into delivery_rate_peaks (rate_id, days, starts, ends) select $1::bigint, k.days, k.starts, k.ends from delivery_rate_peaks k where k.rate_id = $2::bigint order by k.id`, [id, antes.id]);
    await auditar(c, { actor: s.id, action: "reparto.tarifa.nueva", targetKind: "delivery_rate", targetId: id, city: ciudad, before: antes ? { tarifa: antes.id, zonas: zAntes, picos: pAntes } : undefined,
      after: { tarifa: id, ...v, desde: desde?.toISOString() ?? null, ...(aPartir ? { aPartirDe: aPartir } : {}),
        zonas: o.zonas ? o.zonas.map((z) => ({ nombre: z.nombre.trim(), extra: z.extraCents })) : zAntes.map((z) => ({ ...z, extra: o.zonaExtraCents ?? z.extra })), picos: picos ?? pAntes }, reason: m });
    return { ok: true as const, id };
  }).catch(async (e: unknown) => {
    // La base lo vuelve a exigir (delivery_rates_sin_perdida): si su «no» llega igual, se dice con las mismas palabras, no como un error.
    if (!esBajoPisoCobrarAhora(e)) throw e;
    return noTarifaBajoPiso((await db().query<{ fijo_min: number; bp_min: number }>(`select fijo_min, bp_min from cobrar_ahora_piso($1::integer, $2::integer)`, [v.cashout_threshold_cents, v.cashout_min_cents])).rows[0]!);
  });
}

/* BJ · El «no» de una tarifa con pérdida en «Cobrar ahora», con el piso que da la base (cobrar_ahora_piso). */
function noTarifaBajoPiso(piso: { fijo_min: number; bp_min: number }) {
  const fijo = usd(piso.fijo_min), pct = pctBp(piso.bp_min), noCabe = piso.fijo_min > 1000 || piso.bp_min > 1000;
  return no(`Con esos montos, «Cobrar ahora» le costaría a To'Latino más de lo que cobra (cada pago al momento tiene su costo en Stripe). Con este umbral, el cargo fijo tiene que ser al menos ${fijo} y el cargo después del umbral al menos ${pct}.${noCabe ? " Eso no cabe en la tarifa: cambia el umbral o pon «Veces al día» en 0." : ""}`,
    `With these amounts, “Cash out now” would cost To'Latino more than it charges (each instant payout has its cost in Stripe). With this threshold, the flat fee must be at least ${fijo} and the fee past the threshold at least ${pct}.${noCabe ? " That does not fit in the rate: change the threshold or set “Times per day” to 0." : ""}`);
}

const TOPE_DIAS = 90;
/* Las horas del mal tiempo: un entero de 1 o 2 cifras TAL CUAL («.5», «-3», «1h», vacío o con espacios dentro no se interpretan ni se limpian). null si no sirve. */
export const horasValidas = (h: unknown): number | null => (typeof h === "string" && /^\d{1,2}$/.test(h.trim()) ? Number(h.trim()) : null);
const CASHOUT = ["cashout_fixed_cents", "cashout_threshold_cents", "cashout_bp", "cashout_min_cents", "cashout_per_day"] as const;

/* Ciudad sin abrir: su tarifa no se edita (la semilla y el alta de la ciudad la ponen; aquí solo cambia una ciudad abierta o en beta: una ciudad en beta ya
   recibe a sus invitados y su tarifa se afina antes de abrir). Lo piden nuevaTarifa, anularTarifa y malTiempo: el servidor, no solo la pantalla. */
async function ciudadCerrada(c: { query: (q: string, p: unknown[]) => Promise<{ rows: { status: string }[] }> }, ciudad: string): Promise<{ ok: false; msg: Bi } | null> {
  const a = (await c.query(`select status from cities where id = $1`, [ciudad])).rows[0];
  if (!a) return no("Esa ciudad no existe.", "That city doesn't exist.");
  if (a.status !== "on" && a.status !== "beta") return no("Esa ciudad todavía no está abierta: su tarifa no se edita.", "That city isn't open yet: its rate can't be edited.");
  return null;
}

/* Anular una tarifa PROGRAMADA (que todavía no entró en vigor), sin editarla: un registro con quién y motivo (delivery_rate_voids) y su auditoría. La
   anulada no cuenta nunca (ni vigente, ni última, ni programada). Una que ya entró en vigor no se anula: se cambia con una tarifa nueva. */
export async function anularTarifa(s: Staff, ciudad: string, id: string, motivo: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!s.puede("plan", "aprobar")) return no("No tienes permiso para cambiar tarifas.", "You don't have permission to change rates.");
  if (s.cities.length && !s.cities.includes(ciudad)) return no("Esa ciudad no es tuya.", "That city isn't yours.");
  const m = String(motivo ?? "").replace(/\s+/g, " ").trim();
  if (m.length < 3 || m.length > 200) return no("Escribe por qué se anula (de 3 a 200 letras).", "Write why it is canceled (3 to 200 characters).");
  if (!/^\d{1,18}$/.test(String(id))) return no("Esa tarifa no existe.", "That rate doesn't exist.");
  return tx(async (c) => {
    const cerrada = await ciudadCerrada(c, ciudad);
    if (cerrada) return cerrada;
    await c.query(`select pg_advisory_xact_lock(hashtext('tarifa:' || $1))`, [ciudad]);
    const r = (await c.query<{ ya: boolean; vigor: boolean }>(
      `select exists (select 1 from delivery_rate_voids v where v.rate_id = r.id) as ya, r.effective_from <= clock_timestamp() + interval '1 minute' as vigor from delivery_rates r where r.id = $1::bigint and r.city_id = $2`,
      [id, ciudad])).rows[0];
    if (!r || r.ya) return no("Esa tarifa no existe o ya estaba anulada.", "That rate doesn't exist or was already canceled.");
    if (r.vigor) return no("Esa tarifa ya entró en vigor o entra en menos de un minuto: no se anula, se cambia con una nueva.", "That rate is already in effect or starts in less than a minute: it can't be canceled, change it with a new one.");
    // BJ (0317) · Si esta tapa a otra programada para el mismo instante, al anularla vuelve a mandar la otra: no puede quedar con pérdida en «Cobrar
    // ahora». La base lo exige igual (delivery_rate_voids_sin_perdida, con el mismo candado). Guardián cobrarAhoraSinPerdida.
    await c.query(`select pg_advisory_xact_lock_shared(hashtext('cobrar_ahora_piso'))`);
    const vuelve = await vuelveBajoPiso(c, id);
    if (vuelve) return noAnularBajoPiso(vuelve);
    await c.query(`insert into delivery_rate_voids (rate_id, city_id, created_by, reason) values ($1::bigint, $2, $3::uuid, $4)`, [id, ciudad, s.id, m]);
    await auditar(c, { actor: s.id, action: "reparto.tarifa.anulada", targetKind: "delivery_rate", targetId: id, city: ciudad, after: { anulada: id }, reason: m });
    return { ok: true as const };
  }).catch(async (e: unknown) => {
    if (!esBajoPisoCobrarAhora(e)) throw e;
    const vuelve = await vuelveBajoPiso(db(), id);
    return vuelve ? noAnularBajoPiso(vuelve)
      : no("Si se anula, «Cobrar ahora» daría pérdida en una tarifa de esta ciudad. Vuelve a abrir la pantalla e inténtalo otra vez.", "If it is canceled, “Cash out now” would lose money on a rate in this city. Open the screen again and try again.");
  });
}

/* La tarifa que volvería a mandar al anular `id` (la anterior programada para el MISMO instante que ninguna otra tapa) si queda bajo el piso de hoy, con
   ese piso. Null si no vuelve ninguna o la que vuelve cubre el costo (o no tiene «Cobrar ahora»). */
async function vuelveBajoPiso(c: import("pg").Pool | import("pg").PoolClient, id: string): Promise<{ nombre: string; fijo_min: number; bp_min: number } | null> {
  return (await c.query<{ nombre: string; fijo_min: number; bp_min: number }>(
    `select ci.name as nombre, p.fijo_min, p.bp_min
       from delivery_rates r
       join lateral (select y.* from delivery_rates y where y.city_id = r.city_id and y.effective_from = r.effective_from and y.id < r.id
                        and not exists (select 1 from delivery_rate_voids x where x.rate_id = y.id) order by y.id desc limit 1) a on true
       join cities ci on ci.id = a.city_id
       cross join lateral cobrar_ahora_piso(a.cashout_threshold_cents, a.cashout_min_cents) p
      where r.id = $1::bigint and not exists (select 1 from delivery_rate_voids v where v.rate_id = r.id) and a.cashout_per_day > 0 and (a.cashout_fixed_cents < p.fijo_min or a.cashout_bp < p.bp_min)
        and not exists (select 1 from delivery_rates z where z.city_id = r.city_id and z.effective_from = r.effective_from and z.id > r.id
                           and not exists (select 1 from delivery_rate_voids x where x.rate_id = z.id))`, [id])).rows[0] ?? null;
}
function noAnularBajoPiso(b: { nombre: string; fijo_min: number; bp_min: number }) {
  const fijo = usd(b.fijo_min), pct = pctBp(b.bp_min);
  return no(`Si se anula, vuelve a mandar otra tarifa de ${b.nombre} programada para la misma hora, y con ella «Cobrar ahora» daría pérdida (el cargo fijo tiene que ser al menos ${fijo} y el cargo después del umbral al menos ${pct}). Deja esta tarifa o programa antes una nueva para esa hora.`,
    `If it is canceled, another ${b.nombre} rate scheduled for the same time takes over again, and with it “Cash out now” would lose money (the flat fee must be at least ${fijo} and the fee past the threshold at least ${pct}). Keep this rate or first schedule a new one for that time.`);
}

/* «Mal tiempo» por ciudad: prenderlo exige hora de fin (hasta 24 h); apagarlo antes, una fila nueva. Con motivo y auditoría. */
export async function malTiempo(s: Staff, ciudad: string, prender: boolean, horas: number, motivo: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!s.puede("plan", "aprobar")) return no("No tienes permiso para cambiar tarifas.", "You don't have permission to change rates.");
  if (s.cities.length && !s.cities.includes(ciudad)) return no("Esa ciudad no es tuya.", "That city isn't yours.");
  const m = String(motivo ?? "").replace(/\s+/g, " ").trim();
  if (m.length < 3 || m.length > 200) return no("Escribe el motivo (de 3 a 200 letras).", "Write the reason (3 to 200 characters).");
  if (prender && !(Number.isInteger(horas) && horas >= 1 && horas <= 24)) return no("Di hasta cuándo: de 1 a 24 horas.", "Say until when: 1 to 24 hours.");
  return tx(async (c) => {
    // 10 dic (W4) · APAGAR se puede siempre: con la ciudad cerrada después de prender el mal tiempo, el extra seguiría 24 h sin poder quitarse. Solo prender mira que esté abierta.
    const cerrada = prender ? await ciudadCerrada(c, ciudad) : null;
    if (cerrada) return cerrada;
    if (!prender) {
      if (!(await c.query(`select 1 from cities where id = $1`, [ciudad])).rowCount) return no("Esa ciudad no existe.", "That city doesn't exist.");
      await c.query(`select pg_advisory_xact_lock(hashtext('maltiempo:' || $1))`, [ciudad]);
      // Ya apagado (sin fila vigente, o la última ya apagó o venció): no se inserta otra fila ni otra línea de auditoría.
      const on = (await c.query<{ on: boolean }>(`select mal_tiempo_en($1, now()) as on`, [ciudad])).rows[0]?.on === true;
      if (!on) return { ok: true as const };
    }
    const r = (await c.query<{ id: string }>(
      `insert into delivery_rate_weather (city_id, is_on, ends_at, created_by, reason) values ($1, $2, case when $2 then now() + make_interval(hours => $3) end, $4, $5) returning id::text`,
      [ciudad, prender, horas, s.id, m])).rows[0]!;
    await auditar(c, { actor: s.id, action: prender ? "reparto.mal_tiempo.prender" : "reparto.mal_tiempo.apagar", targetKind: "delivery_rate_weather", targetId: r.id, city: ciudad, after: prender ? { horas } : {}, reason: m });
    return { ok: true as const };
  });
}

/* ── Cotizar ── */
export type TipoCotizacion = "pedido" | "envio" | "mandao";
export type Linea = { k: "base" | "miles" | "minutes" | "peak" | "zone" | "rain" | "floor"; cents: number; miles?: number; minutes?: number; rate_cents?: number };
export type Cotizacion = { id: string; tarifa: string; millas: number; millasViaje: number; minutos: number; lineas: Linea[]; pagoRepartidorCents: number; cargoClienteCents: number;
  servicioCents: number; precioClienteCents: number; plataformaCents: number; vence: string; vencida: boolean;
  /* Encargo «paga» (BI, 0312) · Quién paga el cargo del viaje de un pedido, congelado por la base al cotizar (delivery_quotes_paga): lo que cubre el
     negocio y lo que paga el cliente. Fuera de un pedido, siempre el cliente (Envíos y Mandao tienen su propio «quién paga»). */
  paga: { modo: "customer" | "business" | "split"; negocioCents: number; clienteCents: number } };
type FilaCot = { id: string; tarifa: string; millas: string; viaje: string; minutos: number; lineas: Linea[]; pago: number; cargo: number; servicio: number; precio: number; plataforma: number; vence: string; vencida: boolean;
  paga: "customer" | "business" | "split"; negocio: number };
const COT_COLS = `q.id::text, q.rate_id::text as tarifa, q.miles::text as millas, q.trip_miles::text as viaje, q.minutes as minutos, q.lines as lineas, q.driver_pay_cents as pago,
  q.customer_fee_cents as cargo, q.service_cents as servicio, q.customer_price_cents as precio, q.platform_cents as plataforma,
  to_char(q.expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence, q.expires_at <= now() as vencida, q.payer_mode as paga, q.business_cents as negocio`;
const aCot = (q: FilaCot): Cotizacion => ({ id: q.id, tarifa: q.tarifa, millas: Number(q.millas), millasViaje: Number(q.viaje), minutos: q.minutos, lineas: q.lineas,
  pagoRepartidorCents: q.pago, cargoClienteCents: q.cargo, servicioCents: q.servicio, precioClienteCents: q.precio, plataformaCents: q.plataforma, vence: q.vence, vencida: q.vencida,
  paga: { modo: q.paga, negocioCents: q.negocio, clienteCents: q.precio - q.negocio } });
const UUIDRE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/* La cotización de un tramo, guardada. La ruta la mide el servidor; quien llama solo dice los puntos (los de la base: el negocio, la dirección guardada)
   y, si ya lo hay, QUIÉN reparte: su origen es el último punto que la base guarda de él (driver_profiles.last_geom, en línea), nunca un punto que llegue
   de afuera. El repartidor cobra todo lo que maneja (con el acercamiento, que tiene tope); el cliente, solo recogida → entrega. */
export async function cotizar(a: { ciudad: string; tipo: TipoCotizacion; recogida: Punto; entrega: Punto; repartidor?: string | null; subtotalCents?: number; por?: string | null }):
  Promise<{ ok: true; cot: Cotizacion } | { ok: false; msg: Bi; reintentar?: true }> {
  if (!["pedido", "envio", "mandao"].includes(a.tipo)) return no("Ese tipo de viaje no existe.", "That kind of trip doesn't exist.");
  const sub = a.subtotalCents ?? 0;
  if (!Number.isInteger(sub) || sub < 0 || sub > 10_000_000) return no("El subtotal no es válido.", "The subtotal is not valid.");
  const quien = a.repartidor ?? null;
  if (quien !== null && !UUIDRE.test(quien)) return no("Ese repartidor no existe.", "That driver doesn't exist.");
  // Si el repartidor se movió más de 100 m entre leer su punto y cotizar, la base lo rechaza («reparto: origen»): se vuelve a leer y se cotiza otra
  // vez, una sola. Si vuelve a pasar, el error dice que se reintente (reintentar: true).
  for (let intento = 0; ; intento++) {
    const origen: Punto | null = quien === null ? null : await puntoDelRepartidor(quien);
    if (quien !== null && !origen) return no("No sabemos dónde está ese repartidor ahora.", "We don't know where that driver is right now.");
    const ruta = await rutaServidor(a.recogida, a.entrega, origen);
    if (!ruta) return no("No pudimos calcular la ruta. Intenta otra vez en un momento.", "We couldn't calculate the route. Try again in a moment.");
    try {
      const q = (await db().query<FilaCot>(
        `select ${COT_COLS}
           from cotizar_tramo($1, $2, st_setsrid(st_makepoint($3, $4), 4326)::geography, st_setsrid(st_makepoint($5, $6), 4326)::geography, $7::uuid,
                              case when $8::float8 is null then null else st_setsrid(st_makepoint($8::float8, $9::float8), 4326)::geography end,
                              $10::integer, $11::integer, $12::integer, $13::integer, now(), $14::uuid) q`,
        [a.ciudad, a.tipo, a.recogida.lng, a.recogida.lat, a.entrega.lng, a.entrega.lat, quien, origen?.lng ?? null, origen?.lat ?? null,
          ruta.metros, ruta.viajeMetros, ruta.viajeSegundos, sub, a.por ?? null])).rows[0]!;
      return { ok: true, cot: aCot(q) };
    } catch (e) {
      const t = String((e as { message?: string })?.message ?? "");
      const [mi, max] = (t.match(/[\d.]+/g) ?? []).map(Number);
      if (t.startsWith("reparto: muy lejos")) return no(`Muy lejos: ${mi ?? "?"} mi (hasta ${max ?? "?"} mi).`, `Too far: ${mi ?? "?"} mi (up to ${max ?? "?"} mi).`);
      if (t.startsWith("reparto: repartidor muy lejos"))
        return no(`El repartidor está muy lejos de la recogida: ${mi ?? "?"} mi (hasta ${max ?? "?"} mi).`, `The driver is too far from the pickup: ${mi ?? "?"} mi (up to ${max ?? "?"} mi).`);
      if (t.startsWith("reparto: origen") && quien !== null && intento === 0) continue;
      if (t.startsWith("reparto: origen"))
        return { ok: false as const, reintentar: true as const, msg: { es: "El repartidor se está moviendo. Vuelve a cotizar en un momento.", en: "The driver is moving. Quote again in a moment." } };
      if (t.startsWith("reparto: sin tarifa")) return no("Todavía no hay repartidores de To'Latino en esta ciudad.", "There are no To'Latino drivers in this city yet.");
      throw e;
    }
  }
}

/* La purga del barrido: las cotizaciones que nunca fueron tramo, vencidas hace más de ubic_retener_dias, pierden recogida y entrega (cotizacion_purgar). */
export async function purgarCotizaciones(): Promise<number> {
  let total = 0;
  for (let i = 0; i < 20; i++) { const n = (await db().query<{ n: number }>(`select cotizacion_purgar(5000) as n`)).rows[0]?.n ?? 0; total += n; if (n < 5000) break; }
  return total;
}

/* Una cotización ya hecha, tal como se guardó (lo que el cobro y el libro leen: nunca la recalculan). Por defecto, solo si sigue viva (expires_at): una
   vencida no se cobra, se vuelve a cotizar. `aunVencida` es para leer la historia (el libro, una disputa). */
export async function cotizacionGuardada(id: string, o: { aunVencida?: boolean } = {}): Promise<Cotizacion | null> {
  if (!/^\d{1,18}$/.test(String(id))) return null;
  const q = (await db().query<FilaCot>(`select ${COT_COLS} from delivery_quotes q where q.id = $1::bigint`, [id])).rows[0];
  return q && (o.aunVencida || !q.vencida) ? aCot(q) : null;
}

/* ── 9w-9 · Super Admin › Tarifas (Tarifas-Admin.dc.html; plan repartidor-envios-mandao.md §6.5) ──
   Lo que la pantalla lee: la última versión de la ciudad (la que se edita, programadas incluidas), la vigente, la programada, la zona, las horas pico, el
   mal tiempo de AHORA (mal_tiempo_en, la misma función que usa la cotización: la decisión más nueva que cubre el momento) y el historial con quién y por qué.
   Lo que la pantalla NO hace: ninguna cuenta. El simulador llama a simularViaje, que llama a cotizacion_calcular, la MISMA función de la base con la que
   cotizar_tramo cotiza de verdad (guardián simuladorEsLaCotizacion). */
export type CambioTarifa = { k: string; antes: number | boolean | null; despues: number | boolean };
export type EntradaHistorial = { id: string; cuando: string; quien: string; motivo: string; inicial: boolean; anulada: boolean; programada: boolean; cambios: CambioTarifa[] };
export type VistaTarifa = {
  ciudad: { id: string; nombre: string; abierta: boolean };
  ultima: string | null; desde: string | null; valores: ValoresTarifa | null;
  programada: { id: string; cuando: string; desde: string } | null;
  zonas: { nombre: string; extraCents: number; poligono: Punto[] }[]; picos: (Pico & { cruza: boolean })[];
  malTiempo: { prendido: boolean; hasta: string | null };
  historial: EntradaHistorial[];
  puedeCambiar: boolean;
  /* 10 dic (W4) · Apagar el mal tiempo no depende de que la ciudad siga abierta (solo del permiso y la ciudad del rol). */
  puedeApagarMalTiempo: boolean;
};
export type CiudadTarifa = { id: string; nombre: string; abierta: boolean };
export async function ciudadesDeTarifas(s: Staff): Promise<CiudadTarifa[]> {
  return (await db().query<CiudadTarifa>(`select id, name as nombre, status in ('on', 'beta') as abierta from cities where $1::text[] = '{}' or id = any ($1::text[]) order by sort, name`, [s.cities])).rows;
}
export async function tarifaParaEditar(s: Staff, ciudad: string): Promise<VistaTarifa | null> {
  if (!s.puede("plan", "ver")) return null;
  if (s.cities.length && !s.cities.includes(ciudad)) return null;
  const c = (await db().query<{ id: string; nombre: string; abierta: boolean }>(`select id, name as nombre, status in ('on', 'beta') as abierta from cities where id = $1`, [ciudad])).rows[0];
  if (!c) return null;
  type Fila = ValoresTarifa & { id: string; creada: string; cuando: string; desde: string; quien: string; motivo: string; programada: boolean };
  const filas = (await db().query<Fila>(
    `select r.id::text, to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as creada, to_char(r.effective_from at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as desde,
            to_char(r.effective_from at time zone coalesce(ci.timezone, 'America/New_York'), 'YYYY-MM-DD HH24:MI') as cuando,
            coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), '—') as quien, r.reason as motivo,
            r.effective_from > now() as programada, ${COLS_SQL}
       from delivery_rates r join cities ci on ci.id = r.city_id left join users u on u.id = r.created_by
      where r.city_id = $1 and not exists (select 1 from delivery_rate_voids v where v.rate_id = r.id) order by r.id desc limit 12`, [ciudad])).rows;
  // Las anuladas no cuentan como tarifa (ni vigente, ni última, ni programada): salen en el historial como lo que son, un aviso con quién y por qué.
  const anuladas = (await db().query<{ id: string; cuando: string; quien: string; motivo: string }>(
    `select v.rate_id::text as id, to_char(v.created_at at time zone coalesce(ci.timezone, 'America/New_York'), 'YYYY-MM-DD HH24:MI') as cuando,
            coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), '—') as quien, v.reason as motivo
       from delivery_rate_voids v join cities ci on ci.id = v.city_id left join users u on u.id = v.created_by where v.city_id = $1 order by v.id desc limit 5`, [ciudad])).rows;
  const ultima = filas[0] ?? null, prog = filas.find((f) => f.programada) ?? null;
  // 10 dic (W4) · El polígono sale como puntos (sin repetir el que cierra el anillo) para que el editor de zonas pueda mostrarlo y cambiarlo.
  const zonas = ultima ? (await db().query<{ nombre: string; extraCents: number; anillo: number[][] | null }>(
    `select name as nombre, extra_cents as "extraCents", (st_asgeojson(area::geometry)::json->'coordinates'->0) as anillo from delivery_rate_zones where rate_id = $1::bigint order by id`, [ultima.id])).rows
    .map((z) => ({ nombre: z.nombre, extraCents: z.extraCents, poligono: (z.anillo ?? []).slice(0, -1).map(([lng, lat]) => ({ lat: lat!, lng: lng! })) })) : [];
  const picos = ultima ? (await db().query<Pico>(
    `select days::int[] as dias, to_char(starts, 'HH24:MI') as desde, case when ends = time '24:00' then '24:00' else to_char(ends, 'HH24:MI') end as hasta from delivery_rate_peaks where rate_id = $1::bigint order by id`, [ultima.id])).rows : [];
  const mt = (await db().query<{ on: boolean; hasta: string | null }>(
    `select mal_tiempo_en($1, now()) as on, (select to_char(w.ends_at at time zone coalesce(ci.timezone, 'America/New_York'), 'YYYY-MM-DD HH24:MI') from delivery_rate_weather w join cities ci on ci.id = w.city_id
        where w.city_id = $1 and w.starts_at <= now() and (not w.is_on or w.ends_at > now()) order by w.id desc limit 1) as hasta`, [ciudad])).rows[0]!;
  const sacar = (f: Fila): ValoresTarifa => Object.fromEntries(COLS.map((k) => [k, f[k as keyof Fila]])) as unknown as ValoresTarifa;
  const historial: EntradaHistorial[] = filas.slice(0, 10).map((f, i) => {
    const ant = filas[i + 1] ?? null;
    return { id: f.id, cuando: f.cuando, quien: f.quien, motivo: f.motivo, inicial: !ant, anulada: false, programada: f.programada,
      cambios: ant ? COLS.filter((k) => f[k as keyof Fila] !== ant[k as keyof Fila]).map((k) => ({ k, antes: ant[k as keyof Fila] as number | boolean, despues: f[k as keyof Fila] as number | boolean })) : [] };
  });
  const anul: EntradaHistorial[] = anuladas.map((x) => ({ id: `v${x.id}`, cuando: x.cuando, quien: x.quien, motivo: x.motivo, inicial: false, anulada: true, programada: false, cambios: [] }));
  const mal = mt.on ? { prendido: true, hasta: mt.hasta } : { prendido: false, hasta: null };
  return { ciudad: c, ultima: ultima?.id ?? null, desde: ultima?.desde ?? null, valores: ultima ? sacar(ultima) : null, programada: prog ? { id: prog.id, cuando: prog.cuando, desde: prog.desde } : null,
    zonas, picos: unirPicos(picos), malTiempo: mal, historial: [...historial, ...anul].sort((x, y) => (x.cuando < y.cuando ? 1 : -1)), puedeCambiar: s.puede("plan", "aprobar") && c.abierta, puedeApagarMalTiempo: s.puede("plan", "aprobar") };
}

/* 10 dic (W4) · «2026-12-20 14:30» (la hora de la pared de la ciudad, como la escribe quien programa) a un instante: lo convierte la BASE con la zona
   horaria de la ciudad (nunca el navegador ni Node). null si no es una fecha y hora de verdad o la ciudad no existe. */
export async function fechaDeLaCiudad(ciudad: string, texto: string): Promise<string | null> {
  const x = String(texto ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}$/.test(x)) return null;
  try {
    // Se convierte a instante y se vuelve a la hora local: si no da lo mismo, esa hora no existe (salto de primavera) o se repite (cambio de otoño) y se rechaza.
    const loc = x.replace(" ", "T");
    const r = (await db().query<{ t: string | null; n: number }>(
      `select to_char(i at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as t,
              (select count(*)::int from generate_series(-1, 1) h where to_char((i + h * interval '1 hour') at time zone z, 'YYYY-MM-DD"T"HH24:MI') = $2::text) as n
         from (select ($2::text::timestamp) at time zone coalesce(ci.timezone, 'America/New_York') as i, coalesce(ci.timezone, 'America/New_York') as z from cities ci where ci.id = $1) q`, [ciudad, loc])).rows[0];
    // n = 0: esa hora no existe (salto de primavera); n > 1: se repite (cambio de otoño). Las dos se rechazan.
    return r?.t && r.n === 1 ? r.t : null;
  } catch { return null; }
}

/* El simulador de un viaje: la cuenta es la de la base (cotizacion_calcular, la que usa cotizar_tramo). `nueva` = los valores que se están editando;
   `actual` = la última versión guardada de la ciudad (lo que se ve tachado). Las millas son lo único que el simulador pone a mano; los minutos son un
   supuesto del simulador (6 + 5 por milla, como el prototipo): en una cotización de verdad salen de la ruta del servidor. */
export type Simulado = { lineas: Linea[]; totalCents: number; cargoCents: number; servicioCents: number; margenCents: number };
const SIM_MIN_BASE = 6, SIM_MIN_POR_MILLA = 5;
async function calcularConLaBase(valores: ValoresTarifa, a: { millas: number; subtotalCents: number; pico: boolean; zonaCents: number | null; lluvia: boolean }): Promise<Simulado> {
  const mins = Math.round(a.millas * SIM_MIN_POR_MILLA + SIM_MIN_BASE);
  const q = (await db().query<{ q: { lines: Linea[]; total: number; fee: number; svc: number; margin: number } }>(
    `select cotizacion_calcular(jsonb_populate_record(null::delivery_rates, $1::jsonb), $2::numeric, $3::integer, $4::boolean, $5::integer, $6::boolean, $7::integer) as q`,
    [JSON.stringify(valores), a.millas, mins, a.pico, a.zonaCents, a.lluvia, a.subtotalCents])).rows[0]!.q;
  return { lineas: q.lines, totalCents: q.total, cargoCents: q.fee, servicioCents: q.svc, margenCents: q.margin };
}
export async function simularViaje(s: Staff, ciudad: string, valores: ValoresTarifa, a: { millas: number; subtotalCents: number; pico: boolean; zona: boolean; zonaExtraCents?: number | null; lluvia: boolean; base: string | null }):
  Promise<{ ok: true; nueva: Simulado; actual: Simulado | null } | { ok: false; msg: Bi }> {
  if (!s.puede("plan", "ver")) return no("No tienes permiso para ver tarifas.", "You don't have permission to see rates.");
  if (s.cities.length && !s.cities.includes(ciudad)) return no("Esa ciudad no es tuya.", "That city isn't yours.");
  const malo = valorMalo(valores);
  if (malo) return malo;
  if (!Number.isFinite(a.millas) || a.millas < 0.1 || a.millas > 50 || Math.round(a.millas * 10) !== a.millas * 10) return no("Las millas no son válidas.", "The miles are not valid.");
  if (!Number.isInteger(a.subtotalCents) || a.subtotalCents < 0 || a.subtotalCents > 10_000_000) return no("El pedido no es válido.", "The order is not valid.");
  if (a.zonaExtraCents != null && (!Number.isInteger(a.zonaExtraCents) || a.zonaExtraCents < 0 || a.zonaExtraCents > 2000)) return no("El extra de la zona no es válido.", "The zone extra is not valid.");
  if (a.base !== null && !/^\d{1,18}$/.test(String(a.base))) return no("Esa tarifa no existe.", "That rate doesn't exist.");
  const zonaBase = a.base ? (await db().query<{ z: number | null }>(`select max(z.extra_cents) as z from delivery_rate_zones z where z.rate_id = $1::bigint and z.city_id = $2`, [a.base, ciudad])).rows[0]?.z ?? null : null;
  const zonaCents = a.zona ? (a.zonaExtraCents ?? zonaBase) : null;
  const nueva = await calcularConLaBase(valores, { millas: a.millas, subtotalCents: a.subtotalCents, pico: a.pico, zonaCents, lluvia: a.lluvia });
  let actual: Simulado | null = null;
  if (a.base) {
    const g = (await db().query<ValoresTarifa>(`select ${COLS_SQL} from delivery_rates r where r.id = $1::bigint and r.city_id = $2`, [a.base, ciudad])).rows[0];
    if (g) actual = await calcularConLaBase(g, { millas: a.millas, subtotalCents: a.subtotalCents, pico: a.pico, zonaCents: a.zona ? zonaBase : null, lluvia: a.lluvia });
  }
  return { ok: true, nueva, actual };
}
