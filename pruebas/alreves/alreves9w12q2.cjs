// Prueba al revés de enviosFiltrosYPapelesPorVencer (9w-12q2: filtros de la lista de Envíos y Mandao; papeles del independiente en el 360°, «Por vencer» y
// «Pausados por papeles»). Se inyecta cada defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const L = 'apps/web/lib/admin-reparto-9w.ts', PA = 'apps/web/lib/papeles-admin.ts', R3 = 'apps/web/app/admin/Repartidor360.tsx', PG = 'apps/web/app/admin/repartidores/[id]/page.tsx', MG = 'packages/db/migrations/0309_filtros_envios_y_papeles_por_vencer_12q2.sql';
const G = 'enviosFiltrosYPapelesPorVencer';
const casos = [
  [MG, '  create index if not exists shipments_ciudad_cursor_12q2 on shipments (city_id, operation_id desc);\n', '', 'sin el índice por ciudad y cursor'],
  [MG, '  create index if not exists delivery_legs_ciudad_estado_cursor_12q2 on delivery_legs (city_id, status, operation_id desc);\n', '  create index if not exists delivery_legs_ciudad_estado_cursor_12q2 on delivery_legs (status, operation_id desc);\n', 'el índice por ciudad y estado sin la ciudad'],
  [MG, "  create index if not exists driver_documents_vencen_ciudad_12q2 on driver_documents (city_id, expires_on, id) where status = 'approved';\n", '', 'sin el índice de «Por vencer» por ciudad'],
  [L, '(ESTADOS_TRAMO as readonly string[]).includes(e) ? e : ""', 'true ? e : ""', 'la URL deja pasar cualquier estado'],
  [L, 'x.replace(/[%_\\\\]/g, "")', 'x', 'el negocio conserva los comodines del LIKE'],
  [L, ' and ($4::text is null or ${ciu} = $4)', '', 'la ciudad de la URL no filtra'],
  [L, "like '%' || $6 || '%'", "like '%${f.negocio}%'", 'el negocio se pega al texto de la consulta'],
  [L, 'order by sh.operation_id desc limit $7', 'order by sh.created_at desc limit $7', 'la lista no se ordena por su cursor'],
  [L, 'select distinct on (l.operation_id) l.operation_id from delivery_legs l', 'select l.operation_id from delivery_legs l', 'un envío con dos tramos del mismo estado sale dos veces'],
  [L, 'const base = [uno ? null : rol, num, cur,', 'const base = [rol, num, cur,', 'un rol de una ciudad pasa su ciudad como arreglo (el índice ya no entrega el orden del cursor)'],
  [L, '  if (!s.puede("tx", "ver")) return { nadie: 0, buscando: 0 };\n', '', 'el conteo de la cabecera sin Transacciones › ver'],
  [L, "and ($1::text[] is null or l.city_id = any($1::text[]))`;\nexport const SQL_CONTEO_ENVIOS", "`;\nexport const SQL_CONTEO_ENVIOS", 'el conteo cuenta todas las ciudades'],
  [PA, '(d.purged_at is null) as "hayArchivo"', 'd.object_key as "hayArchivo"', 'los papeles dan la llave del archivo'],
  [PA, '(d.expires_on - hoy_en_ciudad(d.city_id))::int as dias, d.reject_code as rechazo,', '(d.expires_on - hoy_en_ciudad(d.city_id))::int as dias, d.reject_code as rechazo, d.reviewed_by,', 'los papeles dan quién revisó'],
  [PA, 'd.expires_on <= hoy_en_ciudad(d.city_id) + 30', 'd.expires_on <= hoy_en_ciudad(d.city_id) + 300', '«Por vencer» trae lo que vence en 300 días'],
  [PA, "where d.status = 'approved' and", 'where', '«Por vencer» trae papeles no aprobados'],
  [PA, '  if (!s.puede("dlv", "ver")) return { filas: [], mas: null };\n  const L = Math.max(1, Math.min(100, n));\n  const r = await db().query<{ persona', '  const L = Math.max(1, Math.min(100, n));\n  const r = await db().query<{ persona', '«Pausados» sin Repartidores › ver'],
  [PA, 'motivo: motivoIndep(s, clase === "antecedentes" ? "antecedentes" : `papeles:${papel ?? ""}`)', 'motivo: clase as never', '«Pausados» da la clase sin pasar por motivoIndep (sin Confianza › ver se deduce «antecedentes»)'],
  [PA, 'motivo: motivoIndep(s, clase === "antecedentes" ? "antecedentes" : `papeles:${papel ?? ""}`)', 'motivo: { codigo: "papeles" as const, texto: { es: clase, en: clase } }', 'quien consulta pausados_por_papeles no pasa por motivoIndep', 'motivoAntecedentesSoloConfianza'],
  [L, "exists (select 1 from businesses bb where bb.id = sh.business_id and lower(bb.name)", "sh.business_id in (select bb.id from businesses bb where lower(bb.name)", 'el negocio vuelve a un «in (select …)»'],
  [L, "like '%' || $6 || '%'))`;", "like '%' || $6 || '%' limit 50))`;", 'el filtro de negocio con tope de 50 sin orden'],
  [L, "where l.status = '${est}' and o.status in ('pending', 'change_proposed', 'confirmed') and (", "where l.status = '${est}' and (", 'el conteo cuenta lo que alguna vez quedó sin repartidor'],
  [MG, "begin;\n  set local lock_timeout = '5s';\n", "begin;\n", '0309 sin lock_timeout'],
  [MG, 'clase text, papel text)', 'clase text, papel text, crudo text)', 'pausados_por_papeles devuelve el motivo crudo'],
  [R3, 'puede.revisarPapeles ? [', 'true ? [', 'Ver / Aprobar / Rechazar sin el permiso de revisar'],
  [R3, 'papelRevisar(d.id, false, e, m)', 'papelRevisar(d.id, true, e, m)', 'rechazar un papel lo aprueba'],
  [PG, 'papeles={s.puede("dlv", "ver") ? await papelesDe(s, id) : null}', 'papeles={await papelesDe(s, id)}', 'los papeles del 360° sin mirar el permiso de ver'],
  [PG, 'revisarPapeles: s.puede("dlv", "aprobar")', 'revisarPapeles: true', 'revisar papeles sin Repartidores › aprobar'],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [f, a, b, que, g = G] of casos) {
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
