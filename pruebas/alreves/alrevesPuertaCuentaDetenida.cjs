// Prueba al revés del guardián puertaCuentaDetenida (Seguridad · S-129 · 1370): cada caso quita una de las reglas, y el guardián lo dice con SU mensaje.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const RZ = ENT.RAIZ, G = 'puertaCuentaDetenida', W = 'apps/web/', PZ = W + 'app/(puerta)/puerta/';
const M = 'packages/db/migrations/1370_puerta_cuenta_que_entra.sql', CU = W + 'lib/cuenta.ts', EQ = W + 'lib/puerta-equipo.ts', PU = W + 'lib/puerta.ts', PS = W + 'lib/puerta-sync.ts', V = W + 'app/api/puerta/vivo/route.ts', EV = W + 'app/panel/EventosPuerta.tsx';
const LISTA = 'el teléfono no borra la lista', PANT = 'la pantalla abierta no se entera', ORG = 'el organizador no ve por qué', APP = 'la app la manda a «Entrar»';
const casos = [
  [M, "in ('active', 'muted')", "in ('active', 'muted', 'suspended')", 'no es la regla de la sesión'],
  [M, 'cuenta_estado(u.status, u.status_until) in', 'u.status in', 'no es la regla de la sesión'],
  [M, 'where d.id = fid and cuenta_entra(uid) and ', 'where d.id = fid and ', 'abre o escanea'],
  [M, /  if not cuenta_entra\(p_user\) then[^\n]*\n/, '', 'sube lo guardado sin señal'],
  [M, 'after update of status on users', 'after update of phone on users', PANT],
  [M, "perform pg_notify('puerta', x.f)", "perform pg_notify('nadie', x.f)", PANT],
  [V, ' and cuenta_entra($2::uuid) as si', ' as si', 'el Monitor en vivo sigue'],
  [CU, 'where s.token_hash = $1 and not cuenta_entra(s.user_id)`', 'where s.token_hash = $1`', 'no se distingue'],
  [W + 'app/api/puerta/paquete/route.ts', /  if \(!u && \(await cuentaDetenida[^\n]*\n/, '', LISTA],
  [W + 'app/api/puerta/escanear/route.ts', /  if \(!u && \(await cuentaDetenida[^\n]*\n/, '', LISTA],
  [W + 'app/api/puerta/escanear/route.ts', ', ...(ajena ? { ajena: true } : {})', '', LISTA],
  [PS, /    if \(\/puerta_cuenta\/[^\n]*\n/, '', 'a mitad de la subida'],
  [PZ + 'page.tsx', /  if \(!u && \(await cuentaDetenida[^\n]*\n/, '', APP],
  [PZ + 's/[sesion]/page.tsx', /  if \(!u && \(await cuentaDetenida[^\n]*\n/, '', APP],
  [EQ, "not cuenta_entra(f.user_id) as", 'false as', 've activo a un portero'],
  [PU, 's.ended_at is null and cuenta_entra(s.user_id) as activa', 's.ended_at is null as activa', 'da por abierta'],
  [PU, ' and cuenta_entra(f.user_id) and d.doors_at', ' and d.doors_at', 'se le avisa que hoy escanea'],
  [M, "'{evt}') end)", "'{evt}') end or staff is not null)", 'por un «or» suelto'],
  [PU, 'and (cuenta_entra(s.user_id) or exists', 'and (true or exists', 'el barrido cierra la puerta'],
  [PU, " and not cuenta_entra(s.user_id) as", ' and false as', 'o cuenta de más'],
  [PS, 'throw new Error("puerta_cuenta")', 'return { id: x.id, estado: "cerrada" }', 'tira lo que contó'],
  [EV, 'p.sinCuenta ? E2("Su cuenta', 'p.cambio ? E2("Su cuenta', ORG],
  [EV, 'x.sinCuenta ? E2("Su cuenta', 'x.revocable ? E2("Su cuenta', ORG],
  [PZ + 's/[sesion]/page.tsx', '({ ...x, sinCuenta: false, ', '({ ...x, ', 'otro portero se entera'],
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
