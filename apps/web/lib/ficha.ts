import "server-only";
import { SUBS_A_LA_VISTA, FILTROS_A_LA_VISTA } from "./visible-publico";
import { cfgSql } from "./config";
import { centroSQL, PUNTO_PUBLICO, type Punto } from "./punto";
import { db } from "./db";
import { foto, slugCat } from "./directorio";
import type { Lang } from "./idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { estado, hora12, restoDelEstado } from "./tarjeta";
import { confianzaDe, garantiaHoy } from "./confianza";
import { licenciasDe, tarjetaLey, tarjetaPorVerificar } from "./licencias";
import { videosVivos, type VideoVivo } from "./video-negocio";
import { historiasDeNegocios } from "./hoy";
import type { Historia } from "./hoy-comun";

/* Ficha del negocio (APP-NEG-LISTING), base de la Fase 1: encabezado, Resumen, horario, fotos, cómo llegar,
   preguntas y Relacionados. Todo lo calcula el servidor; los módulos (menú, servicios, reseñas…) llegan en sus fases. */

type Bi = { es: string; en: string };
type Rango = [string, string];
type Dia = { weekday: number; open: boolean; ranges: Rango[] };

export const ID_NEGOCIO = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/* PLAN §2: un Free muestra las primeras fotos; un Pro, las que suba hasta su tope de lectura. 9n · Las cifras son límites del plan de
   Configuración (free_fotos, pro_fotos; Super Admin › Catálogo › Módulos y Free/Pro): las decide la base (cfg_int) en cada lectura. */

/* Galería (APP-NEG-GALERIA): las fotos visibles del negocio con su id (para reportarlas) y cuáles ya reportó la persona. */
export async function galeria(id: string, userId: string | null) {
  if (!ID_NEGOCIO.test(id) || id.length > 80) return null;
  const b = (await db().query<{ name: string; plan: string }>(
    `select b.name, s.plan from businesses b join business_stats_cache s on s.business_id = b.id where b.id = $1 and b.status = 'active'`, [id])).rows[0];
  if (!b) return null;
  const fotos = (await db().query<{ id: string; url: string }>(
    `select id, url from media where owner_kind = 'business' and owner_id = $1 and status = 'visible' order by sort limit ${b.plan === "pro" ? cfgSql("pro_fotos") : cfgSql("free_fotos")}`,
    [id])).rows;
  const rep = userId && fotos.length
    ? new Set((await db().query<{ id: string }>(`select media_id as id from photo_reports where reporter_user_id = $1 and media_id = any($2::uuid[])`, [userId, fotos.map((f) => f.id)])).rows.map((r) => r.id))
    : new Set<string>();
  return { id, nombre: b.name, fotos: fotos.map((f) => ({ id: f.id, chica: foto(f.url, 420)!, grande: foto(f.url, 1400)!, reportada: rep.has(f.id) })) };
}

const DIA_CORTO = (lang: string): string[] => { const es = lang === "es"; const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("DOM", "SUN"), E2("LUN", "MON"), E2("MAR", "TUE"), E2("MIÉ", "WED"), E2("JUE", "THU"), E2("VIE", "FRI"), E2("SÁB", "SAT")]; };
const DIA_LARGO = (lang: string): string[] => { const es = lang === "es"; const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("DOMINGO", "SUNDAY"), E2("LUNES", "MONDAY"), E2("MARTES", "TUESDAY"), E2("MIÉRCOLES", "WEDNESDAY"), E2("JUEVES", "THURSDAY"), E2("VIERNES", "FRIDAY"), E2("SÁBADO", "SATURDAY")]; };
const MES = (lang: string): string[] => { const es = lang === "es"; const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ENE", "JAN"), E2("FEB", "FEB"), E2("MAR", "MAR"), E2("ABR", "APR"), E2("MAY", "MAY"), E2("JUN", "JUN"), E2("JUL", "JUL"), E2("AGO", "AUG"), E2("SEP", "SEP"), E2("OCT", "OCT"), E2("NOV", "NOV"), E2("DIC", "DEC")]; };
const min = (hm: string) => { const [h = 0, m = 0] = hm.split(":").map(Number); return h * 60 + m; };
const rango = ([a, b]: Rango, lang: Lang) => (a === b ? (lang === "es" ? "24 horas" : "24 hours") : `${hora12(a)} – ${hora12(b)}`);
const duracion = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return h ? `${h} h${r ? ` ${r} min` : ""}` : `${r} min`; };

/* p = desde dónde mide la persona (APP-CIUDAD); sin él, desde el centro de la ciudad del negocio. */
/* 9n · o.equipo: «Ver como cliente» de un negocio que no está activo (oculto, suspendido, en borrador…), solo para el equipo con neg:ver (lo
   decide la página con la sesión del equipo y lo audita); nunca uno fusionado. Sin o.equipo, solo los activos. */
