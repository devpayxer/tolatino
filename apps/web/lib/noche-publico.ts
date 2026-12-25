import "server-only";
import { db } from "./db";
import { cuentaActiva, depositoVisible, esPro } from "./cuenta-activa";
import { enLugar } from "./encendido-pendiente";
import { formaAbierta } from "./formas-lugar";
import { herramientaNoche, programaSemana } from "./noche";
import { SERVICIO_NOCHE, SERVICIO_VIVO, FILTROS_A_LA_VISTA } from "./visible-publico";
import { POR_FECHA, type Bi, type EstaNoche, type FilaNoche, type KindNoche, type NocheDia } from "./noche-comun";

/* La ficha de un negocio de Noche (4nb · fase4-noche.md §4nb · neg-noche-listing.js listingAdd L118–157, tonight L114–117, liveIt
   L101–106, priceFor L108–113, resAdd L172–177 y neg-noche-kind.js post). Tesis: ¿cuánto es el cover y cómo está la fila? Todo sale de
   «Esta noche» (noche_settings) y de los servicios; la fila con su hora real (nunca «hace 4 min» inventado). La Entrada sigue al cover
   y la Lista a la hora de la lista; la noche especial (k evento) sale solo si su evento de To'Latino está en vivo (listable) y abre la
   ficha del evento (6b). El servidor decide. */
export type SvcNoche = { id: string; sec: string | null; name: Bi; desc: Bi; cents: number; gratis: boolean; k: string; until: number | null; pax: number | null; tables: number | null; hr: boolean;
  dep: number; dows: number[]; inc: Bi[]; foto: string | null; ev: string | null;
  // 9n-4 · La noche especial con boleto: el precio real del boleto más barato a la venta y la fecha de la próxima noche (del evento, no del servicio).
  evDesde: number | null; evDia: string | null };
export type NochePublica = {
  negocio: { id: string; nombre: string; telefono: string | null; foto: string | null };
  kind: KindNoche; porFecha: boolean; secciones: { id: string; name: Bi }[]; servicios: SvcNoche[];
  // Lo de la noche (la próxima que abre; hoy si abre): cover, después de, edad, lista, música, vestimenta, otras noches distintas.
  noche: EstaNoche | null; fila: FilaNoche | null; nota: Bi | null; vestimenta: Bi | null; otras: NocheDia[]; publicado: boolean;
  // Hoy: abierto ahora, aún no abre (abre a…), hoy no abre. Minutos desde las 12 PM de la noche.
  hoy: "abierto" | "aun" | "cerrado"; abre: number | null; cierra: number | null;
  lic: boolean; tags: string[]; lista: boolean; mesas: boolean;
  // Lista y mesas en la app (4nc).
  booking: boolean;
  // «Esta semana»: cada noche que abre, con su cover (si lo publica), quién toca y el enlace a su evento.
  semana: { fecha: string; dow: number; cover: number | null; artista: Bi | null; nota: Bi | null; href: string | null; boletos: boolean }[];
};

