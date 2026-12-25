import "server-only";
import type { PoolClient } from "pg";
import { db } from "./db";
import { estadoDeKind } from "./estados";
import { PERMISO_ETIQ } from "./catalogo-sub-comun";
import { nombreCiudad } from "./onb/ciudad-plantilla";
import { CLASE_INSPECCION, esInspeccion, KIND_SIN_PROGRAMA, PLAZO_SQL, SIN_FECHA_SQL } from "./licencias-comun";

/* CA-7a, porción P (P5 · docs/diseno/plan/ca7a.md) · Qué permisos piden los servicios y las subcategorías de UN negocio, en SU estado, y cómo está cada uno. Lo lee «Tus
   licencias» (panel) y los sugeridos. Si sale o no un servicio lo sigue decidiendo la base (articulo_permitido y permiso_vigente, 0532 y 0533): aquí solo se cuenta el porqué.
   Quien llama ya comprobó el acceso. Comparado (regla 4): Thumbtack y Angi (licencia por oficio y por estado; el negocio la declara y ellos la comprueban) y Google Local
   Services (un renglón por requisito con su estado y lo que falta). */
type Q = Pick<PoolClient, "query">;
type Bi = { es: string; en: string };
export type EstadoPermiso = "falta" | "revision" | "verificada" | "vencida" | "sin_fecha" /* 1235 · verificada, sin fecha y con su plazo pasado */ | "no" | "sin_regla";
export type LicOpcion = { kind: string; t: Bi; label: string; estado: string | null /* de otro estado que el suyo */; local: boolean /* 0690 · la da una autoridad local: se pide quién la dio y vale solo en ese estado */ };
export type PermisoNeg = {
  clase: string; t: Bi; estado: EstadoPermiso;
  etiqueta?: true;                         // 0792 · no se cumple con un número: es la etiqueta de inspector que el negocio declara y el equipo verifica
  sinPrograma?: true;                      // 0792 · su estado no tiene programa de inspección: no se pide nada
  sinComprobar?: true;                     // 0792 · su estado no tiene fila propia: todavía no se comprobó si la pide, y mientras se pide igual
  solicitudes: boolean;                    // H-2 · no oculta nada: sin él, el negocio no recibe solicitudes de ese trabajo (solicitud_admitida, 0757)
  para: Bi[]; ocultos: number;            // sus servicios que lo piden (nombres, hasta 6) y cuántos no salen hoy por esto
  podria: Bi[];                            // los sugeridos de sus subcategorías que lo piden y todavía no ofrece
  lic: { id: string; numero: string | null; vence: string | null; motivo: string | null; label: string; t: Bi; plazo: string | null /* sin fecha, cuenta hasta ese día */; recomprobar: boolean /* 1236 · `vence` es cuándo se vuelve a comprobar */ } | null;
  opciones: LicOpcion[];                   // las licencias que lo cumplen en su estado (o la federal)
  guia: { quien: Bi; url: string } | null; // 0690 · quién lo da donde está el negocio, SOLO si el equipo ya lo confirmó
  fuera: { estado: string; t: Bi; opciones: LicOpcion[]; lic: { id: string; estado: EstadoPermiso } | null }[]; // otros estados con regla: para ir allá a domicilio
};
export type PermisosNeg = { st: string; permisos: PermisoNeg[]; sinPermiso: string[] /* artículos que hoy no salen por esto */; revision: string[] /* de esos, los que no salen porque su especialidad (o una del negocio) está en revisión: ninguna licencia lo cambia */; pide: Record<string, Bi> /* sugerido → el permiso que le falta */ };

export const permisoNombre = (clase: string): Bi => PERMISO_ETIQ[clase] ?? { es: clase.replace(/_/g, " "), en: clase.replace(/_/g, " ") };

/* Los artículos del negocio que piden un permiso, con la clase que piden (la de su plantilla y la de su subcategoría) y si hoy lo tienen. Casi siempre vacío: el
   cortocircuito es el mismo de CONTROL_OK (plantillas_con_control y subcategorias_en_permiso). Lo escrito a mano sin subcategoría sigue la regla de la base (negocio_en_permiso,
   0807: en Profesionales, si ALGUNA de las suyas lo pide; en las demás, si TODAS). Clase nula = lo que está en revisión: se dice, y no se manda a buscar una licencia. */