export async function ficha(id: string, lang: Lang, p?: Punto, o?: { equipo?: boolean }) {
  const desde = p ? centroSQL(p) : "c.center";
  if (!ID_NEGOCIO.test(id) || id.length > 80) return null;
  const es = lang === "es", L = (a: string, b: string) => (es ? a : b);
  const r = await db().query<{
    id: string; cat: string; city: string; name: string; plan: string; verified: boolean; rating: number | null; reviews: number;
    subs: string[]; tags: string[]; attrs: Record<string, unknown>; about: Bi | null; founded: number | null; phone: string | null;
    address: string | null; radius: number | null; from_home: boolean; cocina_no: boolean; lat: number | null; lng: number | null; mi: number | null;
    open: boolean; ciudad: string; estado: string; dow: number; hm: string; dia: number; mes: number; logo: string | null; cerrado_hoy: boolean; cerrado_temp: boolean; chat: boolean;
    st: string; staff_off: boolean; items_free: number; cat_corto: string | null;
  }>(
    `select b.id, b.category_id as cat, b.city_id as city, b.name, s.plan, s.verified, s.rating_avg::float as rating, s.review_count as reviews,
            ${SUBS_A_LA_VISTA("b")} as subs, ${FILTROS_A_LA_VISTA("b")} as tags, b.category_attrs as attrs, b.about, b.founded_year as founded, b.phone,
            case when b.works_from_home then null else b.address end as address, b.service_radius_mi as radius, b.works_from_home as from_home,
            ${PUNTO_PUBLICO("b")},
            b.category_id = 'NEG-FOOD' and b.works_from_home and b.id = any (cocinas_de_casa()) and not permiso_vigente(b.id, 'licencia_alimentos_casa') as cocina_no,
            case when b.geo_publico is null then null else round((st_distance(b.geo_publico, ${desde}) / 1609.34)::numeric, 1)::float end as mi,
            negocio_abierto(b.id, now() at time zone c.timezone) as open,
            exists (select 1 from business_members m where m.business_id = b.id and m.kind = 'owner' and m.status = 'active') as chat,
            c.name as ciudad, c.state as estado,
            ${cfgSql("free_items")} as items_free,
            extract(dow from now() at time zone c.timezone)::int as dow, to_char(now() at time zone c.timezone, 'HH24:MI') as hm,
            extract(day from now() at time zone c.timezone)::int as dia, extract(month from now() at time zone c.timezone)::int as mes,
            b.logo_url as logo, coalesce(b.closed_on = (now() at time zone c.timezone)::date, false) as cerrado_hoy, coalesce(b.temp_closed_until > now(), false) as cerrado_temp,
            b.status as st, coalesce(b.modules_off, '{}'::jsonb) ? 'staff' as staff_off,
            (select x.short->>'es' from categories x where x.id = b.category_id) as cat_corto
       from businesses b join business_stats_cache s on s.business_id = b.id join cities c on c.id = b.city_id
      where b.id = $1 and (b.status = 'active' or ($2::boolean and b.status <> 'merged'))`,
    [id, o?.equipo === true],
  );
  const b = r.rows[0];
  if (!b) return null;

  const [fotos, horas, subs, faqs, enlaces, gente, amen, lic, vids, hist, confH] = await Promise.all([
    db().query<{ url: string }>(`select url from media where owner_kind = 'business' and owner_id = $1 and status = 'visible' order by sort limit ${b.plan === "pro" ? cfgSql("pro_fotos") : cfgSql("free_fotos")}`, [id]),
    db().query<Dia>(`select weekday, open, ranges from business_hours where business_id = $1 and module = '' order by weekday`, [id]),
    db().query<{ n: string }>(`select name->>$2 as n from subcategorias_vivas where id = any($1::text[]) order by array_position($1::text[], id)`, [b.subs, lang]),
    db().query<{ q: string; a: string }>(`select question->>$2 as q, answer->>$2 as a from faqs where business_id = $1 order by sort`, [id, lang]),
    relacionados(id, lang, desde),
    // Quién está detrás (Tu página · Equipo): solo quien aceptó y sale en la página, el dueño primero.
    db().query<{ kind: string; name: string; nick: string | null; role: Bi | null; photo: string | null; bio: Bi | null }>(
      `select kind, display_name as name, nickname as nick, role, photo_url as photo, bio from business_members
        where business_id = $1 and status = 'active' and show_on_page and hidden_by_admin is null and leaving is null
          and not exists (select 1 from businesses x where x.id = $1 and (x.staff_hidden or coalesce(x.modules_off, '{}'::jsonb) ? 'staff'))
        order by (kind = 'owner') desc, sort, id limit 8`, [id]),
    // En el local (Quiénes somos · EN TU NEGOCIO): claves del catálogo.
    db().query<{ icon: string | null; l: string }>(
      `select a.icon, a.label->>$2 as l from businesses b cross join unnest(b.amenities) with ordinality u(k, o) join amenities a on a.key = u.k where b.id = $1 order by u.o`, [id, lang]),
    // ¿Puede hacerlo por ley? (Trámites y profesionales): sus licencias con su estado real.
    b.cat === "NEG-PRO" ? licenciasDe(id) : Promise.resolve([]),
    // C-001 · Pro: el video aprobado (portada) y la historia de Hoy (el anillo del logo en la ficha de siempre).
    b.plan === "pro" ? videosVivos([id]) : Promise.resolve(new Map()),
    b.plan === "pro" ? historiasDeNegocios([id]) : Promise.resolve(new Map()),
    // H-3 · Hogar: lo que declara, lo verificado y la garantía general. Sale también en Free: es lo que se mira antes de dejar entrar a alguien en casa.
    b.cat === "NEG-HOGAR" ? Promise.all([confianzaDe([id]), garantiaHoy(id, null)]) : Promise.resolve(null),
  ]);
  const pro = b.plan === "pro", n = b.reviews, dias = horas.rows, ahora = { dow: b.dow, hm: b.hm };
  const urls = fotos.rows.map((x) => x.url);
  const st = estado(dias, ahora, b.open, lang, (b.attrs.tarjeta as { status?: Bi } | undefined)?.status ?? null, b.cerrado_hoy, b.cerrado_temp);
  const estadoCorto = b.cerrado_temp ? L("Cerrado temporalmente", "Temporarily closed") : b.cerrado_hoy ? L("Cerrado hoy", "Closed today") : b.open ? L("Abierto", "Open") : L("Cerrado", "Closed");
  const nota = restoDelEstado(st.text, estadoCorto);
  const iniciales = b.name.split(" ").filter((w) => w.length > 2).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const fecha = `${DIA_LARGO(lang)[b.dow]} ${es ? `${b.dia} ${MES("es")[b.mes - 1]}` : `${MES("en")[b.mes - 1]} ${b.dia}`}`;
  const hoyCorto = `${DIA_CORTO(lang)[b.dow]} ${es ? `${b.dia} ${MES("es")[b.mes - 1]}` : `${MES("en")[b.mes - 1]} ${b.dia}`}`;
  const hoy = dias.find((d) => d.weekday === b.dow);
  const t = min(b.hm);

  // Horario Pro (HoursPro): los rangos reales de hoy, la cuenta regresiva, cambios programados y la semana.
  const rangosHoy = hoy?.open && !b.cerrado_hoy && !b.cerrado_temp ? hoy.ranges : [];
  const hpToday = rangosHoy.length
    ? rangosHoy.map((rg, i) => {
        const ahoraDentro = b.open && min(rg[0]) <= t && (min(rg[1]) > t || min(rg[1]) <= min(rg[0]));
        const pasado = min(rg[1]) > min(rg[0]) && t >= min(rg[1]);
        const ultimo = i === rangosHoy.length - 1;
        return {
          range: rango(rg, lang), label: ultimo && rg[0] !== rg[1] ? L(`Cierra a las ${hora12(rg[1])}`, `Closes at ${hora12(rg[1])}`) : "",
          op: pasado ? 0.45 : 1, dot: ahoraDentro ? "var(--tl-open)" : "var(--tl-white)", ring: ahoraDentro ? "var(--tl-open)" : "var(--tl-ink)",
          nowDisp: ahoraDentro ? "inline-block" : "none", lineDisp: ultimo ? "none" : "block",
        };
      })
    : [{ range: L("Hoy cerrado", "Closed today"), label: "", op: 1, dot: "var(--tl-white)", ring: "rgba(11,14,18,.3)", nowDisp: "none", lineDisp: "none" }];
  const prox = proximoCambio(dias, b.dow, t, b.open);
  const hpWeek = [1, 2, 3, 4, 5, 6, 0].map((wd) => {
    const d = dias.find((x) => x.weekday === wd), esHoy = wd === b.dow;
    const lineas = d?.open && d.ranges.length
      ? d.ranges.map((rg) => ({ range: rango(rg, lang), type: "", color: "var(--tl-ink)", dash: "transparent", fg: "var(--tl-ink)", weight: esHoy ? 800 : 600 }))
      : [{ range: L("Cerrado", "Closed"), type: "", color: "rgba(11,14,18,.12)", dash: "transparent", fg: "rgba(11,14,18,.6)", weight: 600 }];
    return { d: esHoy ? L("HOY", "TODAY") : DIA_CORTO(lang)[wd], dc: esHoy ? (b.open ? "var(--tl-open-text)" : "var(--tl-danger)") : "rgba(11,14,18,.6)", lines: lineas, tag: "", tagDisp: "none", tagBg: "", tagFg: "" };
  });
  const cambios = await db().query<{ desde: string; hasta: string; closed: boolean; ranges: Rango[]; label: Bi | null }>(
    `select to_char(h.date_from, 'YYYY-MM-DD') as desde, to_char(h.date_to, 'YYYY-MM-DD') as hasta, h.closed, h.ranges, h.label
       from special_hours h join businesses b on b.id = h.business_id join cities c on c.id = b.city_id
      where h.business_id = $1 and h.status = 'active' and h.kind <> 'season' and h.date_to >= (now() at time zone c.timezone)::date order by h.date_from limit 3`, [id]);
  const hpChanges = cambios.rows.length
    ? cambios.rows.map((c) => ({ dateLong: c.desde === c.hasta ? c.desde : `${c.desde} – ${c.hasta}`, name: c.label?.[lang] ?? "", tagFg: c.closed ? "var(--tl-danger)" : "var(--tl-action)", text: c.closed ? L("Cerrado", "Closed") : c.ranges.map((x) => rango(x, lang)).join(" · ") }))
    : [{ dateLong: L("Sin cambios programados", "No scheduled changes"), name: L("Horario de siempre", "Regular hours"), tagFg: "rgba(11,14,18,.35)", text: "" }];

  // Hoy (TodayCard): estado en una frase + cómo atiende + hasta 3 datos reales de la tarjeta del negocio.
  const tj = (b.attrs.tarjeta ?? {}) as { eta?: Partial<Bi>; fee?: Partial<Bi>; offer?: Partial<Bi> };
  const eta = tj.eta?.[lang] ?? "", fee = tj.fee?.[lang] ?? "";
  const tag = (k: string) => b.tags.includes(k), dl = tag("delivery"), pk = tag("pickup"), di = tag("dinein");
  const tras = (pref: string) => (eta.indexOf(pref) === 0 ? eta.slice(pref.length + 1) : "");
  const cols: { k: string; v: string }[] = [];
  if (dl && tras("Delivery")) cols.push({ k: "DELIVERY", v: tras("Delivery") });
  const listo = tras("Recoger") || tras("Pickup");
  if (pk && listo) cols.push({ k: L("RECOGER", "PICKUP"), v: listo });
  if (dl && /\$/.test(fee)) cols.push({ k: L("ENVÍO", "FEE"), v: fee.replace("Delivery ", "") });
  if (di && cols.length < 3) cols.push({ k: L("EN EL LOCAL", "DINE-IN"), v: L("Para comer aquí", "Eat in") });
  const hogar = b.cat === "NEG-HOGAR"; // el trabajo es en la casa de quien lo pide: no hay «local» donde pagar
  if (cols.length && cols.length < 3) cols.push({ k: L("PAGO", "PAYMENT"), v: hogar ? L("Al negocio, en persona", "To the business, in person") : L("En el local", "In store") });
  const modosTxt = modosFrase(dl, pk, di, lang);
  const tituloHoy = b.cerrado_temp ? L("Cerrado temporalmente", "Temporarily closed") : b.cerrado_hoy ? L("Cerrado hoy", "Closed today") : b.open
    ? (prox.cierra ? L(`Abierto hasta las ${hora12(prox.cierra)}`, `Open until ${hora12(prox.cierra)}`) : L("Abierto las 24 horas", "Open 24 hours"))
    : prox.abre ? (prox.dias === 0 ? L(`Abre a las ${hora12(prox.abre)}`, `Opens at ${hora12(prox.abre)}`) : prox.dias === 1 ? L(`Abre mañana a las ${hora12(prox.abre)}`, `Opens tomorrow at ${hora12(prox.abre)}`) : L(`Abre el ${DIA_LARGO("es")[(b.dow + prox.dias) % 7]!.toLowerCase()} a las ${hora12(prox.abre)}`, `Opens ${DIA_LARGO("en")[(b.dow + prox.dias) % 7]!.charAt(0)}${DIA_LARGO("en")[(b.dow + prox.dias) % 7]!.slice(1).toLowerCase()} at ${hora12(prox.abre)}`))
    : L("Cerrado", "Closed");
  const hoyCard = {
    ...({ modos: modosTxt } as { modos?: string }), // A-2 · para volver a decir el pago cuando el negocio cobra con tarjeta (hoyConTarjeta)
    ...({ ofrece: { dl, pk, di } } as { ofrece?: { dl: boolean; pk: boolean; di: boolean } }), // C-1 · lo que dice ofrecer, para hoySinPedidos cuando no se puede pedir en la app
    ...({} as { noVende?: boolean }), // hoyNoVende: la ficha nueva enseña la tarjeta aunque no traiga más datos
    eyebrow: `${L("HOY", "TODAY")} · ${fecha}`, title: tituloHoy, dot: b.open ? "var(--tl-open)" : "var(--tl-danger)",
    sub: `${modosTxt}${hogar ? L("Pagas al terminar la visita.", "You pay when the visit is done.") : L("Pagas en el local.", "You pay in store.")}`, cols,
  };

  // Semana simple (Free) y el horario de cada día.
  const semana = [1, 2, 3, 4, 5, 6, 0].map((wd, i) => {
    const d = dias.find((x) => x.weekday === wd), esHoy = wd === b.dow;
    return { d: esHoy ? L("HOY", "TODAY") : DIA_CORTO(lang)[wd]!, v: d?.open && d.ranges.length ? d.ranges.map((x) => rango(x, lang)).join(" · ") : L("Cerrado", "Closed"), hoy: esHoy, primero: i === 0 };
  });

  const enCasa = b.from_home || (b.cat === "NEG-HOGAR" && !!b.radius);
  return {
    id: b.id, cat: b.cat, pro, itemsFree: b.items_free, nombre: b.name, verificado: b.verified, abierto: b.open, telefono: b.phone, lat: b.lat, lng: b.lng, situacion: b.st,
    mensajes: b.chat, // Mensajes (2p): solo negocios con dueño en To'Latino
    hero: foto(urls[0] ?? null, 650), mosaico: [urls[1] ?? urls[0] ?? null, urls[2] ?? urls[0] ?? null].map((u) => foto(u, 650)),
    video: pro ? (vids as Map<string, VideoVivo>).get(b.id) ?? null : null, historia: pro ? (hist as Map<string, Historia>).get(b.id) ?? null : null,
    logo: pro && b.logo ? b.logo : null, iniciales, fotos: urls.map((u) => foto(u, 350)!), nFotos: urls.length,
    subsLinea: subs.rows.map((x) => x.n).join(" · "),
    s1: n >= 5 ? (b.rating?.toFixed(1) ?? "") : n > 0 ? String(n) : L("Nuevo", "New"), s1Estrella: n >= 5,
    s1Sub: n >= 5 ? `${n} ${L("RESEÑAS", "REVIEWS")}` : n > 1 ? L("RESEÑAS", "REVIEWS") : n === 1 ? L("RESEÑA", "REVIEW") : "EN TO'LATINO",
    metaD: `${n >= 5 ? `★ ${b.rating?.toFixed(1)} (${n} ${L("RESEÑAS", "REVIEWS")})` : n > 0 ? `${n} ${n === 1 ? L("RESEÑA", "REVIEW") : L("RESEÑAS", "REVIEWS")}` : L("NUEVO EN TO'LATINO", "NEW ON TO'LATINO")} · ${b.mi ?? "—"} MI · ${b.ciudad.toUpperCase()}`,
    estado: st.text, // C-006 · el estado junto al nombre dice el porqué cuando no es el horario de siempre (cierre temporal o día especial).
    estadoCorto, estadoNota: nota.toUpperCase(), estadoResto: nota ? `· ${nota}` : "",
    dist: b.mi != null ? `${b.mi} mi` : "—", ciudad: b.ciudad.toUpperCase(),
    oferta: pro ? tj.offer?.[lang] ?? null : null,
    sobre: b.about?.[lang] || b.about?.es || null, desde: b.founded ? L(`EN ${b.ciudad.toUpperCase()} DESDE ${b.founded}`, `IN ${b.ciudad.toUpperCase()} SINCE ${b.founded}`) : null,
    hoy: hoyCard,
    horario: { data: { hpToday, hpChanges, hpWeek, hpCountdown: prox.minutos != null ? duracion(prox.minutos) : "" },
      dateLabel: `${L("HOY", "TODAY")} · ${hoyCorto}`, status: b.open ? L("Abierto", "Open") : L("Cerrado", "Closed"),
      nextLabel: prox.minutos == null ? "" : b.open ? L("Cierra en", "Closes in") : L("Abre en", "Opens in") },
    semana,
    estadoUS: b.estado,
    direccion: enCasa ? null : b.address?.replace(/, ([A-Z][a-z]+) PA$/, ", $1, PA") ?? null,
    zona: enCasa && b.radius ? L(`Va a domicilio hasta ${b.radius} mi`, `Comes to you up to ${b.radius} mi`) : null,
    direccionMeta: `${b.mi ?? "—"} MI · ${b.ciudad.toUpperCase()}, ${b.estado}`,
    lista: b.cat_corto ? `/c/${slugCat(b.cat_corto)}` : "/negocios", // a dónde va la flecha si se entró directo (lib/volver-atras.ts)
    faqs: faqs.rows, relacionados: enlaces,
    quien: pro ? quienDetras(gente.rows, b.about?.[lang] || b.about?.es || null, b.founded, b.ciudad, b.verified, lang) : null,
    // C-006 · El equipo de la ficha nueva (Pro): quien aceptó salir en la página, el dueño primero (lo mismo que «Quién está detrás»).
    // 9n · Staff en pausa (modules_off.staff, Negocios 360° o el Catálogo por ciudad): la página no presenta al equipo (pestaña, riel, «Ver equipo», tarjetas y «Quién está detrás»); reservar no cambia.
    equipoOff: b.staff_off,
    cocinaNo: b.cocina_no, // cocina en su casa y todavía no tiene el permiso: no puede vender (0859)
    equipo: pro ? gente.rows.map((x, i) => ({ id: `m${i}`, name: x.name, role: x.role?.[lang] || x.role?.es || (x.kind === "owner" ? L("Dueño", "Owner") : ""), foto: x.photo, owner: x.kind === "owner" })) : [],
    amen: pro ? amen.rows.map((a) => ({ icon: a.icon ?? "check", l: a.l })) : [],
    amenK: enCasa ? L("CÓMO TRABAJA", "HOW THEY WORK") : L("EN EL LOCAL", "AT THE PLACE"),
    conf: confH ? { l: confH[0].get(id) ?? [], garantia: confH[1] } : null,
    ley: pro && b.cat === "NEG-PRO" ? leyDe(lic, Array.isArray(b.attrs.cant) ? (b.attrs.cant as string[])[es ? 0 : 1] ?? null : null, lang) : null,
  };
}

