// Unidad de la lectura de un número escrito (ADM-10; apps/web/lib/dinero-comun.ts): lo que se lee, lo que se pregunta, lo que
// se rechaza con su frase ES/EN, las cajas y la confirmación de más de diez veces. Sin base ni navegador. node pruebas/unidad/numero-escrito.cjs
const { cargar } = require('../lib/ts-servidor.cjs');
const N = cargar('apps/web/lib/dinero-comun.ts'), M = cargar('apps/web/lib/margenes-calculo.ts');
let n = 0, mal = 0;
const ok = (x, m) => { n++; if (!x) { mal++; console.log('  ✗', m); } };
const pasa = (lee, t, v, o) => { const r = lee(t, o); ok(r.ok && r.v === v, `«${t}» → ${v} (dio ${JSON.stringify(r)})`); };
const no = (lee, t, re, o) => { const r = lee(t, o); ok(!r.ok && re.test(r.msg.es) && r.msg.en.length > 5 && r.msg.en !== r.msg.es, `«${t}» no pasa: ${re} (dio ${JSON.stringify(r)})`); };
const D = N.leerDinero, E = N.leerEntero, C3 = (t) => N.leerDecimal(t, { decimales: 3 });
// Dinero: coma o punto con 1 o 2 cifras = decimal; grupos de 3 = miles
for (const [t, v] of [['6,75', 675], ['12,5', 1250], ['1,5', 150], ['6.75', 675], ['12.50', 1250], ['1500', 150000], ['1,250', 125000], ['1,250.50', 125050], ['1.250,50', 125050], ['1.250,5', 125050], ['$1,500.50', 150050], [' 15 ', 1500], ['$ 15', 1500],
  ['0', 0], ['0.07', 7], ['0,07', 7], ['.5', 50], [',5', 50], ['5.', 500], ['5,', 500], ['1,234,567.89', 123456789], ['1.234.567,89', 123456789], ['1.250.000', 125000000], ['19.99', 1999], ['1,15', 115], ['1500,50', 150050], [15, 1500], [1.25, 125], [1250.5, 125050]]) pasa(D, t, v);
