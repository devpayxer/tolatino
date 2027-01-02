import "server-only";
import { faltaParaRecibir, serviciosSinQuien } from "./recibe-citas";
import { DOMICILIO_LISTO } from "./lugar-auto";
import { moduloPrecio, sugerirPrecio } from "./precio-nivel";
import { vendeAlcohol } from "./admin-alcohol-comun";
import { estadoDeKind } from "./estados";
import { esInspeccion } from "./licencias-comun";
import { motivoParaNegocio } from "./motivo-seguridad";
import { permisosDe, SIN_PERMISOS } from "./permisos-negocio";
import { especialidadPanel, SIN_PEDIR } from "./especialidad-servicio";
import { quienValido } from "./quien-belleza";
import { valor, valores } from "./config";
import { tiendaPuedeCitas } from "./citas-tienda";
import { db } from "./db";
import { NEGOCIO_DELICADO } from "./delicado-equipo";
import { cobroDelPanel } from "./cobro-panel";
import { yo, type Yo } from "./cuenta";
import type { Lang } from "./idioma";
import { TLOnbNeg } from "./onb/datos";
import { aPanel, FREE_CORTA, fuerza, prueba, seDuerme, type DiaPanel } from "./panel-reglas";
import { topeFreeDe } from "./pedir";
import { citasSinTope } from "./plan";
import { estado } from "./tarjeta";
import { clienteReservado } from "./equipo-partes";
import { licenciasPanel, licenciasEquipo } from "./licencias";
import { tieneVideoAprobado, videoPanel } from "@/lib/video-negocio";
import { sigueCatalogo } from "@/lib/onb/alta-catalogo";
import { SERVICIOS_CONTADOS } from "@/lib/visible-publico";
import { AMEN_TRANS } from "@/lib/transporte-comun";
import { LE_QUEDA_VIVO, TIPOS_VIVOS } from "./lo-vivo";
import { panelLimpio } from "./panel-limpio";

/* Panel del negocio: quién entra. El servidor decide en cada lectura y cada cambio: la persona tiene que ser miembro
   activo del negocio (dueño, o equipo con acceso a esa parte del panel). Nunca se confía en lo que diga la pantalla. */
export type Acceso = { yo: Yo; negocio: { id: string; name: string; city_id: string; category_id: string; status: string; /* S-99 */ reservado?: boolean }; kind: "owner" | "staff" | "renter"; partes: string[]; soloVer?: true };

export async function accesoPanel(negocioId: string, parte?: string): Promise<Acceso | null> {
  if (typeof negocioId !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(negocioId) || negocioId.length > 80) return null;
  const me = await yo();
  if (!me) return null;
  const r = (await db().query<{ id: string; name: string; city_id: string; category_id: string; status: string; kind: Acceso["kind"]; partes: string[] }>(
    `select b.id, b.name, b.city_id, b.category_id, b.status, m.kind, m.partes
       from equipo_hoy m join businesses b on b.id = m.business_id
      where m.business_id = $1 and m.user_id = $2
      order by (m.kind = 'owner') desc limit 1`, [negocioId, me.id])).rows[0]; // 9n-13 · sin acceso si To'Latino se lo quitó (panel_off_at)
  if (!r) return null;
  const partes = r.partes;
  if (parte && !partes.includes("all") && !partes.includes(parte)) return null;
  const { kind, partes: _p, ...negocio } = r;
  void _p;
  return { yo: me, negocio, kind, partes };
}

/* PERM · ¿Esta persona abre esta parte del panel? El dueño (y la vista del equipo) tiene «all». Una sola regla para la página, el aterrizaje, la
   barra y lo que datosPanel consulta (guardián panelPartesSinFuga). */
export const puedeParte = (partes: readonly string[], parte: string) => partes.includes("all") || partes.includes(parte);

/* PERM · La primera sección que esta persona sí puede abrir (aterrizaje de /panel/{negocio} y de Hoy para quien no tiene esa parte), con las MISMAS
   condiciones que la barra (Panel.tsx): Tu página; Hoy solo si el negocio vende (pedidos, citas, reservaciones o cotizaciones: d.sells) o renta (S-86) y tiene
   «Hoy y pedidos»; Mensajes; Lo que vendes; Eventos (si su categoría lo admite); Entrega (Comida o Mercado con pedidos); Cobros y plan; si no tiene
   ninguna, Más (El Compa, Ayuda, Mi cuenta), que abre todo miembro activo. Devuelve el sufijo de la ruta («» = Tu página). */
export async function primeraSeccion(acc: Acceso): Promise<string> {
  if (await panelLimpio()) return (await import("./panel-menu")).primeraLimpia(acc); // 28 dic (LU) · con el panel nuevo, la misma lista de su menú
  const p = acc.partes;
  if (puedeParte(p, "page")) return "";
  const b = (await db().query<{ vende: boolean; evt: boolean; dlv: boolean }>(
    `select 'renta' = any(b.modules_on) or b.modules_on && $2::text[] or ${LE_QUEDA_VIVO("b")} as vende, coalesce(c.allowed_modules ? 'eventos', false) as evt,
            (b.category_id in ('NEG-FOOD', 'NEG-MERC') and 'pedidos' = any(b.modules_on)) as dlv
       from (select z.id, z.category_id, z.modules_on || case when exists (select 1 from reservation_settings q join business_stats_cache st on st.business_id = q.business_id and st.plan = 'pro' where q.business_id = z.id and q.queue_on) then '{rsv}'::text[] else '{}' end as modules_on from businesses z) b /* C-11a: la fila de hoy también se lleva en Hoy */ left join categories c on c.id = b.category_id where b.id = $1`, [acc.negocio.id, VENDE])).rows[0];
  if (puedeParte(p, "ord") && b?.vende) return "/hoy";
  if (puedeParte(p, "own")) return "/citas"; // E-6 · Mis citas
  if (puedeParte(p, "msg")) return "/mensajes";
  if (puedeParte(p, "cat")) return "/vendes";
  if (puedeParte(p, "evt") && b?.evt) return "/eventos";
  if (puedeParte(p, "dlv") && b?.dlv) return "/entrega";
  if (puedeParte(p, "pay")) return "/cobros";
  if (puedeParte(p, "team")) return "/pagina/equipo"; // E-2
  return "/mas";
}

