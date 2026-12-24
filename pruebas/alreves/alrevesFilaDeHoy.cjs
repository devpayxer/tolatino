// Prueba al revés del guardián filaDeHoy (24 dic, C-11a). Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'filaDeHoy';
const L = 'apps/web/lib/fila-hoy.ts', AC = 'apps/web/app/(app)/n/[id]/acciones-fila.ts', AP = 'apps/web/app/panel/acciones-fila.ts', PG = 'apps/web/app/panel/[id]/[[...r]]/page.tsx', AD = 'apps/web/lib/admin-negocios.ts';
const casos = [
  [L, "`select q.id::text, q.status, q.party_size::int as p, to_char", "`select q.id::text, q.guest_name, q.status, q.party_size::int as p, to_char", 'nunca quiénes'],
  [L, "where id = $1::bigint and user_id = $2::uuid and status = 'called'", "where id = $1::bigint and $2::uuid is not null and status = 'called'", 'su propio lugar'],
  [AC, 'contestarFila(u.id, ', 'contestarFila(String((id as unknown as { u: string }).u), ', 'la de la sesión'],
  [L, 'const f = !conGente ? [] : ', 'const f = ', 'no lee quién está'],
  [PG, '.filaPanel(d.id, ord && !acc.soloVer)', '.filaPanel(d.id, true)', 'no lee quién está'],
  [L, 'where q.business_id = $1 and q.status in ${VIVA} order by', 'where $1::text is not null and q.status in ${VIVA} order by', 'solo en su negocio'],
  [L, 'q.user_id is not null as app', 'q.user_id is not null as app, u.phone', 'solo en su negocio'],
  [L, "where id = $1::bigint and business_id = $2 and status = 'waiting'", "where id = $1::bigint and $2::text is not null and status = 'waiting'", 'la fila de ESE negocio'],
  [AP, 'export async function filaPaso(id: string, fila: string, paso: PasoFila): Promise<Res> {\n  const a = await entrar(id, "ord");', 'export async function filaPaso(id: string, fila: string, paso: PasoFila): Promise<Res> {\n  const a = await entrar(id, "msg");', 'filaPaso'],
  [AP, 'const a = await entrar(id, "cat");', 'const a = await entrar(id, "ord");', 'filaAjustes'],
  [AP, 'auditar(c, a, "fila.anotar", { personas', 'auditar(c, a, "fila.anotar", { nombre, personas', 'no guarda el nombre'],
  [L, "joined_at < now() - interval '24 hours'`", "joined_at < now() - interval '90 days'`", 'a las 24 horas'],
  [L, "    await c.query(`select pg_advisory_xact_lock(hashtext('persona:' || $1))`, [userId]);\n", '', 'con el candado puesto'],
  [L, 'n.aqui >= FILA_DIA_LOCAL || ', '', 'un tope del día'],
  [L, '    if (!l.abierto) return no(', '    if (false) return no(', 'mientras el restaurante recibe'],
  [L, '    if (!l.abierto) return no("Según', '    if (false) return no("Según', 'solo con el local abierto'],
  [PG, '.filaPanel(d.id, ord && !acc.soloVer)', '.filaPanel(d.id, ord)', 'no lee quién está'],
  [L, " or cuenta_estado(u.status, u.status_until) not in ('active', 'muted')", '', 'ya no está activo sale'],
  [L, '  if (/\\d{5,}/.test(', '  if (false && /\\d{5,}/.test(', 'un teléfono no entra'],
  [AD, "(select count(*)::int from walkin_queue q where q.business_id = b.id and q.status in ('waiting', 'called', 'coming')) as fviva", "(select string_agg(q.guest_name, ', ') from walkin_queue q where q.business_id = b.id) as fviva", 'no quiénes'],
];
let bien = 0;
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  let l;
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); }
  catch (e) { l = String(e.stderr).split('\n').find((x) => x.includes(`[${G}]`) && x.includes(dice)); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 50)}) → ${(l ?? 'no lo cazó').trim().slice(0, 170)}`);
  if (l) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== casos.length || !limpio) process.exit(1);
