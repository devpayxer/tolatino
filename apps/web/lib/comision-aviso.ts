import "server-only";
import { db } from "./db";
import { qAcceso } from "./acceso-db";
import { diaBi } from "./dos-idiomas";

/* 9dd-10 (LAUNCH «Cargo de servicio (SF, 11 dic)») · El aviso a los negocios cuando se PROGRAMA un cambio de comisión: Super Admin › Planes › Comisiones
   (fee_rules: rige a 30 días, en todas las ciudades) y Márgenes de una ciudad cuando cambia su comisión de pedidos (margin_rules: a 30 días). La pantalla
   decía «los negocios reciben el aviso» y no salía ninguno. Como DoorDash y Uber Eats (aviso al comercio con la fecha y la tarifa nueva, antes de que rija).
   - A quién: los negocios activos que cobran con tarjeta en la app (la comisión solo va sobre eso) y a los que el cambio les toca: los de comida o del
     mercado (por su categoría) para la comisión de pedidos; para las demás, los que ya vendieron por la app algo de ese tipo. Un cambio de fee_rules de
     pedidos no le toca a una ciudad con Márgenes propios (ahí manda su regla).
   - Una vez por negocio y cambio: la marca comision:<fee|margen>:<regla>:<negocio> (notif_once) se anota cuando el aviso quedó con todos sus dueños; cada
     dueño lleva su propia marca (avisarNegocio con unaVez), así que un reintento solo le llega a quien le falta.
   - Lo manda el barrido (avisarCambiosDeComision, en lib/barrido.ts) mientras el cambio siga programado y sin anular, y además en el acto al programarlo.
   Plantilla biz_comision_cambio (0434), en español e inglés; sin grupo que la apague (es dinero). Guardián avisoCambioComision. */
type Bi = { es: string; en: string };
export const TIPO_COMISION: Record<string, Bi> = {
  ped: { es: "pedidos de comida", en: "food orders" }, merc: { es: "pedidos del mercado", en: "market orders" }, cita: { es: "citas y solicitudes", en: "appointments and requests" },
  bol: { es: "boletos", en: "tickets" }, apt: { es: "apartados y layaway", en: "holds and layaway" }, rsv: { es: "reservaciones de mesa", en: "table reservations" },
  plan: { es: "planes del hogar", en: "home plans" }, renta: { es: "rentas", en: "rentals" }, fiesta: { es: "depósitos de fiestas", en: "party deposits" },
  viaje: { es: "viajes, envíos y mudanzas", en: "trips, shipping and moving" }, noche: { es: "reservas de la noche", en: "nightlife bookings" },
  insc: { es: "inscripciones", en: "enrollments" }, evp: { es: "eventos privados", en: "private events" }, mayor: { es: "pedidos al por mayor", en: "wholesale orders" }, fog: { es: "ventas con fecha", en: "dated sales" },
};
// Qué operaciones cobra cada comisión (operations.kind) y, para las de pedidos, qué categoría de negocio las tiene.
const OPS: Record<string, string[]> = {
  ped: ["order"], merc: ["market_order"], cita: ["appointment", "quote", "visit"], bol: ["tickets"], apt: ["hold"], rsv: ["table"], plan: ["plan"], renta: ["rental"],
  fiesta: ["party"], viaje: ["trip", "shipment"], noche: ["night"], insc: ["enrollment"], evp: ["private_event"], fog: [] /* F-2 · quien ha publicado una */, mayor: [], // P-3 · mayor: los mayoristas confirmados por el equipo, vendan ya o no; sin confirmar pagan la de Mercados (merc)
};
const CAT: Record<string, string> = { ped: "NEG-FOOD", merc: "NEG-MERC" };
const pct = (bp: number) => `${(bp / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })} %`;
const TANDA = 200;

type Cambio = { fuente: "fee" | "margen"; id: string; kinds: string[]; ciudad: string | null; antes: number; despues: number; desde: string; desdeEn: string; tz: string | null };

/* OA · El cambio es un instante, el mismo para todos; a cada negocio se le dice el día en SU ciudad (`z.tz`: una vuelta por zona), para que ninguno lo vea
   empezar antes de la fecha que leyó. Sin zona (la auditoría del equipo), el día de la casa. */
