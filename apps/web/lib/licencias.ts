import "server-only";
import { vendeAlcohol } from "./admin-alcohol-comun";
import { cfgSql } from "./config";
import { db, tx } from "./db";
import type { Lang } from "./idioma";
import { FALTA_FECHA_SQL, PLAZO_SQL, RECOMPROBAR_TOPE_SQL, SIN_FECHA_SQL, tocaComprobar, VISTO_LIC_SQL } from "./licencias-comun";

/* Licencia (APP-NEG-LICENCIA): lo que la licencia le permite al negocio, quién la emitió y cómo verificarla en el
   registro oficial. El texto, el emisor y el enlace al registro salen del catálogo (license_kinds), nunca del dueño.
   Se muestra con su estado real (en revisión, verificada, vencida, no aparece); las retiradas no salen. */
type Bi = { es: string; en: string };
export type LicFila = {
  id: string; kind: string; status: "review" | "valid" | "expired" | "not_found" | "revoked" | "withdrawn" | "sin_fecha" /* 1235 · verificada, sin fecha y con su plazo pasado: no cuenta */; title: Bi; can: Bi; cannot: Bi | null;
  issuer: Bi; site: string; url: string; label: string; number: string | null; checked: string | null; next: string | null; sort: number;
  vence: string | null; motivo: string | null; estado: string | null; // CA-7a · hasta cuándo vale, por qué no se pudo verificar (LIC_MOTIVO) y el estado que la dio (nulo = el de su ciudad)
  local: boolean; quien?: string | null; // 0690 · la da una autoridad local (sin registro único) y quién la dio, como lo escribió el negocio: solo para su panel y el equipo, nunca en la página pública
  falta?: boolean; plazo?: string | null; dicha?: string | null; noVence?: boolean; alcohol?: boolean; // 1235 · le falta la fecha, hasta qué día cuenta así, y la que dice el negocio: solo su panel y el equipo
  recomprobar?: boolean; tope?: string; // 1236 · `vence` es el día en que se vuelve a comprobar (el documento no trae vencimiento); tope: lo más lejos que el equipo la puede poner hoy. Solo su panel y el equipo
  vale: boolean; // licencia_vale: cuenta hoy. Lo que afirma algo por ella (tarjetaLey) pregunta esto, no el estado
  tramite?: string | null; // S-58 · el número de trámite de su renovación: solo su panel y el equipo
  dealer?: boolean; // es la que hace falta para publicar carros: solo su panel
  visto?: string; // lo que miró quien verifica (VISTO_LIC_SQL): solo su panel y el equipo
  caso?: string | null; // su caso abierto en Colas › Licencias: solo el equipo (licenciasTodas)
  member: string | null; who: string | null; // licencia de una persona del equipo (4h-3: Doctores y Profesionales)
};
// CA-7a · Una verificada con su fecha pasada se enseña vencida ya, sin esperar a que nadie la cambie (la misma cuenta de permiso_vigente, 0532).
const COLS = `l.id::text, k.local_issuer as local, l.kind, case when l.status = 'valid' and l.expires_on < fecha_en_ciudad(l.city_id, now()) then 'expired' when ${SIN_FECHA_SQL("l", "k")} then 'sin_fecha' else l.status end as status, l.expires_on::text as vence, l.recomprobar, l.biz_reason as motivo, l.state as estado, coalesce(nullif(l.title, '{}'::jsonb), k.title) as title, k.can, k.cannot, k.issuer, k.registry_site as site,
                      k.registry_url as url, k.number_label as label, l.number, l.checked_at as checked, l.next_review as next, l.sort,
                      l.member_id::text as member, m.display_name as who, ${FALTA_FECHA_SQL("l", "k")} as falta, ${PLAZO_SQL("l", "k")} as plazo, l.fecha_dicha::text as dicha, k.no_vence as "noVence", k.alcohol, licencia_vale(l.id) as vale`;