const hm = (s: string) => { const [h, m] = s.split(":").map(Number) as [number, number]; return h * 60 + m; };
export async function nochePublica(negocio: string): Promise<NochePublica | null> {
  const b = (await db().query<{ id: string; name: string; phone: string | null; foto: string | null; off: Record<string, unknown> | null; fv: string[]; cat: string; mods: string[];
    ahora: number; hay: boolean; cobra: boolean }>(
    `select b.id, b.name, b.phone, (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as foto,
            b.modules_off as off, ${FILTROS_A_LA_VISTA("b")} as fv, b.category_id as cat, b.modules_on as mods,
            (extract(hour from now() at time zone ci.timezone) * 60 + extract(minute from now() at time zone ci.timezone))::int as ahora,
            exists (select 1 from noche_settings s where s.business_id = b.id) as hay,
            (coalesce(st.plan, 'free') = 'pro' and exists (select 1 from negocio_cuenta_cobro(b.id) k where k.cobra)) as cobra
       from businesses b join cities ci on ci.id = b.city_id left join business_stats_cache st on st.business_id = b.id where b.id = $1 and b.status = 'active'`, [negocio])).rows[0];
  if (!b || b.cat !== "NEG-NOCHE") return null;
  const h = await herramientaNoche(negocio);
  if (!h) return null;
  const activa = await cuentaActiva(negocio) && await esPro(negocio); // IV (POR-6) · sin cuenta de cobro, la página no anuncia el depósito
  const S = await db().query<{ id: string; name: Bi }>(`select id::text, name from item_sections where business_id = $1 and module = 'svc' and removed_at is null order by sort, item_sections.id`, [negocio]);
  const I = (b.off ?? {}).svc ? { rows: [] as SvcNoche[] } : await db().query<SvcNoche>(
    `select i.id::text, i.section_id::text as sec, i.name, ('{"es":"","en":""}'::jsonb || coalesce(i.descr, '{}')) as desc, i.price_cents as cents, i.is_free as gratis, i.svc_kind as k,
            (i.svc_attrs->>'until')::int as until, (i.svc_attrs->>'pax')::int as pax, (i.svc_attrs->>'tables')::int as tables, coalesce((i.svc_attrs->>'hr')::boolean, false) as hr,
            coalesce(i.deposit_cents, 0) as dep, coalesce((select array_agg(x::int order by x::int) from jsonb_array_elements_text(coalesce(i.svc_attrs->'dows', '[]'::jsonb)) x), '{}') as dows,
            coalesce(i.svc_attrs->'inc', '[]'::jsonb) as inc, i.photos[1] as foto,
            case when i.svc_kind = 'evento' then (select '/eventos/' || e.slug from events e where e.id::text = i.svc_attrs->>'event_id' and e.business_id = i.business_id
                                                    and exists (select 1 from event_dates d where d.event_id = e.id and d.listable and d.ends_at > now())) end as ev,
            case when i.svc_kind = 'evento' then (select min(t.price_cents)::int from ticket_types t join events e on e.id = t.event_id
                                                   where e.id::text = i.svc_attrs->>'event_id' and e.business_id = i.business_id and not t.off and t.quantity > 0
                                                     and (t.sales_end_at is null or t.sales_end_at > now())) end as "evDesde",
            case when i.svc_kind = 'evento' then (select to_char(d.local_date, 'YYYY-MM-DD') from event_dates d join events e on e.id = d.event_id
                                                   where e.id::text = i.svc_attrs->>'event_id' and e.business_id = i.business_id and d.listable and d.ends_at > now() order by d.starts_at limit 1) end as "evDia"
       from items i where i.business_id = $1 and ${SERVICIO_VIVO("i")}
        and ${SERVICIO_NOCHE("i")} order by i.sort, i.id`, [negocio]);
  // La Lista sigue a «Esta noche»: sin lista esa noche, no sale; la hora es la de la herramienta.
  // La noche especial sale solo con su evento en vivo (6b).
  // DI (0787) · Donde las mesas con depósito están cerradas, la que lo lleva no sale (la lista y la mesa sin depósito siguen).
  const conDep = !I.rows.some((s) => s.dep > 0 && (s.k === "mesa" || s.k === "vip")) || (await formaAbierta("mesa_deposito", negocio));
  const servicios = I.rows.filter((s) => (conDep || !(s.dep > 0 && (s.k === "mesa" || s.k === "vip"))) && (s.k !== "lista" || h.lista) && (s.k !== "evento" || !!s.ev)).map((s) => ({ ...s, dep: enLugar("noche-reservas") ? 0 : depositoVisible(s.dep, activa), ...(s.k === "lista" && h.listaHasta != null ? { until: h.listaHasta } : {}) }))
    // D6 · El depósito sale solo si el local puede cobrarlo (la misma regla que al reservar, noche-reservas › bookingNoche): si no, no se retiene nada y no se dice.
    .map((s) => (b.cobra && !s.gratis ? s : { ...s, dep: 0 }));
  const usados = new Set(servicios.map((x) => x.sec));
  const lic = (await db().query(`select 1 from licenses l where l.business_id = $1 and l.kind = 'pa_plcb' and l.status = 'valid' and l.member_id is null and licencia_vale(l.id) limit 1`, [negocio])).rowCount! > 0;
  // Hoy (la fecha de la noche, corte 6 AM): ¿abrió, abre más tarde o no abre? Con los días especiales (los lee herramientaNoche).
  const rg = h.rangosHoy.length ? h.rangosHoy : null;
  // La semana: lo anunciado por noche. Se enseña si el local publica su cover o anunció algo.
  const P = h.porFecha ? null : await programaSemana(negocio, h.hoy);
  const semana = P && (b.hay || P.size) ? h.noches.filter((n) => n.abre).map((n) => { const p = P.get(n.fecha);
    return { fecha: n.fecha, dow: n.dow, cover: b.hay ? n.cover : null, artista: p?.artista ?? null, nota: p?.nota ?? null, href: p?.href ?? null, boletos: !!p?.boletos }; }) : [];
  const abre = rg ? hm(rg[0]![0]) - 720 : null, ult = rg ? rg[rg.length - 1]! : null, cierra = ult ? (hm(ult[1]) <= hm(ult[0]) ? hm(ult[1]) + 720 : hm(ult[1]) - 720) : null;
  const ahoraN = b.ahora < 360 ? b.ahora + 720 : b.ahora - 720; // minutos desde las 12 PM de esta noche
  const hoy: NochePublica["hoy"] = !rg ? "cerrado" : abre != null && ahoraN < abre ? "aun" : "abierto";
  const tags = b.fv ?? [];
  return {
    negocio: { id: b.id, nombre: b.name, telefono: b.phone, foto: b.foto }, kind: h.kind, porFecha: h.porFecha,
    secciones: S.rows.filter((x) => usados.has(x.id)), servicios,
    noche: h.porFecha || !b.hay ? null : h.prox, fila: h.porFecha ? null : h.fila, nota: (h.prox && P?.get(h.prox.fecha)?.artista) || h.musicaNota, vestimenta: h.vestimenta, semana,
    otras: h.noches.filter((n, i) => i > 0 && n.abre && n.distinto).slice(0, 3), publicado: b.hay && !h.porFecha,
    hoy, abre, cierra, lic, tags, lista: h.lista && servicios.some((s) => s.k === "lista"), mesas: servicios.some((s) => s.k === "mesa" || s.k === "vip"),
    // Lista y mesas en la app (4nc): con el módulo encendido y sin pausa de To'Latino (Free también, sin depósito; Preguntas #7).
    booking: (b.mods ?? []).includes("rsv") && !(b.off ?? {}).rsv && !(b.off ?? {}).svc,
  };
}
export const esPorFecha = (k: KindNoche) => POR_FECHA.includes(k);