/* 9n-23 · «Panel del dueño» (Super Admin › Negocio 360°): alguien del equipo con neg:ver (y el segundo factor: staff()) abre el panel de un negocio
   en SOLO LECTURA, dentro de las ciudades de su rol (como el 360°). Devuelve el acceso del dueño (todas las partes, para que cada sección se dibuje)
   con la marca soloVer. Lo llama SOLO la página del panel (app/panel/[id]/[[...r]]/page.tsx) con ?equipo=1, y la página lo audita. Ninguna acción
   ni ruta lo usa: todas siguen con accesoPanel (miembro activo del negocio), así que cualquier cambio que se intente desde esta vista lo rechaza
   el servidor. Guardián panelEquipoSoloLectura. */
export async function accesoPanelSoloLectura(negocioId: string): Promise<(Acceso & { soloVer: true }) | null> {
  if (typeof negocioId !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(negocioId) || negocioId.length > 80) return null;
  const s = await (await import("./admin")).staff();
  if (!s?.puede("neg", "ver")) return null;
  const fila = (await db().query<Acceso["negocio"] & { del: boolean }>(
    `select ${NEGOCIO_DELICADO("b.id")} as del, b.id, b.name, b.city_id, b.category_id, b.status from businesses b
      where b.id = $1 and b.status <> 'merged' and (cardinality($2::text[]) = 0 or b.city_id = any($2::text[]))`, [negocioId, s.ciudadesRol])).rows[0];
  if (!fila) return null;
  // Seguridad · S-99 · En un negocio reservado, sus mensajes no salen en esta vista (negocio.reservado): el equipo los lee con un caso.
  const { del, ...n } = fila, negocio = { ...n, reservado: del };
  return { yo: s, negocio, kind: "owner", partes: ["all"], soloVer: true };
}

/* El negocio al que entra /panel: el último que abrió, si todavía lo abre (equipo_hoy) y tiene algo que hacer ahí; si no ha abierto ninguno, el primero de misNegocios. */
export async function negocioDeEntrada(userId: string): Promise<string | null> {
  return (await db().query<{ id: string }>(
    `select m.business_id as id from equipo_hoy m join business_members v on v.id = m.member_id join businesses b on b.id = m.business_id
      where m.user_id = $1 order by cardinality(m.partes) > 0 desc, v.panel_visto_at desc nulls last, (m.kind = 'owner') desc, b.created_at limit 1`, [userId])).rows[0]?.id ?? null;
}
/* La primera foto visible del negocio, para la lista de los negocios de su propio equipo («Tus negocios» y el menú del avatar). */
const FOTO_NEGOCIO = `(select x.url from media x where x.owner_kind = 'business' and x.owner_id = b.id and x.status = 'visible' order by x.sort limit 1) as foto`;
/* 27 dic · Los negocios que esta persona puede abrir, para el botón de arriba y el menú del avatar (en cada página: una sola consulta, corta). El primero es al que entra /panel. */
export type NegocioMenu = { id: string; name: string; foto: string | null; dueno: boolean };
export async function negociosMenu(userId: string): Promise<NegocioMenu[]> {
  return (await db().query<NegocioMenu>(
    `select b.id, b.name, m.kind = 'owner' as dueno,
            ${FOTO_NEGOCIO}
       from equipo_hoy m join business_members v on v.id = m.member_id join businesses b on b.id = m.business_id
      where m.user_id = $1 and cardinality(m.partes) > 0 order by v.panel_visto_at desc nulls last, (m.kind = 'owner') desc, b.created_at limit 12`, [userId])).rows;
}
/* Apunta que esta persona abrió este panel. Solo escribe si pasó un minuto o si el último que abrió fue otro; si la fila está ocupada, se la salta: nunca hace esperar a la pantalla. */
export async function panelVisto(userId: string, negocio: string): Promise<void> {
  await db().query(
    `update business_members set panel_visto_at = now() where id = (
       select v.id from business_members v where v.id = (select m.member_id from equipo_hoy m where m.user_id = $1 and m.business_id = $2)
          and (v.panel_visto_at is null or v.panel_visto_at < now() - interval '1 minute'
            or exists (select 1 from equipo_hoy o join business_members w on w.id = o.member_id where o.user_id = $1 and w.panel_visto_at > v.panel_visto_at))
        for no key update of v skip locked)`, [userId, negocio]).catch(() => undefined);
}

/* Los negocios de la persona (para entrar al panel y elegir cuál). */
export async function misNegocios(userId: string) {
  return (await db().query<{ id: string; name: string; kind: string; plan: string; foto: string | null; until: string | null; days: number | null }>(
    `select b.id, b.name, m.kind, coalesce(s.plan, 'free') as plan,
            ${FOTO_NEGOCIO},
            (select to_char(x.trial_ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') from subscriptions x where x.business_id = b.id and x.status = 'trial') as until,
            (select round(extract(epoch from x.trial_ends_at - x.trial_started_at) / 86400)::int from subscriptions x where x.business_id = b.id and x.status = 'trial') as days
       from equipo_hoy m join businesses b on b.id = m.business_id left join business_stats_cache s on s.business_id = b.id
      where m.user_id = $1
      order by (m.kind = 'owner') desc, b.created_at`, [userId])).rows;
}

type Bi = { es: string; en: string };
const VENDE = ["pedidos", "citas", "rsv", "cot"];
const cfg = (cat: string) => (TLOnbNeg.CFG?.[cat] ?? {}) as { items?: [string, string]; amen?: string[][] };
const D = 86_400_000;
export const telefonoBonito = (p: string | null) => (p && /^\+1\d{10}$/.test(p) ? `(${p.slice(2, 5)}) ${p.slice(5, 8)}-${p.slice(8)}` : p ?? "");