export const diaComision = (col: "effective_from" | "r.effective_from" | "r.voided_from", formato: string, zona: "z.tz" | "'America/New_York'" = "'America/New_York'") => `to_char(${col} at time zone ${zona}, '${formato}')`;
const ZONAS = `cross join (select distinct timezone as tz from cities) z`;
/* «DD/MM/YYYY» (lo que da diaComision) como en los demás avisos: «3 ene 2027» / «Jan 3, 2027». */
const fechaBi = (dmy: string) => { const a = dmy.slice(6), d = diaBi(`${a}-${dmy.slice(3, 5)}-${dmy.slice(0, 2)}`); return { es: `${d.es} ${a}`, en: `${d.en}, ${a}` }; };
/* Los cambios de comisión programados (todavía no rigen) y sin anular, de los últimos 31 días. */
async function programados(soloId?: { fuente: "fee" | "margen"; id: string }): Promise<Cambio[]> {
  const out: Cambio[] = [];
  if (!soloId || soloId.fuente === "fee") {
    const F = (await db().query<{ id: string; kind: string; bp: number; antes: number; desde: string; desde_en: string; tz: string }>(
      `select r.id::text, r.kind, r.rate_bp as bp, z.tz,
              coalesce((select p.rate_bp from fee_rules p where p.kind = r.kind and p.effective_from < r.effective_from and p.voided_at is null and p.id <> r.id order by p.effective_from desc, p.id desc limit 1), 0) as antes,
              ${diaComision("r.effective_from", "DD/MM/YYYY", "z.tz")} as desde, ${diaComision("r.effective_from", "MM/DD/YYYY", "z.tz")} as desde_en
         from fee_rules r ${ZONAS} where r.effective_from > now() and r.voided_at is null and r.created_at > now() - interval '31 days' and ($1::bigint is null or r.id = $1::bigint)
        order by r.id, z.tz limit 500`, [soloId?.fuente === "fee" ? soloId.id : null])).rows;
    for (const r of F) if (r.bp !== r.antes && OPS[r.kind]) out.push({ fuente: "fee", id: r.id, kinds: [r.kind], ciudad: null, antes: r.antes, despues: r.bp, desde: r.desde, desdeEn: r.desde_en, tz: r.tz });
  }
  if (!soloId || soloId.fuente === "margen") {
    const M = (await db().query<{ id: string; city: string; bp: number; antes: number; desde: string; desde_en: string }>(
      `select r.id::text, r.city_id as city, r.commission_bp as bp, margen_comision_hoy(r.city_id) as antes,
              to_char(r.effective_from at time zone c.timezone, 'DD/MM/YYYY') as desde, to_char(r.effective_from at time zone c.timezone, 'MM/DD/YYYY') as desde_en
         from margin_rules r join cities c on c.id = r.city_id
        where r.effective_from > now() and r.created_at > now() - interval '31 days' and not exists (select 1 from margin_rule_voids v where v.rule_id = r.id)
          and ($1::bigint is null or r.id = $1::bigint)
        order by r.id limit 50`, [soloId?.fuente === "margen" ? soloId.id : null])).rows;
    for (const r of M) if (r.bp !== r.antes) out.push({ fuente: "margen", id: r.id, kinds: ["ped", "merc"], ciudad: r.city, antes: r.antes, despues: r.bp, desde: r.desde, desdeEn: r.desde_en, tz: null });
  }
  return out;
}

/* Al por mayor (mayor) cada mayorista paga la menor entre esa tasa y la de sus pedidos de siempre: antes y despues son las SUYAS, y si no le cambia, no se le avisa. */
type Falta = { id: string; nombre: string; city: string; antes: number | null; despues: number | null };
/* Los negocios a los que les toca un cambio y todavía no tienen su aviso (por tandas). */
async function faltan(x: Cambio, k: string): Promise<Falta[]> {
  const kind = x.kinds[0]!, ops = x.kinds.flatMap((y) => OPS[y] ?? []), cats = x.kinds.map((y) => CAT[y]).filter(Boolean);
  return (await qAcceso<Falta>({ sistema: "comision-aviso" },
    `select b.id, b.name as nombre, b.city_id as city, case when $6::boolean then mayoreo_comision_de(b.id, true) end as antes, case when $6::boolean then least($7::int, mayoreo_comision_de(b.id, false)) end as despues from businesses b join stripe_accounts a on a.business_id = b.id and a.charges_enabled
      where b.status = 'active' and ($1::text is null or b.city_id = $1::text)
        and (b.category_id = any($2::text[]) or exists (select 1 from operations o where o.business_id = b.id and o.kind = any($3::text[])) or $6::boolean and mayorista_estado(b.id) = 'confirmado' or $9::boolean and exists (select 1 from fogones f where f.business_id = b.id and f.publicada_at is not null))
        -- Un cambio de fee_rules de pedidos no toca una ciudad con Márgenes propios (ahí la comisión de pedidos es la de su regla).
        and not ($4::boolean and (select comision_bp from margen_vigente(b.city_id)) is not null)
        and not ($6::boolean and mayoreo_comision_de(b.id, true) is not distinct from least($7::int, mayoreo_comision_de(b.id, false)))
        and not exists (select 1 from notif_once n where n.key = $5::text || b.id)
        -- ADM-40 · Si la anularon mientras salía por tandas, la siguiente ya no sale.
        and not exists (select 1 from fee_rules fv where fv.id = $8::bigint and fv.voided_at is not null)
        and ($10::text is null or exists (select 1 from cities c where c.id = b.city_id and c.timezone = $10::text))
      order by b.id limit ${TANDA}`,
    [x.ciudad, cats, ops, x.fuente === "fee" && (kind === "ped" || kind === "merc"), k, kind === "mayor", x.despues, x.fuente === "fee" ? x.id : null, kind === "fog", x.tz])).rows;
}