const ITEMS_PIDEN = `select i.id::text, i.name, z.clase, articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at) and coalesce(z.viaje, true) as sale
   from items i join lateral (
     select t.license_need as clase, null::boolean as viaje from service_templates t where t.id = i.template_id and t.control = 'permiso'
     union
     select p.license_need, null from subcategorias_piden_permiso p join businesses b on b.id = i.business_id
      where (p.subcategory_id = i.subcategory_id or (i.subcategory_id is null and (select negocio_en_permiso($1)) and p.subcategory_id = any (b.subcategory_ids)))
     union
     -- Transporte (TR-2): lo que pide el viaje por lo que vende y a dónde va (viaje_clases, 0870), ya marcado su estado.
     select k, viaje_permiso(i.id) <> 'no' from viaje_clases(i.id) k where i.svc_attrs->>'st' is not null and k not in ('por_telefono', 'sin_regla')
     union
     select null, null from subcategorias_controladas p join businesses b on b.id = i.business_id
      where p.control = 'abogado' and (p.subcategory_id = i.subcategory_id or (i.subcategory_id is null and (select negocio_en_permiso($1)) and p.subcategory_id = any (b.subcategory_ids)))
        and not (coalesce(i.created_at < p.control_at, false) and (p.control_grace_until is null or now() < p.control_grace_until))
     union
     select 'licencia_alimentos_casa', null where i.business_id = any (cocinas_de_casa())) z on true
  where i.business_id = $1 and i.removed_at is null and (i.template_id = any (plantillas_con_control()) or cardinality(subcategorias_en_permiso()) > 0
         or (i.module = 'svc' and i.svc_kind is not null and exists (select 1 from businesses b where b.id = i.business_id and b.category_id = 'NEG-TRANS')))
  order by i.sort, i.id limit 500`;

/* Quién da cada permiso donde está el negocio (license_guides, 0690): la fila de su ciudad y, si no hay, la de su estado. Lo que el equipo no ha confirmado NO sale de aquí: si la de su
   ciudad está sin confirmar, tampoco se enseña la del estado en su lugar. */
const GUIA_CONFIRMADA = `select g.clase, g.quien, g.url from (
     select distinct on (x.license_class) x.license_class as clase, x.issuer as quien, x.url, x.confirmed
       from businesses b join license_guides x on x.state = estado_negocio(b.id) and (x.city_id is null or x.city_id = b.city_id)
      where b.id = $2 and x.license_class = any ($1::text[]) order by x.license_class, x.city_id nulls last) g where g.confirmed`;

/* H-2 · Lo que pide una licencia DECLARADA solo para recibir solicitudes: la subcategoría y su clase (las mismas de solicitud_admitida, 0757). */
const PARA_SOLICITUDES: Record<string, string> = { "NEG-HOGAR-47": "licencia_mudanza" };
const RECIBIR: Bi = { es: "Recibir solicitudes de mudanza", en: "Getting moving requests" };

/* De esas clases, cuáles tiene vigentes hoy en su estado. */
export async function clasesVigentes(negocio: string, clases: readonly string[], c: Q = db()): Promise<Set<string>> {
  const L = [...new Set(clases)];
  if (!L.length) return new Set();
  return new Set((await c.query<{ k: string }>(`select k from unnest($2::text[]) k where permiso_vigente($1, k)`, [negocio, L])).rows.map((x) => x.k));
}

