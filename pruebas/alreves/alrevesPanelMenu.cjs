// Prueba al revés del guardián panelMenuPorPermiso (28 dic, LU): cada caso deshace una regla del menú del panel nuevo y el guardián debe fallar con SU mensaje.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const R = ENT.RAIZ, G = 'panelMenuPorPermiso';
const L = 'apps/web/lib/panel-menu.ts', P = 'apps/web/app/panel/[id]/[[...r]]/page.tsx', M = 'apps/web/app/panel/limpio/Marco.tsx', Q = 'packages/db/migrations/1460_panel_limpio.sql', B = 'apps/web/lib/panel.ts';
const casos = [
  [L, 'k: "cobros", g: "base", parte: "pay"', 'k: "cobros", g: "base", parte: "ord"', 'la entrada «cobros» no pide la parte'],
  [L, 'k: "clientes", g: "base", parte: "ord"', 'k: "clientes", g: "base", parte: null', 'la entrada «clientes» no pide la parte'],
  [L, 'parte: "team", a: "/pagina/equipo"', 'parte: "team", a: "/cobros"', 'la entrada «equipo» no pide la parte'],
  [L, '  { k: "clientes", g: "base"', '  { k: "caja", g: "base", parte: "ord", a: "/cobros", sale: () => true, orden: 14 },\n  { k: "clientes", g: "base"', 'una entrada que no está en la tabla aprobada'],
  [L, 'k: "eventos", mod: "eventos", parte: "evt"', 'k: "eventos", mod: "eventos", parte: "cat"', 'no pide la parte de su acción'],
  [L, '(e.parte === null || puedeParte(acc.partes, e.parte)) && e.sale(x, acc)', 'e.sale(x, acc)', 'el menú no se filtra por la parte'],
  [L, 'puedeParte(acc.partes, f.parte) && f.aplica(x)', 'f.aplica(x)', 'manda funciones de una parte que la persona no tiene'],
  [L, '.filter((p) => puedeParte(acc.partes, PERMISO_PARTE[p]))', '', 'se cuentan cosas de una parte'],
  [L, 'puedeParte(acc.partes, "msg") ? qAcceso', 'true ? qAcceso', 'los mensajes sin leer se cuentan sin la parte'],
  [L, 'funciones: funciones(acc, x), volver: !acc.soloVer };\n}', 'funciones: funciones(acc, x), volver: !acc.soloVer, partes: acc.partes };\n}', 'viaja algo más que claves'],
  [M, 'export default function', 'export const mio = (d: { kind: string }) => d.kind === "owner";\nexport default function', 'decide el menú por su cuenta'],
  [L, 'if (!acc.soloVer) {', 'if (acc) {', 'la vista del equipo pide los números'],
  [L, '  if (acc.soloVer) return "/pagina";\n', '', 'la vista del equipo no entra a la página'],
  [L, '!acc.soloVer && PARTES_FUNCION', 'PARTES_FUNCION', 'se abre en la vista del equipo'],
  [L, '  if (!mueveFunciones(acc)) return [];\n', '', 'las funciones viajan a quien no puede moverlas'],
  [P, 'if (agregar && !mueveFunciones(acc)) redirect(', 'if (agregar && equipo) redirect(', '/agregar se abre sin poder mover'],
  [Q, "('panel.limpio', false,", "('panel.limpio', true,", 'no nace apagado'],
  [P, 'const lim2 = lim ? {', 'const lim2 = d ? {', 'se arma con el interruptor apagado'],
  [L, '(x ? suyas(acc, x) : []).reduce', '(x ? [...ENTRADAS] : []).reduce', 'el aterrizaje no sale de la misma lista'],
  [B, 'if (await panelLimpio()) return', 'if (false) return', 'el aterrizaje no usa la lista del menú'],
  [P, 'if (raiz) redirect(`/panel/${acc.negocio.id}${await primeraSeccion(acc)}${resto()}`);', 'if (raiz) redirect(`/panel/${acc.negocio.id}/hoy${resto()}`);', 'la raíz del panel no va a la primera entrada'],
  ['packages/ui/src/panel/Limpio.tsx', 'if (!toqueDeRebote(e, fila)) a.onClick?.();', 'a.onClick?.();', 'no descarta el toque que cae en la fila de otra persona'],
  ['packages/ui/src/panel/Limpio.tsx', 'fila !== undefined ? <BotonDeFila key={i} a={a} fila={fila} /> : ', '', 'no descarta el toque que cae en la fila de otra persona'],
  ['apps/web/app/panel/limpio/Pedidos.tsx', '? x.va : null });', '? x.va : null, a: reqRow(c, x).acts?.[0] });', 'trae un botón suelto'],
  ['apps/web/lib/vendido-hoy.ts', ' and ${SUYO})', ')', 'no mira de quién era'],
  ['apps/web/lib/vendido-hoy.ts', '<= ${HASTA}) and ${SUYO})', '<= ${HASTA} and ${SUYO}))', 'no mira de quién era'],
  ['apps/web/lib/vendido-hoy.ts', 'operacion_de_dueno_anterior($1, o.id), true)', 'operacion_de_dueno_anterior($1, o.id), false)', 'cuenta lo de un dueño anterior'],
  ['apps/web/lib/cobros.ts', 'return soloLectura() ? null : (await import("./vendido-hoy")).semanaPasadaHoy(negocio);', 'return (await import("./vendido-hoy")).semanaPasadaHoy(negocio);', 'sale en la vista del equipo'],
  ['apps/web/app/panel/[id]/[[...r]]/page.tsx', '!ruta.sub && ord && vendido != null ? await import', '!ruta.sub ? await import', 'se lee sin «Hoy y pedidos»'],
  ['packages/ui/src/panel/Bloques.tsx', '  if (enCurso) { if (margen) filasOcupadas(false); return true; }\n', '', 'siguen respondiendo'],
  ['apps/web/app/panel/Panel.tsx', '      filasOcupadas(true);', '      ', 'no detiene los botones de fila'],
  ['apps/web/app/panel/Panel.tsx', 'filasOcupadas(pending); return', 'return', 'no detiene los botones de fila'],
];
let bien = 0;
const correr = () => { try { execFileSync('node', ['guardianes/run.mjs', '--solo', G], { cwd: R, stdio: 'pipe' }); return []; } catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); } };
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let S; try { S = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = S.find((x) => x.includes(msg)); if (l) bien++;
  console.log(`  ${l ? '✓' : '✗'} «${msg}»${l ? '' : S.length ? ` → otro mensaje: ${S[0].trim().slice(0, 160)}` : ' → el guardián no falló'}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
