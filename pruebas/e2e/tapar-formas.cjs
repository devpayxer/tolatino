// 23 dic · Seguridad · S-53 · Las formas de un dato que nunca se guarda ni sale (ES/EN) contra el tapar() REAL (apps/web/lib/compa/tapar.ts), lo que NO se
// tapa (teléfonos, precios, pedidos, códigos postales), que taparlo dos veces dé lo mismo, que no se demore y que la base (texto_con_secretos) no rechace
// nada que tapar() ya limpió. Sin servidor; la base solo para la última parte.
const { cargar } = require('../lib/ts-servidor.cjs');
const ENT = require('../lib/entorno.cjs');
const { execFileSync } = require('child_process');
const sql = (q) => execFileSync('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-At', '-v', 'ON_ERROR_STOP=1'], { input: q }).toString().trim();
const { tapar, taparDato, TAPADO } = cargar('apps/web/lib/compa/tapar.ts');
let bien = 0, mal = 0;
const ok = (c, m) => { if (c) { bien++; console.log('✓', m); } else { mal++; console.log('✗', m); } };

// [texto, lo que no puede quedar]
const SI = [
  // Seguro social / ITIN
  ['123-45-6789', '6789'], ['123 45 6789', '6789'], ['123.45.6789', '6789'], ['123–45–6789', '6789'], ['123 - 45 - 6789', '6789'], ['123/45/6789', '6789'], ['123,45,6789', '6789'],
  ['123456789', '123456789'], ['mi social es 123456789', '123456789'], ['my ssn is 123456789.', '123456789'], ['SSN:123456789', '123456789'], ['ssn#123456789', '123456789'], ['SSN-123456789', '123456789'],
  ['mi seguro social: 123 456 789', '789'], ['1 2 3 4 5 6 7 8 9', '7 8 9'], ['el itin de mi esposa, 912-70-1234', '1234'], ['ITIN 912701234', '912701234'], ['mi seguro social es 12345-6789', '6789'],
  ['social security number 123456789 and my name is Ana', '123456789'], ['los últimos 4 de mi social son 6789', '6789'], ['last four of my social: 6789', '6789'], ['6789 son los últimos de mi social', '6789'],
  ['１２３４５６７８９', '456'], ['123\u200B45\u200B6789', '6789'], ['tengo 2 hijos y el 123456789 de uno', '123456789'], ['número de seguro social 123456789', '123456789'],
  // Número A y recibo de inmigración
  ['A123456789', '123456789'], ['A-123456789', '123456789'], ['A 123456789', '123456789'], ['A 123 456 789', '456'], ['A-123-456-789', '456'], ['A# 123456789', '123456789'], ['A#123-456-789', '456'], ['a123456789', '123456789'],
  ['a-12345678', '12345678'], ['A12345678', '12345678'], ['A1234567', '1234567'], ['my alien number is 123 456 789', '456'], ['mi número de extranjero es 12345678', '12345678'], ['alien registration number: 12345678', '12345678'],
  ['el recibo IOE0912345678', '0912345678'], ['EAC 21 900 12345', '12345'],
  // Códigos de verificación
  ['el código es 482913', '482913'], ['código 482913', '482913'], ['código: 482 913', '913'], ['mi código de verificación que me llegó por mensaje es 482913', '482913'], ['me llegó un código, ¿qué hago? 482913', '482913'],
  ['482913 es mi código', '482913'], ['482913 es el código que me mandaron', '482913'], ['482-913 is the code', '913'], ['The verification code they sent me was 482913', '482913'], ['your code to log in: 4829', '4829'], ['4829 is my code', '4829'],
  ['me mandaron 482913 y dice que es el código para entrar', '482913'], ['G-482913', '482913'], ['482913', '482913'], [' 482 913. ', '913'], ['code\n482913', '482913'], ['código #482913', '482913'], ['4 8 2 9 1 3 es el código', '9 1 3'],
  ['el pin que me llegó es 4829', '4829'], ['otp 48291377', '48291377'], ['I got a code by text and it says 48291', '48291'], ['verificación 482913', '482913'], ['mi código de entrada es 2026', '2026'],
  // Tarjeta y su código
  ['4242 4242 4242 4242', '4242'], ['4242424242424242', '4242'], ['4242.4242.4242.4242', '4242'], ['4242–4242–4242–4242', '4242'], ['4242  4242  4242  4242', '4242'], ['4242 4242 4242 4242 12/28 123', '123'],
  ['pedido 1368, 4242 4242 4242 4242', '4242'], ['3782 822463 10005', '10005'], ['4242 4242 4242 4243', '4243'], ['4242 4242 4242 4242 1228', '4242'], ['cvv 123', '123'], ['cvv es el 123', '123'], ['el código de seguridad de mi tarjeta es 123', '123'],
  ['los tres números de atrás son 123', '123'], ['the 3 digits on the back 123', '123'], ['123 es el cvv', '123'], ['security code on the card is 1234', '1234'],
  // Contraseñas y cuentas
  ['mi contraseña es Gato2025', 'Gato2025'], ['mi contraseña nueva es Gato2025', 'Gato2025'], ['my password for the app is Gato2025!', 'Gato2025'], ['Gato2025 es mi contraseña', 'Gato2025'], ['password: Gato2025', 'Gato2025'],
  ['routing 021000021', '021000021'], ['cuenta 000123456789', '123456789'], ['mi cuenta de banco es la 1234567890123', '1234567890123'], ['my checking account number is 1234 5678 9012', '9012'], ['021000021', '021000021'],
  ['mi tarjeta es 4242 4242 4242 4243', '4242 4243'],
];
for (const [t, fuera] of SI) { const r = tapar(t); ok(r.tapado && r.texto.includes(TAPADO) && !r.texto.includes(fuera), `tapa «${t.replace(/\s+/g, ' ')}» → «${r.texto.replace(/\s+/g, ' ')}»`); }

