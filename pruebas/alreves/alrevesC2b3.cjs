// Prueba al revés del mandato C-2b, segunda parte (traslado de vehículos y flotas, 21 dic): trasladoDosLugares (los dos lugares de un traslado: origen
// con negocio, destino sin negocio, el origen dentro de la zona del candidato, nada exacto sin la cita confirmada, la cita toma los lugares solo de la
// solicitud, el borrado los anula y MODOS_AUTO es la única lista), lugarDelCarro (dest_geom en la puerta única, en la cita, en el borrado y tr_chk),
// pqTopesYUnaAbierta (el tope del negocio y los de la persona cuentan «tr») y detalleSoloDestinoVivo (el lugar del traslado en el panel solo con el
// destino vivo; las fotos del equipo con «tr»). Se inyecta el defecto, el guardián debe fallar; se restaura. Solo textos (sin base).
// Lo que pasa de verdad en el servidor y en la base: pruebas/e2e/traslado.cjs y pruebas/e2e/flota.cjs.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const S = 'apps/web/lib/solicitudes.ts', LA = 'apps/web/lib/lugar-auto.ts', V = 'apps/web/lib/visitas.ts', SC = 'apps/web/lib/solicitudes-comun.ts', MAPA = 'packages/db/mapa-de-datos.json',
  FP = 'apps/web/lib/fotos-privadas.ts', AC = 'apps/web/lib/admin-cotizaciones.ts', M = 'packages/db/migrations/0499_auto_traslado_flotas.sql';
