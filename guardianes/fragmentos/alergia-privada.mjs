// 23 dic (C-6, pieza 7; plan docs/diseno/plan/c6-menu-y-alergias.md, reglas 12 y 13) · Guardián alergiaPrivada (dato de salud y permisos: CE, nace con su «al revés»).
// La petición de alergia de un pedido (operation_allergies, 0855) la ven quien pidió, quien atiende pedidos en ese negocio y el equipo con un caso abierto. Afirma:
//   (a) La tabla se nombra SOLO en lib/alergia-pedido.ts (exportar y purgar la recorren por el mapa de datos; retener llama a alergias_retener) y en la 0855.
//   (b) Lo del repartidor, DoorDash, avisos, correos, SMS, push, reseñas, El Compa y los registros no la importan ni la nombran.
//   (c) Cada consulta va con quién pide declarado; el panel exige además que la persona atienda pedidos, y no la enseña al equipo que mira el panel.
//   (d) Nada se copia: la auditoría lleva solo el número del pedido, y el archivo no escribe registros. Lo escrito en la pantalla no se guarda en el teléfono.
//   (e) Con petición, «aceptar solo» no acepta (se pregunta sin depender de la RLS, y ante la duda, sí); un alérgeno desconocido se rechaza, no se calla.
//   (f) La base: RLS forzada, el equipo solo con caso, un pedido con petición no nace aceptado, los errores no llevan lo escrito, retención, exportar y purgar.
// Al revés: pruebas/alreves/alrevesAlergia.cjs. Contra la base: pruebas/e2e/c6-alergia-base.cjs.
import { readdirSync, readFileSync } from "node:fs";
export const NOMBRE = "alergiaPrivada";