const DESDE = `from licenses l join license_kinds k on k.key = l.kind left join business_members m on m.id = l.member_id`;
const FILAS = `select ${COLS} ${DESDE}`;
const FILAS_CASA = `select l.issued_by as quien, ${VISTO_LIC_SQL("l")} as visto, l.renovacion_num as tramite, exists (select 1 from license_rules rd where rd.kind = l.kind and rd.license_class = 'dealer_autos') as dealer, ${COLS} ${DESDE}`; // solo el panel del negocio y el equipo
const FILAS_EQUIPO = `select (select q.id::text from queue_items q where q.queue = 'lic' and q.subject_kind = 'license' and q.subject_id = l.id::text and q.status = 'open') as caso, l.issued_by as quien, ${RECOMPROBAR_TOPE_SQL("l")}::text as tope, l.renovacion_num as tramite, ${VISTO_LIC_SQL("l")} as visto, ${COLS} ${DESDE}`;

/* Lo que ve el público (ficha y /licencia). «El estado no tiene programa» no es una licencia: es la fila interna con la que la base sabe que ahí no se pide (0792). */
/* La página pública: sin lo que es del panel y del equipo (la fecha que dice el negocio y su plazo). La que dejó de contar por falta de fecha, o porque toca volver a comprobarla,
   se enseña en revisión: no venció. */
const publica = ({ falta: _f, plazo: _p, dicha: _d, noVence: _n, alcohol: _a, recomprobar, ...x }: LicFila): LicFila => (x.status === "sin_fecha" || tocaComprobar({ ...x, recomprobar }) ? { ...x, status: "review" } : x);
export async function licenciasDe(businessId: string): Promise<LicFila[]> {
  return (await db().query<LicFila>(`${FILAS} where l.business_id = $1 and l.member_id is null and l.status <> 'withdrawn' and l.kind <> 'inspeccion_sin_programa' order by l.sort, l.created_at`, [businessId])).rows.map(publica);
}
/* Las licencias de cada persona del equipo (solo las que siguen en el equipo). */
export async function licenciasEquipo(businessId: string): Promise<LicFila[]> {
  return (await db().query<LicFila>(`${FILAS} where l.business_id = $1 and l.member_id is not null and m.status = 'active' and l.status <> 'withdrawn' order by m.sort, l.sort, l.created_at`, [businessId])).rows;
}
/* Las del negocio para su propio panel: con quién la dio. */
export async function licenciasPanel(businessId: string): Promise<LicFila[]> {
  return (await db().query<LicFila>(`${FILAS_CASA} where l.business_id = $1 and l.member_id is null and l.status <> 'withdrawn' order by l.sort, l.created_at`, [businessId])).rows;
}
/* Todas (negocio y equipo): lo que revisa el Super Admin. */
export async function licenciasTodas(businessId: string): Promise<LicFila[]> {
  return (await db().query<LicFila>(`${FILAS_EQUIPO} where l.business_id = $1 and l.status <> 'withdrawn' order by l.member_id nulls first, l.sort, l.created_at`, [businessId])).rows;
}

export async function licenciaPagina(id: string, lang: Lang) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || id.length > 80) return null;
  const b = (await db().query<{ id: string; name: string; cant: [string, string] | null }>(
    `select b.id, b.name, case when jsonb_typeof(b.category_attrs->'cant') = 'array' then b.category_attrs->'cant' end as cant
       from businesses b where b.id = $1 and b.status = 'active'`, [id])).rows[0];
  if (!b) return null;
  const lic = await licenciasDe(id);
  if (!lic.length) return null;
  const es = lang === "es";
  return { id: b.id, nombre: b.name, cant: b.cant ? b.cant[es ? 0 : 1] : null, licencias: lic };
}

/* Tarjeta «¿PUEDE HACERLO POR LEY?» de la ficha (Pro): la primera licencia que vale con su título y lo que pueden todas las que valen;
   sin ninguna que valga pero con «lo que no hace», la tarjeta «LO QUE NO HACE» sin enlace. */
