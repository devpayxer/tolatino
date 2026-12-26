// 24 dic · Seguridad · S-58 (segunda parte) · Guardián anuncioConSuLicencia (permisos): el anuncio que pide licencia sale y recibe solicitudes solo con ella al día.
//   (1) toda consulta de apps/web que lee vehicle_listings pregunta anuncio_permitido (ANUNCIO_OK, ANUNCIO_OK_NEGOCIO, ANUNCIO_OK_CIUDAD) o está CONTADA en SIN_LICENCIA con su porqué (el panel del dueño, el
//       equipo, lo ya vendido). Una nueva sube la cuenta y cae; una que se quita la baja y también cae;
//   (2) la petición que espera respuesta no se confirma ni cambia de hora sin la licencia, y lo ya confirmado se avisa y no se cancela;
//   (3) los días de más de la renovación los pone solo la base: solo si la licencia valía justo antes, 10 como mucho desde que vence, nunca al licor ni a la de una persona, y se borran cuando el equipo decide;
//   (4) esos días sirven solo para seguir publicado: nadie más lee gracia_hasta (ni el sello, ni quién atiende, ni Niños) y ninguna otra función de la base los mira.
// Al revés: pruebas/alreves/alrevesAnuncioLicencia.cjs. Prueba: pruebas/e2e/anuncio-licencia.cjs.
const G = "anuncioConSuLicencia", L = "apps/web/lib/", DM = "packages/db/migrations", M = `${DM}/1303_anuncio_con_su_licencia.sql`, M2 = "packages/db/migrations/1304_anuncio_de_propiedad.sql";
export const NOMBRE = G;
const una = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " ");
// archivo → [cuántas veces lee vehicle_listings sin preguntar por la licencia, por qué]
export const SIN_LICENCIA = {
  [`${L}autos.ts`]: [10, "la herramienta del propio dealer: ve, guarda y cambia sus carros aunque estén en pausa; dos, el borrador que esperaba el impuesto"],
  "apps/web/app/admin/acciones-negocios.ts": [1, "el equipo oculta o muestra un carro"],
  [`${L}admin-catalogo.ts`]: [1, "cuántos hay cargados (Super Admin)"],
  [`${L}admin-analitica.ts`]: [2, "vendidos y cargados (Super Admin)"],
  [`${L}resenas.ts`]: [1, "si el carro de una visita ya hecha se vendió"],
  [`${L}visitas-inm.ts`]: [1, "si el carro de una prueba ya pedida circula"],
};
// Lo mismo con property_listings.
export const SIN_LICENCIA_INM = {
  [`${L}inmuebles.ts`]: [10, "la herramienta del propio negocio: ve, guarda y cambia sus propiedades aunque no salgan"],
  [`${L}vivienda-cola.ts`]: [2, "el equipo revisa lo declarado de una vivienda"],
  [`${L}vivienda-textos.ts`]: [2, "la revisión de los textos ya guardados, se vean o no"],
  "apps/web/app/admin/acciones-negocios.ts": [2, "el equipo oculta o muestra una propiedad"],
  [`${L}admin-rep-neg.ts`]: [1, "el equipo decide un reporte de una propiedad"],
  [`${L}admin-analitica.ts`]: [3, "rentadas, vendidas, cargadas y por revisar (Super Admin)"],
  [`${L}resenas.ts`]: [1, "si la propiedad de una visita ya hecha se rentó o se vendió"],
  [`${L}visitas-inm.ts`]: [2, "la dirección y el tipo de una visita ya pedida"],
};
const LEE = /(?:\b(?:from|join)|,)\s+(?:lateral\s+)?(?:only\s+)?(?:public\.)?"?vehicle_listings\b/gi, PIDE = /\$\{ANUNCIO_OK(?:(?:_CIUDAD)?\("v", "auto"|_NEGOCIO\("\$1", "auto"\))/g;
const LEE_I = /(?:\b(?:from|join)|,)\s+(?:lateral\s+)?(?:only\s+)?(?:public\.)?"?property_listings\b/gi, PIDE_I = /\$\{ANUNCIO_OK(?:\("pl", "inm"|_CIUDAD\("p", "inm"|_NEGOCIO\("\$1", "inm"\))/g;

