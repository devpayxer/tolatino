// Prueba al revés de lugarDelCarro y de la línea del 911 de Auto (19 dic, 0488, decisión CR, mandato C-1): se inyecta el defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const LA = 'apps/web/lib/lugar-auto.ts', V = 'apps/web/lib/visitas.ts', S = 'apps/web/lib/solicitudes.ts', CF = 'apps/web/lib/citas-flujo.ts', O = 'apps/web/lib/oficios.ts', OP = 'apps/web/lib/oficios-publico.ts',
  FI = 'apps/web/app/(app)/n/[id]/Oficios.tsx', M = 'packages/db/migrations/0488_auto_ubicacion.sql', MAPA = 'packages/db/mapa-de-datos.json', CP = 'apps/web/lib/citas-panel.ts', EA = 'apps/web/app/(app)/emergencia/EmergenciaAuto.tsx';
const G = 'lugarDelCarro', E = 'emergencia911';
const casos = [
  [G, LA, 'where a.id = $1::uuid and a.user_id = $2::uuid and a.removed_at is null', 'where a.id = $1::uuid and a.removed_at is null'], // la dirección guardada de otra persona
  [G, LA, 'if (b.zona !== "dentro") return { ok: false, msg: fuera(b.name) };', 'if (false) return { ok: false, msg: fuera(b.name) };'], // fuera de la zona del negocio
  [G, LA, "($3::boolean and o.status = 'confirmed') as ok", '(true) as ok'], // el lugar exacto de una cita sin confirmar y a la vista del equipo
  [G, LA, 'const puede = !soloLectura();', 'const puede = true;'], // la vista de solo lectura ve el lugar exacto
  [G, LA, "($3::boolean and exists (select 1 from operations o where o.id = sr.operation_id and o.business_id = $2 and o.status = 'confirmed')) as ok", "($3::boolean and sr.accepted_business_id = $2 and sr.status = 'taken') as ok"], // lo exacto de una urgencia para siempre, aunque la cita ya terminó
  [G, LA, 'case when x.ok then x.tow_dest end as dest,\n              case when x.ok then st_y(x.address_geom::geometry) end as lat, case when x.ok then st_x(x.address_geom::geometry) end as lng,\n              ${ZONA_X}, round((st_distance(case when x.ok then x.address_geom else ${ZONA_X_GEO} end, x.bgeo) / ${MILLA_M})::numeric, 1) as millas, ${DEST_X} from x`,\n      [String(q.opId)', 'x.tow_dest as dest,\n              case when x.ok then st_y(x.address_geom::geometry) end as lat, case when x.ok then st_x(x.address_geom::geometry) end as lng,\n              ${ZONA_X}, round((st_distance(case when x.ok then x.address_geom else ${ZONA_X_GEO} end, x.bgeo) / ${MILLA_M})::numeric, 1) as millas, ${DEST_X} from x`,\n      [String(q.opId)'], // el destino del remolque sin condición
  [G, LA, 'case when x.ok then x.address_ref end as ref', 'x.address_ref as ref'], // la referencia sin condición
  [G, LA, 'from operations o where o.id = $1::bigint and o.user_id = $2::uuid and o.address_geom is not null', 'from operations o where o.id = $1::bigint and o.address_geom is not null'], // el lugar de la cita de otra persona
  [G, V, 'const l = await lugarDe(c, userId, f.lugar, negocio);', 'const l = await lugarDe(c, userId, f.lugar);'], // sin la zona del negocio
  [G, V, '...(dom ? { dom: true } : {}),', '...(dom ? { dom: true, dir: lugar?.texto } : {}),'], // la dirección dentro de details
  [G, V, 'else { await c.query("rollback"); return no("Dinos dónde está tu carro.", "Tell us where your car is."); }', 'else { lugar = null; }'], // una cita a domicilio sin lugar
  [G, S, 'const l = await lugarDe(c, userId, f.lugar, f.negocio);', 'const l = await lugarDe(c, userId, f.lugar);'], // el pre-estimado sin la zona del negocio
  [G, S, "and exists (select 1 from operations o where o.id = r.operation_id and o.business_id = $1 and o.status = 'confirmed') as ok) x", 'as ok) x'], // lo exacto de la urgencia para siempre, aunque la cita terminó
  [G, S, "cross join lateral (select not $3::boolean and r.accepted_business_id = $1 and t.status = 'taken'", 'cross join lateral (select true'], // todo candidato ve lo exacto
  [G, S, "          and exists (select 1 from request_targets t where t.request_id = $1::bigint and t.business_id = $2 and t.status = 'sent')\n", ''], // acepta un negocio cuyo aviso ya no está vivo
  [G, S, "and i.sell and i.status = 'live' and i.price_cents > 0", "and i.sell and i.status = 'live'"], // una grúa sin precio recibe urgencias
  [G, S, "where user_id = $1 and mode = 'em' and rubro = $2 and status = 'sent' and respond_by > now()", "where user_id = $1 and mode = 'em' and status = 'sent' and respond_by > now()"], // una de Hogar abierta se traga la de Auto
  [G, S, "$2::text is null and b.status = 'active'", '$2::text is null'], // la lista de Hoy para un negocio que ya no puede aceptar
  [G, 'apps/web/lib/estimados.ts', 'if (o.det.rubro === "auto" && o.det.emer) return URGENCIA_AUTO;', ''], // la urgencia de Auto entra al estimado y a «algo más»
  [G, S, "case when x.ok then r.form->>'acceso' end as acceso, case when x.ok then r.tow_dest end as dest", "r.form->>'acceso' as acceso, r.tow_dest as dest"], // el acceso y el destino antes de aceptar
  [G, S, "case when $3::boolean or not v.vivo then '' else coalesce(r.form->>'nota', '') end as nota", "coalesce(r.form->>'nota', '') as nota"], // la nota a la vista del equipo
  [G, S, 'if ((await urgenciasHoy(c, userId, rubro)) >= tope) return topeDia(tope, rubro);', 'if (false) return topeDia(tope, rubro);'], // sin tope por día
  [G, S, "await c.query(`select pg_advisory_xact_lock(hashtext('em:' || $1::text))`, [userId]);\n    const ya = ", "const ya = "], // sin candado por persona al pedir
  [G, S, "where b.id = $2 and b.status = 'active' and ts.h24 and coalesce(st.plan, 'free') = 'pro')\n        returning", "where b.id = $2 and b.status = 'active')\n        returning"], // aceptar sin ser Pro ni tener 24/7
  [G, S, 'order by eta, salida limit ${cfgSql("sol_em_max_neg")}', 'order by eta, salida limit 20'], // el máximo de negocios escrito a mano
  [G, S, 'if ((await urgenciasHoy(c, userId, rEm)) >= tope) return topeDia(tope, rEm);', 'if (false) return topeDia(tope, rEm);'], // reenviar sin tope
  [G, CF, 'if (paso === "camino") { if (!dom || d) return ya;', 'if (paso === "camino") { if (d) return ya;'], // «en camino» en una cita de taller
  [G, CF, 'if (paso === "recibido") { if (rubro !== "auto" || dom || d) return ya;', 'if (paso === "recibido") { if (rubro !== "auto" || d) return ya;'], // «recibido» en una cita a domicilio
  [G, O, '(!z.startsWith("u:") || (uOk && Object.hasOwn(EMER_AUTO, z)))', '(!z.startsWith("u:") || uOk)'], // un tipo de urgencia inventado
  [G, O, 'const uOk = rubro === "auto" && k === "grua";', 'const uOk = true;'], // tipos de urgencia en cualquier servicio
  [G, OP, 'if (rubro !== "auto" || s.k !== "grua" || !(s.cents > 0) || b.plan !== "pro" || !h24 || !b.ubic) return false;', 'if (rubro !== "auto" || s.k !== "grua") return false;'], // «Pedir ahora» sin despacho
  [G, FI, 'const desp = auto && s.k === "grua" && op.can && s.desp === true;', 'const desp = auto && s.k === "grua" && op.can && (a.sym ?? []).some((z) => z.startsWith("u:"));'], // la pantalla lo deduce
  [G, M, "or (rubro = 'auto' and (address_geom is not null or status not in ('sent', 'answered'))))", "or (rubro = 'auto' and address_geom is not null))"], // la regla que no deja anular el punto al borrar la cuenta
  [G, MAPA, '"address_geom": "null", "tow_dest": "null", "dest_geom": "null", "form"', '"address_geom": "null", "dest_geom": "null", "form"'], // el destino queda al borrar la cuenta
  [G, MAPA, '"customer_vin": "null", "address_text": "null", "address_ref": "null", "address_geom": "null", "tow_dest": "null", "dest_geom": "null", "details"', '"customer_vin": "null", "address_ref": "null", "address_geom": "null", "tow_dest": "null", "dest_geom": "null", "details"'], // la dirección de la cita queda al borrar la cuenta
  [G, CP, 'export const PV_DIAS = 30;', "export const PV_DIAS = 30;\nexport const LUGAR_SQL = 'o.address_text';"], // el panel lee el lugar por su cuenta
  [G, S, "where r.user_id = $1 and r.number = $2 and r.mode = 'em' and r.status = 'nobody'", "where $1::uuid is not null and r.number = $2 and r.mode = 'em' and r.status = 'nobody'"], // la lista de la urgencia de otra persona
  [G, S, 'round((ST_Distance(p.g, b.geo_publico) / 1609.344)::numeric)::int as millas\n       from p', 'round((ST_Distance(p.g, b.geo_publico) / 1609.344)::numeric, 3) as millas\n       from p'], // millas al detalle
  [G, S, '  return llamarDesde(ek, casa);', '  const L = await llamarDesde(ek, casa); for (const x of L) await (await import("./avisos")).avisarNegocio(x.id, "biz_em", {}); return L;'], // «Llama directo» le avisa al negocio
  [G, S, "not negocio_se_fue(b.id) and not coalesce(b.temp_closed_until > now(), false)", "not coalesce(b.temp_closed_until > now(), false)"], // uno que se va
  [G, S, "and t.h24 and b.subcategory_ids && $4::text[] and b.phone is not null", "and b.subcategory_ids && $4::text[] and b.phone is not null"], // uno que no atiende 24/7
  [E, S, 'llama primero al 911.", en: "If anyone is hurt', 'considera llamar al 911.", en: "If anyone is hurt'], // la línea suavizada
  [E, S, 'linea911: s.rubro === "auto" && s.mode === "em" ? LINE911_AUTO : LINE911,', 'linea911: LINE911,'], // la urgencia de Auto con la línea de la casa
  [E, EA, 'data-screen-label="Emergencia · 911"', 'hidden data-screen-label="Emergencia · sin 911"'], // la pantalla sin su línea
];
let bien = 0;
for (const [g, f, a, b] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (falla) bien++;
}
let limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
