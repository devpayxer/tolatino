// Prueba al revés de solicitudCerrada (24 dic, S-103 y HGR-20/21; guardianes/fragmentos/solicitud-cerrada.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje.
// Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/solicitud-cerrada.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'solicitudCerrada', L = 'apps/web/lib/', S = L + 'solicitudes.ts', P = 'apps/web/app/panel/Solicitudes.tsx';
// [archivo, texto (una vez), cambio, mensaje que tiene que salir]
const casos = [
  [L + 'fotos-privadas.ts', "(ov.status in ('declined', 'cancelled') or", "(ov.status in ('declined') or", 'mientras su cita no se rechazó'],
  [S, "t.status = 'sent' and ${DESTINO_VIVO} and (r.mode = 'pre'", "t.status = 'sent' and (r.mode = 'pre'", 'solicitudesPanel usa la regla común'],
  [S, "case when $3::boolean or not v.vivo then '' else", "case when $3::boolean then '' else", 'solo con el destino vivo'],
  [S, "case when v.vivo then r.form#>>'{veh,t}' end as veh", "r.form#>>'{veh,t}' as veh", 'solo con el destino vivo'],
  [S, "case when v.vivo then coalesce(nullif(u.first_name, ''), 'Cliente')", "case when true then coalesce(nullif(u.first_name, ''), 'Cliente')", 'solo con el destino vivo'],
  [S, 'case when v.vivo then array(select m.url', 'case when true then array(select m.url', 'solo con el destino vivo'],
  [S, ') as g) p on v.vivo', ') as g) p on true', 'solo con el destino vivo'],
  [S, '(select number from operations where id = r.operation_id and business_id = $1) as cita', '(select number from operations where id = r.operation_id) as cita', 'solo si es de ese negocio'],
  [L + 'solicitud-cerrada.ts', '"biz_em", ', '', 'todos los avisos de una solicitud'],
  [L + 'avisos.ts', 'case when ${AVISO_CERRADO("n")} then (select', 'case when false then (select', 'la campana y el SMS'],
  [L + 'avisos.ts', "case when ${AVISO_CERRADO(\"n\")} then 'apagado' when", 'case when', 'la campana y el SMS'],
  [L + 'datos/exportar.ts', 'if (f.__cerrado__ === true && k === "body")', 'if (false)', 'el archivo con sus datos'],
  [S, '"pq_cerrado", { cliente: { es: "El cliente", en: "The customer" }', '"pq_cerrado", { cliente: x.cl', 'pq_cerrado: a quien no se quedó'],
  [L + 'apartados.ts', '"pz_cerrado", { cliente: { es: "El cliente", en: "The customer" }', '"pz_cerrado", { cliente: a.cliente', 'pz_cerrado: a quien no se quedó'],
  [L + 'urgencia-otra.ts', '"biz_em_no", { cliente: { es: "El cliente", en: "The customer" }', '"biz_em_no", { cliente: u', 'biz_em_no: a quien no se quedó'],
  [P, 'const verVisita: Bloque | null = x.cita ? {', 'const verVisita: Bloque | null = true ? {', '«Ver la visita» solo con x.cita'],
  [L + 'citas-flujo.ts', 'if (!ok) await (await import("./solicitudes")).reabrirPresupuesto(c, o.id, negocio);', '', 'abre otra vez su presupuesto'],
  [L + 'citas-negocio.ts', 'await (await import("./solicitudes")).reabrirPresupuesto(c, o.id, negocio);', '', 'abre otra vez su presupuesto'],
  [S, "set status = 'closed', closed_from = 'used' where", "set status = 'closed', closed_from = 'rng' where", 'el que no pudo queda fuera'],
  [S, 'set closed_from = status, status = \'closed\'', "set status = 'closed'", 'usarPre guarda'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos bien · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