export function alergiaPrivada({ existsSync, falla, sinComent }) {
  const G = NOMBRE, W = "apps/web", L = `${W}/lib/alergia-pedido.ts`, C = `${W}/lib/alergia-comun.ts`, MD = "packages/db/migrations", M = `${MD}/0855_peticion_alergia.sql`, RT = `${W}/lib/datos/retener.ts`,
    MAPA = "packages/db/mapa-de-datos.json", RLS = "packages/db/rls.json", P = `${W}/app/(app)/n/[id]/pagar/AlergiaPedido.tsx`, N = `${W}/app/panel/AlergiaPanel.tsx`;
  for (const f of [L, C, M, RT, MAPA, RLS, P, N]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la petición de alergia");
  const no = (f, t) => falla(G, f, 0, t);
  const ver = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name.startsWith(".") ? [] : e.isDirectory() ? ver(`${d}/${e.name}`) : /\.(ts|tsx|mjs|js)$/.test(e.name) ? [`${d}/${e.name}`] : []));

  // 1431 · un pastel a la medida: el negocio leyó la petición antes de poner el precio. Solo la escribe medida_pagar, ya contestada, y solo si ese pedido salió de un pedido de precio pagado.
  const PASTEL = "1431_pastel_a_la_medida.sql";
  if (existsSync(`${MD}/${PASTEL}`)) {
    const q = readFileSync(`${MD}/${PASTEL}`, "utf8").replace(/--.*$/gm, "");
    if ((q.match(/operation_allergies\b(?!_antes)/g) ?? []).length !== 1 || !q.includes("insert into operation_allergies (operation_id, city_id, user_id, alergenos, nota, respuesta, answered_by, answered_at) values (p_op, m.city_id, m.user_id, d.alergenos, d.alergia_nota, 'aceptada', v.de, now());") || !q.includes("if new.respuesta = 'aceptada' and new.answered_by is not null and medida_pagando(new.operation_id) then"))
      no(`${MD}/${PASTEL}`, "un pastel a la medida solo mueve la petición que el negocio ya leyó, al pagar");
  }
  // 1432 · la comida por semana: el pedido que nace con el cobro lleva las alergias que la persona escribió en su plan, con quién las contestó en la cocina y cuándo, copiado de su respuesta (semana_datos).
  const SEMANA = "1432_comida_por_semana.sql";
  if (existsSync(`${MD}/${SEMANA}`)) {
    const q = readFileSync(`${MD}/${SEMANA}`, "utf8").replace(/--.*$/gm, "");
    if ((q.match(/(?<!semana_cerrando\((?:p )?)operation_allergies\b(?!_antes)/g) ?? []).length !== 1 || !q.includes("insert into operation_allergies (operation_id, city_id, user_id, alergenos, nota, respuesta, answered_by, answered_at) values (p_op, x.city_id, k.user_id, d.alergenos, d.alergia_nota, d.respuesta, d.contesto_por, d.contesto_at);") || !q.includes("if new.respuesta = 'aceptada' and new.answered_by is not null and semana_cerrando(new) then"))
      no(`${MD}/${SEMANA}`, "la comida por semana solo copia la alergia de su plan con la respuesta de verdad: quién la contestó y cuándo");
  }
  // (a) y (b) · Dónde se nombra.
  const LEJOS = /\/lib\/(?:repartidor|reparto|ruta|despacho|mandao|drive|avisos?|resenas?|compa|correo|sms|push|errores|vitales|disputas|recibo)|\/app\/(?:\(app\)\/)?(?:repartidor|repartir|reparto|entregas?|resena|compa|avisos|mandao|envio)|\/resena\/|\/api\/(?:drive|doordash|compa|repartidor)/;
  const TABLA = /\boperation_allergies\b/, PIEZA = /alergia-pedido["']|alergia-comun["']|\b(?:peticionDe|alergia_pide_persona|alergias_retener)\b|\/Alergia(?:Pedido|Panel)["']/;
  for (const f of ver(W)) {
    const t = readFileSync(f, "utf8");
    if (!/alergia|operation_allergies/i.test(t)) continue;
    const s = sinComent(f);
    // La fusión de cuentas solo dice, en su lista, que la petición se mueve con su pedido: esa línea exacta, una vez; ninguna consulta.
    const t2 = f === `${W}/lib/datos/fusionar.ts` ? s.replace('"operation_allergies.user_id": { columnas: { operation_id: SUYO, answered_by: EQUIPO } },', "") : s;
    if (f !== L && TABLA.test(t2)) no(f, "operation_allergies solo se lee y escribe en lib/alergia-pedido.ts: es un dato de salud");
    if (f !== RT && /\balergias_retener\b/.test(s)) no(f, "alergias_retener la llama solo la retención (lib/datos/retener.ts)");
    if (f !== L && f !== RT && LEJOS.test(f) && PIEZA.test(s)) no(f, "la petición de alergia no llega al repartidor, DoorDash, avisos, correos, reseñas, El Compa ni registros");
  }
  for (const f of readdirSync(MD).filter((x) => x.endsWith(".sql") && `${MD}/${x}` !== M && x !== PASTEL && x !== SEMANA))
    if (TABLA.test(readFileSync(`${MD}/${f}`, "utf8").replace(/--.*$/gm, ""))) no(`${MD}/${f}`, "otra migración toca operation_allergies: si es a propósito, este guardián la revisa y la nombra");

  // (c) · Quién pide.
  const l = sinComent(L), de = (n) => { const i = l.search(new RegExp(`\\bfunction ${n}\\(`)); if (i < 0) return ""; const j = l.slice(i + 1).search(/\n(?:export )?(?:async )?(?:function|const|type) /); return j < 0 ? l.slice(i) : l.slice(i, i + 1 + j); };
  for (const n of ["guardarPeticion", "responderPeticion"]) if (!/if \(!\(await hayAcceso\(c\)\)\) await ponerAcceso\(c, /.test(de(n))) no(L, `${n}: declara quién pide antes de tocar la petición`);
  const pd = de("peticionDe");
  if ((pd.match(/from operation_allergies a/g) ?? []).length !== 3 || (pd.match(/qAcceso<Fila>\(\{ (?:usuario: l\.usuario|negocio: l\.negocio|equipo: l\.equipo) \}/g) ?? []).length !== 3 || /db\(\)|sistema:/.test(pd)) no(L, "peticionDe: cada lector declara lo suyo (usuario, negocio o equipo), nunca por db() ni como sistema");
  if (!/soloLectura\(\) \|\| !uuidONulo\(l\.persona\)/.test(pd) || !/o\.business_id = \$2 and atiende_pedidos\(o\.business_id, \$3::uuid\)/.test(pd)) no(L, "en el panel la ve solo quien atiende pedidos en ese negocio, y no el equipo que mira el panel");
  if (!/a\.city_id = any \(\$2::text\[\]\)/.test(pd) || !/s\.user_id = \$3::uuid and s\.status = 'active'/.test(pd)) no(L, "el equipo la ve solo en sus ciudades y estando activo");
  if (!/rp\.section = 'sop' and rp\.action = 'ver' and rp\.allowed/.test(pd) || !/a\.city_id = any \(s\.cities\)/.test(pd)) no(L, "el equipo la ve solo con el permiso de Soporte, comprobado en la misma consulta");
  if (!/data-alergia-sin-nombres[\s\S]{0,200}No escribas nombres ni edades/.test(readFileSync(P, "utf8"))) no(P, "la petición no lleva el nombre de nadie: la pantalla pide que no se escriba");
  if (/operation_allergies/.test(l.replace(de("guardarPeticion"), "").replace(pd, "").replace(de("responderPeticion"), "").replace(de("alergiasEnCocina"), ""))) no(L, "otra función toca operation_allergies: guardar, leer (una o las de la cocina) y contestar son las únicas");
  // COM-31 · Las de la cocina: la misma puerta que el panel, solo las aceptadas de pedidos en marcha, y quien llama no la pide para el equipo que mira.
  const co = de("alergiasEnCocina"), PG = readFileSync(`${W}/app/panel/[id]/[[...r]]/page.tsx`, "utf8");
  if ((co.match(/from operation_allergies a/g) ?? []).length !== 1 || !/qAcceso<[^(]*>\(\{ negocio \},/.test(co) || !/if \(soloLectura\(\) \|\| !uuidONulo\(persona\) \|\| !numeros\.length\) return new Map\(\);/.test(co) || !/o\.business_id = \$1 and o\.number = any \(\$2::text\[\]\)/.test(co)
    || !/o\.status = 'confirmed' and a\.respuesta = 'aceptada' and a\.purged_at is null and atiende_pedidos\(o\.business_id, \$3::uuid\)/.test(co)) no(L, "la cocina ve las alergias aceptadas de SUS pedidos en marcha, y solo quien atiende pedidos");
  if (!/persona: acc\.soloVer \? null : acc\.yo\.id/.test(PG)) no(`${W}/app/panel/[id]/[[...r]]/page.tsx`, "la lista de la cocina se pide con la persona que mira, y sin ella para el equipo de To'Latino");

  // (d) · Nada se copia.
  const re = de("responderPeticion");
  if (!/JSON\.stringify\(\{ pedido: `#\$\{o\.number\}` \}\)\]\);/.test(re) || (l.match(/insert into (?!operation_allergies|menu_settings|audit_entries|operation_events)/g) ?? []).length || (l.match(/audit_entries/g) ?? []).length !== 1) no(L, "la auditoría dice que hubo respuesta (el número del pedido), nunca la alergia, y no se copia a otra tabla");
  // «Proponer un cambio» deja en la historia del pedido una frase fija: nunca lo que se propuso.
  if ((l.match(/operation_events/g) ?? []).length !== 1 || !/'change_proposed', 'member', \$2, \$3::jsonb\)`, \[o\.id, persona, JSON\.stringify\(\{ es: "El negocio propuso un cambio", en: "The business suggested a change" \}\)\]\);/.test(de("proponerAjuste"))) no(L, "la historia del pedido dice que se propuso un cambio, nunca cuál");
  if (/console\.|avisar|anotarError/.test(l)) no(L, "la petición no va a registros ni avisos");
  for (const f of [P, N, C]) if (/localStorage|sessionStorage|console\.|document\.cookie|searchParams/.test(sinComent(f))) no(f, "lo que se escribe de una alergia no se guarda en el teléfono, la dirección ni un registro");

  // (e) · Decide una persona, y nada se calla.
  if (!/if \(!op\) return true;/.test(de("exigePersona")) || !/select alergia_pide_persona\(\$1::bigint\)[^\n]*\?\.pide !== false/.test(de("exigePersona"))) no(L, "exigePersona: pregunta sin depender de la RLS y, ante la duda, decide una persona");
  if (!/a\.some\(\(k\) => !NUEVE\.includes\(k\)\)\)\) return mal;/.test(sinComent(C)) || !/notaLinea\(t, NOTA_ALERGIA_MAX\)/.test(sinComent(C))) no(C, "un alérgeno desconocido se rechaza (no se ignora) y la nota pasa por la regla común");
  const p = sinComent(P);
  if (!/contesta tu petición antes de cobrarte/.test(p) || !/Ninguna cocina puede garantizar cero contacto/.test(p) || !/no atiende peticiones de alergia/.test(p)) no(P, "la pantalla dice que se contesta antes de cobrar, que nadie garantiza cero contacto y cuándo el negocio no las atiende");

  // (e2) · El enganche con el pedido: pedir, aceptar y vencer.
  const PI = `${W}/lib/pedir.ts`, PD = `${W}/lib/pedidos.ts`, AP = `${W}/app/panel/acciones-pedidos.ts`, pi = sinComent(PI), pe = sinComent(PD), ap = sinComent(AP);
  if (!/const pa = leerPeticion\(p\.alergia\);\s*if \(!pa\.ok\) return pa;/.test(pi) || !/const auto = [^;\n]* && !pa\.peticion;/.test(pi) || !/if \(pa\.peticion\) \{ const g = await guardarPeticion\(c, [^\n]*if \(!g\.ok\) \{ await dinero\.deshacer\(\); return g; \}/.test(pi)) no(PI, "un pedido con petición de alergia no nace aceptado, y si no se puede guardar no se envía callándola");
  if ((pi.match(/\bp\.alergia\b/g) ?? []).length !== 1) no(PI, "la petición solo pasa por leerPeticion: no se copia a la nota ni a los datos del pedido");
  if (!/if \(paso === "aceptar" && espera === "negocio" && !x\.peticion\) return \{ ok: false, msg: CONTESTA \};/.test(pe) || !/if \(paso === "aceptar" && espera === "cliente" && !x\.cliente\) return/.test(pe)) no(PD, "«Aceptar» sin contestar la petición, o con un cambio sin aprobar, no acepta");
  if (!/if \(x\.cliente && \(paso !== "aceptar" \|\| espera !== "cliente"\)\) return/.test(pe) || (pe.match(/\{ cliente: true \}/g) ?? []).length !== 1) no(PD, "quien pidió solo acepta un cambio que el negocio le propuso, nunca su propio pedido");
  if (!/\{ peticion: conPeticion === true, motivo: mo && \{ m: mo\.m, t: mo\.t \} \}\)/.test(ap) || /cliente: true/.test(ap)) no(AP, "el panel acepta con la petición delante y nunca en nombre del cliente");

  // (f) · La base.
  const m = readFileSync(M, "utf8").replace(/--.*$/gm, "");
  const pol = /create policy acceso on operation_allergies to tolatino_app([\s\S]*?);/.exec(m)?.[1] ?? "";
  if (!/alter table operation_allergies force row level security/.test(m) || !pol || /acceso_ve_todo|driver/.test(pol) || (pol.match(/like 'equipo:%', false\) and exists \(select 1 from support_cases c/g) ?? []).length !== 2) no(M, "RLS forzada; el equipo solo con un caso abierto y el repartidor nunca");
  const tr = /function operation_allergies_antes\(\)([\s\S]*?)end \$\$;/.exec(m)?.[1] ?? "";
  if (!/if o\.status is distinct from 'pending' then raise/.test(tr) || !/o\.user_id is distinct from \(select acceso_usuario\(\)\) then raise/.test(tr)) no(M, "la escribe quien pide y un pedido con petición no nace aceptado");
  if (!/not coalesce\(atiende_pedidos\(o\.business_id, new\.answered_by\), false\) then raise/.test(tr) || !/new\.answered_by is distinct from o\.user_id then raise/.test(tr) || !/hint = 'alergia_contestada'/.test(tr)) no(M, "contesta una vez quien atiende pedidos, y un ajuste lo aprueba quien pidió");
  if (/raise exception[^;]*%/.test(tr) || !/hint = 'alergia_forma'/.test(tr)) no(M, "los errores de la base no llevan lo que escribió la persona");
  if (!/alergia_pide_persona\(p_op bigint\) returns boolean language sql stable security definer/.test(m)) no(M, "alergia_pide_persona corre como su dueño: con la RLS diría «no hay petición»");
  if (!/cfg_int\('retener_alergia_dias'\)/.test(m) || !/await una\("alergias", \(\) => retenerAlergias\(\)\)/.test(sinComent(RT)) || !/select alergias_retener\(/.test(sinComent(RT))) no(RT, "la retención de la petición corre con el barrido");
  if (!/alergias boolean not null default true/.test(m)) no(M, "sin tocar el ajuste, el negocio las atiende: una persona lee cada alergia");
  if (!/create trigger operations_alergia_confirma before update of status on operations[\s\S]{0,160}new\.status = 'confirmed'/.test(m) || !/if alergia_pide_persona\(new\.id\) then raise exception/.test(m)) no(M, "la base no confirma un pedido con la petición sin aceptar, venga de donde venga");
  if (!/alergia_espera\(p_op bigint\) returns text language sql stable security definer/.test(m)) no(M, "alergia_espera corre como su dueño y dice a quién espera, nunca cuál alergia");
  if (!/set alergenos = null, nota = null, ajuste = null, purged_at = now\(\)/.test(m)) no(M, "el cambio propuesto se borra con la petición");
  const J = JSON.parse(readFileSync(MAPA, "utf8")), r = J.tablas?.operation_allergies?.reglas?.[0];
  if (r?.col !== "user_id" || r?.accion !== "vaciar" || r?.exporta !== "peticiones_de_alergia" || r?.fusion !== "mover" || r?.set?.alergenos !== "null" || r?.set?.nota !== "null" || r?.set?.ajuste !== "null" || J.archivo?.operation_allergies?.no?.answered_by !== "otra") no(MAPA, "la petición se exporta (sin quién contestó), se vacía al borrar la cuenta y sigue a la persona al fusionar");
  if (JSON.parse(readFileSync(RLS, "utf8")).activas?.operation_allergies?.politica !== "alergia") no(RLS, "operation_allergies es una tabla delicada activa con su política «alergia»");
}
