// Al revés del guardián cobrosParaTodos (23 dic, IV): se inyecta cada defecto y el guardián tiene que caer con SU mensaje.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'cobrosParaTodos', L = 'apps/web/lib/', A = 'apps/web/app/panel/';
const casos = [
  // El fallo de POR-7: Belleza no cobra según la lista, o la puerta vuelve a mirar la categoría.
  [L + 'cobros-modulos.ts', '{ mod: "citas", cats: ["NEG-BELL"]', '{ mod: "citas", cats: ["NEG-NADA"]', 'citas.ts cobra con «citas» en NEG-BELL y la lista no lo tiene'],
  [L + 'cobros-modulos.ts', '{ mod: "rsv", cats: ["NEG-NOCHE"]', '{ mod: "svc", cats: ["NEG-NOCHE"]', 'noche-reservas.ts cobra con «rsv» en NEG-NOCHE'],
  [A + '[id]/[[...r]]/page.tsx', 'if (ruta.sec === "pay" && !ruta.sub && !d.cobro.aplica && !d.cobro.tiene) ruta.sub = "plan"', 'if (ruta.sec === "pay" && !ruta.sub && d.cat !== "NEG-FOOD") ruta.sub = "plan"', 'no según la categoría'],
  // Un motor nuevo que cobra y no está en la lista.
  [L + 'edu.ts', 'export ', 'const nuevo = () => pasarela.retener({});\nexport ', 'cobra o retiene una tarjeta y no está en la lista'],
  // El fallo de POR-6: el cliente ve un depósito que nadie cobra; el panel no lo dice.
  [L + 'fiestas-publico.ts', 'depositoVisible(', 'depositoCrudo(', 'anuncia un depósito sin mirar la cuenta de cobro'],
  [A + 'Fiestas.tsx', '...esperaCobro(', '...nada(', 'deja poner un depósito sin decir que espera la cuenta'],
  [L + 'cuenta-activa.ts', 'return !!pasarela.cuentaUsable(a);', 'return !!a;', 'habilitada y usable aquí'],
  [L + 'viajes.ts', 'no(...AHORA_PIDE, { tarjeta: true, precio: true })', 'no("Elige la tarjeta.", "Choose the card.", { tarjeta: true })', 'se queda sin dónde poner la tarjeta'],
  [L + 'onb/alta-sigue.ts', 'loQueCobra(b.cat, b.mods ?? [])', '[]', 'el alta ya no lleva a conectar la cuenta'],
  ['packages/db/migrations/1142_aviso_de_cuenta_de_cobro_para_todos.sql', "if cobra and coalesce((select p.deposit_cents", "if coalesce((select p.deposit_cents", 'sale de un negocio que no puede cobrarlo'],
  ['packages/db/migrations/1142_aviso_de_cuenta_de_cobro_para_todos.sql', 'stable security definer set search_path = public, pg_temp as $$', 'stable as $$', 'perdió «security definer»'],
  [L + 'inscripciones.ts', 'if (x.llama) { await', 'if (false) { await', 'sin mirar si ese lugar de Niños puede recibir'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), i = orig.indexOf(a);
  if (i < 0) { console.log(`  ✗ no está en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, f.endsWith('edu.ts') ? orig.slice(0, i) + b + orig.slice(i + a.length) : orig.split(a).join(b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