export function tarjetaLey(todas: LicFila[], cant: string | null, lang: Lang) {
  const lic = todas.filter((x) => x.vale);
  return dibujaLey(lic, cant, lang);
}
/* La misma tarjeta con lo que declaró el negocio y el equipo no ha revisado: quien la pinta dice «Por verificar» (lib/ficha.ts leyDe). */
export const tarjetaPorVerificar = (lic: LicFila[], cant: string | null, lang: Lang) => dibujaLey(lic.filter((x) => x.status === "review"), cant, lang);
function dibujaLey(lic: LicFila[], cant: string | null, lang: Lang) {
  const L = (x: Bi | null) => (x ? x[lang] || x.es : "");
  if (lic.length) return { titulo: L(lic[0]!.title), texto: lic.map((x) => L(x.can)).join(" "), cant, enlace: true };
  return cant ? { titulo: cant, texto: "", cant: null, enlace: false } : null;
}

/* 4ig · La licencia verificada cuya revisión vence en `lic_aviso_dias` (14) o ya venció vuelve a la cola «Licencias» para mirarla otra vez en el
   registro oficial (vencida = prioridad alta). Nadie la marca vencida sin mirar: el sello sigue a la licencia `valid` hasta que una persona
   decide. Un caso abierto por licencia (queue_items_abierto_idx); verificarla otra vez mueve la revisión 3 meses.
   9n-7 (15 nov) · Empezó con Iglesias, Bienes Raíces y Autos (4ig); ahora cubre TODAS las categorías con licencia (Salud, Profesionales,
   Niños, Educación, Transporte, Fiestas, Noche…): sin lista de categorías, ninguna se queda sin volver a revisión (guardián licenciasVuelvenTodas). */
/* 0792 · Quita la etiqueta de inspector; nunca la pone (eso es de especialidadVerificar). Con negocio: el equipo dijo que no aparece. Sin él, el barrido: aquellas cuya fecha pasó y nadie volvió a comprobar. */
export async function quitarInspector(c: { query: (t: string, p?: unknown[]) => Promise<unknown> }, negocio: string | null) {
  await c.query(`update businesses b set filter_values = array_remove(b.filter_values, 'inspector'), updated_at = now() where b.category_id = 'NEG-AUTO' and 'inspector' = any (b.filter_values) and (b.id = $1::text or ($1::text is null
      and exists (select 1 from licenses l where l.business_id = b.id and l.member_id is null and l.kind = 'inspector_estatal' and l.status = 'valid' and not licencia_vale(l.id) and l.expires_on < fecha_en_ciudad(l.city_id, now()) - 1)))`, [negocio]);
}
export async function barrerLicencias() {
  // 0792 · «El estado no tiene programa» no es un documento: su fecha se renueva sola mientras su regla siga encendida (al apagarla, la base la retira). La etiqueta de inspector cuya fecha pasó y
  // nadie volvió a comprobar se quita: vuelve a la cola del equipo (la inspección ya no salía desde ese día).
  await db().query(`update licenses set status = 'valid', checked_at = now(), expires_on = licencia_comprobar_hasta(city_id), next_review = licencia_comprobar_hasta(city_id), updated_at = now() where kind = 'inspeccion_sin_programa' and status = 'valid' and recomprobar and expires_on < fecha_en_ciudad(city_id, now()) + 60`);
  await quitarInspector(db(), null);
  // S-58 · Al pasar la fecha, las marcas «con licencia» de la tarjeta y del filtro se rehacen solas (la ficha no las usa: pregunta a licencia_vale en cada consulta).
  const V = (await db().query<{ b: string }>(
    `select distinct l.business_id as b from licenses l join business_stats_cache s on s.business_id = l.business_id
      where l.status = 'valid' and l.kind = any (s.lic_valid) and not licencia_vale(l.id)
        and not exists (select 1 from licenses o where o.business_id = l.business_id and o.kind = l.kind and o.status = 'valid' and licencia_vale(o.id)) limit 500`)).rows;
  const F = new (await import("./barrido-uno")).Fallos("licenciasMarcas");
  if (V.length) {
    const { recalcularFiltrosNinos } = await import("./ninos"), { recalcularFiltrosTrans } = await import("./transporte"), { recalcularFiltrosSP } = await import("./salud-pro");
    await F.cada(V, (x) => `negocio ${x.b}`, async (x) => {
      await tx(async (c) => { await c.query(`select licencias_refrescar($1)`, [x.b]); await recalcularFiltrosNinos(c, x.b); await recalcularFiltrosTrans(c, x.b); await recalcularFiltrosSP(c, x.b); });
    });
  }
  const r = await db().query(
    `insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority)
     select 'lic', 'license', l.id::text, l.business_id, l.city_id, case when l.next_review < (now() at time zone ci.timezone)::date or (l.expires_on is null and l.sin_fecha_hasta < fecha_en_ciudad(l.city_id, now())) then 'alta' else 'normal' end
       from licenses l join businesses b on b.id = l.business_id join license_kinds k on k.key = l.kind join cities ci on ci.id = l.city_id
      where l.status = 'valid' and b.status = 'active' and (l.next_review <= (now() at time zone ci.timezone)::date + ${cfgSql("lic_aviso_dias")} or (l.sin_fecha_hasta is not null and ${FALTA_FECHA_SQL("l", "k")}))
     on conflict do nothing`);
  F.fin(); // al final: una marca que no se pudo rehacer no deja de abrir los casos
  return { abiertas: r.rowCount ?? 0, vencidas: V.length };
}