/* Manda lo que falta de un cambio (o de todos los programados). Devuelve cuántos negocios quedaron avisados en esta vuelta. Nunca lanza por un negocio. */
export async function avisarCambiosDeComision(soloId?: { fuente: "fee" | "margen"; id: string }): Promise<number> {
  const { avisarNegocio } = await import("./avisos");
  let n = 0;
  for (const x of await programados(soloId)) {
    const k = `comision:${x.fuente}:${x.id}:`;
    const tipo = x.fuente === "margen" ? { es: "pedidos (comida y mercado)", en: "orders (food and market)" } : TIPO_COMISION[x.kinds[0]!]!;
    // Por tandas hasta terminar (un cambio de Comisiones llega a todos los negocios de ese tipo); con tope, y si una tanda entera no avanza (el aviso
    // falla), lo que falta lo termina el barrido.
    for (let vuelta = 0; vuelta < 25; vuelta++) {
      const L = await faltan(x, k);
      let hechos = 0;
      for (const b of L) {
        try {
          const v = { negocio: b.nombre, tipo, antes: pct(b.antes ?? x.antes), despues: pct(b.despues ?? x.despues), fecha: fechaBi(x.desde), donde: x.ciudad ? { es: " en tu ciudad", en: " in your city" } : "" };
          if (await avisarNegocio(b.id, "biz_comision_cambio", v, { href: `/panel/${b.id}/cobros`, ref: ["fee_rule", `${x.fuente}:${x.id}`], unaVez: `${k}${b.id}` })) {
            await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [`${k}${b.id}`]);
            n++; hechos++;
          }
        } catch (e) { console.error(`[comision-aviso] ${k}${b.id}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
      }
      if (L.length < TANDA || !hechos) break;
    }
  }
  return n;
}

/* ADM-40 (23 dic) · Una comisión programada que se ANULÓ: a cada negocio que recibió el aviso de ese cambio (la marca comision:fee:<regla>:<negocio>, o la de uno de sus
   dueños) le llega que ya no cambia y en cuánto sigue, una vez (comision-anulada:<regla>:<negocio>). A quien no le llegó el primero, nada. En el acto al anular y, lo
   que falte, por el barrido. Plantilla biz_comision_anulada (1165), ES/EN. Guardián deshacerAntesDeQuePase. */
export async function avisarComisionesAnuladas(soloId?: string): Promise<number> {
  const { avisarNegocio } = await import("./avisos");
  let n = 0;
  const L = (await db().query<{ id: string; kind: string; sigue: number; desde: string; desde_en: string; tz: string }>(
    `select r.id::text, r.kind, z.tz, ${diaComision("r.voided_from", "DD/MM/YYYY", "z.tz")} as desde, ${diaComision("r.voided_from", "MM/DD/YYYY", "z.tz")} as desde_en,
            coalesce((select p.rate_bp from fee_rules p where p.kind = r.kind and p.effective_from <= now() and p.voided_at is null order by p.effective_from desc, p.id desc limit 1), 0) as sigue
       from fee_rules r ${ZONAS} where r.voided_at > now() - interval '31 days' and ($1::bigint is null or r.id = $1::bigint) order by r.id, z.tz limit 500`, [soloId ?? null])).rows;
  for (const x of L) {
    const tipo = TIPO_COMISION[x.kind], antes = `comision:fee:${x.id}:`, k = `comision-anulada:${x.id}:`;
    if (!tipo) continue;
    for (let vuelta = 0; vuelta < 25; vuelta++) {
      const B = (await qAcceso<{ id: string; nombre: string }>({ sistema: "comision-aviso" },
        `select b.id, b.name as nombre from businesses b
          where b.status = 'active' and not exists (select 1 from notif_once n where n.key = $2::text || b.id)
            and (exists (select 1 from notif_once n where n.key = $1::text || b.id)
              or exists (select 1 from business_members m join notif_once n on n.key = $1::text || b.id || ':' || m.user_id::text where m.business_id = b.id and m.kind = 'owner' and m.status = 'active'))
            and exists (select 1 from cities c where c.id = b.city_id and c.timezone = $3::text)
          order by b.id limit ${TANDA}`, [antes, k, x.tz])).rows;
      let hechos = 0;
      for (const b of B) {
        try {
          const v = { negocio: b.nombre, tipo, antes: pct(x.sigue), fecha: fechaBi(x.desde) };
          if (await avisarNegocio(b.id, "biz_comision_anulada", v, { href: `/panel/${b.id}/cobros`, ref: ["fee_rule", `anulada:${x.id}`], unaVez: `${k}${b.id}` })) {
            await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [`${k}${b.id}`]);
            n++; hechos++;
          }
        } catch (e) { console.error(`[comision-aviso] ${k}${b.id}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
      }
      if (B.length < TANDA || !hechos) break;
    }
  }
  return n;
}
