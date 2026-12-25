// Prueba al revés del guardián porterosDelDuenoNuevo (KG · 1248): cada caso quita una de las reglas de los porteros al cambiar el dueño, y el guardián lo dice con SU mensaje.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const RZ = ENT.RAIZ, G = 'porterosDelDuenoNuevo';
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs'); // la 1370 (S-129) vuelve a definir dos funciones de la 1248
const M = 'packages/db/migrations/1248_porteros_cambio_de_dueno.sql', PU = 'apps/web/lib/puerta.ts', PE = 'apps/web/lib/puerta-equipo.ts', A = 'apps/web/app/panel/acciones-puerta.ts', D = 'apps/web/lib/equipo-cambio-dueno.ts';
const casos = [
  [M, 'after update of owner_user_id on businesses', 'after update of name on businesses', 'no cierra a los porteros'],
  [M, "where business_id = new.id and status = 'invited';", "where business_id = new.id and status = 'x';", 'la invitación muere primero'],
  [M, "status = 'active' and owner_change_at is null returning id)", "status = 'x' and owner_change_at is null returning id)", 'la invitación muere primero'],
  [M, 'insert into audit_entries', 'insert into otra_cosa', 'queda en la auditoría'],
  [M, 'portero_hasta(f.owner_change_at, s.event_date_id) is null;', 'false;', 'se cierran en el acto'],
  [M, "interval '12 hours'", "interval '72 hours'", 'en 12 horas, hasta que termina'],
  [M, 'max(x.ends_at) > p_cambio then', 'true then', 'en 12 horas, hasta que termina'],
  [archivoUltimaFn('puerta_puede'), ' and now() < portero_hasta(f.owner_change_at, d.id))', ')', 'fuera de su última noche'],
  [archivoUltimaFn('puerta_sesion_cola'), ' and (portero_hasta(f.owner_change_at, s.event_date_id) is not null or d.ends_at <= f.owner_change_at))', ')', 'lo que escaneó sin señal sube'],
  [archivoUltimaFn('puerta_sesion_cola'), ' or d.ends_at <= f.owner_change_at))', '))', 'lo que escaneó sin señal sube'],
  [M, "case when d.ends_at <= now() then 'system' else 'removed' end", "'removed'", 'se cierran en el acto'],
  [M, 'min(e.created_at) <= p_cambio and ', '', 'en 12 horas, hasta que termina'],
  [PU, ' and now() < portero_hasta(x.cambio, d.id)', '', 'le ofrecen una puerta'],
  [PU, ' and now() < portero_hasta(f.owner_change_at, d.id)', '', 'le ofrecen una puerta'],
  [A, '  await candadoEquipo(c, a.negocio.id);\n', '', 'con lo que tenía al abrir la pantalla'],
  [A, "equipo_hoy_puede($1, $2::uuid, '{evt}') as ok", 'true as ok', 'con lo que tenía al abrir la pantalla'],
  ...['Invitar', 'Reenviar', 'Quitar', 'Asignar', 'Devolver', 'Desasignar'].map((n) => [A, new RegExp(`(export async function evtPortero${n}\\((?:(?!export async function )[\\s\\S])*?)    const falta = await yaNoPuede\\(c, a\\);\\n    if \\(falta\\) return falta;\\n`), '$1', `evtPortero${n}: vuelve a mirar`]),
  [A, '    const falta = await yaNoPuede(c, a);\n    if (falta) return falta;\n    const r = await cerrarSesionPanel(', '    const r = await cerrarSesionPanel(', 'vuelve a mirar quién puede'],
  [A, /(export async function evtPuertaRevocar\((?:(?!export async function )[\s\S])*?)    const falta = await yaNoPuede\(c, a\);\n    if \(falta\) return falta;\n/, '$1', 'vuelve a mirar quién puede'],
  [PE, 'where f.id = $1::bigint and f.business_id = $2 and b.id = f.business_id', 'where f.id = $1::bigint and b.id = f.business_id', 'abre a un portero de otro negocio'],
  [PE, 'if (f.cambio) return no(', 'if (!f) return no(', 'se suma a otro evento'],
  [A, 'if (r.ok) await auditar(c, a, "puerta.devolver"', 'if (!r) await auditar(c, a, "puerta.devolver"', 'no queda en la auditoría'],
  ['apps/web/app/panel/EventosPanel.tsx', ', ...porterosSinPro(c, X.porteros));', ');', 'sin Pro, el dueño no puede quitar'],
  ['apps/web/app/panel/[id]/[[...r]]/page.tsx', 'porteros: d.pro ? [] : await', 'porteros: d.pro || true ? [] : await', 'sin Pro, el panel no lee'],
  ['apps/web/app/panel/EventosPuerta.tsx', '}] })) }, ...quitarForm(c)];', '}] })) }];', 'sin Pro, la lista no deja quitar'],
  [A, 'const r = await quitarPortero(', 'if (!a.negocio.pro) return falta;\n    const r = await quitarPortero(', 'pide un plan'],
  [D, 'unaVez: `puerta_dueno:', 'ref2: `puerta_dueno:', 'más de una vez'],
];
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: RZ, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stdout) + String(e.stderr); } };
let bien = 0;
const base = correr(); if (base) { console.log('  ✗ el guardián ya estaba rojo antes de empezar\n' + base.slice(0, 600)); process.exit(1); }
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(RZ, f), orig = fs.readFileSync(ruta, 'utf8'), roto = orig.replace(a, typeof a === 'string' ? () => b : b);
  if (roto === orig) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${String(a).slice(0, 80)}`); continue; }
  fs.writeFileSync(ruta, roto);
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const linea = r.split('\n').find((x) => x.includes(`[${G}]`) && x.includes(msg));
  if (linea) { bien++; console.log(`  ✓ ${path.basename(f)}: ${String(a).trim().slice(0, 60).replace(/\n/g, ' ')} → ${msg}`); } else console.log(`  ✗ ${path.basename(f)}: ${String(a).slice(0, 80)} → no lo dijo con «${msg}»\n${r.slice(0, 400)}`);
}
const limpio = require('../lib/alreves-fin.cjs')(RZ, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