export type Persona = {
  id: string; kind: "owner" | "staff" | "renter"; st: "ok" | "inv" | "req" | "gone"; name: string; role: Bi | null; photo: string | null; langs: string[];
  sp: Bi[]; bio: Bi | null; wk: ([number, number] | null)[] | null; same: boolean; show: boolean; since: number | null; phone: string;
  invitedAt: string | null; expires: string | null; sends: number; msg: Bi | null; hidden: string | null; me: boolean; partes: string[]; dicho: boolean; fuera: boolean; antes: string[]; cambios?: { at: string; quien: string | null; antes: string[]; partes: string[] }[]; // E-2 · lo que abre del panel (la dueña, «all»), si alguien ya lo decidió («Sin panel» también es una decisión) y si To’Latino le quitó el acceso
  saleTapada?: boolean; // Seguridad · S-99
  sale?: number | null; // Belleza pieza A · quitada y saliendo: las citas que le faltan (lib/equipo-salida.ts); null: no está saliendo
};

/* E-3 · Lo que apagó de los avisos de este negocio UNA persona: siempre quien mira (no depende de su parte del panel; es suyo). */
async function avisosMios(negocio: string, persona: string) {
  return (await db().query<{ pref: string; off: boolean }>(`select p.pref, p.off from member_notif_prefs p where p.member_id = (select e.member_id from equipo_hoy e where e.business_id = $1 and e.user_id = $2::uuid order by (e.kind = 'owner') desc limit 1)`, [negocio, persona])).rows;
}

/* Todo lo que el panel necesita del negocio, calculado en el servidor (fuerza, prueba, estado, cifras). Consultas
   fijas en paralelo, sin N+1.
   PERM · Cada dato de una parte se consulta SOLO si quien mira tiene esa parte (puedeParte): las cifras y lo de «Tu página» (vistas, contactos,
   fuerza, reseñas, novedades, equipo con sus teléfonos, el teléfono y el correo del dueño, licencias, video, días especiales), lo de Hoy (vistas
   de hoy), el uso del plan (Hoy, Lo que vendes, Cobros), los avisos del negocio y los casos de Soporte (dueño). A quien no la tiene le llega el
   mismo objeto vacío (cero, [] o null): ni se consulta ni viaja al navegador (guardián panelPartesSinFuga; prueba perm-panel-miembro). */