/* 23 dic · Lo que el dueño declaró y el equipo todavía no revisó se dice así («por verificar»), y sin el icono de verificada. */
function leyDe(lic: Parameters<typeof tarjetaLey>[0], cant: string | null, lang: Lang) {
  // Solo la que vale hoy, o la que nadie ha revisado todavía; una vencida, no encontrada, revocada o que dejó de contar por falta de fecha no dice qué puede hacer.
  const val = lic.filter((l) => l.vale), rv = lic.filter((l) => l.status === "review" && !l.checked), rev = !val.length && rv.length > 0;
  const x = rev ? tarjetaPorVerificar(rv, cant, lang) : tarjetaLey(val, cant, lang);
  return x && { ...x, rev, texto: rev ? `${lang === "es" ? "Por verificar: To’Latino todavía no la ha revisado." : "To be verified: To’Latino has not reviewed it yet."} ${x.texto}`.trim() : x.texto };
}

/* «Delivery, recoger o comer aquí. »: cómo atiende, en una frase. KP · Con más de una forma, las cortas: «Recoger o comer aquí» (en el teléfono chico, dos líneas). */
function modosFrase(dl: boolean, pk: boolean, di: boolean, lang: Lang): string {
  const L = (a: string, b: string) => (lang === "es" ? a : b), varias = [dl, pk, di].filter(Boolean).length > 1;
  const modos = [dl ? "delivery" : null, pk ? L(varias ? "recoger" : "para recoger", "pickup") : null, di ? L(varias ? "comer aquí" : "para comer aquí", "dine-in") : null].filter(Boolean) as string[];
  const ms = modos.length > 1 ? `${modos.slice(0, -1).join(", ")}${L(" o ", " or ")}${modos[modos.length - 1]}` : modos[0] ?? "";
  return ms ? `${ms.charAt(0).toUpperCase()}${ms.slice(1)}. ` : "";
}
/* COM-33 · Se pide en la app, pero no todo lo que el negocio dice ofrecer (p. ej. delivery sin forma de cobrarlo): la frase dice solo lo que el menú deja pedir, y sin el costo de un envío que no hay. */
export function hoyLoQueSePide<H extends { sub: string; modos?: string; cols: { k: string; v: string }[]; ofrece?: { dl: boolean; pk: boolean; di: boolean } }>(hoy: H, puede: { dl: boolean; pk: boolean }, lang: Lang): H {
  const o = hoy.ofrece;
  if (!o || !((o.dl && !puede.dl) || (o.pk && !puede.pk))) return hoy;
  const L = (a: string, b: string) => (lang === "es" ? a : b), n = { dl: o.dl && puede.dl, pk: o.pk && puede.pk, di: o.di }, modos = modosFrase(n.dl, n.pk, n.di, lang);
  const quita = [...(n.dl ? [] : ["DELIVERY", L("ENVÍO", "FEE")]), ...(n.pk ? [] : [L("RECOGER", "PICKUP")])], cols = hoy.cols.filter((c) => !quita.includes(c.k));
  return { ...hoy, modos, ofrece: n, sub: `${modos}${hoy.sub.slice((hoy.modos ?? "").length)}`, cols: cols.some((c) => c.k !== L("PAGO", "PAYMENT")) ? cols : [] };
}