export const SIN_PERMISOS: PermisosNeg = { st: "", permisos: [], sinPermiso: [], revision: [], pide: {} };
export async function permisosDe(negocio: string, c: Q = db()): Promise<PermisosNeg> {
  const b = (await c.query<{ st: string; ciudad: string; cat: string; subs: string[]; on: boolean; casa: boolean }>(
    `select estado_negocio(b.id) as st, ci.name as ciudad, b.category_id as cat, b.subcategory_ids as subs, k.catalog_on as on, b.id = any (cocinas_de_casa()) as casa from businesses b join categories k on k.id = b.category_id join cities ci on ci.id = b.city_id where b.id = $1`, [negocio])).rows[0];
  if (!b) return SIN_PERMISOS;
  const I = (await c.query<{ id: string; name: Bi; clase: string | null; sale: boolean }>(ITEMS_PIDEN, [negocio])).rows;
  // Lo que podría ofrecer: los sugeridos encendidos de sus subcategorías que piden permiso, y sus subcategorías enteras en permiso (solo con el catálogo encendido).
  const S = b.on && b.subs?.length ? (await c.query<{ clase: string; name: Bi; tpl: string | null }>(
    `select t.license_need as clase, t.name, t.id::text as tpl from service_templates t where t.subcategory_id = any ($1::text[]) and t.control = 'permiso' and t.status = 'on'
        and not exists (select 1 from items i where i.business_id = $2 and i.template_id = t.id and i.removed_at is null)
     union all
     select p.license_need, s.name, null from subcategorias_piden_permiso p join subcategorias_vivas s on s.id = p.subcategory_id where p.subcategory_id = any ($1::text[])
     union all
     select p.license_need, t.name, t.id::text from subcategorias_piden_permiso p join service_templates t on t.subcategory_id = p.subcategory_id and t.status = 'on' and t.control = 'normal'
      where p.subcategory_id = any ($1::text[])`, [b.subs, negocio])).rows.map((x) => ({ ...x, name: nombreCiudad(x.name, b.ciudad) })) : [];
  // 24 dic · Declaró que cocina en su casa: el permiso de comida casera es para todo lo que vende, también antes de poner su primer plato.
  if (b.casa && !S.some((x) => x.clase === "licencia_alimentos_casa" && x.tpl === null)) S.push({ clase: "licencia_alimentos_casa", name: { es: "Lo que cocinas en tu casa", en: "What you cook at home" }, tpl: null });
  if (b.casa) S.push(...(await c.query<{ clase: string; name: Bi; tpl: string }>( // y lo que se le sugiere lo dice antes de agregarlo
    `select 'licencia_alimentos_casa' as clase, t.name, t.id::text as tpl from service_templates t where t.subcategory_id = any ($1::text[]) and t.status = 'on'`, [b.subs])).rows);
  const sinPermiso = [...new Set(I.filter((x) => !x.sale).map((x) => x.id))];
  const sol = new Set((b.subs ?? []).map((x) => PARA_SOLICITUDES[x]).filter(Boolean) as string[]);
  const revision = [...new Set(I.filter((x) => !x.sale && x.clase === null).map((x) => x.id))];
  const clases = [...new Set([...I.map((x) => x.clase), ...S.map((x) => x.clase), ...sol])].filter((k): k is string => !!k && k !== "licor"); // el licor tiene su propio motor y su pantalla (Entrega › Alcohol)
  if (!clases.length) return { st: b.st, permisos: [], sinPermiso, revision, pide: {} };
  const [R, L, vig] = [
    (await c.query<{ clase: string; scope: string; kind: string; t: Bi; label: string; local: boolean }>(
      `select r.license_class as clase, r.scope, r.kind, k.title as t, k.number_label as label, k.local_issuer as local from license_rules r join license_kinds k on k.key = r.kind where r.license_class = any ($1::text[]) and r.status = 'on' order by r.scope, k.sort, r.kind`, [clases])).rows,
    (await c.query<{ id: string; kind: string; status: string; numero: string | null; vence: string | null; motivo: string | null; label: string; t: Bi; st: string; pasada: boolean; sin_fecha: boolean; plazo: string | null; recomprobar: boolean }>(
      `select l.id::text, l.kind, l.status, l.number as numero, l.expires_on::text as vence, l.recomprobar, l.biz_reason as motivo, k.number_label as label, coalesce(nullif(l.title, '{}'::jsonb), k.title) as t,
              coalesce(l.state, ci.state) as st, coalesce(l.expires_on < fecha_en_ciudad(l.city_id, now()), false) as pasada, ${SIN_FECHA_SQL("l", "k")} as sin_fecha,
              ${PLAZO_SQL("l", "k")} as plazo
         from licenses l join license_kinds k on k.key = l.kind join cities ci on ci.id = l.city_id where l.business_id = $1 and l.status <> 'withdrawn'
          and (l.member_id is null or (exists (select 1 from business_members m where m.id = l.member_id and m.status = 'active')
               and exists (select 1 from license_rules r where r.license_class = any ($2::text[]) and r.kind = l.kind and r.persona_basta)))`, [negocio, clases])).rows,
    await clasesVigentes(negocio, clases, c),
  ];
  const { rows: CERR } = await c.query<{ clase: string }>(`select distinct license_class as clase from license_rules where license_class = any ($1::text[]) and scope = $2`, [clases, b.st]);
  const { rows: GUIA } = await c.query<{ clase: string; quien: Bi; url: string }>(GUIA_CONFIRMADA, [clases, negocio]);
  const suyo = new Set(CERR.map((x) => x.clase)); // con filas propias del estado (aunque apagadas), la federal no cuenta
  const estadoLic = (x: (typeof L)[number]): EstadoPermiso => (x.status === "review" ? "revision" : x.status === "expired" || (x.status === "valid" && x.pasada) ? "vencida" : x.sin_fecha ? "sin_fecha" : x.status === "valid" ? "verificada" : "no");
  const orden: EstadoPermiso[] = ["verificada", "revision", "sin_fecha", "vencida", "no"];
  const mejor = (kinds: readonly string[], st: string | null) => L.filter((x) => kinds.includes(x.kind) && (st === null || x.st === st)).sort((p, q) => orden.indexOf(estadoLic(p)) - orden.indexOf(estadoLic(q)))[0] ?? null;
  const permisos = clases.map((clase): PermisoNeg => {
    if (clase === CLASE_INSPECCION && R.some((r) => r.clase === clase && r.scope === b.st && r.kind === KIND_SIN_PROGRAMA)) vig.add(clase); // no se pide: tampoco a quien todavía no la ofrece
    const scope = suyo.has(clase) ? b.st : "US", mias = R.filter((r) => r.clase === clase && r.scope === scope), lic = mejor(mias.map((r) => r.kind), scope === "US" && !mias.some((r) => r.local) ? null : b.st);
    const deEsta = I.filter((x) => x.clase === clase), nombres = (z: Bi[]) => z.filter((n, i) => z.findIndex((m) => m.es === n.es) === i).slice(0, 6);
    const op = (r: (typeof R)[number], estado: string | null): LicOpcion => ({ kind: r.kind, t: r.t, label: r.label, estado, local: r.local });
    const otros = [...new Set(R.filter((r) => r.clase === clase && r.scope !== "US" && r.scope !== b.st).map((r) => r.scope))];
    return {
      clase, t: permisoNombre(clase), ...(clase === CLASE_INSPECCION ? { etiqueta: true as const, ...(mias.some((r) => r.kind === KIND_SIN_PROGRAMA) ? { sinPrograma: true as const } : {}), ...(suyo.has(clase) ? {} : { sinComprobar: true as const }) } : {}), estado: !mias.length ? "sin_regla" : vig.has(clase) ? "verificada" : lic ? (estadoLic(lic) === "verificada" ? "revision" : estadoLic(lic)) : "falta",
      solicitudes: sol.has(clase), para: sol.has(clase) ? [RECIBIR] : nombres(deEsta.map((x) => x.name)), ocultos: new Set(deEsta.filter((x) => !x.sale).map((x) => x.id)).size, podria: nombres(S.filter((x) => x.clase === clase && (x.tpl === null || !S.some((y) => y.tpl === null && y.clase === clase))).map((x) => x.name)),
      lic: lic ? { id: lic.id, numero: lic.numero, vence: lic.vence, motivo: lic.motivo, label: lic.label, t: lic.t, plazo: lic.plazo, recomprobar: lic.recomprobar } : null, opciones: clase === CLASE_INSPECCION ? [] : mias.map((r) => op(r, null)), guia: GUIA.filter((g) => g.clase === clase).map((g) => ({ quien: g.quien, url: g.url }))[0] ?? null,
      fuera: (sol.has(clase) || clase === CLASE_INSPECCION ? [] : otros).map((estado) => { const rs = R.filter((r) => r.clase === clase && r.scope === estado), l = mejor(rs.map((r) => r.kind), estado); return { estado, t: rs[0]!.t, opciones: rs.map((r) => op(r, estado)), lic: l ? { id: l.id, estado: estadoLic(l) } : null }; }),
    };
  });
  return { st: b.st, permisos, sinPermiso, revision, pide: Object.fromEntries(S.filter((x) => x.tpl && !vig.has(x.clase)).map((x) => [x.tpl!, permisoNombre(x.clase)])) };
}

