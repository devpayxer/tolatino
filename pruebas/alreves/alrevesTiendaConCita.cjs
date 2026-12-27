// Prueba al revés del guardián tiendaConCita (23 dic, TIE-1b: quién enciende las citas de una tienda, qué se pasa a cita, cuándo se dice «Reservar» y el carnet que no se guarda).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([tiendaConCita]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'tiendaConCita';
const R1 = 'apps/web/lib/citas-tienda.ts', A = 'apps/web/app/panel/acciones-servicios.ts', CA = 'apps/web/lib/categoria.ts', S = 'apps/web/lib/catalogo-sub-comun.ts', B = 'apps/web/app/(app)/n/[id]/cita/Booking.tsx';
// [archivo, texto, defecto, lo que dice el guardián]
const casos = [
  [R1, "k.catalog_on and p.cta = 'reservar'", 'true', 'solo enciende citas si'],
  [A, " or ${TIENDA_CON_CITA(\"businesses\")})`", " or true)`", 'con la regla TIENDA_CON_CITA'],
  [A, 'b?.cat !== "NEG-TIENDA" || !b.mods.includes("svc")', '!b', 'solo en una tienda con los servicios encendidos'],
  [A, "from items i where id = $2::bigint and business_id = $1 and", 'from items i where id = $2::bigint and', 'solo lo de ese negocio'],
  [A, "shop_kind = 'serv' and", '', 'nunca una mercancía'],
  [A, 'age_min = 0 and restricted', 'restricted', 'nunca lo de 21+'],
  [A, 'restricted is null and alcohol_class', 'alcohol_class', 'nunca lo restringido'],
  [A, 'alcohol_class is null and removed_at is null and ${CONTROL_OK("i")} for', 'removed_at is null and ${CONTROL_OK("i")} for', 'nunca el alcohol'],
  [A, ' and ${CONTROL_OK("i")} for update', ' for update', "To'Latino ocultó"],
  [A, 'auditar(c, a, "servicio.con_cita"', 'void (c, a, "servicio.con_cita"', 'queda en la auditoría'],
  [A, "kind = 'oferta' and status = 'live'", "kind = 'x'", 'con una oferta viva no se pasa'],
  [CA, "not (coalesce(bb.modules_off, '{}'::jsonb) ? 'svc') and exists", 'exists', 'no pausó Servicios'],
  [CA, ' and not i.is_extra and ${ALGUIEN_LO_HACE("i")}', '', 'alguien que lo haga'],
  [S, 'cta === "reservar" && cita ?', 'cta === "reservar" ?', 'vuelve a «Ver la tienda»'],
  [B, 'Aquí no se sube ni se guarda.', 'Súbelo aquí.', 'se dice, y no se pide'],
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