export async function datosPanel(acc: Acceso, lang: Lang) {
  const id = acc.negocio.id, es = lang === "es";
  const pag = puedeParte(acc.partes, "page"), ord = puedeParte(acc.partes, "ord"), cat = puedeParte(acc.partes, "cat"), eq = puedeParte(acc.partes, "team"), pay = puedeParte(acc.partes, "pay"), todo = puedeParte(acc.partes, "all");
  // La prueba Pro y el plan viven en subscriptions (lib/suscripcion.ts): lo vencido se procesa antes de mostrar.
  // 9n-23 · En la vista del equipo (solo lectura) no: procesar puede cobrar la tarjeta del dueño; lo hace el barrido de cada minuto.
  if (!acc.soloVer) await (await import("./suscripcion")).procesar(id).catch(() => undefined);
  const b = (await db().query<{
    id: string; name: string; cat: string; subs: string[] | null; city: string; ciudad: string; ciudad_on: boolean; status: string; plan: string; verified: boolean; review_count: number;
    attrs: Record<string, any>; vivo: string[]; items: number; logo: string | null; about: Bi | null; amen: string[]; precio: 1 | 2 | 3 | null; fundado: number | null; precio_prom: number | null; op: string; dom_falta: boolean; from_home: boolean; mods: string[]; evt_aplica: boolean; pausa_cot: string | null; pausa_staff: string | null;
    email_ok: boolean; owner: string | null; tz: string; dow: number; hm: string; hoy: string; hora: number; open: boolean; closed_today: boolean; created: string;
    status_reason: string | null; causa: string | null; temp_until: string | null; temp_reason: string | null; admin_edits: Record<string, unknown>; phone: string | null; owner_phone: string | null;
    email: string | null; sello: string | null; sello_note: string | null; reclamo_aviso: string | null; sub_until: string | null; sub_days: number | null; sub_used: boolean;
  }>(
    `select b.id, b.name, b.category_id as cat, b.subcategory_ids as subs, b.city_id as city, c.name as ciudad, ciudad_abierta_para(c.id, b.owner_user_id) as ciudad_on, b.status, coalesce(s.plan, 'free') as plan,
            coalesce(s.verified, false) as verified, coalesce(s.review_count, 0) as review_count, b.category_attrs as attrs, ${SERVICIOS_CONTADOS("b")} as items, b.logo_url as logo,
            b.about, b.amenities as amen, b.price_level as precio, b.founded_year as fundado,
            -- C-018 · El promedio de lo que vende (módulo principal, solo lo visible) para sugerir su nivel de precio (lib/precio-nivel.ts); solo con «Tu página» ($2).
            case when $2::boolean then (select round(avg(i.price_cents))::int from items i where i.business_id = b.id and i.module = (case when b.category_id = 'NEG-FOOD' then 'menu' when b.category_id in ('NEG-TIENDA', 'NEG-MERC') then 'shop' else 'svc' end)
                and i.removed_at is null and i.sell and i.status = 'live' and i.price_cents > 0) end as precio_prom,
            b.operation as op, (b.category_id = 'NEG-BELL' and b.operation in ('casa', 'ambos') and not ${DOMICILIO_LISTO("b")}) as dom_falta, b.works_from_home as from_home, b.modules_on as mods, ${TIPOS_VIVOS("b")} as vivo,
            b.modules_off->'cot'->>'reason' as pausa_cot, b.modules_off->'staff'->>'reason' as pausa_staff,
            coalesce((select cc.allowed_modules ? 'eventos' from categories cc where cc.id = b.category_id), false) as evt_aplica,
            coalesce(u.email_verified, false) as email_ok, u.first_name as owner, c.timezone as tz,
            extract(dow from now() at time zone c.timezone)::int as dow, to_char(now() at time zone c.timezone, 'HH24:MI') as hm,
            to_char(now() at time zone c.timezone, 'YYYY-MM-DD') as hoy, extract(hour from now() at time zone c.timezone)::int as hora,
            negocio_abierto(b.id, (now() at time zone c.timezone)::timestamp) as open,
            coalesce(b.closed_on = (now() at time zone c.timezone)::date, false) as closed_today, b.created_at as created,
            -- 9u-2 (2) · El motivo de To’Latino viaja solo cuando el Panel lo pinta (avisosAdmin): la página oculta, suspendida o cerrada, y el
            -- cierre temporal vigente. Con la página activa (o el cierre vencido) el motivo que quedó en la columna no sale.
            case when b.status in ('hidden', 'suspended', 'closed') then b.status_reason end as status_reason, b.hidden_cause as causa,
            case when b.temp_closed_until > now() then b.temp_closed_until end as temp_until, case when b.temp_closed_until > now() then b.temp_closed_reason end as temp_reason, b.admin_edits,
            -- PERM · Lo de «Verificación y sello» (Tu página) solo se lee con esa parte ($2); el aviso del reclamo, solo para el dueño ($3).
            b.phone, case when $2::boolean then u.phone end as owner_phone, case when $2::boolean then u.email end as email,
            case when $2::boolean then (select v.status from verification_requests v where v.business_id = b.id order by v.created_at desc limit 1) end as sello,
            -- 9u-2 · La nota del equipo sobre el sello viaja SOLO cuando la pantalla la pinta («falta un dato» / «no aprobado»: Panel.tsx sello).
            case when $2::boolean then (select case when v.status in ('info', 'no') then v.note end from verification_requests v where v.business_id = b.id order by v.created_at desc limit 1) end as sello_note,
            case when $3::boolean then (select cl.owner_notified_at from claims cl where cl.business_id = b.id and cl.status = 'pending' and cl.had_owner_id = b.owner_user_id order by cl.created_at limit 1) end as reclamo_aviso,
            (select to_char(x.trial_ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') from subscriptions x where x.business_id = b.id and x.status = 'trial') as sub_until,
            (select round(extract(epoch from x.trial_ends_at - x.trial_started_at) / 86400)::int from subscriptions x where x.business_id = b.id and x.status = 'trial') as sub_days,
            exists (select 1 from subscriptions x where x.business_id = b.id and x.trial_started_at is not null) as sub_used
       from businesses b join cities c on c.id = b.city_id left join business_stats_cache s on s.business_id = b.id
       left join users u on u.id = b.owner_user_id
      where b.id = $1`, [id, pag, acc.kind === "owner"])).rows[0];
  if (!b) return null;
  const citaTienda = cat && acc.negocio.category_id === "NEG-TIENDA" ? await tiendaPuedeCitas(id) : false; // TIE-1b · solo con «Lo que vendes»
  const tr = prueba(b.sub_until, b.sub_days);
  const desde = tr ? tr.start : new Date(0).toISOString();
  const nada = Promise.resolve({ rows: [] as never[] });
  // Qué frena a El Compa en sus Mensajes (solo se pregunta; si falla, el panel no lo ofrece).
  const caso = import("./compa/respuesta-auto").then((m) => m.casoDelNegocio(id)).catch(() => "reservado" as const);
  const [fotos, horas, miembros, cifras, faqs, amen, negocios, lic, licCat, permisos, fila] = await Promise.all([
    db().query<{ id: string; url: string }>(`select id, url from media where owner_kind = 'business' and owner_id = $1 and status = 'visible' order by sort, created_at`, [id]),
    db().query<{ weekday: number; open: boolean; ranges: [string, string][] }>(`select weekday, open, ranges from business_hours where business_id = $1 and module = '' order by weekday`, [id]),
    !pag && !eq ? nada : db().query<{
      id: string; user_id: string | null; kind: Persona["kind"]; status: string; display_name: string; role: Bi | null; photo_url: string | null; languages: string[];
      specialties: Bi[]; bio: Bi | null; weekly_schedule: ([number, number] | null)[] | null; same_as_business_hours: boolean; show_on_page: boolean;
      since_year: number | null; phone: string | null; invited_at: string | null; invite_expires_at: string | null; invite_sends: number; join_message: Bi | null; hidden_reason: string | null; hidden_cause: string | null; hidden: boolean; sale: number | null;
    }>(`select id, user_id, kind, status, display_name, role, photo_url, languages, specialties, bio, weekly_schedule, same_as_business_hours, show_on_page,
               since_year, case when $2::boolean then phone end as phone, invited_at, invite_expires_at, invite_sends, case when $2::boolean then join_message end as join_message, hidden_reason, hidden_cause, hidden_by_admin is not null as hidden,
               case when leaving is not null and status = 'active' then (select count(*)::int from citas_vivas_de(business_members.id)) end as sale
          from business_members where business_id = $1 and (status <> 'removed' or hidden_by_admin is not null)
         order by (kind = 'owner') desc, sort, invited_at nulls first, id`, [id, eq]),
    !pag && !ord ? nada : db().query<{ v7: number; vhoy: number; vprueba: number; c7: number; cprueba: number }>(
      `select case when $5::boolean then (select coalesce(sum(case when $4::boolean then unicos else n end), 0)::int from business_views_daily where business_id = $1 and day > $2::date - 7) else 0 end as v7,
              (select coalesce(sum(case when $4::boolean then unicos else n end), 0)::int from business_views_daily where business_id = $1 and day = $2::date) as vhoy,
              case when $5::boolean then (select coalesce(sum(case when $4::boolean then unicos else n end), 0)::int from business_views_daily where business_id = $1 and day >= $3::timestamptz::date) else 0 end as vprueba,
              case when $5::boolean then (select count(*)::int from contact_taps where business_id = $1 and at > now() - interval '7 days') else 0 end as c7,
              case when $5::boolean then (select count(*)::int from contact_taps where business_id = $1 and at >= $3::timestamptz) else 0 end as cprueba`, [id, b.hoy, desde, (await db().query<{ e: boolean }>(`select coalesce((select enabled from feature_flags where key = 'panel.vistas_unicas'), false) as e`)).rows[0]?.e === true, pag]),  // PERM · sin «Tu página», solo las vistas de hoy
    !pag ? nada : db().query<{ n: number }>(`select count(*)::int as n from faqs where business_id = $1`, [id]),
    !pag ? nada : db().query<{ key: string; icon: string; label: Bi }>(`select key, icon, label from amenities where (categories = '{}' or $1 = any(categories)) and key <> all($2::text[]) order by (categories = '{}'), sort`, [b.cat, AMEN_TRANS]),
    // 9n-23 · En la vista del equipo, «Tus negocios» es solo este (los de la persona del equipo no tienen nada que hacer aquí).
    acc.soloVer ? Promise.resolve([]) : misNegocios(acc.yo.id),
    pag ? licenciasPanel(id) : Promise.resolve([]),
    !pag ? nada : db().query<{ key: string; title: Bi; holder: string }>(`select k.key, k.title, k.holder from license_kinds k join license_kind_categories kc on kc.kind = k.key where kc.category_id = $1 and not k.alcohol order by k.sort`, [b.cat]),
    pag || cat ? permisosDe(id) : Promise.resolve(SIN_PERMISOS), // CA-7a · los permisos que piden sus servicios y cuáles no salen por eso (lib/permisos-negocio.ts); con «Lo que vendes» solo viajan los que no salen
    db().query<{ fila: boolean | null }>(`select case when $2::boolean then (select q.queue_on from reservation_settings q where q.business_id = $1) end as fila`, [id, ord]), // C-11a: la fila de hoy se lleva en Hoy
  ]), compaCaso = await caso;
  // CA-7a · «Tus licencias» es de toda categoría que tenga alguna que pedir: las de su catálogo (las de un estado, solo en ese estado), las que piden sus servicios, las de su
  // equipo (Salud y Profesionales) y la de licor (Comida y Mercados: se gestiona en Entrega › Alcohol).
  const deAqui = (k: { key: string }) => { const e = estadoDeKind(k.key); return !e || e === permisos.st; };
  const licCatalogo = licCat.rows.filter((k) => k.holder !== "persona" && deAqui(k)); // DO-2 (S9) · en Salud, las del negocio (farmacia, laboratorio, agencia); las de cada profesional, en su equipo
  const licAlc = pag && vendeAlcohol(b.cat) ? (await (await import("./alcohol-licencia")).estadoLicenciaAlcohol(id)).estado : null;
  const licEq = pag && (b.cat === "NEG-SALUD" || b.cat === "NEG-PRO") ? await licenciasEquipo(id) : [];

  const pro = b.plan === "pro", c = cfg(b.cat), itemsW = (c.items ?? ["servicios", "services"]) as [string, string];
  const items = b.items; // E-1, CA-2a · SERVICIOS_CONTADOS (lib/visible-publico.ts): una categoría con catalog_on y filas cuenta las visibles con precio; lo demás, el JSON
  const sells = b.mods.some((m) => VENDE.includes(m)) || b.vivo.length > 0; // regla 6: con algo vivo, Hoy y Clientes siguen aunque el módulo esté apagado
  // E-2 · Equipo («team»): teléfonos, invitaciones, solicitudes y qué puede hacer cada quien. Con «Tu página» sin Equipo, solo lo que ya sale en la página.
  const suyas = eq ? await (await import("./equipo-permisos")).partesDelEquipo(id) : null;
  const citasTap = acc.soloVer === true && (await (await import("./citas-panel")).citasTapadas(id)); // Seguridad · S-99
  const equipo: Persona[] = miembros.rows.filter((m) => eq || m.status === "active").map((m) => ({
    id: m.id, kind: m.kind, st: m.status === "active" ? "ok" : m.status === "invited" ? "inv" : m.status === "requested" ? "req" : "gone",
    name: m.display_name, role: m.role, photo: m.photo_url, langs: m.languages, sp: m.specialties ?? [], bio: m.bio, wk: m.weekly_schedule, same: m.same_as_business_hours,
    show: m.show_on_page, since: m.since_year, phone: telefonoBonito(m.phone), invitedAt: m.invited_at, expires: m.invite_expires_at, sends: m.invite_sends,
    msg: m.join_message, hidden: m.hidden ? motivoParaNegocio("persona", m.hidden_reason ?? "", m.hidden_cause, lang) : null, me: m.user_id === acc.yo.id, sale: m.sale != null && citasTap ? 0 : m.sale, saleTapada: m.sale != null && (citasTap || (!m.sale && !pay)), // S-148 · «falta una devolución», solo con Cobros
     partes: m.kind === "owner" ? ["all"] : suyas?.get(m.id)?.partes ?? [], dicho: !eq || !!suyas?.get(m.id)?.dicho, fuera: !!suyas?.get(m.id)?.fuera, antes: suyas?.get(m.id)?.antes ?? [],
  }));
  const okEquipo = equipo.filter((p) => p.st === "ok" && p.kind !== "owner");
  // PERM · «Se duerme» (Cobros y plan) solo necesita cuántos del equipo hay, no quiénes: sin «Tu página», el número y nada más.
  const nEquipo = pag ? okEquipo.length : pay ? (await db().query<{ n: number }>(`select count(*)::int as n from business_members where business_id = $1 and status = 'active' and kind <> 'owner'`, [id])).rows[0]?.n ?? 0 : 0;
  const dias: DiaPanel[] = aPanel(horas.rows);
  const st = estado(horas.rows, { dow: b.dow, hm: b.hm }, b.open, lang, null, b.closed_today, !!b.temp_until);
  // Fotos que quitó To'Latino (con su motivo): el dueño lo ve en Fotos y portada.
  const quitadas = !pag ? [] : (await db().query<{ note: string | null }>(`select removed_note as note from media where owner_kind = 'business' and owner_id = $1 and status = 'removed' and removed_reason = 'admin' order by removed_at desc limit 10`, [id])).rows;
  // R3 · Revisión automática de las fotos (AJ): cuántas fotos de QUIEN MIRA no se publicaron (retenidas, rechazadas u ocultas por reportes; el mismo criterio
  // de Mi cuenta › Avisos de moderación). Una foto retenida no pertenece al negocio hasta que se publica: aquí solo se avisa con el número y el enlace.
  const sinPublicar = acc.soloVer ? 0 : (await db().query<{ n: number }>(
    `select count(*)::int as n from media where uploaded_by = $1 and rev_llave is not null and rev_at is not null and purged_at is null
        and (status = 'review' or (status = 'removed' and removed_reason = 'revision')) and rev_at > now() - interval '90 days'`, [acc.yo.id])).rows[0]?.n ?? 0;
  // Reseñas (2g): cifras para «Tu página › Reseñas» y la regla «Responde tus reseñas críticas» (≤ 3 ★ sin respuesta).
  const rs = !pag ? { n: 0, avg: null, norep: 0, crit: 0 } : (await db().query<{ n: number; avg: number | null; norep: number; crit: number }>(
    `select count(*)::int as n, round(avg(stars)::numeric, 1)::float as avg, count(*) filter (where reply is null)::int as norep,
            count(*) filter (where reply is null and stars <= 3)::int as crit from reviews where business_id = $1 and status = 'visible'`, [id])).rows[0]!;
  // PR-2a F · Profesionales: «Agrega 3 o más servicios» lleva a los que ya tiene guardados sin salir, si los hay.
  const porSacar = pag && b.cat === "NEG-PRO" && items < 3 ? (await sigueCatalogo(id)).reduce((n, x) => n + (x.ok ? 0 : x.n ?? 0), 0) : 0;
  // COM-41 · «Lo que falta» de Hoy en Comida: el permiso sin mandar (a quien lleva la página: ahí se manda) y los platos sin precio (a quien lleva el menú). Los mismos datos que la última pantalla del alta.
  const faltaVender = { permiso: pag && b.cat === "NEG-FOOD" ? permisos.permisos.find((p) => p.para.length && !["verificada", "revision"].includes(p.estado))?.t ?? null : null,
    precio: cat && b.cat === "NEG-FOOD" ? (await sigueCatalogo(id)).reduce((n, x) => n + (x.k === "precio" && !x.ok ? x.n ?? 0 : 0), 0) : 0 };
  const f0 = fuerza({
    items, itemsW, porSacar, galeria: fotos.rows.length, about: !!b.about?.es, logo: !!b.logo, sello: b.verified, correo: b.email_ok, faqs: faqs.rows[0]?.n ?? 0,
    resenasSinResponder: rs.crit, equipo: okEquipo.length, aDomicilio: b.op === "casa", diasAbiertos: dias.filter((d) => d.on).length, amenidades: b.amen.length, pro,
  });
  // Derivado cacheado (lo leen las listas del Super Admin): se guarda solo si cambió. 9n-23 · También en la vista del equipo: es un derivado (nunca
  // editable) que queda igual a como lo calcula la base; mirar no cambia nada del negocio.
  // PERM · Solo con «Tu página»: sin ella no se leyó lo que la calcula (y la cifra no viaja).
  if (pag) await db().query(`update business_stats_cache set profile_strength = $2, updated_at = now() where business_id = $1 and profile_strength <> $2`, [id, f0.sc]);
  const f: typeof f0 = pag ? f0 : { sc: 0, tasks: [], todas: [] };
  const k0 = cifras.rows[0] ?? { v7: 0, vhoy: 0, vprueba: 0, c7: 0, cprueba: 0 };
  // PERM · Las vistas de hoy salen en Hoy (Hoy y pedidos); las de 7 días, los contactos y lo de la prueba, solo en Tu página.
  const k = pag ? k0 : { v7: 0, vhoy: k0.vhoy, vprueba: 0, c7: 0, cprueba: 0 };
  const onb = !!b.attrs?.onb && Date.now() - Date.parse(b.created) < 45 * D;
  const ahoraHora = b.hora;
  // PERM · El uso del plan Free sale en Hoy, Lo que vendes y Cobros y plan; a quien no tiene ninguna de esas partes no le llega.
  const tope = !(ord || cat || pay) ? { cap: 0, usados: 0 } : pro ? { cap: await valor("free_ops_cap"), usados: 0 } : await topeFreeDe(id);
  // 9n · Los límites del plan (Configuración; Super Admin › Catálogo › Módulos y Free/Pro): los textos del panel dicen las cifras de verdad.
  const lim = await valores("free_items", "free_fotos", "free_equipo");
  // Novedades (2g): cuántas en vivo y programadas, para «Tu página › Novedades».
  const nv = !pag ? { vivas: 0, prog: 0 } : (await db().query<{ vivas: number; prog: number }>(
    `select count(*) filter (where p.status = 'live' and p.hidden_at is null and p.publish_at <= now() and (p.ends_at is null or p.ends_at > now()))::int as vivas,
            count(*) filter (where p.status = 'live' and p.hidden_at is null and p.publish_at > now())::int as prog
       from business_posts p where p.business_id = $1`, [id])).rows[0]!;
  // Cupones por monedas (5g): cuántos en la Comunidad y por aprobar, para «Tu página › Cupones por monedas».
  const cu = !pag && !ord ? { vivos: 0, pend: 0, codigos: 0, hasta: null } : { ...(await db().query<{ vivos: number; pend: number }>(
    `select count(*) filter (where status = 'live')::int as vivos, count(*) filter (where status = 'pending')::int as pend from coupons where business_id = $1`, [id])).rows[0]!,
    ...(await (await import("./cupones")).codigosVivos(id)) }; // los códigos por validar, también en Free
  // 9n · Días especiales (feriados que cierra, vacaciones, días propios con otro horario) y «Abro por temporada»; el catálogo de feriados del año.
  const esp = !pag ? [] : (await db().query<EspecialPanel>(
    `select s.id::text, s.kind, s.date_from::text as desde, s.date_to::text as hasta, s.closed as cerrado, s.ranges, s.label, s.holiday_key as feriado
       from special_hours s join businesses b on b.id = s.business_id join cities ci on ci.id = b.city_id
      where s.business_id = $1 and s.status = 'active' and (s.kind = 'season' or s.date_to >= (now() at time zone ci.timezone)::date) order by s.date_from limit 60`, [id])).rows;
  const fer = !pag ? [] : (await db().query<{ key: string; dia: string; name: { es: string; en: string } }>(
    `select key, day::text as dia, name from holiday_catalog where day >= (now() at time zone $1)::date and day <= (now() at time zone $1)::date + 365 order by day limit 16`, [b.tz])).rows;
  // 9n · Panel › Más › Lo que te avisamos. E-3 · Lo que apagó QUIEN MIRA (member_notif_prefs), nunca lo de otra persona del equipo; «turno» con off = false: también fuera de su turno.
  const avP = await avisosMios(id, acc.yo.id);
  const avOff = avP.filter((x) => x.off).map((x) => x.pref);
  // 9n-2 · Los anuncios del Super Admin para negocios (announcements.audience = 'negocios'; vivos, de su ciudad): un aviso en Hoy (L1606). No los ven los vecinos.
  const anuncios = (await db().query<{ id: string; text: Bi }>(
    `select a.id::text, a.text from announcements a where a.city_id = $1 and a.audience = 'negocios' and a.retired_at is null and a.from_at <= now() and a.to_at > now() order by a.from_at desc, a.id desc limit 2`, [b.city])).rows
    .map((x) => ({ id: x.id, text: x.text[lang] ?? x.text.es }));
  // E-5 · Si «Cerrar por hoy» lo tocó otra persona del equipo, se dice quién (audit_entries_target_idx; solo cuando está cerrado).
  const cerro = b.closed_today ? (await db().query<{ n: string | null }>(
    `select case when $3::boolean then (select case when a.actor_id <> $2 then u.first_name end from audit_entries a left join users u on u.id = case when a.actor_kind = 'user' then a.actor_id::uuid end
      where a.target_kind = 'business' and a.target_id = $1 and a.action = 'panel.cerrar_hoy' order by a.at desc limit 1) end as n`, [id, acc.yo.id, ord])).rows[0]?.n ?? null : null;
  return {
    anuncios, especiales: esp, feriados: fer, avisosOff: avOff, fueraTurno: avP.some((x) => x.pref === "turno" && !x.off),
    resenas: rs, novedades: nv, cupones: cu,
    sinPublicar,
    id, name: b.name, cat: b.cat, city: b.city, ciudad: b.ciudad, ciudadAbierta: b.ciudad_on, kind: acc.kind, partes: acc.partes, pro, verified: b.verified,
    // 9n-23 · Vista del equipo (solo lectura): el aviso arriba, «Guardar» apagado y la dirección leída aquí (la pantalla de Dirección y mapa la pide
    // con una acción que exige ser miembro del negocio).
    soloVer: !!acc.soloVer, dirEquipo: acc.soloVer ? await (await import("./direccion-negocio")).direccionNegocio(id) : null,
    trial: pag && tr && tr.on ? tr : null, trialUsed: b.sub_used, onb, sells: sells || (pro && !!fila.rows[0]?.fila), vivo: b.vivo, mods: b.mods, evtAplica: b.evt_aplica, citaTienda, turnos: acc.negocio.category_id === "NEG-FE" && (await (await import("./turnos")).abreTurnos(acc.negocio.id, acc.yo.id, cat)), compaCaso,   // Seguridad · S-36 · El Compa no contesta sus Mensajes: el panel no lo ofrece
    reservado: clienteReservado(b.cat, b.subs),
    hayClientes: eq && b.cat === "NEG-FOOD" && (await db().query<{ si: boolean }>(`select flag_en_ciudad('comida.clientes', $1) as si`, [b.city])).rows[0]?.si === true, // 1524 · la parte «Clientes» se ofrece en Equipo
    // IV (POR-7) · Si puede cobrar algo en la app, qué cobra, si su cuenta ya cobra y si quien mira maneja Cobros. De aquí salen la pestaña «Cobros con tarjeta»,
    // «Lo que falta» de Hoy y «esperando tu cuenta de cobro» donde se pone un depósito. Solo un sí o no: ni la cuenta ni el banco viajan.
    faltaVender,
    cobro: await cobroDelPanel(id, b.cat, b.mods, pro, pay && !acc.soloVer),
    // 9n · Cotizaciones y Staff en pausa de To’Latino (el motivo que ve el dueño; null = no están en pausa; el motivo siempre se escribe).
    pausas: { cot: b.pausa_cot, staff: b.pausa_staff }, op: b.op, domFalta: b.dom_falta, itemsW, items, // domFalta (BEL-4): Belleza a domicilio sin su radio o su punto: no recibe reservas a domicilio en línea
    st: { open: st.open, text: st.text, closedToday: b.closed_today, cerro }, yo: acc.soloVer ? null : acc.yo.first_name,
    // Lo que hizo To'Latino (triángulo): el dueño siempre ve qué pasó y por qué.
    adm: { status: b.status, reason: motivoParaNegocio("pagina", b.status_reason, b.causa, lang), tempUntil: b.temp_until, tempReason: b.temp_reason, nombre: !!b.admin_edits?.name, about: !!b.admin_edits?.about, fotos: quitadas.map((x) => x.note ?? ""), reclamo: acc.kind === "owner" && b.reclamo_aviso ? b.reclamo_aviso : null },
    ver: pag ? { phone: telefonoBonito(b.phone), phoneOk: !!b.phone && b.phone === b.owner_phone, email: b.email_ok ? b.email : null, sello: b.verified ? "ok" : (b.sello as string | null) ?? "none", selloNote: b.sello_note }
      : { phone: "", phoneOk: false, email: null, sello: "none", selloNote: null },
    ph: fotos.rows[0]?.url ?? null, logo: b.logo,
    kpis: { views7: k.v7, contacts7: k.c7, viewsToday: k.vhoy, viewsTrial: k.vprueba, contactsTrial: k.cprueba },
    fuerza: f, duerme: pag || pay ? seDuerme({ corta: FREE_CORTA(b.cat), galeria: fotos.rows.length, equipo: nEquipo, items, itemsW, itemsFree: lim.free_items, fotosFree: lim.free_fotos }, es) : "",
    itemsFree: lim.free_items, freeCorta: FREE_CORTA(b.cat), fotosFree: lim.free_fotos,
    video: pag ? await videoPanel(b.id) : { aprobado: null, revision: null, rechazado: null, oculto: null }, // C-001 · Video de presentación (Pro)
    // S-47 · ¿Tiene un video aprobado? Tu plan lo dice antes de pasar a Free.
    videoAprobado: pag || pay ? await tieneVideoAprobado(b.id) : false,
    fotos: fotos.rows, horas: dias, about: pag ? b.about : null, amen: pag ? b.amen : [],
    // C-018 · Nivel de precio (lo elige el negocio; la sugerencia sale de su menú o servicios) y el año en que abrió («10 años o más» en su categoría).
    precio: pag ? b.precio : null, precioSug: pag ? sugerirPrecio(b.precio_prom, moduloPrecio(b.cat)) : null, fundado: pag ? b.fundado : null,
    // C-019 · «Para quién atiendes» (solo Belleza): category_attrs.who; null = este negocio no lo tiene (no se muestra el control).
    quien: pag && b.cat === "NEG-BELL" ? (quienValido(b.attrs?.who) ?? []) : null, precioAdm: !!b.admin_edits?.price_level, quienAdm: !!b.admin_edits?.quien, amenAll: amen.rows.map((a) => ({ key: a.key, l: a.label[lang] })),
    owner: b.owner, equipo, equipoFree: lim.free_equipo, tope: tope.cap, usadosMes: tope.usados, citasSinTope: citasSinTope(b.cat), sinTope: citasSinTope(b.cat) && !b.mods.includes("pedidos"),
    hoy: { fecha: b.hoy, tz: b.tz, dow: b.dow, hm: b.hm, saludo: ahoraHora < 12 ? (es ? "Buenos días" : "Good morning") : ahoraHora < 19 ? (es ? "Buenas tardes" : "Good afternoon") : es ? "Buenas noches" : "Good evening" },
    // Tus licencias (Trámites y profesionales): las del negocio con su estado y las del catálogo que puede agregar.
    lic: !pag || !(licCat.rows.length || permisos.permisos.length || lic.some((x) => !aparte(x.kind)) || licAlc) ? null : { filas: lic.filter((x) => !aparte(x.kind)), catalogo: licCatalogo.map((k) => ({ key: k.key, l: k.title[lang] })), cant: Array.isArray(b.attrs?.cant) ? (b.attrs.cant as string[])[es ? 0 : 1] ?? null : null,
      st: permisos.st, permisos: permisos.permisos, personas: b.cat === "NEG-SALUD" || b.cat === "NEG-PRO" && licEq.length ? licEq : null, alcohol: licAlc },
    sinRecibir: await faltaParaRecibir(db(), b.id), // nadie recibe citas: la página no deja reservar y el panel dice qué falta
    sinQuien: acc.partes.includes("all") || acc.partes.includes("cat") ? await serviciosSinQuien(db(), b.id, b.cat) : [], // los que nadie hace: no salen (o dicen «Llama») y el panel lo dice
    conf: pag && b.cat === "NEG-HOGAR" ? await (await import("./confianza")).confianzaPanel(id) : null, // Hogar H-3 · Tu página › Confianza y garantía
    especialidad: cat ? await especialidadPanel(id) : SIN_PEDIR, // S-91 · sus servicios que todavía no dicen de qué especialidad son
    sinPermiso: permisos.sinPermiso, enRevision: permisos.revision, pidePermiso: permisos.pide, // CA-7a · sus artículos que hoy no salen por falta de permiso y los sugeridos que lo piden (id de la plantilla → qué permiso)
    // Licencias de cada persona del equipo (Doctores y Profesionales, 4h-3): solo quien la tiene verificada atiende citas.
    licEq: pag && (b.cat === "NEG-SALUD" || b.cat === "NEG-PRO") ? { filas: licEq, catalogo: licCat.rows.filter((k) => k.holder !== "negocio").map((k) => ({ key: k.key, l: k.title[lang] })) } : null,
    negocios: acc.soloVer ? [{ id: b.id, name: b.name, plan: b.plan, foto: fotos.rows[0]?.url ?? null, trial: tr }] : negocios.map((n) => ({ id: n.id, name: n.name, plan: n.plan, foto: n.foto, trial: prueba(n.until, n.days) })),
    // 7b · Más › Ayuda y Soporte: el horario del equipo (Configuración) y los casos abiertos del negocio.
    sop: await (async () => {
      const [{ horario }, { horarioCorto }] = await Promise.all([import("./soporte"), import("./soporte-comun")]);
      // PERM · Los casos del negocio con Soporte los ve el dueño (lib/soporte.ts): a los demás no les llega cuántos hay.
      const [h, n] = await Promise.all([horario(), !todo ? null : db().query<{ n: number }>(`select count(*)::int as n from support_cases where business_id = $1 and status not in ('resolved', 'merged')`, [id])]);
      return { horario: horarioCorto(h, es), abiertos: n?.rows[0]?.n ?? 0 };
    })(),
  };
}
export type EspecialPanel = { id: string; kind: "holiday" | "vacation" | "own" | "season" | "scheduled"; desde: string; hasta: string; cerrado: boolean; ranges: [string, string][]; label: { es: string; en: string } | null; feriado: string | null };
const esAlcohol = (kind: string) => kind.startsWith("pa_plcb"), aparte = (kind: string) => esAlcohol(kind) || esInspeccion(kind); // las de licor tienen su motor (license_kinds.alcohol)
export type DatosPanel = NonNullable<Awaited<ReturnType<typeof datosPanel>>> & { cerradas?: Array<import("./formas-lugar-comun").Forma> /* DI (0787): las formas de vender cerradas en su estado */ };