const NO = [
  'Mi teléfono nuevo es 570-555-0199', '5705550199', '(570) 555-0199', '570 555 0199', '570.555.0199', '+1 570 555 0199', '1-570-555-0199', 'llámame al 5705550199 o al 570-555-0198', 'LLAMA A 5705550199', 'LLAMAR A 570 555 0199',
  'my phone is 5705550199, thanks', '+51 987654321', '+593 987 654 321', 'mi teléfono en Perú es 987654321', 'cambié de número: antes 570-555-0199 y ahora 272-555-0142', '570-555-0199 570-555-0142', 'el código que pido no llega al 570-555-0199',
  'no me llega el código al 5705550199', 'I never got the code at (570) 555-0199', 'perdí el acceso a mi cuenta, mi teléfono es 570-555-0199', 'mi cuenta no abre, llámenme al 5705550199',
  'Pedido #1368 de $85', 'pedido 1368', 'mi pedido es el 123456', 'order 482913 never arrived', 'TK-5201', 'CP-6101', 'C-4801', 'H-5001', 'el código no sirve y mi pedido es el 1368', 'caso TK-482913', 'factura 123456789', 'tracking 123456789', 'pedido #123456789',
  '$1,250.00', '$45', 'me cobraron $1500 y eran $150', '120 150 180', '1500 dólares', 'cuesta 1200 pesos', '$123456789', 'el total fue 85.50 más 6% de impuesto',
  'código postal 18201', 'mi zip code 18201', 'zip code: 18201', 'Hazleton PA 18201-1234', 'area code 570', 'código de descuento 2026', 'promo code 1234', 'código de recogida 4821', '¿dónde está el código de mi pedido 1368?',
  '123 N Wyoming St, Apt 4567', '10/12/2026 a las 7:30', '2026-12-23', 'el 23 de diciembre de 2026', 'abrimos de 9 a 5', 'nos vemos a las 1030', '¿piden seguro social? somos 4 adultos', 'no piden seguro social desde 2019', 'the code expired in 2025',
  'no me llega el código', 'Te mandamos un código de 6 dígitos que vence en 10 minutos', 'I did not get the code', 'llevo 3 días esperando el código', 'evento social 2026', 'Boleto TL-ABC-2345', 'Toyota Corolla 2018, 125000 millas',
  'mis pedidos 1001 1002 1003 1004', 'Precios: 1200 1500 1800 2000', 'los paquetes son 3000 3500 4000 4500', 'años 2023 2024 2025 2026', '+52 1 55 1234 5678', 'ref 123456789', 'folio: 123456789', 'número de confirmación 123456789',
  'el código de la puerta es 4821', 'the gate code is 4821', 'olvidé mi contraseña para entrar', 'la clave del wifi no sirve',
];
for (const t of NO) { const r = tapar(t); ok(!r.tapado && r.texto === t, `no toca «${t}»${r.tapado ? ` (dio «${r.texto}»)` : ''}`); }

