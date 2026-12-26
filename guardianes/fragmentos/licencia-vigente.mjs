// 23 dic · Seguridad · S-36 · Guardián licenciaVigente (permisos): si una licencia vale lo contesta UNA cuenta, licencia_vale() (0807).
//   (1) toda consulta de apps/web que mira status = 'valid' de licenses lleva licencia_vale de esa misma fila, una vez por cada vez que lo mira. Las que no la llevan están CONTADAS en
//       SIN_CUENTA con su porqué: una nueva sube la cuenta y cae; una que ya se arregló la baja y también cae (se quita de la lista). tickets también tiene status 'valid': no entra;
//   (2) lo mismo en las migraciones desde la 0807, y la cuenta en sí: verificada, con la fecha de la ciudad del negocio, y sin fecha solo dentro de su plazo y nunca la de una autoridad local;
//   (3) la licencia de una persona del equipo (license_rules.persona_basta) solo basta para publicar en las dos clases de abogado (0821), y nadie más lo enciende;
//   (4) los derivados (sello y filtro) y el barrido que los pone al día al vencer usan la misma cuenta.
// Qué permiso pide cada artículo lo mira controlEnTodoLector. Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesLicenciaVigente.cjs. Prueba: licencia-vigente.
import { createRequire } from "node:module";
const G = "licenciaVigente", L = "apps/web/lib/", DM = "packages/db/migrations", M7 = `${DM}/0807_licencia_vigente.sql`, M21 = `${DM}/0821_servicios_de_abogado.sql`, M79 = `${DM}/1379_permiso_guarda_su_plan.sql`;
export const NOMBRE = G;
const una = (t) => t.replace(/\s+/g, " ");
/* El SQL de una migración en una línea, sin comentarios (ni de línea ni de bloque, también anidados; lo que está entre comillas simples no es un comentario), con los nombres sin sus
   comillas y sin «public.»: "public" . "x" y x son la misma función. */
const TROZO = /'(?:[^']|'')*'|--[^\n]*|\/\*/g;
function sqlLimpio(t) {
  let s = "", i = 0; TROZO.lastIndex = 0;
  for (let m = TROZO.exec(t); m; m = TROZO.exec(t)) {
    if (m[0][0] === "'") continue;
    s += `${t.slice(i, m.index)} `; i = m.index + m[0].length;
    if (m[0] === "/*") for (let d = 1; d && i < t.length;) { const dos = t.slice(i, i + 2); if (dos === "/*") d++; else if (dos === "*/") d--; i += dos === "/*" || dos === "*/" ? 2 : 1; }
    TROZO.lastIndex = i;
  }
  return una(s + t.slice(i)).replace(/"([a-z_][a-z0-9_]*)"/g, "$1").replace(/\bpublic ?\. ?(?=[a-z_])/gi, "");
}
/* Lo que un SQL ya limpio le hace a la función n, en orden: { cabeza, cuerpo } si la crea con su cuerpo entre $…$, { cuerpo: "" } si la quita ella sola. «raro»: cualquier otro create, drop
   o alter de una función que la nombre (cuerpo entre comillas simples, return, begin atomic, drop routine, varias en un drop, rename, otro esquema…): no se sabe cuál queda. */
