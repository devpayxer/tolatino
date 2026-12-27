// Prueba al revés de los guardianes puestoSoloSuyo y puestoSinCobro (22 dic, Productos P-3: los puestos del mercado de agricultores) y de las políticas nuevas de
// rlsTablasDelicadas. Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'puestoSoloSuyo', D = 'puestoSinCobro', RL = 'rlsTablasDelicadas';
const L = 'apps/web/lib/puestos.ts', A = 'apps/web/app/(app)/puesto/acciones.ts', AP = 'apps/web/app/panel/acciones-puestos.ts', S = 'packages/db/migrations/0558_puestos.sql', MD = 'packages/db/mapa-de-datos.json', PG = 'apps/web/app/panel/[id]/[[...r]]/page.tsx';
const casos = [
  [G, L, '{ usuario: q.vendedor } :', '{ sistema: "puestos" } :'],
  [G, L, 'then p.vendedor_id = $3::uuid else p.business_id = $4 end for update of p', 'then true else p.business_id = $4 end for update of p'],
  [G, L, 'const p = await tomarPuesto(c, q, puesto);\n    if (!p) return NO_PUESTO;', 'const p = (await tomarPuesto(c, q, puesto))!;'],
  [G, L, 'where numero = $1 and puesto_id = $2::bigint for update', 'where numero = $1 for update'],
  [G, L, 'from puesto_productos where id = $1::bigint and puesto_id = $2::bigint and removed_at is null for update', 'from puesto_productos where id = $1::bigint and removed_at is null for update'],
  [G, L, "and status = 'visible' and not private and not rev_sin_c2`, [nueva, actor, actor]", '`, [nueva, actor, actor]'],
  [G, L, " and vence_at > now() and telefono = $3 for update", ' for update'],
  [G, L, 'await cerrarInvitacion(c, s.id, "usada");', ''],
  [G, L, '>= INTENTOS) return no(', '>= 1e9) return no('],
  [G, L, 'primerNombre(u.nombre).slice(0, 40)', '(u.nombre ?? "")'],
  [G, L, 'a.fecha::text, a.nombre as cliente,', 'a.fecha::text, a.nombre as cliente, a.user_id::text as uid,'],
  [G, A, 'f({ vendedor: u.id })', 'f({ vendedor: String(u) })'],
  [G, A, 'u.phone, String(codigo', 'String(codigo), String(codigo'],
  [G, AP, 'f({ negocio: a.negocio.id, actor', 'f({ negocio: String(negocio), actor'],
  [G, S, "interval '7 days'", "interval '700 days'"],
  [G, S, "(new.nombre, new.lugar, new.dias, new.status,", '(new.nombre, new.lugar, new.dias,'],
  [G, S, "and new.por = 'cliente' and old.corte_at > now())", "and new.por = 'cliente')"],
  [G, S, 'if (new.delete_at is not null and old.delete_at is null) or', 'if'],
  [G, MD, `"set": { "nombre": "'Cuenta borrada'", "nota": "null" } } ] },`, `"set": { "nota": "null" } } ] },`],
  [D, L, 'const SIS: Acceso', 'import { cobrarOperacion } from "./cobros";\nconst SIS: Acceso'],
  [D, S, 'total_cents     integer not null check', 'operation_id bigint references operations(id),\n  total_cents     integer not null check'],
  [D, 'apps/web/lib/admin-tx.ts', 'import "server-only";', 'import "server-only";\nexport const X = "select 1 from puesto_apartados";'],
  [D, L, 'if (l.visto !== it.cents) cambio.push(', 'if (false) cambio.push('],
  [D, L, 'total += it.cents * l.q;', 'total += l.visto * l.q;'],
  [D, L, 'if (d.fecha !== p.fecha)', 'if (false)'],
  [D, L, 'if (!m.aTiempo) return alto(', 'if (false) return alto('],
  [D, L, "      await c.query(`select pg_advisory_xact_lock_shared(hashtextextended('puestos-dia:' || $1::text, 0))`, [donde.negocio]);\n", ''],
  [D, S, 'where x.id = new.producto_id for update;', 'where x.id = new.producto_id;'],
  [D, S, 'if p.tope is not null and new.qty + coalesce(', 'if false and new.qty + coalesce('],
  [D, S, ">= cfg_int('puestos_pendientes_max') then", '>= 1000 then'],
  [D, L, 'pr = leerDinero(x?.precio, PRECIO_PUESTO)', 'pr = { ok: true as const, v: Math.round(Number(x?.precio) * 100) }'],
  [D, L, 'antes: antes?.cents, ahora: cents }], x.confirmado);', 'antes: null, ahora: cents }], x.confirmado);'],
  [D, S, ">= cfg_int('puestos_puesto_dia') then", '>= 1000 then'],
  [D, S, ">= cfg_int('puestos_persona_dia') then", '>= 1000 then'],
  [D, L, 'l.apartado_id = a.id and not l.falta) as total', 'l.apartado_id = a.id) as total'],
  [D, S, 'p.hasta is null or p.hasta < a.fecha', 'p.hasta is null'],
  [RL, S, "create policy acceso on mercado_puestos to tolatino_app\n  using ((select acceso_ve_todo()) or", 'create policy acceso on mercado_puestos to tolatino_app\n  using (true or'],
  [RL, S, "create policy acceso on puesto_apartados to tolatino_app\n  using (coalesce((select acceso_texto()) like 'sistema:%', false)", 'create policy acceso on puesto_apartados to tolatino_app\n  using ((select acceso_ve_todo())'],
  [G, S, "interval '7 days'", "interval '70 days'"],
  [G, L, "set estado = 'vencida', telefono = null,", "set estado = 'vencida',"],
  ['telefonoDeLaFusionada', MD, '"col": "telefono", "accion": "guardar", "porque": "vence"', '"col": "telefono", "accion": "borrar"'],
  [G, L, '{ puesto: p.nombre, telefono:', '{ puesto: p.nombre, nombre: n, telefono:'],
  [G, L, 'conAp = mio || ve.ord === true;', 'conAp = true;'],
  [G, L, 'case when $4::boolean then i.telefono end', 'i.telefono'],
  [G, L, 'const NADA: VePuestos = { cat: false, ord: false };', 'const NADA: VePuestos = { cat: true, ord: true };'],
  [G, PG, 'orden = !acc.soloVer && ', 'orden = '],
  [G, S, 'if p.vendedor_id = new.user_id then', 'if false then'],
  [G, S, "where user_id = new.id and estado in ('pendiente', 'aceptado')", "where user_id = new.id and estado = 'pendiente'"],
  [RL, S, 'alter table puesto_invitaciones force row level security;\n', ''],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
for (const [g, f, a, b] of casos) {
  total++;
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r[0] ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 50)})${r[1] ? ' → ' + r[1].trim().slice(0, 170) : ''}`);
  if (r[0]) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