/* A-2 · La tarjeta de HOY no dice «en el local» si el negocio cobra con tarjeta en la app. La página lo sabe con lo que ya cargó (menú, mercado o
   tienda). otra: con qué más se paga (efectivo «siempre», solo al «recoger» o solo en la «entrega»; «local» = se paga en la caja de la tienda; null = solo tarjeta). */
export function hoyConTarjeta<H extends { sub: string; modos?: string; cols: { k: string; v: string }[] }>(hoy: H, otra: "siempre" | "recoger" | "entrega" | "local" | null, lang: Lang): H {
  const L = (a: string, b: string) => (lang === "es" ? a : b), k = L("PAGO", "PAYMENT");
  const frase = otra === "siempre" ? L("Pagas con tarjeta en la app o en efectivo.", "You pay by card in the app or in cash.")
    : otra === "recoger" ? L("Pagas con tarjeta en la app, o en efectivo al recoger.", "You pay by card in the app, or in cash at pickup.")
    : otra === "entrega" ? L("Pagas con tarjeta en la app, o en efectivo al recibir.", "You pay by card in the app, or in cash on delivery.")
    : otra === "local" ? L("Pagas con tarjeta en la app o en el local.", "You pay by card in the app or in store.") : L("Pagas con tarjeta en la app.", "You pay by card in the app.");
  const v = otra === "siempre" ? L("Tarjeta o efectivo", "Card or cash") : otra === "recoger" ? L("Tarjeta; efectivo al recoger", "Card; cash at pickup") : otra === "entrega" ? L("Tarjeta; efectivo al recibir", "Card; cash on delivery") : otra === "local" ? L("Tarjeta o en el local", "Card or in store") : L("Tarjeta en la app", "Card in the app");
  return { ...hoy, sub: `${hoy.modos ?? ""}${frase}`, cols: hoy.cols.map((c) => (c.k === k ? { k, v } : c)) };
}