/* CA-7a (P5) · La licencia con fecha (licenses.expires_on) avisa a cada dueña como la de licor: a 30, 7 y 1 día y al vencer, contando en su ciudad. Sin tabla de eventos: la
   marca de entregado de avisar() (notif_once «lic:<licencia>:<vence>:<umbral>:<cuenta>») es la que hace que cada aviso salga una vez y que lo que no quedó se reintente. Que sus
   servicios dejen de salir NO depende de aquí (permiso_vigente compara la fecha en cada consulta). El licor no entra: tiene el suyo (barrerLicenciasAlcohol). */
// S-58 · `hasta`: la de dealer que venció con su renovación enviada a tiempo; sus carros siguen hasta ese día y el aviso lo dice.
export async function barrerLicenciasFecha(): Promise<{ avisados: number }> {
  const L = (await db().query<{ lic: string; negocio: string; dueno: string; nombre: string; titulo: Bi; vence: string; otra: boolean; marca: string; hasta: string | null }>(
    `with c as (
       select l.id, l.business_id, b.name, coalesce(nullif(l.title, '{}'::jsonb), k.title) as titulo, l.expires_on, l.recomprobar,
              case when exists (select 1 from license_rules r where r.kind = l.kind and r.license_class = 'dealer_autos') and l.member_id is null and permiso_para_anunciar(l.business_id, 'dealer_autos') then l.gracia_hasta end as hasta, l.expires_on - fecha_en_ciudad(l.city_id, now()) as quedan
         from licenses l join license_kinds k on k.key = l.kind and not k.alcohol join businesses b on b.id = l.business_id and b.status = 'active'
        where l.status = 'valid' and l.expires_on between (now() at time zone 'America/New_York')::date - 8 and (now() at time zone 'America/New_York')::date + 31
     ), e as (select c.*, case when quedan < 0 then 'vencida' when quedan <= 1 then '1' when quedan <= 7 then '7' else '30' end as marca from c where quedan between -7 and 30)
     select e.id::text as lic, e.business_id as negocio, m.user_id::text as dueno, e.name as nombre, e.titulo, e.expires_on::text as vence, e.recomprobar as otra, e.marca, e.hasta::text
       from e join business_members m on m.business_id = e.business_id and m.status = 'active' and m.kind = 'owner' and m.user_id is not null
      where not exists (select 1 from notif_once n where n.key = 'lic:' || e.id || ':' || e.expires_on || ':' || e.marca || ':' || m.user_id)
      order by e.id, m.user_id limit 300`)).rows;
  const { avisar } = await import("./avisos");
  const B = new (await import("./barrido-uno")).Fallos("licenciasFecha");
  let avisados = 0;
  await B.cada(L, (a) => `licencia ${a.lic} a ${a.dueno}`, async (a) => {
    const quedo = await avisar(a.dueno, a.marca === "vencida" && a.hasta ? "biz_licencia_gracia" : `biz_licencia_${a.otra ? "comprobar_" : ""}${a.marca}`, { negocio: a.nombre, licencia: a.titulo, fecha: fechaLarga(a.vence), hasta: a.hasta ? fechaLarga(a.hasta) : "" }, { unaVez: `lic:${a.lic}:${a.vence}:${a.marca}`, ref: ["license", a.lic], href: `/panel/${a.negocio}/pagina/lic` });
    if (quedo === false) throw new Error("el aviso no quedó (se reintenta en la siguiente corrida)");
    avisados++;
  });
  await avisarPlazos(B, () => { avisados++; });
  B.fin();
  return { avisados };
}