function pasosDe(s, n) {
  const pasos = [], P = "(?:function|routine|procedure|aggregate)";
  const LEE = new RegExp(`\\bdrop function (?:if exists )?${n}(?: ?\\([^()]*\\))?(?: cascade| restrict)? ?;|\\bcreate (?:or replace )?function ${n} ?\\(([^;$]*)(\\$[^\\s$]*\\$)(?! ?;)(.*?)\\2(?= ?(?:;|\\$|$))`, "gi"); // tras el cuerpo, solo su fin: lo demás de la función va en la cabecera, que es lo que se compara
  const resto = s.replace(LEE, (_m, cabeza, _e, cuerpo) => { pasos.push(cuerpo === undefined ? { cuerpo: "" } : { cabeza: cabeza.trim().toLowerCase(), cuerpo }); return " ; "; });
  const NOMBRA = new RegExp(`\\bcreate (?:or replace )?${P} (?:(?!\\b(?:returns|language|as|return|begin)\\b)[^;$])*|\\b(?:drop|alter) ${P} [^;]*`, "gi");
  return { pasos, raro: [...resto.matchAll(NOMBRA)].map((m) => m[0]).find((x) => new RegExp(`\\b${n}\\b`, "i").test(x)) };
}
// archivo → [cuántas veces mira status 'valid' sin la cuenta, por qué]. Está vacía: toda lectura pregunta a la cuenta.
export const SIN_CUENTA = {};
// Los que miran el sello a propósito, sin decidir con él si vale.
export const PROPIOS = {
  [`${L}licencias.ts`]: [6, "la fecha de «sin programa», que se renueva sola; el estado que se enseña (vencida en cuanto pasa su fecha), a cuáles les toca volver a revisión, los avisos de la que vence y los dos barridos de la de licor"],
  [`${L}ninos.ts`]: [1, "el orden en que se elige cuál enseñar, después de la vigente"],
  [`${L}ayuda-cita.ts`]: [1, "cuáles vuelven a la cola para que el equipo las mire otra vez, venza cuando venza"],
};
// Los cuerpos de licencia_vale que se han revisado: el de la 0807 y la 1234, el de la 1235 (sin fecha, solo dentro de su plazo) y el de la 1239. La última definición tiene que ser uno de ellos;
// quien la cambie añade aquí el suyo, a la vista.
const BASE = "select exists ( select 1 from licenses l left join alcohol_licenses al on al.license_id = l.id where l.id = p_licencia and l.status = 'valid' and (l.expires_on is null or l.expires_on >= fecha_en_ciudad(l.city_id, p_at)) and (al.license_id is null or (al.verified_at is not null and al.expires_on >= fecha_en_ciudad(al.city_id, p_at))))";
const CUENTAS = [BASE, BASE.replace("licenses l left join alcohol", "licenses l left join license_kinds k on k.key = l.kind left join alcohol")
  .replace(" and (al.license_id is null", " and (l.expires_on is not null or al.license_id is not null or k.no_vence or l.sin_fecha_hasta >= fecha_en_ciudad(l.city_id, p_at)) and (al.license_id is null")];
// La de la 1239: la de la 1235 y, además, la de licor con su ficha y la de una autoridad local con su fecha (lo que hasta la 0807 miraba permiso_de_persona).
CUENTAS.push(`${CUENTAS[1].slice(0, -1)} and (k.alcohol is not true or al.license_id is not null) and (k.local_issuer is not true or k.alcohol or l.expires_on is not null))`);
// permiso_de_persona, revisado: el de la 1260 (el de la 0807 sin la condición de la autoridad local, que ya contesta licencia_vale).
const PERSONA = "select exists (select 1 from businesses b where b.id = p_business) and not exists ( select 1 from unnest(array[estado_negocio(p_business), coalesce(p_state, estado_negocio(p_business))]) s(state) where not exists ( select 1 from license_rules r join licenses l on l.business_id = p_business and l.kind = r.kind and l.status = 'valid' and (l.member_id is null or (l.member_id = p_member and exists (select 1 from business_members m where m.id = l.member_id and m.business_id = p_business and m.status = 'active'))) join cities lc on lc.id = l.city_id join license_kinds k on k.key = l.kind where r.license_class = p_class and r.status = 'on' and r.scope = case when exists (select 1 from license_rules x where x.license_class = p_class and x.scope = s.state) then s.state else 'US' end and ((r.scope = 'US' and not k.local_issuer) or coalesce(l.state, lc.state) = s.state) and (p_class <> 'licor' or k.alcohol) and (not k.alcohol or l.id = alcohol_licencia_vigente(p_business, p_at)) and licencia_vale(l.id, p_at)))";
// La 1379 les cambió el envoltorio, no el cuerpo: en plpgsql guardan su plan entre un negocio y otro (language sql lo prepara en cada llamada: 2.1 s en vez de 0.6 en una lista de 2,000). Se
// admite ese envoltorio exacto y ninguno más; el cuerpo de dentro se compara entero, igual que antes.
const SQL = "language sql stable as", GUARDA = "language plpgsql stable set search_path = public, pg_temp set plan_cache_mode = force_generic_plan as";
const desnudo = (c) => c.match(/^ ?begin return \( (.*) \); end ?$/)?.[1] ?? c;
const EN_SQL = { [M7]: [2, "la propia cuenta, y el índice de las que vencen"],
  [`${DM}/1235_licencia_con_fecha.sql`]: [5, "la propia cuenta; el índice de las que no tienen fecha; y las tres funciones que buscan las verificadas sin fecha para darles su plazo y rehacer sus marcas (licencias_dar_plazo, license_kinds_no_vence y licencias_plazo_al_volver): ninguna dice que valga"],
  [`${DM}/0846_cita_licencia_vencida.sql`]: [1, "licencia_para: busca la que ya venció, no la que vale; la reemplaza la 1260"], [`${DM}/0849_licencia_que_dejo_de_valer.sql`]: [1, "licencia_para: lo mismo; la reemplaza la 1260"],
  [`${DM}/1302_quien_puede_atender.sql`]: [2, "si el negocio o esa persona tuvo alguna vez una verificada (trabaja_con_licenciados y el -1 de dias_que_atiende): valga hoy o no; si vale lo dice puede_atender, con licencia_vale"] };

