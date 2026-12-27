// Prueba al revés del guardián fotoPuestaUnaVez (23 dic, Seguridad · S-29). Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'fotoPuestaUnaVez', L = 'apps/web/lib/', F = L + 'foto-nueva.ts', ME = L + 'mercado.ts', PE = L + 'pesar.ts', RE = L + 'rentas.ts', S = archivoUltimaFn('media_foto_puesta'), D = 'packages/db/migrations/0692_foto_puesta_una_vez.sql'; // D: el disparador
const casos = [
  [F, 'await c.query(`select 1 from media where id = $1::uuid for update`, [foto]);', '', 'primero toma la fila'],
  [F, "m.owner_kind = 'user'", "m.owner_kind in ('user', 'line')", 'sin poner'],
  [F, " and m.created_at > now() - interval '24 hours'", '', 'últimas 24 horas'],
  [F, 'm.uploaded_by = $2::uuid', '$2::uuid is not null', 'de quien la manda'],
  [F, 'and not exists (select 1 from rentals r where r.damage_photo = m.id or r.said_photo = m.id)', '', 'sin poner'],
  [F, ' and not foto_de_un_puesto(m.id)', '', 'sin poner'],
  [PE, "if (!(await tomarFotoNueva(c, x.foto, x.actor))) return no(", 'if (!x.foto) return no(', 'pasa por tomarFotoNueva'],
  [ME, 'await pesarUna(c, {', 'await pesarOtra(c, {', 'pesa por pesarUna'],
  [ME, 'linea, lb, foto, actor: actorId });', 'linea, lb, foto, actor: o.uid });', 'pesa por pesarUna'],
  [PE, 'l.id = $1::bigint and l.weigh_photo_id = $2::uuid', '$1::bigint > 0 and l.weigh_photo_id = $2::uuid', 'la que ya tiene esa misma línea'],
  [RE, 'if (dano && !(await tomarFotoNueva(c, dano.foto, actorId))) return "foto" as const;', '', 'dentro de la transacción'],
  [L + 'encargos.ts', "uploaded_by = $3::uuid and owner_kind = 'user' and private", 'uploaded_by = $3::uuid and private', 'sin partir de una que nadie ha puesto'],
  [L + 'viajes.ts', "uploaded_by = $2 and owner_kind = 'user' and status = 'visible'`, [op, userId, fotos]", "uploaded_by = $2 and owner_kind in ('user', 'trip') and status = 'visible'`, [op, userId, fotos]", 'sin partir de una que nadie ha puesto'],
  [S, "old.owner_kind in ('line', 'estimate_line') or", "old.owner_kind in ('estimate_line') or", 'la base no deja'],
  [D, "new.owner_kind is distinct from old.owner_kind or", "false or", 'la base no deja'],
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
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
