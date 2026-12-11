// Prueba al revés del guardián pedidosSoloConOrd (PERM, 11 dic): la página del panel carga pedidosHoy y pedidosLista solo con la parte «ord» (un miembro
// con solo {cat} recibía en Lo que vendes › Pedidos los pedidos del día con nombres y montos). Cada caso deshace el arreglo a propósito y el guardián
// debe fallar con SU mensaje. Se restaura cada archivo; al final, los guardianes vuelven a pasar.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'pedidosSoloConOrd';
const PG = 'apps/web/app/panel/[id]/[[...r]]/page.tsx', E = 'pruebas/e2e/pan-hoy.cjs', PX = 'apps/web/app/panel/Pedidos.tsx';
const casos = [
  // La página: cada carga con «ord»
  [PG, '    hoy: ord && (ruta.sec === "hoy" ||', '    hoy: (ruta.sec === "hoy" ||', 'pedidosHoy se carga sin «ord»'],
  [PG, '    lista: ord && ruta.sec === "cli" &&', '    lista: ruta.sec === "cli" &&', 'pedidosLista se carga sin «ord»'],
  [PG, '    hoy: ord && (ruta.sec === "hoy" ||', '    hoy: food || (ruta.sec === "hoy" ||', 'pedidosHoy se carga sin «ord»'],
  // Una llamada nueva, sin condición
  [PG, '  const ped: PedPanel | undefined = food ? {', '  const hoy2 = await pedidosHoy(d.id); void hoy2;\n  const ped: PedPanel | undefined = food ? {', 'pedidosHoy se carga sin «ord»'],
  // «ord» de dónde sale
  [PG, 'ord = acc.partes.includes("all") || acc.partes.includes("ord");', 'ord = acc.partes.length > 0;', '«ord» sale de acc.partes'],
  [PG, '  const tRsv = ruta.sec === "cli" && sp.t === "rsv";', '  const tRsv = ruta.sec === "cli" && sp.t === "rsv";\n  ord = true;', '«ord» se define una sola vez'],
  // Otro archivo que la llama (no solo su tipo)
  [PX, 'import type { AjustesPed, DetallePed, Fila as FilaPed, FilaHoy, FiltroPed, pedidosHoy, pedidosLista, TabHoy } from "@/lib/pedidos";', 'import type { AjustesPed, DetallePed, Fila as FilaPed, FilaHoy, FiltroPed, pedidosLista, TabHoy } from "@/lib/pedidos";\nimport { pedidosHoy } from "@/lib/pedidos";', 'pedidosHoy solo se llama desde la página del panel'],
  // La prueba sobre lo servido
  [E, "'{cat}', false)", "'{ord}', false)", "la prueba mira sobre lo servido que un miembro con solo '{cat}'"],
];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
for (const [f, a, b, msg] of casos) {
  total++;
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let L; try { L = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = L.find((x) => x.includes(msg));
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${path.basename(f)}: «${msg}»)${l ? ' → ' + l.trim().slice(0, 170) : L.length ? ' → otro mensaje: ' + L[0].trim().slice(0, 160) : ' → el guardián no falló'}`);
  if (l) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