/* C-1 · Ofrece delivery o recoger pero NO puede recibir pedidos en la app (sin el módulo, sin forma de cobro o sin pedidos Free este mes): la tarjeta de HOY
   lo dice («pide llamando») y no promete costo de envío, tampoco dentro del texto que escribió el negocio («en 45 min · envío hoy $4.99»). Si no ofrece ninguna
   de las dos, la tarjeta queda como estaba. sinEnvio: un mercado Gratis con el mes lleno tampoco ofrece el envío. */
export function hoySinPedidos<H extends { sub: string; cols: { k: string; v: string }[]; ofrece?: { dl: boolean; pk: boolean; di: boolean } }>(hoy: H, conTelefono: boolean, lang: Lang, sinEnvio = false): H {
  const L = (a: string, b: string) => (lang === "es" ? a : b), { dl: dl0 = false, pk = false, di = false } = hoy.ofrece ?? {}, dl = dl0 && !sinEnvio;
  if (!dl0 && !pk) return hoy;
  const que = dl && pk ? L("Delivery o recoger", "Delivery or pickup") : dl ? "Delivery" : L("Recoger", "Pickup");
  const como = conTelefono ? L("pide llamando", "call to order") : L("pide en el local", "order in store");
  const cols = hoy.cols.filter((c) => c.k !== L("ENVÍO", "FEE") && c.k !== L("PAGO", "PAYMENT") && !(sinEnvio && c.k === "DELIVERY"))
    .map((c) => ({ ...c, v: c.v.split(" · ").filter((x) => !/env[ií]o|delivery|\$/i.test(x)).join(" · ") })).filter((c) => c.v);
  const local = L("EN EL LOCAL", "DINE-IN");
  if (di && cols.length < 3 && !cols.some((c) => c.k === local)) cols.push({ k: local, v: L("Para comer aquí", "Eat in") });
  if (cols.length < 3) cols.push({ k: L("PAGO", "PAYMENT"), v: dl ? L("Al recibir o en el local", "On delivery or in store") : L("En el local", "In store") }); // con la fila vacía quedaba una raya sola
  return { ...hoy, sub: `${dl || pk ? `${que}: ${como}. ` : ""}${dl ? L("Pagas al recibir o en el local.", "You pay on delivery or in store.") : L("Pagas en el local.", "You pay in store.")}`, cols };
}

