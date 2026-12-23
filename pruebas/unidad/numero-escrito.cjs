// Unidad de apps/web/lib/numero-escrito.ts (23 dic, ADM-10): lo que pasa, lo que se rechaza con su frase ES/EN y lo que se deja en la caja. Sin base ni navegador.
// node pruebas/unidad/numero-escrito.cjs
const { cargar } = require('../lib/ts-servidor.cjs');
const N = cargar('apps/web/lib/numero-escrito.ts');
let n = 0, mal = 0;
const ok = (x, m) => { n++; if (!x) { mal++; console.log('  ✗', m); } };
const pasa = (lee, t, v, o) => { const r = lee(t, o); ok(r.ok && r.v === v, `«${t}» → ${v} (dio ${JSON.stringify(r)})`); };
const no = (lee, t, re, o) => { const r = lee(t, o); ok(!r.ok && re.test(r.msg.es) && r.msg.en.length > 5 && r.msg.en !== r.msg.es, `«${t}» se rechaza con ${re} (dio ${JSON.stringify(r)})`); };
const D = N.leerDinero, E = N.leerEntero;
for (const [t, v] of [['1500', 150000], ['1,500', 150000], ['1,500.50', 150050], ['$1,500.50', 150050], [' 15 ', 1500], ['$ 15', 1500], ['1.5', 150], ['12.50', 1250], ['0', 0], ['0.07', 7], ['.5', 50], ['5.', 500], ['1,234,567.89', 123456789], ['19.99', 1999], ['1.15', 115], [15, 1500]]) pasa(D, t, v);
for (const t of ['1,5', '12,5', '12,50', '1.500,00', '1,50', '15,00', '0,500', '1,5000', '1500,000', ',5', '1,,500']) no(D, t, /con punto, sin coma: 1\.5/);
no(D, '1 500', /sin espacios/); no(D, '15.005', /dos decimales/); no(D, '1.500.00', /un solo punto/); no(D, '.', /un solo punto/); no(D, '-5', /sin signo/); no(D, '+5', /sin signo/);
for (const t of ['abc', '15 usd', '1e3', '٣', '15%', '0x10', '$', 'NaN', 'Infinity']) no(D, t, /./);
for (const t of ['', '   ', null, undefined, {}, [], true]) no(D, t, /Escribe el número/);
no(D, '99999999999999999', /demasiado grande/); no(D, '50.01', /\$0 a \$50/, { min: 0, max: 50 }); pasa(D, '50', 5000, { min: 0, max: 50 });
pasa(D, '-3.25', -325, { signo: true }); pasa(D, '−3', -300, { signo: true }); pasa(D, '-$1,500', -150000, { signo: true }); pasa(D, '+2', 200, { signo: true });
pasa(N.leerDolares, '45', 4500); pasa(N.leerDolares, '45.00', 4500); pasa(N.leerDolares, '15,900', 1590000); no(N.leerDolares, '45.50', /dólares enteros/); no(N.leerDolares, '12,5', /sin coma/);
pasa(E, '1,500', 1500); pasa(E, '30', 30); pasa(E, '007', 7); no(E, '1,5', /número entero/); no(E, '12,5', /número entero/); no(E, '1.5', /número entero/); no(E, '-2', /sin signo/); no(E, '$5', /solo el número/); no(E, '101', /de 1 a 100/, { min: 1, max: 100 });
pasa(N.leerDecimal, '1.5', 1.5); pasa(N.leerDecimal, '2.375', 2.375, { decimales: 3 }); no(N.leerDecimal, '1,5', /sin coma/); no(N.leerDecimal, '1.25', /un decimal/, { decimales: 1 }); pasa(N.leerDecimal, '-75.4737', -75.4737, { signo: true, decimales: 8 });
pasa(N.leerPorcentaje, '8.25', 8.25); no(N.leerPorcentaje, '100.5', /de 0 a 100/); no(N.leerPorcentaje, '8,25', /sin coma/);
// La caja: se van las letras; la coma y el punto se quedan (la clase: «1,5» nunca vuelve como «15»)
for (const [a, b] of [['1,5', '1,5'], ['12.50', '12.50'], ['abc1,500.50usd', '1,500.50'], ['-3', '-3']]) ok(N.tecleo(a) === b, `tecleo(«${a}») = «${b}» (dio «${N.tecleo(a)}»)`);
const E2 = (es) => es;
ok(N.malEscrito(E2, '', D) === undefined && N.malEscrito(E2, '15', D) === undefined && /sin coma/.test(N.malEscrito(E2, '1,5', D)), 'malEscrito: vacío y bien no dicen nada; «1,5» sí');
ok(Number.isNaN(N.centavosDe('1,5', 0)) && N.centavosDe('', 0) === 0 && Number.isNaN(N.centavosDe('')) && N.enteroDe('8', 0) === 8, 'mal escrito da NaN, nunca 0; vacío da lo que se diga');
ok(N.primerMal(['', D], ['5', D]) === null && /sin coma/.test(N.primerMal(['5', D], ['1,5', D]).es), 'primerMal: la primera frase');
ok(N.noSiMal(['5', D]) === null, 'noSiMal deja pasar lo bien escrito');
(async () => {
  const r = await N.noSiMal(['12,50', D]); ok(r && r.ok === false && /not a comma/.test(r.mensaje.en), 'noSiMal: el «no» con la forma de las acciones');
  console.log(`${n - mal}/${n} comprobaciones del número escrito`); process.exit(mal ? 1 : 0);
})();