export function anuncioConSuLicencia({ readFileSync, readdirSync, existsSync, falla, sinComent, codigo, ultimaFn }) {
  if (!existsSync(M)) return falla(G, M, 0, "falta la migración de anuncio_permitido");
  // (1)
  for (const f of new Set([...codigo.filter((x) => /^apps\/web\/.+\.tsx?$/.test(x) && !x.startsWith(`${L}datos/`)), ...Object.keys(SIN_LICENCIA)])) {
    const t = existsSync(f) ? sinComent(f) : "", n = (t.match(LEE) ?? []).length - (t.match(PIDE) ?? []).length, [c = 0] = SIN_LICENCIA[f] ?? [];
    if (n > c) falla(G, f, 0, `lee carros sin mirar si el dealer tiene su licencia al día (${n}, contadas ${c}): lleva ANUNCIO_OK o se cuenta con su porqué en SIN_LICENCIA`);
    else if (n < c) falla(G, f, 0, `la cuenta de SIN_LICENCIA bajó (${n}, contadas ${c}): actualízala`);
  }
  for (const f of new Set([...codigo.filter((x) => /^apps\/web\/.+\.tsx?$/.test(x) && !x.startsWith(`${L}datos/`)), ...Object.keys(SIN_LICENCIA_INM)])) {
    const t = existsSync(f) ? sinComent(f) : "", n = (t.match(LEE_I) ?? []).length - (t.match(PIDE_I) ?? []).length, [c = 0] = SIN_LICENCIA_INM[f] ?? [];
    if (n > c) falla(G, f, 0, `lee propiedades sin mirar si quien las publica tiene su licencia al día (${n}, contadas ${c}): lleva ANUNCIO_OK o se cuenta con su porqué en SIN_LICENCIA_INM`);
    else if (n < c) falla(G, f, 0, `la cuenta de SIN_LICENCIA_INM bajó (${n}, contadas ${c}): actualízala`);
  }
  // 26 dic · La vigente (1388) junta las cuatro reglas: la última definición tiene que llevar la del carro y la de la propiedad, la escriba quien la escriba (la especialidad la mira especialidadAntesDePublicar).
  const nov = una(String(ultimaFn("novedad_permitida") ?? "").replace(/--[^\n]*/g, ""));
  for (const [t, k] of [["vehicle_listings v where v.item_id = p_item and not anuncio_permitido(v.business_id, 'auto')", "un carro"], ["property_listings p where p.item_id = p_item and not anuncio_permitido(p.business_id, 'inm')", "una propiedad"]]) if (!nov.includes(`and not exists (select 1 from ${t})`)) falla(G, "packages/db/migrations/1388_novedad_con_todas_sus_reglas.sql", 0, `la novedad de ${k} en pausa sale`);
  for (const f of codigo.filter((x) => /^apps\/web\/.+\.tsx?$/.test(x))) if (/\$\{ANUNCIO_OK\w*\([^)]*\)\}\s+or\s+(?!\$3::bigint is not null\))/.test(sinComent(f))) falla(G, f, 0, "un «or» al lado de ANUNCIO_OK deja salir el carro sin su licencia");
  const P = una(sinComent(`${L}visible-publico.ts`));
  if (!P.includes("`(select anuncio_permitido(${negocio}, '${tipo}'))`") || !P.includes("`anuncio_permitido(${a}.business_id, '${tipo}')`") || !P.includes("`${a}.business_id <> all ((select negocios_sin_anuncios('${tipo}', ${ciudad}))::text[])`")) falla(G, `${L}visible-publico.ts`, 0, "ANUNCIO_OK ya no pregunta a la base si el anuncio puede salir");
  // (2)
  const V = una(sinComent(`${L}visitas-inm.ts`)), trozo = (de, a) => { const i = V.indexOf(de), j = V.indexOf(a, i + 1); return i < 0 ? "" : V.slice(i, j < 0 ? undefined : j); };
  if (!V.includes("o.details->>'what' in ('prueba', 'oferta') and not anuncio_permitido(o.business_id, 'auto'))`")) falla(G, `${L}visitas-inm.ts`, 0, "la solicitud por un carro ya no mira la licencia del dealer");
  if (!/if \(o\.sinLic\) return sinLicMsg\(true\); if \(paso === "otra"/.test(trozo("function responderVisita(", "function decidirOtraHora("))) falla(G, `${L}visitas-inm.ts`, 0, "el dealer sin licencia al día puede confirmar una solicitud");
  if (!/if \(o\.sinLic\) return sinLicMsg\(false\); await c\.query\(`update operations set status = 'confirmed'/.test(trozo("function decidirOtraHora(", "function cancelarVisita("))) falla(G, `${L}visitas-inm.ts`, 0, "se acepta otra hora con un dealer sin licencia al día");
  if (!V.includes("que === \"oferta\" && x.rubro === \"dealer\" && !op && !(await c.query")) falla(G, `${L}visitas-inm.ts`, 0, "un dealer sin licencia al día recibe ofertas");
  const A = trozo("function avisarSinLicencia(", "function barrerVisitas(");
  if (!A || /set status\b|cancelar\w*\(|retirarAnuncio\(|payments\b|_cents\b/.test(A) || !A.includes('"biz_vis_lic"') || !A.includes("o.kind = 'visit' and o.status = 'confirmed' and o.scheduled_at > now()")) falla(G, `${L}visitas-inm.ts`, 0, "lo ya confirmado sigue y se avisa a las dos partes: el barrido no cancela ni mueve dinero");
  if (!una(sinComent(`${L}barrido.ts`)).includes("vis.avisarSinLicencia()")) falla(G, `${L}barrido.ts`, 0, "nadie avisa de las visitas confirmadas cuando la licencia deja de valer");
  // (3) y (4)
  const m = una(readFileSync(M, "utf8")), m2 = existsSync(M2) ? una(readFileSync(M2, "utf8")) : "";
  for (const [pide, dice] of [
    ["when 'auto' then permiso_para_anunciar(p_business, 'dealer_autos', p_at) when 'inm' then not exists (select 1 from businesses b join subcategorias_piden_permiso p on p.subcategory_id = any (b.subcategory_ids) and p.license_need = 'corredor_inmuebles' where b.id = p_business and not (b.created_at < p.control_at and (p.control_grace_until is null or p_at < p.control_grace_until)) and not permiso_para_anunciar(p_business, p.license_need, p_at)) else false end", "quién puede tener anuncios publicados cambió: la de dealer para un carro; para una propiedad, la misma que se pide al publicarla"],
    ["not exists (select 1 from vehicle_listings v where v.item_id = p_item and not anuncio_permitido(v.business_id, 'auto')) and not exists (select 1 from property_listings p where p.item_id = p_item and not anuncio_permitido(p.business_id, 'inm'));", "la novedad de un anuncio en pausa sale"],
  ]) if (!m2.includes(pide)) falla(G, M2, 0, dice);
  if (!una(sinComent(`${L}inmuebles.ts`)).includes("k.license_need = 'corredor_inmuebles' and not permiso_vigente(b.id, k.license_need)")) falla(G, `${L}inmuebles.ts`, 0, "publicar una propiedad y que salga ya no piden la misma licencia (anuncio_permitido)");
  for (const [pide, dice] of [
    ["if tg_op = 'INSERT' then new.gracia_hasta := null; return new; end if;", "una licencia recién agregada nace con días de más"],
    ["if current_user = 'tolatino_app' then new.gracia_hasta := old.gracia_hasta; end if;", "la app puede escribir los días de más"],
    ["if new.checked_at is distinct from old.checked_at or (new.expires_on is not null and new.expires_on is distinct from old.expires_on) or new.status not in ('review', 'valid')", "los días de más siguen después de que el equipo decidió"],
    ["if old.member_id is null and licencia_vale(old.id) and not exists (select 1 from license_kinds k where k.key = old.kind and k.alcohol) then", "los días de más se dan a una licencia que ya no valía, a la de licor o a la de una persona"],
    ["new.gracia_hasta := least(fecha_en_ciudad(old.city_id, now()), old.expires_on) + 10;", "con un número nuevo ya no son 10 días como mucho"],
    ["elsif new.renovada_at is distinct from old.renovada_at and new.renovacion_num is not null and not old.recomprobar and regexp_replace(upper(new.renovacion_num), '[^A-Z0-9]', '', 'g') is distinct from regexp_replace(upper(old.number), '[^A-Z0-9]', '', 'g') then", "la renovación da días de más sin su número de trámite"],
    ["new.gracia_hasta := null; new.renovacion_num := null; return new;", "el trámite ya usado sirve para la renovación siguiente"],
    ["new.gracia_hasta := old.expires_on + 10;", "la renovación ya no son 10 días desde que vence"],
    ["create trigger licenses_gracia before insert or update on licenses for each row", "el disparador no mira todos los cambios de la licencia"],
    ["l.gracia_hasta >= fecha_en_ciudad(l.city_id, p_at)", "los días de más no se cuentan en la fecha de su ciudad"],
    ["when 'auto' then permiso_para_anunciar(p_business, 'dealer_autos', p_at)", "un carro sale sin la licencia de dealer"],
    ["not exists (select 1 from vehicle_listings v where v.item_id = p_item and not anuncio_permitido(v.business_id, 'auto'))", "la novedad de un carro en pausa sale"],
  ]) if (!m.includes(pide)) falla(G, M, 0, dice);
  for (const f of codigo.filter((x) => /^apps\/web\/.+\.tsx?$/.test(x) && ![`${L}autos.ts`, `${L}licencias.ts`].includes(x))) if (/gracia_hasta/.test(sinComent(f))) falla(G, f, 0, "gracia_hasta solo la leen la herramienta del dealer y el aviso de la que venció: no decide un sello ni quién atiende");
  for (const f of readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x) && !M.endsWith(x) && !M2.endsWith(x))) {
    const t = una(readFileSync(`${DM}/${f}`, "utf8"));
    if (/gracia_hasta|function (?:public\.)?(?:anuncio_permitido|permiso_para_anunciar|negocios_sin_anuncios|licenses_gracia|licenses_tarjeta_dealer)\b|trigger (?:if exists )?licenses_gracia\b|alter table (?:only )?(?:public\.)?licenses disable trigger|(?:update|delete from) license_rules\b[^;]*dealer_autos/i.test(t)) falla(G, `${DM}/${f}`, 0, "otra migración cambia quién puede publicar sin su licencia al día: revisa este guardián con ella");
    else if (!["0533_control_por_subcategoria.sql", "1263_especialidad_de_cada_servicio.sql", "1388_novedad_con_todas_sus_reglas.sql"].includes(f) && /function (?:public\.)?novedad_permitida\b/i.test(t)) falla(G, `${DM}/${f}`, 0, "otra migración cambia quién puede publicar sin su licencia al día: revisa este guardián con ella");
  }
}