const T = 'trasladoDosLugares', L = 'lugarDelCarro', P = 'pqTopesYUnaAbierta', D = 'detalleSoloDestinoVivo';
// [guardián, archivo, texto, defecto, ¿debe caer? (por defecto sí)]
const casos = [
  [T, 'apps/web/app/panel/Solicitudes.tsx', 'x.mode === "tr" ? E2("Traslado", "Transport") : x.mode === "pq" ? E2("Presupuesto", "Quote") : E2("Pre-estimado"', 'x.mode === "pq" ? E2("Presupuesto", "Quote") : E2("Pre-estimado"'], // Respondidas nombra el traslado como pre-estimado
  [T, 'apps/web/app/(app)/cuenta/cotizaciones/Cotizaciones.tsx', 'x.mode === "tr" ? E2("Traslado", "Transport") : ', ''], // «Mis cotizaciones» igual
  // ── trasladoDosLugares ──
  [T, S, 'const lo = await lugarDe(c, userId, eo, f.negocio);', 'const lo = await lugarDe(c, userId, eo);'], // el origen sin la zona del negocio de la ficha
  [T, S, 'const lo = await lugarDe(c, userId, eo, f.negocio);', 'const lo = await lugarDe(c, userId, eo, f.negocio, { zipCentro: true });'], // el origen por el centro del código postal
  [T, LA, 'o?.zipCentro && negocio === undefined) {', 'o?.zipCentro) {'], // el centro del código postal también con negocio
  [T, S, 'and ($5::float8 is null or (b.geo is not null and b.geo_publico is not null', 'and ($5::float8 is null or true or (b.geo is not null and b.geo_publico is not null'], // candidato que no cubre el origen
  [T, S, '{ origen: origen ? { lat: origen.lat, lng: origen.lng, texto: origen.texto } : null, clases: clasesFlota(flota) }', '{ origen: null, clases: clasesFlota(flota) }'], // pedir sin mirar el origen
  [T, S, '{ origen, clases: clasesFlota(flotaDe(s.flota)) }', '{ clases: clasesFlota(flotaDe(s.flota)) }'], // mandar otra vez sin el origen
  [T, LA, 'case when x.ok then st_y(x.dest_geom::geometry) end as dlat', 'st_y(x.dest_geom::geometry) as dlat'], // el punto del destino sin la cita confirmada
  [T, LA, "(sr.status in ('sent', 'answered') and t.status in ('sent', 'rng', 'see')) or exists", "(t.status is not null) or exists"], // un destino cerrado ve la zona del destino
  [T, LA, "or t.status = 'used' or (sr.status in ('sent', 'answered') and t.status in ('sent', 'rng', 'see'))))", "or t.status is not null))"], // un destino cerrado ve la zona del origen
  [T, LA, 'case when x.vd and x.dest_geom is not null then round((st_distance(', 'case when x.dest_geom is not null then round((st_distance('], // la ruta para cualquiera
  [T, V, 'if (trPre) { if (!pre?.tr || !pre.lugar?.dest) {', 'if (trPre && !f.lugar) { if (!pre?.tr || !pre.lugar?.dest) {'], // la pantalla cambia el origen del traslado
  [T, V, 'lugar?.dest?.texto ?? null, lugar?.dest?.lng ?? null, lugar?.dest?.lat ?? null])).rows[0]!.id;', 'null, null, null])).rows[0]!.id;'], // la cita sin el destino
  [T, S, 'cuando: "sem", veh: u.veh,', 'cuando: "sem", destino: destino?.texto, veh: u.veh,'], // el destino dentro de form
  [T, MAPA, '"tow_dest": "null", "dest_geom": "null", "form": "quita:', '"tow_dest": "null", "form": "quita:'], // el borrado deja el punto del destino
  [T, SC, 'export const MODOS_AUTO = ["pq", "pz", "tr"] as const;', 'export const MODOS_AUTO = ["pq", "pz"] as const;'], // la lista sin traslado
  // Revisión de C-2b (21 dic): lista = envío, mandar otra vez con zona y fecha, fecha imposible, millas del aviso desde la zona.
  [T, S, 'const l = await lugarDe(db(), userId, e, negocio);', 'const l = await lugarDe(db(), userId, e);'], // la lista sin la zona de la ficha
  [T, S, 'if (modo === "tr" && s.tr_paso !== false) return TR_FECHA_PASO;', 'if (modo === "tr" && s.tr_paso === true) return TR_FECHA_PASO;'], // mandar otra vez sin fecha
  [T, S, 'const zn = await zonaNegocio(c, s.neg, origen.lat, origen.lng); if (!zn.ok)', 'const zn = { ok: true as const }; if (!zn.ok)'], // mandar otra vez sin la zona de la ficha
  [T, S, '&& fechaReal(f.fecha) ? f.fecha : null;', '? f.fecha : null;'], // la fecha imposible llega a la base
  [T, S, 'st_setsrid(st_makepoint(round($3::float8 / ${ZONA_GRADOS}) * ${ZONA_GRADOS}, round($2::float8 / ${ZONA_GRADOS}) * ${ZONA_GRADOS}), 4326)::geography, b.geo_publico)', 'st_setsrid(st_makepoint($3::float8, $2::float8), 4326)::geography, b.geo_publico)'], // millas del aviso desde el punto exacto
  [T, S, 'millasTr = await millasZona(c, B, origen);', 'millasTr = Object.fromEntries(elegidos.map((x) => [x!.id, x!.millas != null ? String(x!.millas) : "—"]));'], // biz_tr con las millas exactas
  [T, S, 'mi: miEm[x.id] ?? "—" }', 'mi: x.millas != null ? String(x.millas) : "—" }'], // biz_em con las millas exactas
  [T, S, "(r.mode = 'pre' or r.mode in ${MODOS_AUTO_SQL}) order by r.respond_by limit 30", "r.mode in ('pre', 'pq', 'pz') order by r.respond_by limit 30"], // una lista escrita a mano
  [T, S, 'if (esModoAuto(s.mode)) await c.query', 'if (s.mode === "pq" || s.mode === "pz") await c.query'], // el candado sin traslado
  [T, AC, "where r.mode in ('pq', 'pz', 'tr') and", "where r.mode in ('pq', 'pz') and"], // la cola del equipo sin traslados
  // ── lugarDelCarro ──
  [L, V, 'address_text, address_ref, address_geom, tow_dest, dest_geom)', 'address_text, address_ref, address_geom, tow_dest, dest_geom_x)'], // la cita no guarda el destino en su columna
  [L, MAPA, '"tow_dest": "null", "dest_geom": "null", "details": "quita:', '"tow_dest": "null", "details": "quita:'], // la cita conserva el punto del destino al borrar
  [L, M, "(status not in ('sent', 'answered') or (tow_dest is not null and dest_geom is not null))", "(tow_dest is not null and dest_geom is not null)"], // tr_chk estorba el borrado
  [L, M, "check (dest_geom is null or tow_dest is not null) not valid;\n  end if;\n  if not exists (select 1 from pg_constraint where conname = 'operations_dest_par_chk'", "check (true) not valid;\n  end if;\n  if not exists (select 1 from pg_constraint where conname = 'operations_dest_par_chk'"], // el punto del destino sin su texto
  [L, MAPA, '"address_geom": "nunca", "dest_geom": "nunca"}}', '"address_geom": "nunca"}}'], // el punto del destino sale en la exportación
  [L, 'apps/web/lib/citas-panel.ts', 'import "server-only";', 'import "server-only";\nconst _x = "select dest_geom from operations";'], // otro archivo lee el destino
  // ── pqTopesYUnaAbierta ──
  [P, S, "and r.mode in ${MODOS_AUTO_SQL}) < ${cfgSql(\"sol_pq_max_neg\")}", "and r.mode = 'pq') < ${cfgSql(\"sol_pq_max_neg\")}"], // el tope del negocio sin traslados ni piezas
  [P, SC, 'una: "servicio", modos: MODOS_AUTO_SQL,', 'una: "servicio", modos: "(\'pq\')",'], // los topes de la persona sin traslados
  [P, SC, `export const MODOS_AUTO_SQL = "('pq', 'pz', 'tr')";`, `export const MODOS_AUTO_SQL = "('pq', 'pz')";`], // la lista SQL sin traslado
  [P, S, 'const abierta = await abiertaDe(c, userId, modo, s.id, null, null);', 'const abierta = null;'], // dos traslados abiertos del mismo servicio
  // ── 23 dic (H-2) · Hogar, en el mismo guardián ──
  [P, S, "    await candadosHogar(c, userId, sel);\n", ''], // pedir a hasta 3 en Hogar sin candados
  [P, S, 'for (const b of [...new Set(negocios)].sort()) await c.query(`select pg_advisory_xact_lock(hashtext(\'sol:\' || $1::text))`, [b]);', ''], // sin el candado del negocio
  [P, S, 'if (cuenta.hoy >= T.sol_hg_dia) return no(', 'if (cuenta.hoy >= 1e6) return no('], // Hogar sin tope por día
  [P, S, 'const abierta = await abiertaHogar(c, userId, s.sub, s.id, null);', 'const abierta = null as Awaited<ReturnType<typeof abiertaHogar>>;'], // dos abiertas del mismo trabajo
  [P, S, 'const t = await topesHogar(c, userId) ?? await recibeHogar(c, f.negocio, s.id);', 'const t = await topesHogar(c, userId);'], // el pre-estimado pasa del tope del negocio
  [P, S, 'solo = await aptosHogar(c, s.id);', 'solo = null;'], // mandar otra vez a quien ya no la puede recibir
  [P, S, '[s.id, pqAuto || deHogar]', '[s.id, pqAuto]'], // mandar otra vez no cuenta en el día
  [P, S, '< ${cfgSql(SOL.hogar.maxNeg)}', '< 1000000'], // un negocio de Hogar sin tope del día
  [P, S, 'const n = Math.min(3, await valor("sol_hg_n"));', 'const n = await valor("sol_hg_n");'], // a más de 3 en Hogar
  [P, 'packages/db/migrations/0756_topes_de_hogar.sql', "('sol_hg_n', 1, 3, 3,", "('sol_hg_n', 1, 9, 3,"], // la base deja mandar a 9
  // ── detalleSoloDestinoVivo ──
  [D, S, 'const lugar = (r.mode === "pre" || r.mode === "tr") && r.vivo ? await lugarCita(', 'const lugar = (r.mode === "pre" || r.mode === "tr") ? await lugarCita('], // el lugar del traslado sin el destino vivo
  [D, FP, "where x.id = $1::uuid and r.mode in ('pq', 'pz', 'tr')`", "where x.id = $1::uuid and r.mode is not null`"], // el equipo ve fotos de cualquier solicitud
  [T, S, 'export async function candidatosPq(', '// los candidatos del traslado\nexport async function candidatosPq(', false], // control: un comentario
];
let bien = 0;
for (const [g, f, a, b, debeCaer = true] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  const ok = falla === debeCaer;
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${debeCaer ? 'al revés' : 'no cae (control)'} (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (ok) bien++;
}
let limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