/* 1235 · La verificada sin fecha: al empezar su plazo, a 7 días y al pasar (biz_licencia_fecha, _7 y _paso), una vez cada uno y por dueña (la misma marca de entregado, con el plazo
   en la clave). Dice dónde se escribe: Tus licencias, la hoja de la persona o, si es de licor, Entrega › Alcohol. Que deje de contar NO depende de aquí: licencia_vale. */
async function avisarPlazos(B: import("./barrido-uno").Fallos, listo: () => void) {
  const L = (await db().query<{ lic: string; negocio: string; dueno: string; nombre: string; titulo: Bi; plazo: string; marca: "" | "_7" | "_paso"; persona: string | null; alcohol: boolean; cat: string }>(
    `with c as (
       select l.id, l.business_id, l.member_id, k.alcohol, b.category_id as cat, b.name, coalesce(nullif(l.title, '{}'::jsonb), k.title) as titulo, l.sin_fecha_hasta as plazo, l.sin_fecha_hasta - fecha_en_ciudad(l.city_id, now()) as quedan
         from licenses l join license_kinds k on k.key = l.kind join businesses b on b.id = l.business_id and b.status = 'active'
        where l.status = 'valid' and l.expires_on is null and l.sin_fecha_hasta > fecha_en_ciudad(l.city_id, now()) - 9 and ${FALTA_FECHA_SQL("l", "k")}
     ), e as (select c.*, case when quedan < 0 then '_paso' when quedan <= 7 then '_7' else '' end as marca from c where quedan >= -7)
     select e.id::text as lic, e.business_id as negocio, m.user_id::text as dueno, e.name as nombre, e.titulo, e.plazo::text, e.marca, e.member_id::text as persona, e.alcohol, e.cat
       from e join business_members m on m.business_id = e.business_id and m.status = 'active' and m.kind = 'owner' and m.user_id is not null
      where not exists (select 1 from notif_once n where n.key = 'lic_fecha:' || e.id || ':' || e.plazo || ':' || e.marca || ':' || m.user_id)
      order by e.id, m.user_id limit 300`)).rows;
  const { avisar } = await import("./avisos");
  await B.cada(L, (a) => `plazo de la licencia ${a.lic} a ${a.dueno}`, async (a) => {
    const [donde, ruta] = a.alcohol && vendeAlcohol(a.cat) ? [{ es: "Entrega › Alcohol", en: "Delivery › Alcohol" }, "entrega"] : a.persona ? [{ es: "su hoja de Tu equipo", en: "their page in Your team" }, "pagina/equipo"] : [{ es: "Tu página › Tus licencias", en: "Your page › Your licenses" }, "pagina/lic"];
    const quedo = await avisar(a.dueno, `biz_licencia_fecha${a.marca}`, { negocio: a.nombre, licencia: a.titulo, fecha: fechaLarga(a.plazo), donde }, { unaVez: `lic_fecha:${a.lic}:${a.plazo}:${a.marca}`, ref: ["license", a.lic], href: `/panel/${a.negocio}/${ruta}` });
    if (quedo === false) throw new Error("el aviso no quedó (se reintenta en la siguiente corrida)");
    listo();
  });
}