/* La licencia que el negocio puede agregar desde el panel: una de su categoría (license_kind_categories; nunca de licor, que tiene su motor) o una que cumple un permiso que
   piden sus servicios o subcategorías. El estado sale de la regla: nulo = el del negocio (o la federal). Lo llama licenciaAgregar dentro de su transacción. */
export async function licenciaAdmitida(c: Q, negocio: string, cat: string, kind: string): Promise<{ estado: string | null } | null> { // si la da una autoridad local, licenciaAgregar pide además quién la dio (0690)
  const k = (await c.query<{ alcohol: boolean; de_cat: boolean }>(`select k.alcohol, exists (select 1 from license_kind_categories x where x.kind = k.key and x.category_id = $2 and k.holder <> 'persona') as de_cat from license_kinds k where k.key = $1`, [kind, cat])).rows[0];
  if (!k || k.alcohol || esInspeccion(kind)) return null;
  const P = await permisosDe(negocio, c);
  for (const p of P.permisos) {
    if (p.opciones.some((o) => o.kind === kind)) return { estado: null };
    const f = p.fuera.find((x) => x.opciones.some((o) => o.kind === kind));
    if (f) return { estado: f.estado };
  }
  const e = estadoDeKind(kind); // la que da un estado, solo a los negocios de ese estado
  return k.de_cat && (!e || e === P.st) ? { estado: null } : null;
}
