// Prueba al revés del guardián ayudaPorPlato (1 ene: el monto de cada plato lo calcula el servidor).
const W = 'apps/web', P = `${W}/lib/ayuda-platos.ts`, C = `${W}/lib/ayuda-platos-cuenta.ts`, M = 'packages/db/migrations/1513_ayuda_por_plato.sql';
const bien = require('../lib/alreves-casos.cjs')('ayudaPorPlato', [
  [P, 'const linea = String(y?.linea ?? "")', 'const monto = Number((y as { monto?: number }).monto), linea = String(y?.linea ?? "")', 'de la pantalla no se lee ninguno'],
  [P, 'SIN_MONTO.has(x.que) || l.pagado === null', 'l.pagado === null', 'sale de lo pagado por su línea'],
  [P, 'if (x.q > l.qty) return no(', 'if (false) return no(', 'hasta los que llevó'],
  [P, 'if (CON_FOTO.has(que) && !foto) return no(', 'if (false) return no(', 'piden foto'],
  [P, 'if (!o.abierta) return APAGADA();', '', 'apagado no se abre ninguna'],
  [P, "    await pasarLoDeAntes(c, o.biz, o.id);\n", '', 'los candados van en orden'],
  [P, "o.kind = 'order' and ${AYUDA_DE_HOY()} order by", "o.kind = 'order' order by", 'solo si la ayuda es suya'],
  [`${W}/lib/ayuda.ts`, 'if (p?.platos !== undefined) return', 'if (false) return', 'entra por pedirAyuda'],
  [C, 'if (L.reduce((a, l) => a + l.total, 0) !== P.sub) return null;', '', 'suma exacto lo pagado'],
  [M, 'if new.qty > l.qty then raise', 'if false then raise', 'más de los que llevó'],
  [M, "('comida.devolver_al_momento', false, true", "('comida.devolver_al_momento', true, true", 'apagados de fábrica'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
