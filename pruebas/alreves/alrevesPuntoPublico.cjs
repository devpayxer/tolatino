// Prueba al revés de puntoPublicoEnTodo (19 dic, 0491 y 0492, Seguridad · S-23): se inyecta el defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const M = 'packages/db/migrations/0491_geo_publico.sql', P = 'apps/web/lib/punto.ts', L = 'apps/web/lib/', LA = L + 'lugar-auto.ts', S = L + 'solicitudes.ts', AN = 'apps/web/app/(app)/publica/acciones.ts';
const G = 'puntoPublicoEnTodo';
const casos = [
  [G, M, 'when casa then st_setsrid(st_makepoint(', 'when false then st_setsrid(st_makepoint('], // el punto público de quien trabaja desde casa es su punto exacto
  [G, M, 'create trigger businesses_geo_publico before insert or update on businesses for each row', 'create trigger businesses_geo_publico before insert or update of geo on businesses for each row'], // un update directo lo puede cambiar
  [G, M, 'where b.id = new.business_id for share);', 'where b.id = new.business_id);'], // un cambio simultáneo del negocio deja el evento con el punto viejo
  [G, M, 'create trigger event_dates_punto_publico before insert or update of geom, event_id on event_dates', 'create trigger event_dates_punto_publico before insert on event_dates'], // la fecha del evento con el punto exacto
  [G, M, 'case when new.works_from_home then null else new.address end', 'new.address'], // el buscador encuentra a quien trabaja desde casa por su calle
  [G, P, 'st_dwithin(b.geo_publico, c.center, ${rad} * 1609.34)', 'st_dwithin(b.geo, c.center, ${rad} * 1609.34)'], // «a menos de N millas» con el punto exacto
  [G, P, 'st_dwithin(b.geo_publico, c.center, b.service_radius_mi * 1609.34)', 'st_dwithin(b.geo, c.center, b.service_radius_mi * 1609.34)'], // la zona de servicio con el punto exacto
  [G, L + 'ficha.ts', 'st_distance(b.geo_publico, ${desde})', 'st_distance(b.geo, ${desde})'], // las millas de la ficha
  [G, L + 'mapa.ts', 'st_intersects(b.geo_publico::geometry', 'st_intersects(b.geo::geometry'], // el recuadro del mapa
  [G, L + 'categoria.ts', 'st_distance(b.geo_publico, c.center)', 'st_distance(b.geo, c.center)'], // las millas de la lista por categoría
  [G, L + 'categoria.ts', 'st_dwithin(b.geo_publico, c.center, ${add(mi * 1609.34)}::float8)', 'st_dwithin(b.geo, c.center, ${add(mi * 1609.34)}::float8)'], // el filtro «a menos de N millas»
  [G, L + 'evt.ts', 'b.geo_publico::text as geo', 'b.geo::text as geo'], // el evento nace con el punto exacto
  [G, L + 'pedir.ts', "st_y((case when o.status in ('confirmed', 'done') then b.geo else b.geo_publico end)::geometry) as lat", 'st_y(b.geo::geometry) as lat'], // el punto exacto de un pedido sin confirmar
  [G, L + 'reservas.ts', "(case when o.status in ('confirmed', 'done') then b.geo else b.geo_publico end)::geometry) as lat", "(case when o.status <> 'cancelled' then b.geo else b.geo_publico end)::geometry) as lat"], // exacto con la reserva pendiente
  [G, L + 'evento-privado.ts', "st_y((case when o.status in ('confirmed', 'done') then b.geo else b.geo_publico end)::geometry) as lat", 'st_y(b.geo::geometry) as lat'], // el punto exacto de un evento privado sin confirmar
  [G, L + 'reservas.ts', 'export async function', "export const afuera = `update businesses set geo_publico = geo where id = $1`;\nexport async function"], // la app escribe el punto público
  [G, LA, 'st_distance(case when x.ok then x.address_geom else ${ZONA_X_GEO} end, x.bgeo)', 'st_distance(x.address_geom, x.bgeo)'], // las millas exactas del cliente antes de confirmar
  [G, S, 'ST_Distance(case when x.ok then p.g else ${ZONA_PG_GEO} end, b.geo)', 'ST_Distance(p.g, b.geo)'], // las millas exactas de una urgencia antes de aceptar
  [G, L + 'citas.ts', 'case when b.works_from_home then null else b.address end as address', 'b.address as address'], // la dirección en la página de reservar cita
  [G, L + 'pro-publico.ts', 'case when b.works_from_home then null else b.address end as address', 'b.address'], // la dirección en la consulta profesional
  [G, L + 'noche-reservas.ts', "case when b.works_from_home and o.status not in ('confirmed', 'done') then null else b.address end as address", "case when b.works_from_home and o.status <> 'cancelled' then null else b.address end as address"], // la dirección con la reserva pendiente
  [G, L + 'pedir.ts', 'direccion: b.casa ? null : b.address, alConfirmar: b.casa && !!b.address,', 'direccion: b.address, alConfirmar: false,'], // la dirección al armar un pedido
  [G, L + 'rentas.ts', "coalesce(case when works_from_home then null else address end, '') as dir", "coalesce(address, '') as dir"], // la dirección antes de contratar
  [G, L + 'fiestas-publico.ts', 'direccion: b.casa ? null : b.address', 'direccion: b.address'], // la dirección en la página de fiestas
  [G, AN, 'and b.geo is not null and not b.works_from_home', 'and b.geo is not null'], // las casas en la lista de locales que rentan espacio
  [G, L + 'hoy.ts', 'from business_posts p join businesses b on b.id = p.business_id', 'from business_posts p join businesses b on b.id = p.business_id left join lateral (select b.address as calle) z on true'], // un archivo público lee la dirección sin guarda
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