/* Cuántas veces mira status 'valid' de licenses y cuántas llama a la cuenta (o a licencia_con_fecha, 1235, que empieza por ella), en un texto con SQL. `sueltos` = los alias de licenses de su archivo (para un trozo sin su from). */
const TABLA = /\blicenses(?: (?:as )?(?!(?:where|set|join|left|inner|cross|on|order|group|limit|for|using|union|natural|drop|add|to|from|is)\b)([a-z]\w*))?/gi;
function mira(q, sueltos) {
  const ms = [...q.matchAll(TABLA)], aqui = new Set(ms.map((m) => m[1]).filter(Boolean));
  const otra = (a) => new RegExp(`\\b(?:from|join|update|into) (?!licenses\\b)[\\w.]+ (?:as )?${a}\\b|\\) (?:as )?${a}\\b`, "i").test(q);
  const alias = [...sueltos].filter((a) => aqui.has(a) || !otra(a)).map((a) => `\\b${a}\\.`);
  if (ms.some((m) => !m[1])) alias.push("(?<![\\w.])");
  let ve = 0, vale = 0;
  for (const a of alias) {
    ve += (q.replace(/\bset status = 'valid'/gi, "").match(new RegExp(`${a}status(?:::text)? ?(?:(?:=|<>|!=|~) ?(?:any ?\\([^)]*)?'[^']*\\bvalid\\b|(?:not )?in ?\\([^)]*'valid')`, "gi")) ?? []).length;
    vale += (q.match(new RegExp(`\\blicencia_(?:vale|con_fecha)\\( ?${a}id\\b`, "gi")) ?? []).length;
  }
  return Math.max(0, ve - vale);
}