// Lo que se lee de dos maneras se pregunta
no(D, '1.250', /^¿1\.250 es 1\.25 o 1,250\? Escribe 1\.25 o 1250\.$/); no(D, '0,250', /^¿0,250 es 0\.25 o 250\?/); no(D, '15.005', /¿15\.005 es 15\.005 o 15,005\?/); no(D, '999.999', /^¿/); no(E, '1.250', /^¿/); no(C3, '1,250', /^¿1,250 es 1\.25 o 1,250\?/); no(N.leerDecimal, '1.250', /^¿/); no(N.leerDolares, '1.250', /^¿/);
for (const t of ['1,250.50.1', '1.250.50', '1,25,50', '12,50,000', '1,,500', '1..5', '.', ',', '1500,000', '0,250.50', '1,5000', '1.2,50', '1250.500,00']) no(D, t, /no se entiende|decimales como máximo/);
no(D, '1 500', /sin espacios/); no(D, '1500.005', /dos decimales/); no(D, '0.250', /dos decimales/); no(D, 1.234, /dos decimales/); no(D, '-5', /sin signo/); no(D, '+5', /sin signo/); no(D, '-6,75', /sin signo/);
for (const t of ['abc', '15 usd', '1e3', '٣', '15%', '0x10', '$', 'NaN', 'Infinity', '6,75 lb']) no(D, t, /./);
for (const t of ['', '   ', null, undefined, {}, [], true]) no(D, t, /Escribe el número/);
no(D, '99999999999999999', /demasiado grande/); no(D, '50,01', /\$0 a \$50/, { min: 0, max: 50 }); pasa(D, '50', 5000, { min: 0, max: 50 });
pasa(D, '-3,25', -325, { signo: true }); pasa(D, '−3', -300, { signo: true }); pasa(D, '-$1,500', -150000, { signo: true });
pasa(N.leerDolares, '45', 4500); pasa(N.leerDolares, '45,00', 4500); pasa(N.leerDolares, '15,900', 1590000); no(N.leerDolares, '45,50', /dólares enteros/);
pasa(D, '0.75', 75, N.LIM_NUM.carta); pasa(D, '1000', 100000, N.LIM_NUM.carta); no(D, '1000,01', /\$0\.01 a \$1,000/, N.LIM_NUM.carta); no(D, '0', /./, N.LIM_NUM.carta); pasa(D, '0', 0, N.LIM_NUM.cartaOpcion);
// Enteros y cantidades
pasa(E, '1,500', 1500); pasa(E, '1.250.000', 1250000); pasa(E, '30', 30); pasa(E, 8, 8); no(E, '1,5', /número entero/); no(E, '90.5', /número entero/); no(E, '5.', /número entero/); no(E, '1.5', /número entero/); no(E, '-5', /sin signo/); no(E, '$5', /solo el número/); no(E, '101', /de 1 a 100/, { min: 1, max: 100 });
pasa(N.leerDecimal, '1,5', 1.5); pasa(C3, '2.375', 2.375); pasa(C3, '1.250', 1.25); pasa(C3, '0,250', 0.25); pasa(C3, '6,75', 6.75); pasa(C3, '1,250.5', 1250.5); no(N.leerDecimal, '1,25', /un decimal/, { decimales: 1 }); pasa(N.leerDecimal, '-75.4737', -75.4737, { signo: true, decimales: 8 }); pasa(N.leerDecimal, '40,6069', 40.6069, { decimales: 8 });
pasa(N.leerPorcentaje, '8,25', 8.25); no(N.leerPorcentaje, '100.5', /de 0 a 100/);
// Los parientes pasan por la misma regla sin perder su severidad (signo, cero, tope)
for (const [t, v] of [['5.', 500], ['5,5', 550], ['1.250,75', 125075], ['$1,250.75', 125075], ['.5', 50], ['0', null], ['-5', null], ['1.250', null], ['5.001', null], ['1e3', null], ['5 dólares', null], ['1000000', 100000000], ['1000000.01', null]]) ok(N.centavosDeTexto(t) === v, `centavosDeTexto «${t}» → ${v} (dio ${N.centavosDeTexto(t)})`);
for (const [t, v] of [['8', 800], ['8,5', 850], ['8.5', 850], ['0', 0], ['5.', null], ['.5', null], ['-5', null], ['5,555', null], ['$4.99', null]]) ok(M.centesimasDeTexto(t) === v, `centesimasDeTexto «${t}» → ${v} (dio ${M.centesimasDeTexto(t)})`);
ok(M.centesimasDeTexto('$4,99', { dinero: true }) === 499, 'centesimasDeTexto «$4,99» en dinero');
for (const [t, v] of [['8.875', 8875], ['8,5', 8500], ['0', 0], ['8,875', null], ['-5', null], ['.5', null], ['', null], [5, null], [null, null]]) ok(N.milesimasDeTexto(t) === v, `milesimasDeTexto «${t}» → ${v} (dio ${N.milesimasDeTexto(t)})`);
ok(['0', '0.00', '$0.', '0,00'].every(N.esCeroTexto) && !['', '-0', '0.5', 'cero', '.'].some(N.esCeroTexto), 'esCeroTexto: solo un cero escrito');
// Nunca 0 ni multiplicado: lo que no se lee es NaN
ok(Number.isNaN(N.centavosDe('1.250', 0)) && N.centavosDe('', 0) === 0 && Number.isNaN(N.centavosDe('')) && N.enteroDe('8', 0) === 8, 'lo que no se lee es NaN, nunca 0; vacío, lo que se diga');
for (let c = 0; c <= 200000; c += 37) { const d = (c / 100).toFixed(2), miles = (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2 }), euro = miles.replace(/[.,]/g, (x) => (x === ',' ? '.' : ',')); if ([d, d.replace('.', ','), miles, euro, `$${miles}`].some((t) => N.centavosDe(t) !== c)) { ok(false, `ida y vuelta de ${c} centavos`); break; } if (c > 199950) ok(true); }
// Las cajas
const E2 = (es) => es; let visto = null;
for (const [a, b] of [['6,75', '6,75'], ['abc1,500.50usd', '1,500.50'], ['-3', '-3']]) { N.cajaDinero(E2, { k: 'P', val: '', cero: false, onChange: (v) => { visto = v; } }).onChange(a); ok(visto === b, `la caja deja «${b}» (dio «${visto}»)`); }
const cd = (val, o) => N.cajaDinero(E2, { k: 'P', val, cero: false, onChange() {}, ...o }).leido, cc = (val, o) => N.cajaCantidad(E2, { k: 'P', val, onChange() {}, ...o }).leido;
ok(cd('') === null && cd('6,75').t === 'Se lee $6.75' && cd('6,75').ok && cd('1,250').t === 'Se lee $1,250' && !cd('1.250').ok && /^¿1\.250/.test(cd('1.250').t) && !cd('45.5', { enteros: true }).ok, 'cajaDinero: vacío no dice nada; lo leído; qué corregir');
ok(cc('1,5', { suf: 'lb' }).t === 'Se lee 1.5 lb' && cc('90.5', { decimales: 0 }).ok === false && cc('1,200', { decimales: 0 }).t === 'Se lee 1,200', 'cajaCantidad: con su unidad y entera');
ok(!cd('0').ok && /mayor que cero/.test(cd('0').t) && cd('0', { cero: true }).ok && !cd('250', { max: 100 }).ok && /\$100 como máximo/.test(cd('250', { max: 100 }).t), 'el 0 se decide; el tope se dice, no se recorta'); no(D, '0,00', /mayor que cero/, { cero: false });
ok(N.textoDeCentavos(1250) === '12.50' && N.textoDeCentavos(4500) === '45' && N.textoDeCentavos(null) === '' && [0, 5, 1250, 125050].every((c) => N.centavosDe(N.textoDeCentavos(c)) === c), 'textoDeCentavos: el texto de partida se lee igual');
// Más de diez veces
const G = N.cambioGrande; ok(G(1250, 125000) && G(125000, 1250) && G(1250, 0) && G(1250, 12500) && G(12500, 1250) && !G(1250, 12499) && !G(null, 5) && !G(0, 5000) && !G(1250, 1300) && G(1250, 12501), 'cambioGrande: diez veces o más, arriba o abajo');
const p = N.pideConfirmar([{ campo: 'precio', antes: 1250, ahora: 125000 }, { campo: 'x', antes: 100, ahora: 110 }], null);
ok(p && p.ok === false && p.confirma.length === 1 && p.confirma[0].ahora === 125000 && p.mensaje.en !== p.mensaje.es, 'el servidor contesta con lo que hay que confirmar');
const L = [{ campo: 'precio', antes: 1250, ahora: 125000 }];
ok(N.pideConfirmar(L, p.confirma) === null, 'con esa confirmación, guarda');
ok(['si', true, [], {}, [null], [{ campo: 'precio', antes: 1250, ahora: 125001 }], [{ campo: 'precio', antes: 1300, ahora: 125000 }], [{ campo: 'otro', antes: 1250, ahora: 125000 }]].every((x) => N.pideConfirmar(L, x)), 'otra confirmación (otro monto, otro antes, otro campo) no vale');
// Un precio de tienda con centavos, y los centavos que ya leyó la pantalla
ok(N.centavosDe('15.50') === 1550 && N.centavosDe('15,50') === 1550 && N.leerDinero('15,50', N.LIM_NUM.plato).v === 1550, 'el precio de una tienda: 15.50 y 15,50 son 1550 centavos');
ok(N.leerCentavos(1550, N.LIM_NUM.boleto).v === 1550 && !N.leerCentavos(67500, N.LIM_NUM.boleto).ok && ['1550', 15.5, NaN, null].every((x) => !N.leerCentavos(x).ok), 'leerCentavos: enteros y dentro del tope, o se dice');
ok(N.leerDinero('2,50', N.LIM_NUM.propina).v === 250 && !N.leerDinero('250', N.LIM_NUM.propina).ok, 'la propina: «2,50» son $2.50 y $250 se rechaza, no se recorta a $100');
(async () => {
  const r = await N.noSiMal(['1.250', D]); ok(r && r.ok === false && /^Is 1\.250/.test(r.mensaje.en), 'noSiMal: el «no» con la forma de las acciones'); ok(N.noSiMal(['5', D]) === null, 'noSiMal deja pasar lo bien escrito');
  let estado = null; const manda = [], cp = (huella) => N.confirmaPrecio(E2, { estado, poner: (e) => { estado = e; }, huella });
  const accion = async (c) => { manda.push(c); return N.pideConfirmar(L, c) ?? { ok: true }; };
  const r1 = await cp('1250').con(accion); const b = cp('1250').bloques((f) => f());
  ok(r1.ok === false && manda[0] === null && b.length === 3 && b[1].items[0].v === '$12.50 → $1,250', `confirmaPrecio enseña el antes y el después (${JSON.stringify(b[1]?.items)})`);
  ok(cp('125').bloques(() => {}).length === 0, 'si se escribe otro monto, la confirmación de antes ya no se ve');
  b[2].items[0].onClick(); await new Promise((x) => setTimeout(x, 5));
  ok(manda.length === 2 && Array.isArray(manda[1]) && estado === null, '«Sí, guardar» manda la confirmación y limpia');
  const pide = [], dos = N.confirmaAlRepetir(), guarda = (ahora) => dos(async (c) => { pide.push(c); return N.pideConfirmar([{ campo: 'x', antes: 1500, ahora }], c) ?? { ok: true }; });
  ok(!(await guarda(150)).ok && !(await guarda(100)).ok && (await guarda(100)).ok && pide[0] === null, 'confirmaAlRepetir: el segundo «Guardar» confirma solo con el MISMO monto');
  await cp('1250').con(accion); cp('1250').bloques(() => {})[2].items[1].onClick(); ok(estado === null, '«Corregir» no guarda nada');
  console.log(`${n - mal}/${n} comprobaciones del número escrito`); process.exit(mal ? 1 : 0);
})();
