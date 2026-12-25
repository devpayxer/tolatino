// Prueba al revés del guardián panelPartesSinFuga (PERM, 11 dic): un miembro del equipo con acceso parcial al panel no recibe datos ni enlaces de las
// partes que no tiene. Cada caso deshace un arreglo a propósito (o agrega una consulta nueva sin su condición) y el guardián debe fallar con SU mensaje:
//   lib/panel.ts (datosPanel consulta cada dato de una parte solo con esa parte; primeraSeccion), la página (aterrizaje y ?det= de otra parte) y
//   Panel.tsx (las cifras de arriba y cada enlace de la barra con su condición). Se restaura cada archivo; al final, los guardianes vuelven a pasar.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'panelPartesSinFuga';
const PN = 'apps/web/lib/panel.ts', PX = 'apps/web/app/panel/Panel.tsx', PG = 'apps/web/app/panel/[id]/[[...r]]/page.tsx', E = 'pruebas/e2e/perm-panel-miembro.cjs';
const casos = [
  // lib/panel.ts · la regla y las partes de quien mira
  [PN, 'partes.includes("all") || partes.includes(parte);', 'partes.length > 0 || partes.includes(parte);', 'puedeParte: «all» o la parte'],
  [PN, 'const pag = puedeParte(acc.partes, "page"),', 'const pag = acc.partes.length > 0,', 'las partes de quien mira'],
  // datosPanel · cada consulta de una parte
  [PN, '    !pag && !eq ? nada : db().query<{\n      id: string; user_id', '    db().query<{\n      id: string; user_id', 'el equipo se consulta solo con «Tu página» o Equipo'],
  [PN, 'case when $2::boolean then phone end as phone', 'phone', 'los teléfonos del equipo y lo que escribió quien pide unirse'],
  [PN, 'miembros.rows.filter((m) => eq || m.status === "active").map(', 'miembros.rows.map(', 'sin Equipo no viaja quién está invitado'],
  [PN, 'const suyas = eq ? await', 'const suyas = pag ? await', 'qué puede hacer cada persona viaja solo con Equipo'],
  [PG, 'ruta.sub === "equipo" ? "team" : "page"); // E-2', '"page"); // E-2', 'cada sección pide su parte a accesoPanel'],
  [PN, '    !pag && !ord ? nada : db().query<{ v7', '    db().query<{ v7', 'las cifras (vistas y contactos) se consultan solo'],
  [PN, '`select case when $5::boolean then (select coalesce(sum(case when $4::boolean then unicos else n end), 0)::int from business_views_daily where business_id = $1 and day > $2::date - 7) else 0 end as v7,', '`select (select coalesce(sum(case when $4::boolean then unicos else n end), 0)::int from business_views_daily where business_id = $1 and day > $2::date - 7) as v7,', 'las vistas de 7 días, solo con «Tu página»'],
  [PN, "case when $5::boolean then (select count(*)::int from contact_taps where business_id = $1 and at > now() - interval '7 days') else 0 end as c7,", "(select count(*)::int from contact_taps where business_id = $1 and at > now() - interval '7 days') as c7,", 'los contactos de 7 días, solo con «Tu página»'],
  [PN, 'const k = pag ? k0 : { v7: 0, vhoy: k0.vhoy, vprueba: 0, c7: 0, cprueba: 0 };', 'const k = k0;', 'sin «Tu página» solo viajan las vistas de hoy'],
  [PN, '  if (pag) await db().query(`update business_stats_cache set profile_strength', '  await db().query(`update business_stats_cache set profile_strength', 'la fuerza se escribe en business_stats_cache solo con «Tu página»'],
  [PN, 'const f: typeof f0 = pag ? f0 : { sc: 0, tasks: [], todas: [] };', 'const f: typeof f0 = f0;', 'la fuerza (y sus tareas) viaja solo con «Tu página»'],
  [PN, 'const rs = !pag ? { n: 0, avg: null, norep: 0, crit: 0 } : (await', 'const rs = (await', 'las reseñas se consultan solo con «Tu página»'],
  [PN, 'const nv = !pag ? { vivas: 0, prog: 0 } : (await', 'const nv = (await', 'las novedades se consultan solo con «Tu página»'],
  [PN, 'const esp = !pag ? [] : (await', 'const esp = (await', 'los días especiales se consultan solo con «Tu página»'],
  [PN, 'const avP = await avisosMios(id, acc.yo.id);', 'const avP = await avisosMios(id, d.dueno);', '«Lo que te avisamos» lee solo lo que apagó quien mira'],
  [PN, 'horario(), !todo ? null : db().query<{ n: number }>(`select count(*)::int as n from support_cases', 'horario(), db().query<{ n: number }>(`select count(*)::int as n from support_cases', 'los casos de Soporte del negocio solo para el dueño'],
  [PN, 'ver: pag ? { phone: telefonoBonito(b.phone),', 'ver: true ? { phone: telefonoBonito(b.phone),', 'el teléfono y el correo del dueño (ver) viajan solo con «Tu página»'],
  [PN, '    pag ? licenciasPanel(id) : Promise.resolve([]),', '    licenciasPanel(id),', 'las licencias se consultan solo con «Tu página»'],
  [PN, 'pag || cat ? permisosDe(id) : Promise.resolve(SIN_PERMISOS),', 'permisosDe(id),', 'qué permisos le faltan se consulta solo con «Tu página» o Lo que vendes'],
  [PN, 'lic: !pag || !(licCat.rows.length', 'lic: !(licCat.rows.length', 'las licencias viajan solo con «Tu página»'],
  [PN, 'video: pag ? await videoPanel(b.id) : { aprobado: null, revision: null, rechazado: null, oculto: null },', 'video: await videoPanel(b.id),', 'el video se consulta solo con «Tu página»'],
  [PN, 'trial: pag && tr && tr.on ? tr : null,', 'trial: tr && tr.on ? tr : null,', 'la prueba Pro (con sus cifras) viaja solo con «Tu página»'],
  [PN, 'const tope = !(ord || cat || pay) ? { cap: 0, usados: 0 } : pro', 'const tope = pro', 'el uso del plan Free solo con Hoy, Lo que vendes o Cobros'],
  // Una consulta NUEVA a una tabla de una parte, sin su condición (la clase, no solo las de hoy).
  [PN, '  const f0 = fuerza({', '  const faqsN = (await db().query<{ n: number }>(`select count(*)::int as n from faqs where business_id = $1`, [id])).rows[0]?.n ?? 0; void faqsN;\n  const f0 = fuerza({', 'datosPanel consulta faqs sin la condición de su parte'],
  // Lista permitida: tablas que el guardián no nombra (operations, coupons, chat_threads) y por «join», también caen.
  [PN, '  const f0 = fuerza({', '  const ops = (await db().query<{ n: number }>(`select count(*)::int as n from operations where business_id = $1`, [id])).rows[0]?.n ?? 0; void ops;\n  const f0 = fuerza({', 'datosPanel consulta operations sin la condición de su parte'],
  [PN, 'const cu = !pag && !ord ? { vivos: 0, pend: 0, codigos: 0, hasta: null } : { ...(await', 'const cu = { ...(await', 'datosPanel consulta coupons sin la condición de su parte'],
  [PN, '  const f0 = fuerza({', '  const hilos = (await db().query(`select t.id from businesses b2 join chat_threads t on t.business_id = b2.id where b2.id = $1 limit 3`, [id])).rows; void hilos;\n  const f0 = fuerza({', 'datosPanel consulta chat_threads sin la condición de su parte'],
  // Columnas de las neutras con datos de una persona o del plan: una columna nueva de u. o x. falla; users sin alias, también.
  [PN, 'u.first_name as owner, c.timezone as tz,', 'u.first_name as owner, u.birth_date as nac, c.timezone as tz,', 'datosPanel lee users.birth_date: fuera de su lista de columnas'],
  [PN, 'x.business_id = b.id and x.trial_started_at is not null) as sub_used', 'x.business_id = b.id and x.card_last4 is not null) as sub_used', 'datosPanel lee subscriptions.card_last4: fuera de su lista de columnas'],
  [PN, 'case when $2::boolean then u.phone end as owner_phone', 'case when $4::boolean then u.phone end as owner_phone', 'datosPanel lee users.phone: fuera de su lista de columnas'],
  [PN, '  const f0 = fuerza({', '  const tel2 = (await db().query<{ phone: string }>(`select phone from users where id = $1`, [acc.yo.id])).rows[0]; void tel2;\n  const f0 = fuerza({', 'datosPanel lee users sin alias'],
  // El «case when $N» tiene que ser de una PARTE en los parámetros de su consulta, no de otra cosa ($1 = id).
  [PN, 'case when $2::boolean then (select v.status from verification_requests v', 'case when $1::boolean then (select v.status from verification_requests v', 'datosPanel consulta verification_requests sin la condición de su parte (puedeParte: pag, todo…) en la misma sentencia o subconsulta (su «case when» usa $1 = id'],
  // Normalizado: mayúsculas, saltos, «public.», comillas y «from (select … from tabla)».
  [PN, '  const f0 = fuerza({', '  const ult2 = (await db().query(`SELECT stars\n         FROM public."reviews" WHERE business_id = $1`, [id])).rows; void ult2;\n  const f0 = fuerza({', 'datosPanel consulta reviews sin la condición de su parte'],
  [PN, '  const f0 = fuerza({', '  const ult3 = (await db().query(`select n from (select count(*)::int as n from coupons where business_id = $1) q`, [id])).rows; void ult3;\n  const f0 = fuerza({', 'datosPanel consulta coupons sin la condición de su parte'],
  // La condición en OTRA subconsulta de la misma sentencia no vale.
  [PN, 'u.first_name as owner, c.timezone as tz,', 'u.first_name as owner, coalesce(case when $2::boolean then (select 1) end, (select count(*)::int from reviews r where r.business_id = b.id)) as nrev, c.timezone as tz,', 'datosPanel consulta reviews sin la condición de su parte'],
  [PN, 'b.phone, case when $2::boolean then u.phone end as owner_phone, case when $2::boolean then u.email end as email,', 'b.phone, u.phone as owner_phone, u.email as email,', 'el teléfono y el correo del dueño se leen solo con «Tu página»'],
  [PN, 'case when $3::boolean then (select cl.owner_notified_at from claims cl', '(select cl.owner_notified_at from claims cl', 'datosPanel consulta claims sin la condición de su parte'],
  [PN, 'case when $2::boolean then (select v.status from verification_requests v', '(select v.status from verification_requests v', 'datosPanel consulta verification_requests sin la condición de su parte'],
  [PN, '  const f0 = fuerza({', '  const ultimas = (await db().query(`select stars from reviews where business_id = $1 order by created_at desc limit 3`, [id])).rows; void ultimas;\n  const f0 = fuerza({', 'datosPanel consulta reviews sin la condición de su parte'],
  // primeraSeccion: el orden (y Más al final)
  [PN, '  if (puedeParte(p, "msg")) return "/mensajes";\n', '', 'primeraSeccion: Tu página, Hoy'],
  [PN, 'if (puedeParte(p, "ord") && b?.vende) return "/hoy";', 'if (puedeParte(p, "ord")) return "/hoy";', 'primeraSeccion: Tu página, Hoy (solo si el negocio vende'],
  // La página: aterrizaje y ?det= de otra parte
  [PG, 'const s = miembro ? await primeraSeccion(miembro) : null;', 'const s = miembro ? "" : null;', 'el aterrizaje: /panel/{negocio} y Hoy sin esa parte van a primeraSeccion'],
  [PG, 'if (sp.equipo !== "1" && (r.length === 0 || (r.length === 1 && (r[0] === "hoy" || r[0] === "citas")))) {', 'if (sp.equipo !== "1") {', 'el aterrizaje: /panel/{negocio} y Hoy sin esa parte van a primeraSeccion'],
  [PG, '  if (ruta.det?.startsWith("rep:") && !puedeParte(acc.partes, "dlv")) ruta.det = null;\n', '', '?det=rep: (un repartidor) solo con Entrega'],
  [PG, '  if (ruta.det?.startsWith("art:") && !catOk) ruta.det = null;\n', '', '?det=art: (lo que se renta) solo con Lo que vendes'],
  [PG, '  if (/^(stf|per):/.test(ruta.det ?? "") && !puedeParte(acc.partes, "team")) ruta.det = null;\n', '', '?det=stf: y ?det=per: (una persona del equipo) solo con Equipo'],
  // La página: cada detalle con su parte, y lo que viene de otra parte, recortado
  [PG, '|door:\\d{1,18}@', '|zzz:\\d{1,18}|door:\\d{1,18}@', 'el detalle «zzz» (DET) no tiene su parte en DET_PARTE'],
  [PG, 'if (dueno && (ruta.sec === "hoy" || ruta.sec === "cli") && !puedeParte(acc.partes, "page")) {', 'if (dueno && ruta.sec === "cli" && !puedeParte(acc.partes, "page")) {', 'Hoy y Clientes de un negocio que no vende'],
  [PG, 'mia: "own", rep: "dlv",', 'mia: "own",', 'el detalle «rep» (DET) no tiene su parte en DET_PARTE'],
  [PG, 'ped: "ord", rsv: "ord",', 'ped: "ord", rsv: "ordenes",', 'DET_PARTE: «rsv» pide «ordenes»'],
  [PG, '  if (ruta.det) { const p = DET_PARTE[', '  if (ruta.det && false) { const p = DET_PARTE[', 'DET_PARTE se aplica antes de leer nada'],
  [PG, 'tel: "", vehiculo: null, estado: r.estado, enLinea: r.enLinea, codigo: null,', 'tel: r.tel, vehiculo: null, estado: r.estado, enLinea: r.enLinea, codigo: null,', 'sin Entrega, los repartidores del despacho van sin teléfono'],
  [PG, 'const reps = repsVis && repTerm ? repsVis.map', 'const reps = repsBase && repTerm ? repsBase.map', 'sin Entrega, los repartidores del despacho van sin teléfono'],
  [PG, ' svc={svcVis} ', ' svc={svc} ', 'sin Lo que vendes, Hoy de Noche recibe solo «Esta noche»'],
  [PG, 'ruta.sec === "msg" ? "msg" : ruta.sec === "mod" ? "cat"', 'ruta.sec === "msg" ? "msg" : ruta.sec === "mod" ? "ord"', 'cada sección pide su parte a accesoPanel'],
  // acciones.ts: las licencias son de «Tu página»
  ['apps/web/app/panel/acciones.ts', 'const a = await entrar(id, "page"); // PERM · las licencias', 'const a = await entrar(id, "cat"); // PERM · las licencias', 'licenciaAgregar: las licencias son de «Tu página»'],
  // Panel.tsx: las cifras y la barra
  [PX, 'const kpis = !pagina ? [] : [', 'const kpis = [', 'las cifras de arriba del menú (VISTAS · 7 D, CONTACTOS, FUERZA) solo con «Tu página»'],
  [PX, 'const pagina = tiene("page"), hoyP = (d.sells || d.mods.includes("renta")) && tiene("ord"), mias', 'const pagina = true, hoyP = d.sells || d.mods.includes("renta"), mias', 'la barra: pagina = tiene("page")'],
  [PX, '{hoyP ? navIt(sec === "hoy", "home"', '{navIt(sec === "hoy", "home"', 'un enlace de la barra a «hoy» sin su condición'],
  [PX, '{hoyP ? navIt(sec === "cli", "users"', '{navIt(sec === "cli", "users"', 'un enlace de la barra a «cli» sin su condición'],
  [PX, '{pagina ? <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>\n                  {navIt(sec === "pag"', '{true ? <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>\n                  {navIt(sec === "pag"', 'un enlace de la barra a «pag» sin su condición'],
  [PX, 'const mnav = [...(pagina ? [{ k: "pag"', 'const mnav = [...(d.sells || vende ? [{ k: "pag"', 'la barra del teléfono enseña «pag» sin su condición'],
  [PX, '...(hoyP ? [{ k: "hoy"', '...(d.sells ? [{ k: "hoy"', 'la barra del teléfono enseña «hoy» sin su condición'],
  [PX, '{hoyP ? <span role="button" aria-label=', '{d.sells ? <span role="button" aria-label=', 'la campana (un atajo a Hoy) solo con hoyP'],
  [PX, `...(d.evtAplica && (d.kind === "owner" || d.partes.includes("all") || d.partes.includes("evt")) ? [{ icon: "ticket", t: "To'Latino Puerta"`, `...(d.evtAplica ? [{ icon: "ticket", t: "To'Latino Puerta"`, 'Más › To’Latino Puerta lleva a Eventos: solo con la parte «evt»'],
  // La prueba sobre lo servido
  [E, "'{msg}'", "'{page}'", 'la prueba un miembro solo con Mensajes'],
  [E, 'fugas(', 'void(', 'la prueba busca las cifras en el HTML servido', G, true],
];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
for (const [f, a, b, msg, , todas] of casos) {
  total++;
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, todas ? orig.split(a).join(b) : orig.replace(a, () => b));
  let L; try { L = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = L.find((x) => x.includes(msg));
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${path.basename(f)}: «${msg}»)${l ? ' → ' + l.trim().slice(0, 170) : L.length ? ' → otro mensaje: ' + L[0].trim().slice(0, 160) : ' → el guardián no falló'}`);
  if (l) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