/* 9al-1 (BQ; plan alcohol.md §4.1 punto 3) · La licencia de LICOR: el barrido solo hace lo VISIBLE. Que deje de vender al pasar su fecha no depende de
   aquí: alcohol_licencia_vigente (0438) compara la fecha en cada consulta, y si este barrido se cae la venta igual se apaga a la medianoche de la ciudad.
   (1) Avisos al negocio a 30, 7 y 1 día (biz_alc_licencia_30/_7/_1): el umbral que toca por los días que quedan EN SU CIUDAD; cada uno una vez por
       vencimiento (el evento «aviso» no se repite: índice único alcohol_license_events_una_vez). Con una renovación ya enviada no se avisa: el equipo la tiene.
   (2) La que venció: evento «vencida» (una vez por vencimiento), aviso biz_alc_licencia_vencida, vuelta a la cola «Licencias» con prioridad alta y
       el derivado alcohol_ok al día. NO cambia licenses.status: el sello lo decide una persona (nadie la marca vencida sin mirar), y para vender ya no vale.
   (3) El derivado (business_stats_cache.alcohol_ok, solo para pintar) que dice «sí» de un negocio que ya no tiene licencia vigente, a «no».
   Ventana de 60 días hacia atrás para la vencida: lo que el barrido no vio en dos meses ya no se avisa (la venta se apagó igual).
   (4) Los avisos salen DESPUÉS, a cada dueña activa (con cuenta) que todavía no tiene la marca de entregado de ese evento (notif_once
       alc_lic:<licencia>:<vence>:<umbral>:<cuenta>, que avisar() escribe con el aviso): si a una no le quedó (la base, el envío), la siguiente corrida se lo
       vuelve a intentar solo a ella, y lo que ya quedó no se repite (la marca). Cada aviso por su cuenta (lib/barrido-uno.ts): uno que falla no detiene a los demás, queda en el
       registro y la tarea sale fallida con cuántos (nunca se traga). Tiene su propia entrada en lib/barrido.ts («licenciasAlcohol»). */
