// Prueba al revés del guardián visitasLoQueVio (24 dic, Va-1e: el teléfono solo confirmada, se guarda lo que se vio, y un carro que no circula no se maneja).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([visitasLoQueVio]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'visitasLoQueVio', V = 'apps/web/lib/visitas-inm.ts', C = 'apps/web/lib/visitas-inm-comun.ts', Z = 'apps/web/app/(app)/n/[id]/ver/Visita.tsx', P = 'apps/web/app/panel/Visitas.tsx', D = 'apps/web/app/(app)/n/[id]/Dealer.tsx';
const casos = [
  [V, 'soloLlamada(queDe(o)) && confirmada && !o.pausa', 'soloLlamada(queDe(o)) && !o.pausa'],
  [V, 'confirmada && !o.pausa && !soloLectura()) {', 'confirmada) {'],
  [V, "o.business_id = $2 and o.kind = 'visit' and o.status = 'confirmed' and u.phone_verified_at", "o.kind = 'visit' and u.phone_verified_at"],
  [V, 'if (tel) await db().query(`insert into audit_entries', 'if (false) await db().query(`insert into audit_entries'],
  [V, "coalesce(nullif(u.first_name, ''), 'Cliente') as cliente, o.details->>'what'", "coalesce(nullif(u.first_name, ''), 'Cliente') as cliente, u.phone as tel, o.details->>'what'"],
  [V, 'if (f.visto !== vistoDe(it.copia)) {', 'if (f.visto && f.visto !== vistoDe(it.copia)) {'],
  [Z, 'visto: vistoDe(cp)', 'visto: ""'],
  [C, 'c.puerta, c.est, c.bhph', 'c.est, c.bhph'],
  [V, 'que: noCircula(v) ? "lote" : "prueba"', 'que: "prueba"'],
  [C, 'x.title === "salvage" || !x.street', 'x.title === "salvage"'],
  [V, '(f.que === "prueba" || f.casa)', '(f.que === "prueba")'],
  [V, 'f.que !== it.que) {', 'f.que === "") {'],
  [V, 'if (await noSeManeja(c, o)) return NO_SE_MANEJA;', ''],
  [D, 'l: x ? bi(QUE[noCircula(x) ? "lote" : "prueba"].pedir, es)', 'l: x ? E2("Prueba de manejo", "Test drive")'],
  [Z, ': it.gratis ? E2("Gratis", "Free") : E2("Pregunta el precio", "Ask for the price")', ': E2("Gratis", "Free")'],
  [P, '...(x.tel ? [{ l: E2("Llamar", "Call")', '...(false ? [{ l: E2("Llamar", "Call")'],
  [V, 'if (!mismaHora || visto.estado !== o.status) return', 'if (!mismaHora) return'], // AUT-53 · una confirmada se suelta sin habérselo dicho
  [V, 'if (!(await pasarCupo(c, g, grupoVivo(o)))) return tomada;', 'await soltar(c, grupoVivo(o)); if (!(await pasarCupo(c, g, []))) return tomada;'], // suelta la de antes sin tener la nueva
  [V, 'if (!(await itemDe(c, e.x, String(o.det.item_id)))) return', 'if (false) return'], // una hora nueva en un anuncio que se quedó sin su permiso
  [V, 'if (visto != null && visto !== slotDe(', 'if (false && visto !== slotDe('], // el negocio confirma una hora que no vio
  [P, '"confirmar", undefined, undefined, visto(x))', '"confirmar")'],
];
let bien = 0, total = 0;
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = '';
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 50)})${l ? ' → ' + l.trim().slice(0, 170) : ''}`); if (l) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
