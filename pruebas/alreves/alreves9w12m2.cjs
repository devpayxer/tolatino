// Prueba al revés de reparto12m2 (9w-12l2: «Cada semana», calificación del Mandao y mensajes del viaje en el Super Admin; tramoQuitar con la ciudad del rol).
// Se inyecta cada defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const TR = 'apps/web/lib/repartidor-tramo.ts', AC = 'apps/web/app/repartidor/acciones.ts', CS = 'apps/web/lib/cada-semana-admin.ts', AD = 'apps/web/lib/admin-reparto-9w.ts', RP = 'apps/web/app/admin/Reparto9w.tsx', TB = 'apps/web/app/repartidor/turno-bloques.ts', CB = 'apps/web/app/repartidor/cuenta-bloques.ts', PG = 'apps/web/app/repartidor/page.tsx', MV = 'apps/web/lib/mandao-vista.ts', MA = 'apps/web/app/(app)/mandao/Mandao.tsx', MG = 'packages/db/migrations/0301_fuera_de_geocerca_y_semana_equipo.sql';
const G = 'repartoCierre12m2';
const casos = [
  [G, TR, "do update\n       set note = jsonb_build_object('es'", "do nothing\n       -- set note = jsonb_build_object('es'", 'el motivo de «No puedo recogerlo» se pierde si ya hay una incidencia abierta'],
  [G, TR, "coalesce(delivery_incidents.note->>'es' || E'\\\\n', '') || (excluded.note->>'es')", "(excluded.note->>'es')", 'la nota anterior de la incidencia se pisa'],
  [G, TR, 'la ida ya se entregó y se cobró, y desde aquí no se cancela', 'esto no se puede', 'la vuelta se rechaza sin decir que la ida ya se cobró'],
  [G, TR, 'if (m) { await anotarFueraDeZona(userId, legId, "returned", e); return', 'if (m) { return', '«Nadie en el origen» lejos no se anota'],
  [G, TR, 'select tramo_anotar_fuera($1::bigint', 'select 0 + $1::bigint', 'la función de la base no se llama'],
  [G, AC, 'if (esPorDistancia(e)) await anotarFueraDeZona(u.id, String(tramo ?? ""), a, e);', '', 'repTramoPaso no anota el intento fuera de la geocerca'],
  [G, AD, 'from delivery_geo_fallos f', 'from delivery_leg_events f', 'el detalle no lee los intentos fuera de la geocerca'],
  [G, RP, 't.fueraDeZona.map', 't.contactos.map', 'el Super Admin no muestra los intentos fuera de la geocerca'],
  [G, MG, 'f.at > now() - interval \'1 minute\'', 'true', 'sin tope por minuto: quien toca diez veces llena la tabla'],
  [G, MG, 'd.user_id is distinct from p_user then return 0', 'false then return 0', 'se anota un intento de un tramo que no es del repartidor'],
  [G, MG, 'create trigger delivery_geo_fallos_inmutable before update or delete', 'create trigger delivery_geo_fallos_inmutable before insert', 'la tabla de intentos deja editar o borrar'],
  [G, MG, '  radius_m      integer check', '  geo geography(point, 4326),\n  radius_m      integer check', 'la tabla guarda una posición'],
  [G, CS, '"mandao_semana_pausa" : "mandao_semana_fin"', '"mandao_semana_no" : "mandao_semana_no"', 'el aviso del «Cada semana» usa la plantilla que dice «no se te cobró» y lleva motivo'],
  [G, CS, '{ que: { es: String(x.aviso.que ?? "").slice(0, 80) || "tu Mandao"', '{ motivo: m, que: { es: String(x.aviso.que ?? "").slice(0, 80) || "tu Mandao"', 'el aviso lleva el motivo interno del equipo'],
  [G, MG, 'Si tienes dudas, escríbenos desde Soporte.","en":"Our team paused', '{motivo}","en":"Our team paused', 'la plantilla de pausa lleva {motivo}'],
  [G, PG, 'calif={calif}', '', 'la página no pasa la calificación'],
  [G, TB, 'if (!a.soltando && !a.negando) B.push({ type: "acts", items: [{ l: E2("Soltar este viaje"', 'if (false) B.push({ type: "acts", items: [{ l: E2("Soltar este viaje"', 'sin «Soltar este viaje» en la recogida'],
  [G, MV, 's.linkOrigen.linkSms === "entregado"', 's.linkOrigen.linkSms !== "fallo"', 'la línea buena sale sin que el SMS esté confirmado'],
  [G, MA, '{s.origenLlego && !', '{false && !', 'el seguimiento no dice que le llegó el link'],
  [G, TR, 'select m.stars::int as e, count(*)::int as n from mandao_orders m where m.rated_driver', 'select m.stars::int as e, count(*)::int as n, max(m.rated_at) as rated_at from mandao_orders m where m.rated_driver', 'la calificación del repartidor trae la fecha'],
  [G, TR, 'group by m.stars`, [userId])', 'group by m.stars, m.operation_id`, [userId])', 'la calificación del repartidor se agrupa por Mandao (dice cuál)'],
  [G, TR, 'n >= MIN_CALIFICACIONES ? ', 'n >= 1 ? ', 'el promedio sale con una sola calificación'],
  [G, CB, 'Todavía no hay suficientes calificaciones', 'Todavía nada', 'sin el texto de «no hay suficientes»'],
  [G, CB, 'B.push({ type: "rows", k: E2("CUÁNTAS DE CADA UNA"', 'c.porEstrella.forEach((x) => fecha(String(x.n), true)); B.push({ type: "rows", k: E2("CUÁNTAS DE CADA UNA"', 'la Cuenta muestra una fecha de calificación'],
  [G, CS, ':${x.aviso.n}`', '`', 'la llave del aviso del «Cada semana» es la misma siempre'],
  [G, MG, 'select * into l from delivery_legs where id = p_leg for update', 'select * into l from delivery_legs where id = p_leg', 'tramo_anotar_fuera sin bloquear el tramo'],
  [G, MG, 'f.leg_id = l.id) >= 50 then return 0', 'f.leg_id = l.id) >= 5000000 then return 0', 'tramo_anotar_fuera sin tope total por tramo'],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0];
  console.log(`  ${ok ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