// Dos veces lo mismo; dentro de una frase larga; y los datos de la cuenta (un número suelto en su campo no es un código).
ok(SI.every(([t]) => { const u = tapar(t).texto; return !tapar(u).tapado; }), 'taparlo dos veces da lo mismo');
{ const largo = SI.filter(([t]) => !/^[\s\d]+\.?\s*$/.test(t)).map(([t, f]) => [`Hola, buenas tardes. ${t}\nGracias, quedo pendiente.`, f]); const pasan = largo.filter(([t, f]) => tapar(t).texto.includes(f)); ok(!pasan.length, `dentro de un mensaje largo también (${pasan.map(([t]) => t.split('\n')[0]).join(' | ')})`); }
{ const d = taparDato({ numero: '482913', nota: 'mi social es 123456789', l: [{ x: 'cvv 123' }], n: 5, z: null }); ok(d.numero === '482913' && !d.nota.includes('123456789') && d.l[0].x === `cvv ${TAPADO}` && d.n === 5 && d.z === null, 'taparDato entra en objetos y listas, sin tocar un número de operación en su campo'); }
for (const [q, t] of [['cifras', '1 '.repeat(8000)], ['guiones', '1-'.repeat(8000)], ['letras', 'a'.repeat(16000)], ['palabras', 'contraseña nueva '.repeat(900)], ['códigos', 'código 12 '.repeat(1600)], ['espacios', `cuenta${' '.repeat(15000)}1`], ['social', 'mi social '.repeat(1600)]]) {
  // El menor de tres: mide el texto, no lo cargada que esté la máquina.
  const ms = Math.min(...[1, 2, 3].map(() => { const t0 = process.hrtime.bigint(); tapar(t); return Number(process.hrtime.bigint() - t0) / 1e6; })); ok(ms < 250, `16 KB de ${q}: ${ms.toFixed(0)} ms`);
}
// La base: rechaza lo claro aunque nadie llame a tapar(), y nunca lo que tapar() ya limpió ni lo que no se tapa.
const lit = (t) => `'${t.replace(/'/g, "''")}'`;
const base = (l) => sql(`select string_agg(x, ' ¦ ') from unnest(array[${l.map(lit).join(',')}]::text[]) x where texto_con_secretos(x)`);
const CLARO = ['123-45-6789', '123 45 6789', '123.45.6789', '123–45–6789', 'mi social es 123456789', 'ssn 123456789', '4242 4242 4242 4242 12/28 123', '4242.4242.4242.4242', '4242 4242 4242 4242'];
ok(sql(`select count(*) from unnest(array[${CLARO.map(lit).join(',')}]::text[]) x where not texto_con_secretos(x)`) === '0', 'la base rechaza por su cuenta el seguro social y la tarjeta en sus formas claras');
ok(base(SI.map(([t]) => tapar(t).texto)) === '', 'la base no rechaza nada que tapar() ya limpió');
ok(base(NO) === '', `la base no rechaza lo que no se tapa (${base(NO)})`);
console.log(`\n${bien} bien · ${mal} mal`);
process.exit(mal ? 1 : 0);
