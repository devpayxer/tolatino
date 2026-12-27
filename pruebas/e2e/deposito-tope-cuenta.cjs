// 23 dic (Hogar) · La cuenta de lo que se puede cobrar o retener antes de terminar (apps/web/lib/deposito-tope-comun.ts), sin base ni servidor.
//   1. Los ejemplos con números, a los dos lados del monto. 2. Las reglas de dos estados, con y sin «la retención cuenta». 3. Lo que siempre se cumple, con 20,000 casos al azar.
// Uso: node pruebas/e2e/deposito-tope-cuenta.cjs
const { cargar } = require('../lib/ts-servidor.cjs');
const { topeAntes } = cargar('apps/web/lib/deposito-tope-comun.ts', { './estados': cargar('apps/web/lib/estados.ts', {}) });
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const PA = { over: 100000, num: 1, den: 3, cuenta: true };
const es = (e, s, m) => { const r = topeAntes(e); const mal = Object.keys(s).filter((k) => r[k] !== s[k]); ok(!mal.length, m + (mal.length ? ` · salió ${JSON.stringify(r)}` : '')); };

es({ total: 300000, deposito: 50000, retenido: 0, reglas: [PA] }, { tope: 100000, sobra: 0, soltar: false, retener: 50000, alTerminar: 200000 }, '$3,000 con $500 de depósito: se retienen $500 y $2,000 al terminar');
es({ total: 120000, deposito: 60000, retenido: 0, reglas: [PA] }, { tope: 40000, sobra: 20000, retener: 0, alTerminar: 80000 }, '$1,200 con $600 de depósito: vuelven $200 y $800 al terminar');
es({ total: 100000, deposito: 60000, retenido: 0, reglas: [PA] }, { tope: null, sobra: 0, retener: 40000, alTerminar: 0 }, 'justo $1,000: la regla no toca');
es({ total: 100001, deposito: 0, retenido: 0, reglas: [PA] }, { tope: 33333, retener: 33333, alTerminar: 66668 }, '$1,000.01: ya toca, y el tercio va hacia abajo');
es({ total: 110000, deposito: 0, retenido: 90000, reglas: [PA] }, { soltar: true, retener: 36666, alTerminar: 73334 }, '«Algo más» de $900 a $1,100: se sueltan $900 y se retienen $366.66');
es({ total: 180000, deposito: 40000, retenido: 0, reglas: [PA] }, { tope: 60000, retener: 20000, alTerminar: 120000 }, 'con $200 en camino el depósito vivo es $400: se retienen $200 más');
es({ total: 300000, deposito: 30000, retenido: 0, reglas: 'cero' }, { sobra: 0, soltar: false, retener: 0, alTerminar: 270000 }, 'estado sin regla: nada nuevo, y el depósito se queda');
es({ total: 330000, deposito: 60000, retenido: 240000, reglas: [PA], viejo: true }, { sobra: 0, soltar: false, retener: 0, alTerminar: 30000 }, 'aprobada antes: no se devuelve ni se suelta, y no se retiene más');
es({ total: 300000, deposito: 50000, retenido: 0, reglas: [] }, { tope: null, sobra: 0, retener: 250000, alTerminar: 0 }, 'sin reglas (Auto): como siempre');
es({ total: 300000, deposito: 50000, retenido: 0, reglas: [{ ...PA, cuenta: false }] }, { tope: 100000, sobra: 0, retener: 250000, alTerminar: 0 }, 'estado donde la retención no cuenta: se retiene todo');
es({ total: 300000, deposito: 120000, retenido: 0, reglas: [PA, { over: 0, num: 1, den: 2, cuenta: false }] }, { tope: 100000, sobra: 20000, retener: 0, alTerminar: 200000 }, 'dos estados con banderas distintas: manda la más estricta de cada cosa');
es({ total: 300000, deposito: 0, retenido: 0, reglas: [{ ...PA, cuenta: false }, { over: 0, num: 1, den: 2, cuenta: true }] }, { tope: 100000, retener: 150000, alTerminar: 150000 }, 'la retención solo cuenta contra el estado que la cuenta');
es({ total: 0, deposito: 5000, retenido: 0, reglas: [PA] }, { sobra: 0, retener: 0, alTerminar: 0 }, 'nada aprobado y sin costo: no se retiene');
for (const x of [-1, 1.5, NaN, Infinity]) { let e = null; try { topeAntes({ total: x, deposito: 0, retenido: 0, reglas: [PA] }); } catch (y) { e = y; } ok(e instanceof RangeError, `${x} no es un monto`); }

let s = 7; const az = (k) => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % k; }; let casos = 0, sueltan = 0, sobran = 0;
for (let i = 0; i < 20000; i++) {
  const reglas = Array.from({ length: az(3) }, () => { const den = 1 + az(5); return { over: az(4) * 50000, num: az(den + 1), den, cuenta: !!az(2) }; });
  const e = { total: az(500000), deposito: az(200000), retenido: az(300000), reglas, viejo: !az(5) }, r = topeAntes(e);
  const D = e.deposito - r.sobra, R = (r.soltar ? 0 : e.retenido) + r.retener, mal = (m) => { throw new Error(`ASSERT ${m}: ${JSON.stringify({ e, r })}`); };
  if (r.retener < 0 || r.sobra < 0 || r.alTerminar < 0 || D < 0) mal('un monto negativo');
  for (const t of reglas) if (e.total > t.over && !e.viejo) { const max = Math.floor(e.total * t.num / t.den); if (D > max) mal('el depósito pasa del tope'); if (t.cuenta && D + R > max) mal('depósito y retención pasan del tope'); }
  if (e.viejo && (r.sobra || r.soltar)) mal('una vieja devuelve o suelta');
  if (r.retener > 0 && D + R > e.total) mal('se retiene más que el total');
  if (D + R <= e.total && D + R + r.alTerminar !== e.total) mal('lo cobrado, lo retenido y lo del final no suman el total');
  casos++; sueltan += r.soltar; sobran += r.sobra > 0;
}
ok(casos === 20000 && sueltan > 500 && sobran > 500, `20,000 casos: nunca pasa del tope y siempre suma el total (${sueltan} sueltan, ${sobran} devuelven)`);
console.log(`deposito-tope-cuenta ✓ (${n})`);