const fechaLarga = (d: string): Bi => {
  const t = new Date(`${d}T12:00:00Z`);
  return { es: t.toLocaleDateString("es-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }), en: t.toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) };
};
export async function barrerLicenciasAlcohol(): Promise<{ avisos: number; vencidas: number; derivado: number; avisados: number }> {
  const avisos = (await db().query(
    `with c as (
       select l.id, l.business_id, l.city_id, al.expires_on, al.expires_on - fecha_en_ciudad(al.city_id, now()) as quedan
         from alcohol_licenses al join licenses l on l.id = al.license_id join license_kinds k on k.key = l.kind and k.alcohol
         join businesses b on b.id = l.business_id and b.status = 'active'
        where al.verified_at is not null and al.renew_expires_on is null and l.status = 'valid' and l.member_id is null
          and al.expires_on between (now() at time zone 'America/New_York')::date - 1 and (now() at time zone 'America/New_York')::date + 31
     )
     insert into alcohol_license_events (license_id, business_id, city_id, kind, actor, expires_on, dias, snapshot)
     select id, business_id, city_id, 'aviso', 'sistema', expires_on, case when quedan <= 1 then 1 when quedan <= 7 then 7 else 30 end, jsonb_build_object('quedan', quedan)
       from c where quedan between 0 and 30
     on conflict do nothing`)).rowCount ?? 0;
  const vencidas = (await db().query<{ lic: string }>(
    `with i as (
       insert into alcohol_license_events (license_id, business_id, city_id, kind, actor, expires_on, snapshot)
       select l.id, l.business_id, l.city_id, 'vencida', 'sistema', al.expires_on, jsonb_build_object('renovacion', al.renew_expires_on is not null)
         from alcohol_licenses al join licenses l on l.id = al.license_id join license_kinds k on k.key = l.kind and k.alcohol
        where al.verified_at is not null and l.status = 'valid' and l.member_id is null
          and al.expires_on between (now() at time zone 'America/New_York')::date - 61 and (now() at time zone 'America/New_York')::date + 1
          and al.expires_on >= fecha_en_ciudad(al.city_id, now()) - 60 and al.expires_on < fecha_en_ciudad(al.city_id, now())
       on conflict do nothing
       returning license_id)
     select i.license_id::text as lic from i`)).rows;
  if (vencidas.length) {
    // Vuelve a la cola «Licencias» con prioridad alta (un caso abierto por licencia: queue_items_abierto_idx).
    await db().query(
      `insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority)
       select 'lic', 'license', l.id::text, l.business_id, l.city_id, 'alta' from licenses l where l.id = any ($1::bigint[])
       on conflict do nothing`, [vencidas.map((v) => v.lic)]);
  }
  const derivado = (await db().query(
    `update business_stats_cache s set alcohol_ok = false, updated_at = now() where s.alcohol_ok and alcohol_licencia_vigente(s.business_id) is null`)).rowCount ?? 0;
  // Los avisos que faltan, POR DUEÑA: cada evento «aviso»/«vencida» de los últimos 7 días × cada dueña activa con cuenta cuya marca de entregado
  // (notif_once, la clave exacta que escribe avisar(): «alc_lic:<licencia>:<vence>:<umbral>:<cuenta>») no está. Por igualdad sobre la clave (su llave
  // primaria), nunca un recorrido de notif_once. Un negocio sin dueñas activas no tiene a quién avisar: no sale aquí (ni se pide en cada corrida).
  // La fecha del aviso: la del vencimiento, salvo que el equipo la marcara vencida antes (entonces la del día en que la marcó: nunca «venció» en el futuro).
  const pendientes = (await db().query<{ ev: string; lic: string; dueno: string; nombre: string; fecha: string; vence: string; marca: string }>(
    `with e as (
       select e.id, e.license_id, e.business_id, e.expires_on, case when e.kind = 'vencida' then 'vencida' else e.dias::text end as marca,
              least(e.expires_on, fecha_en_ciudad(e.city_id, e.at)) as fecha_vencida, e.kind
         from alcohol_license_events e
        where e.kind in ('aviso', 'vencida') and e.at > now() - interval '7 days')
     select e.id::text as ev, e.license_id::text as lic, m.user_id::text as dueno, b.name as nombre, e.expires_on::text as vence, e.marca,
            (case when e.kind = 'vencida' then e.fecha_vencida else e.expires_on end)::text as fecha
       from e
       join businesses b on b.id = e.business_id and b.status = 'active'
       join business_members m on m.business_id = e.business_id and m.status = 'active' and m.kind = 'owner' and m.user_id is not null
      where not exists (select 1 from notif_once n where n.key = 'alc_lic:' || e.license_id || ':' || e.expires_on || ':' || e.marca || ':' || m.user_id)
      order by e.id, m.user_id limit 300`)).rows;
  const { avisar } = await import("./avisos");
  const B = new (await import("./barrido-uno")).Fallos("licenciasAlcohol");
  let avisados = 0;
  await B.cada(pendientes, (a) => `aviso ${a.ev} a ${a.dueno}`, async (a) => {
    const tpl = a.marca === "vencida" ? "biz_alc_licencia_vencida" : a.marca === "1" ? "biz_alc_licencia_1" : a.marca === "7" ? "biz_alc_licencia_7" : "biz_alc_licencia_30";
    const quedo = await avisar(a.dueno, tpl, { negocio: a.nombre, fecha: fechaLarga(a.fecha) }, { unaVez: `alc_lic:${a.lic}:${a.vence}:${a.marca}`, ref: ["license", a.lic] });
    if (quedo === false) throw new Error(`el aviso ${tpl} no quedó (se reintenta en la siguiente corrida)`);
    avisados++;
  });
  B.fin();
  return { avisos, vencidas: vencidas.length, derivado, avisados };
}