export function licenciaVigente({ readFileSync, readdirSync, existsSync, archivos, falla, sinComent }) {
  for (const f of [M7, M21, `${L}licencias.ts`]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la cuenta única de licencias");
  const ts = createRequire(import.meta.url)("typescript");
  // (1)
  const vistos = new Set(); let leidos = 0;
  for (const f of archivos.filter((x) => /^apps\/web\/.*\.tsx?$/.test(x) && existsSync(x))) {
    const t = readFileSync(f, "utf8");
    if (/\bpersona_basta\b/.test(t) && /(insert into|update) license_rules\b[^`]*persona_basta/i.test(t)) falla(G, f, 0, "persona_basta (que baste la licencia de una persona) solo lo pone una migración");
    if (!/\blicenses\b/.test(t)) continue;
    const sf = ts.createSourceFile(f, t, ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS), textos = [];
    const anda = (n) => { if (ts.isTemplateExpression(n) || ts.isStringLiteralLike(n)) textos.push([una(n.getText(sf).replace(/--[^\n]*/g, "")), sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1]); else ts.forEachChild(n, anda); };
    anda(sf);
    const alias = new Set(); for (const [q] of textos) for (const m of q.matchAll(TABLA)) if (m[1]) alias.add(m[1]);
    let n = 0, linea = 0;
    for (const [q, l] of textos) { if (/\blicenses\b/.test(q)) leidos++; const k = mira(q, alias); if (k) { n += k; linea ||= l; } }
    const [tope, porque] = SIN_CUENTA[f] ?? PROPIOS[f] ?? [0, ""]; if (n) vistos.add(f);
    if (n > tope) falla(G, f, linea, `${n} consulta(s) dan por buena una licencia solo por status 'valid' (${tope} permitida(s)${porque ? `: ${porque}` : ""}): lleva licencia_vale(l.id), que mira también la fecha`);
    else if (n && n < tope) falla(G, f, 0, `la lista cuenta ${tope} sin licencia_vale y hay ${n}: baja la cuenta`);
  }
  for (const f of Object.keys({ ...SIN_CUENTA, ...PROPIOS })) if (!vistos.has(f)) falla(G, f, 0, "está en la lista de excepciones y ya no hace falta: quítalo");
  if (leidos < 25) falla(G, `${L}licencias.ts`, 0, `solo ${leidos} consultas a licenses: el guardián no las está viendo`);
  // (2)
  let basta = [];
  for (const x of readdirSync(DM).filter((y) => /^\d{4}_.*\.sql$/.test(y) && y >= "0807").sort()) {
    const f = `${DM}/${x}`, t = sqlLimpio(readFileSync(f, "utf8")), alias = new Set([...t.matchAll(TABLA)].map((m) => m[1]).filter(Boolean));
    let n = 0; if (/\blicenses\b/.test(t)) for (const s of t.split(";")) if (/\blicenses\b/.test(s)) n += mira(s, new Set([...alias].filter((a) => new RegExp(`\\blicenses (?:as )?${a}\\b`).test(s))));
    const [tope] = EN_SQL[f] ?? [/create (?:or replace )?function licencia_vale ?\(/i.test(t) ? 1 : 0]; /* la propia cuenta mira el sello una vez; que sea la misma se mira abajo */ if (n !== tope) falla(G, f, 0, `${n} sitio(s) de la base dan por buena una licencia solo por status 'valid' (${tope} permitidos): licencia_vale`);
    for (const s of t.split(";")) if (/\bpersona_basta\b/.test(s) && /insert into license_rules|update license_rules|alter column persona_basta/i.test(s)) basta.push([f, s]);
  }
  // licencia_vale es la de la 1234 (Confianza); la 0807 la crea con el mismo cuerpo si no existe. Lo que un PERMISO pide de más va en permiso_de_persona.
  // La última definición, se escriba como se escriba (sqlLimpio y pasosDe); un drop suelto cuenta como quedarse sin ella, y de las dos cuentas lo que no se sabe leer es un fallo.
  const donde = {}, migs = readdirSync(DM).filter((z) => /^\d{4}_.*\.sql$/.test(z)).sort().map((y) => [y, sqlLimpio(readFileSync(`${DM}/${y}`, "utf8"))]);
  const defs = (n) => migs.flatMap(([y, s]) => pasosDe(s, n).pasos.map((p) => [y, p]));
  const ultima = (n) => { const u = defs(n).at(-1); if (u) donde[n] = `${DM}/${u[0]}`; return u?.[1].cuerpo ?? ""; };
  // 25 dic (revisión de la 1379): también permiso_de_persona y estado_negocio, para que un alter suelto o una cabecera distinta no las cambie sin que se vea.
  for (const n of ["licencia_vale", "permiso_vigente", "permiso_de_persona", "estado_negocio"]) {
    for (const [y, s] of migs) { const { raro } = pasosDe(s, n); if (raro) falla(G, `${DM}/${y}`, 0, `no sé leer lo que le hace a ${n} («${raro.trim().slice(0, 90)}»): se crea con create or replace function ${n}(…) … as $$ … $$, y se quita ella sola con drop function`); }
    const [la, ...mas] = defs(n).filter(([, p]) => p.cabeza !== undefined);
    for (const [y, p] of mas) if (p.cabeza !== la[1].cabeza && !(n !== "permiso_vigente" && p.cabeza === la[1].cabeza.replace(SQL, GUARDA))) falla(G, `${DM}/${y}`, 0, `${n} con otra firma que la de la ${la[0].slice(0, 4)}: quedarían dos funciones, y cada consulta llamaría a una`);
  }
  const lv = desnudo(una(ultima("licencia_vale"))), pp = desnudo(una(ultima("permiso_de_persona")));
  for (const n of ["licencia_vale", "permiso_de_persona", "estado_negocio"]) if (!(ultima(n) && defs(n).at(-1)[1].cabeza?.endsWith(GUARDA))) falla(G, donde[n] ?? M79, 0, `${n} no guarda su plan entre un negocio y otro (${GUARDA}): Buscar y las categorías tardan cuatro veces más`);
  for (const [t, x, m] of [[lv, "where l.id = p_licencia and l.status = 'valid' and (l.expires_on is null or l.expires_on >= fecha_en_ciudad(l.city_id, p_at))", "licencia_vale: solo la verificada, y el día del vencimiento vale, en la ciudad de la licencia"],
    [lv, "and (al.license_id is null or (al.verified_at is not null and al.expires_on >= fecha_en_ciudad(al.city_id, p_at)))", "licencia_vale: la de licor con ficha, por su ficha verificada y sin vencer"],
    [lv, "and (k.local_issuer is not true or k.alcohol or l.expires_on is not null)", "licencia_vale: la que da una autoridad local, siempre con su fecha"], [lv, "and (k.alcohol is not true or al.license_id is not null)", "licencia_vale: la de licor, siempre con su ficha"], [pp, "and (not k.alcohol or l.id = alcohol_licencia_vigente(p_business, p_at))", "permiso_de_persona: el licor pide su ficha vigente"],
    [pp, "and licencia_vale(l.id, p_at)", "permiso_de_persona: la licencia vale en ese momento"]])
    if (!t.includes(x)) falla(G, M7, 0, m);
  // La que manda es la última (Confianza): arriba se mira esa. La 0807 la crea solo si no existe, así que en cualquier orden queda la misma; las demás tienen que reemplazarla, no
  // crear otra al lado, y por eso su firma es la misma letra por letra (arriba).
  if (defs("licencia_vale")[0]?.[0] !== M7.slice(DM.length + 1)) falla(G, M7, 0, "crea licencia_vale si no existe: permiso_de_persona la necesita en una base limpia");
  // El estado del negocio, entero y con cualquier etiqueta ($$ o $f$): el de su dirección comprobada o, sin él, el de su ciudad.
  if (desnudo(una(ultima("estado_negocio"))).trim() !== "select coalesce(b.state, c.state) from businesses b join cities c on c.id = b.city_id where b.id = p_business") falla(G, donde.estado_negocio ?? M79, 0, "estado_negocio cambió: el estado es el del negocio o, si no hay, el de su ciudad");
  if (pp.trim() !== PERSONA) falla(G, donde.permiso_de_persona ?? M7, 0, "permiso_de_persona cambió: su cuerpo no es el revisado (PERSONA); añádelo con la revisión del cambio");
  if (!CUENTAS.includes(lv.trim())) falla(G, donde.licencia_vale ?? M7, 0, "licencia_vale cambió: su cuerpo no es ninguno de los revisados (CUENTAS); añádelo con la revisión del cambio");
  for (const n of ["licencia_vale", "estado_negocio"]) if (!una(readFileSync(M7, "utf8")).includes(`if to_regprocedure('${n}(${n === "licencia_vale" ? "bigint, timestamptz" : "text"})') is null then`)) falla(G, M7, 0, `${n} se crea solo si no existe: la suya es de otra migración`);
  // (3)
  const CLASES = "values ('inmigracion', 'US', 'abogado'), ('inmigracion', 'US', 'acreditado'), ('abogado', 'PA', 'abogado')) v(clase, ambito, tipo)";
  if (basta.length !== 1 || basta[0][0] !== M21 || !basta[0][1].includes(CLASES)) falla(G, basta.find(([f]) => f !== M21)?.[0] ?? M21, 0, "la licencia de una persona del equipo basta para publicar solo en las clases inmigracion y abogado");
  if (!una(readFileSync(M21, "utf8")).includes("add column if not exists persona_basta boolean not null default false;")) falla(G, M21, 0, "persona_basta nace falsa: las demás clases piden la licencia del negocio");
  const pv = una(ultima("permiso_vigente")).trim();
  if (pv !== "select permiso_de_persona(p_business, p_class, null::uuid, p_at, p_state) or (exists (select 1 from license_rules r where r.license_class = p_class and r.status = 'on' and r.persona_basta) and exists (select 1 from business_members m where m.business_id = p_business and m.status = 'active' and exists (select 1 from licenses l where l.business_id = p_business and l.member_id = m.id and l.status = 'valid' and licencia_vale(l.id, p_at)) and permiso_de_persona(p_business, p_class, m.id, p_at, p_state)))")
    falla(G, donde.permiso_vigente ?? M21, 0, "permiso_vigente: la del negocio o, solo donde persona_basta, la de una persona activa de su equipo");
  // (4)
  const lr = una(ultima("licencias_refrescar"));
  if (!lr.includes("where l.business_id = bid and l.status = 'valid' and licencia_vale(l.id)), '{}')") || !lr.includes("and l.status = 'valid' and licencia_vale(l.id) and (b.category_id = 'NEG-PRO' or l.kind = 'pa_dhs_childcare'))")) falla(G, M7, 0, "el sello y el filtro «con licencia» cuentan solo las vigentes");
  const li = una(sinComent(`${L}licencias.ts`));
  if (!/l\.kind = any \(s\.lic_valid\) and not licencia_vale\(l\.id\) and not exists \(select 1 from licenses o where o\.business_id = l\.business_id and o\.kind = l\.kind and o\.status = 'valid' and licencia_vale\(o\.id\)\)[^`]*`\)\)\.rows;[\s\S]{0,600}?await c\.query\(`select licencias_refrescar\(\$1\)`, \[x\.b\]\);/.test(li)) falla(G, `${L}licencias.ts`, 0, "el barrido pone al día el sello de un negocio cuando su licencia vence");
}