/* 25 dic · Quien cocina en su casa y todavía no tiene su permiso no puede vender, ni en la app ni por teléfono, y su casa no es un local: ni cómo pedir, ni cómo pagar, ni tiempos de entrega. */
export function hoyNoVende<H extends { sub: string; cols: { k: string; v: string }[] }>(hoy: H, lang: Lang): H {
  return { ...hoy, sub: lang === "es" ? "Todavía no recibe pedidos." : "Not taking orders yet.", cols: [], noVende: true };
}

/* Cuándo cierra (si está abierto) o cuándo abre (si no), mirando hasta 7 días adelante. */
function proximoCambio(dias: Dia[], dow: number, t: number, abierto: boolean): { cierra?: string; abre?: string; dias: number; minutos: number | null } {
  const de = (k: number) => dias.find((d) => d.weekday === (((dow + k) % 7) + 7) % 7);
  if (abierto) {
    const hoy = de(0), ayer = de(-1);
    const r = hoy?.ranges.find(([a, b]) => min(a) <= t && (min(b) > t || min(b) <= min(a))) ?? ayer?.ranges.find(([a, b]) => min(b) <= min(a) && t < min(b));
    if (!r || r[0] === r[1]) return { dias: 0, minutos: null };
    const fin = min(r[1]) > t ? min(r[1]) : min(r[1]) + 24 * 60;
    return { cierra: r[1], dias: 0, minutos: fin - t };
  }
  for (let k = 0; k <= 7; k++) {
    const d = de(k);
    if (!d?.open) continue;
    const a = d.ranges.map(([x]) => x).filter((x) => k > 0 || min(x) > t).sort((x, y) => min(x) - min(y))[0];
    if (a) return { abre: a, dias: k, minutos: k * 24 * 60 + min(a) - t };
  }
  return { dias: 0, minutos: null };
}

