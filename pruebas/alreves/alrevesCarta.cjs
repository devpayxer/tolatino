// Prueba al revés del guardián cartaEsBorrador (23 dic, C-6, pieza 8: lo que se lee de una foto es un borrador, su gasto se aparta antes y sus fotos no son públicas).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([cartaEsBorrador]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'cartaEsBorrador';
const L = 'apps/web/lib/compa/carta-lectura.ts', C = 'apps/web/lib/carta-foto.ts', RU = 'apps/web/app/api/panel/carta/route.ts', A = 'apps/web/app/panel/acciones-carta.ts', M = 'packages/db/migrations/0856_leer_carta.sql';
// [archivo, texto, defecto, lo que dice el guardián]
const casos = [
  [C, 'const UUID =', 'const PROV = "https://api.anthropic.com/v1/messages";\nconst UUID =', 'habla con el proveedor'],
  [L, 'select carta_reservar(', 'select foto2_reservar(', 'se aparta con carta_reservar'],
  [L, 'if (!r) { for (const x of reservas) await anotarUso({ reserva: x }); return { ok: false, por: "tope" }; }', 'if (!r) continue;', 'antes de llamar'],
  [L, 'costo += await anotarUso({ reserva, tokens: err.tokens, cobrarReservado: err.cobrar && !err.tokens });', '', 'cuando el modelo falla'],
  [L, 'costo += await anotarUso({ reserva, tokens: sal.tokens });', '', 'cuando el modelo falla'],
  [C, '$4::jsonb, $5, false, $6::bigint[]', '$4::jsonb, $5, true, $6::bigint[]', 'sin vender'],
  [C, "'siempre', false,", "'siempre', true,", 'categoría oculta'],
  [C, 'tax_class, sort) values', 'tax_class, sort, dietary) values', 'dieta, etiquetas ni alérgenos'],
  [C, 'and business_id = $2 for update`', 'and business_id = $2`', 'dos toques no duplican'],
  [C, 'if (L.estado !== "lista") return', 'if (L.estado === "descartada") return', 'dos toques no duplican'],
  [C, 'if (base === null) return falta;', '', 'un plato sin precio no entra'],
  [C, 'insert into menu_reading_photos (id,', 'insert into media (id,', 'nunca a media'],
  [RU, 'if (!(await dentroDelTope("carta_subir", me.id, SUBIDAS, VENTANA_S)))', 'if (false)', 'antes de leer el cuerpo'],
  [RU, ', "cat")', ', "ord")', 'antes de leer el cuerpo'],
  [RU, 'if (rv.estado !== "ok") return err(', 'if (false) return err(', 'la foto se revisa antes de guardarla'],
  [A, 'if (!a || a.soloVer) return SIN_ACCESO;', 'if (!a) return SIN_ACCESO;', 'solo mira'],
  [M, "('carta_foto', false, true,", "('carta_foto', true, true,", 'nace APAGADO'],
  [M, '"(dietary|tags|', '"(tags|', 'no acepta un borrador'],
];
let bien = 0, total = 0;
const correr = (dice) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, 'el guardián no dijo nada']; }
  catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); return [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que}) → ${out.trim().slice(0, falla ? 170 : 400)}`); if (falla) bien++; };
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(dice); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