/* Relacionados: sucursales y negocios del mismo dueño que los DOS confirmaron (business_links.status = 'ok'),
   con la nota que este negocio escribió del otro. */
async function relacionados(id: string, lang: Lang, desde: string) {
  const r = await db().query<{ id: string; kind: string; nota: string | null; name: string; verified: boolean; rating: number | null; reviews: number; mi: number | null; address: string | null; open: boolean; foto: string | null; tags: string[]; subs: string | null; radius: number | null; from_home: boolean; lat: number | null; lng: number | null; phone: string | null }>(
    // nosemgrep: tolatino-sql-con-texto-interpolado — desde es centroSQL(p) (números validados) o «c.center»
    `select o.id, l.kind, case when l.a_id = $1 then l.note_a->>$2 else l.note_b->>$2 end as nota, o.name, s.verified, s.rating_avg::float as rating,
            s.review_count as reviews, case when o.geo_publico is null then null else round((st_distance(o.geo_publico, ${desde}) / 1609.34)::numeric, 1)::float end as mi,
            case when o.works_from_home then null else o.address end as address, negocio_abierto(o.id, now() at time zone c.timezone) as open, ${FILTROS_A_LA_VISTA("o")} as tags,
            (select m.url from media m where m.owner_kind = 'business' and m.owner_id = o.id and m.status = 'visible' order by m.sort limit 1) as foto,
            (select string_agg(x.n, ' · ' order by x.p) from (select sc.name->>$2 as n, array_position(${SUBS_A_LA_VISTA("o")}, sc.id) as p from subcategorias_vivas sc where sc.id = any(${SUBS_A_LA_VISTA("o")}) order by 2 limit 2) x) as subs,
            o.service_radius_mi as radius, o.works_from_home as from_home, ${PUNTO_PUBLICO("o")}, o.phone
       from business_links l
       join businesses o on o.id = case when l.a_id = $1 then l.b_id else l.a_id end and o.status = 'active'
       join business_stats_cache s on s.business_id = o.id
       join cities c on c.id = o.city_id
      where (l.a_id = $1 or l.b_id = $1) and l.status = 'ok' and l.hidden_by_admin is null
      order by l.kind desc, o.name`,
    [id, lang],
  );
  const es = lang === "es", L = (a: string, b: string) => (es ? a : b);
  const SV: Record<string, string> = { delivery: "Delivery", pickup: L("Recoger", "Pickup"), dinein: L("Para comer aquí", "Dine-in"), catering: "Catering" };
  return r.rows.map((x) => {
    const suc = x.kind === "sucursal", movil = x.from_home && !!x.radius;
    return {
      id: x.id, grupo: suc ? L("SUCURSALES", "LOCATIONS") : L("DEL MISMO DUEÑO", "SAME OWNER"), tag: suc ? L("SUCURSAL", "LOCATION") : L("MISMO DUEÑO", "SAME OWNER"),
      nombre: x.name, verificado: x.verified, foto: foto(x.foto, 420),
      meta: `★ ${x.rating?.toFixed(1) ?? "—"} (${x.reviews}) · ${movil ? L(`A DOMICILIO · HASTA ${x.radius}`, `MOBILE · UP TO ${x.radius}`) : x.mi ?? "—"} MI${((d) => (d ? ` · ${d}` : ""))(suc ? (x.address ?? "").replace(/, Hazleton PA$/, "") : x.subs ?? "")}`.toUpperCase(),
      abierto: x.open, nota: x.nota ?? "", chips: x.tags.filter((k) => SV[k]).slice(0, 3).map((k) => SV[k]!),
      cta: suc ? L("Ver sucursal", "See location") : L("Ver negocio", "See business"),
      movil, telefono: x.phone, lat: x.lat, lng: x.lng,
    };
  });
}

/* Una vista de la página del negocio (las cifras del panel: «VISTAS · 7 DÍAS», «VISTAS HOY»). Día de la ciudad del
   negocio; no cuenta a la gente del propio negocio ni a los robots. Una fila por negocio y día (derivado, nadie lo edita). */
const ROBOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp/i;
export async function registrarVista(id: string, userId: string | null, ua: string | null, dev: string | null = null) {
  if (!ID_NEGOCIO.test(id) || id.length > 80 || !ua || ROBOT.test(ua)) return;
  const r = await db().query<{ dia: string }>(
    `insert into business_views_daily (business_id, day, n)
     select b.id, (now() at time zone c.timezone)::date, 1 from businesses b join cities c on c.id = b.city_id
      where b.id = $1 and b.status = 'active'
        and not exists (select 1 from business_members m where m.business_id = b.id and m.user_id = $2::uuid and m.status = 'active')
     on conflict (business_id, day) do update set n = business_views_daily.n + 1
     returning day::text as dia`, [id, userId]);
  // 9g · «Sin repetidos» (L127): una vez por persona (o teléfono) y día; solo la huella con la sal del día (lib/analitica-derivados.ts).
  const dia = r.rows[0]?.dia, quien = userId ?? dev;
  if (!dia || !quien) return;
  const { huellaVista } = await import("./analitica-derivados");
  const nueva = await db().query(`insert into business_view_marks (business_id, day, mark) values ($1, $2::date, $3) on conflict do nothing`, [id, dia, huellaVista(quien, dia)]);
  if (nueva.rowCount) await db().query(`update business_views_daily set unicos = unicos + 1 where business_id = $1 and day = $2::date`, [id, dia]);
}

/* Resumen · Quién está detrás (OwnerCard 15b): la persona (el dueño con sus palabras) o, sin ella, el texto del negocio;
   su equipo (hasta 3 fotos) y la franja de lo verificado. Pro (en Free se duerme, como en el prototipo freeCut). */
function quienDetras(gente: { kind: string; name: string; nick: string | null; role: Bi | null; photo: string | null; bio: Bi | null }[], about: string | null, founded: number | null, ciudad: string, verified: boolean, lang: Lang) {
  const es = lang === "es", L = (a: string, b: string) => (es ? a : b);
  const p = gente.find((x) => x.kind === "owner" && x.bio?.es), quote = p ? (p.bio?.[lang] || p.bio?.es || "") : "";
  if (!p && !about) return null;
  const otros = gente.filter((x) => x !== p).slice(0, 3);
  const corto = (n: string) => { const w = n.split(" "); return w.length > 2 ? w.slice(0, -1).join(" ") : w[0]!; };
  const nombres = otros.map((x) => corto(x.name));
  const lista = nombres.length < 2 ? nombres[0] ?? "" : `${nombres.slice(0, -1).join(", ")}${L(" y ", " and ")}${nombres[nombres.length - 1]}`;
  return {
    photo: p?.photo ?? "", name: p ? p.name : "", role: p ? (p.role?.[lang] || p.role?.es || (es ? "Dueño" : "Owner")) : "",
    nick: p?.nick ? L(`LE DICEN ${p.nick.toUpperCase()}`, `KNOWN AS ${p.nick.toUpperCase()}`) : "", quote,
    about: p ? "" : about ?? "", since: p ? "" : founded ? L(`EN ${ciudad.toUpperCase()} DESDE ${founded}`, `IN ${ciudad.toUpperCase()} SINCE ${founded}`) : "",
    team: p ? otros.filter((x) => x.photo).map((x) => x.photo!) : [], teamLabel: p && otros.length ? `${L("Con ", "With ")}${lista}` : "",
    // «Teléfono verificado» solo si el dueño entró con su teléfono (código por SMS); nada que no sea cierto.
    trust: [...(verified ? [{ icon: "verified", label: L("Sello To'Latino", "To'Latino seal"), tone: "ok" }] : gente.some((x) => x.kind === "owner") ? [{ icon: "phone", label: L("Teléfono verificado", "Phone verified"), tone: "ok" }] : []),
      ...(founded ? [{ icon: "store", label: L(`En ${ciudad} desde ${founded}`, `In ${ciudad} since ${founded}`), tone: "info" }] : [])],
  };
}

/* 9n-8 · Si el negocio se fusionó con otro (Super Admin › Negocios › Posibles duplicados), a cuál lleva su página. Sigue la cadena (tope 5). */
export async function fusionadoEn(id: string): Promise<string | null> {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || id.length > 80) return null;
  let x = id;
  for (let i = 0; i < 5; i++) {
    const r = (await db().query<{ into: string | null; st: string }>(`select merged_into as into, status as st from businesses where id = $1`, [x])).rows[0];
    if (!r || r.st !== "merged" || !r.into) return x === id ? null : x;
    x = r.into;
  }
  return x === id ? null : x;
}
