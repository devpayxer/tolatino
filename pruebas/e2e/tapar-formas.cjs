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

const { SI, NO } = require('../lib/casos-tapado.cjs');
for (const [t, fuera] of SI) { const r = tapar(t); ok(r.tapado && r.texto.includes(TAPADO) && !r.texto.includes(fuera), `tapa «${t.replace(/\s+/g, ' ')}» → «${r.texto.replace(/\s+/g, ' ')}»`); }

for (const t of NO) { const r = tapar(t); ok(!r.tapado && r.texto === t, `no toca «${t}»${r.tapado ? ` (dio «${r.texto}»)` : ''}`); }

// Dos veces lo mismo; dentro de una frase larga; y los datos de la cuenta (un número suelto en su campo no es un código).
ok(SI.every(([t]) => { const u = tapar(t).texto; return !tapar(u).tapado; }), 'taparlo dos veces da lo mismo');
{ const largo = SI.filter(([t]) => !/^[\s\d]+\.?\s*$|^[^\p{L}\d]*\d{3}[ -]?\d{3}[^\p{L}\d]*$/u.test(t)).map(([t, f]) => [`Hola, buenas tardes. ${t}\nGracias, quedo pendiente.`, f]); const pasan = largo.filter(([t, f]) => tapar(t).texto.includes(f)); ok(!pasan.length, `dentro de un mensaje largo también (${pasan.map(([t]) => t.split('\n')[0]).join(' | ')})`); }
{ const d = taparDato({ numero: '482913', nota: 'mi social es 123456789', l: [{ x: 'cvv 123' }], n: 5, z: null }); ok(d.numero === '482913' && !d.nota.includes('123456789') && d.l[0].x === `cvv ${TAPADO}` && d.n === 5 && d.z === null, 'taparDato entra en objetos y listas, sin tocar un número de operación en su campo'); }
for (const [q, t] of [['cifras', '1 '.repeat(8000)], ['guiones', '1-'.repeat(8000)], ['letras', 'a'.repeat(16000)], ['palabras', 'contraseña nueva '.repeat(900)], ['códigos', 'código 12 '.repeat(1600)], ['espacios', `cuenta${' '.repeat(15000)}1`], ['social', 'mi social '.repeat(1600)]]) {
  // El menor de tres: mide el texto, no lo cargada que esté la máquina.
  const ms = Math.min(...[1, 2, 3].map(() => { const t0 = process.hrtime.bigint(); tapar(t); return Number(process.hrtime.bigint() - t0) / 1e6; })); ok(ms < 250, `16 KB de ${q}: ${ms.toFixed(0)} ms`);
}
// La base: rechaza lo claro aunque nadie llame a tapar(), y nunca lo que tapar() ya limpió ni lo que no se tapa.
const lit = (t) => `'${t.replace(/'/g, "''")}'`;
const base = (l) => sql(`select string_agg(x, ' ¦ ') from unnest(array[${l.map(lit).join(',')}]::text[]) x where texto_con_secretos(x)`);
const faltan = sql(`select coalesce(string_agg(replace(x, chr(10), '⏎'), ' ¦ '), '') from unnest(array[${SI.map(([t]) => lit(t)).join(',')}]::text[]) x where not texto_con_secretos(x)`);
ok(!faltan, `la base rechaza por su cuenta las ${SI.length} formas de la lista${faltan ? ` (deja pasar: ${faltan})` : ''}`);
ok(base(SI.map(([t]) => tapar(t).texto)) === '', 'la base no rechaza nada que tapar() ya limpió');
ok(base(NO.map((t) => tapar(t).texto)) === '' && base(NO) === '', `la base no rechaza lo que no se tapa (${base(NO)})`);
// Miles de combinaciones (siempre las mismas): lo que tapar() deja, la base lo acepta. Si no, el mensaje de la persona se perdería. Una de cada 9, para que tarde poco.
{ const { COMBINADOS } = require('../lib/tapado-combinado.cjs'), l = [...new Set(COMBINADOS.filter((_, i) => i % 9 === 4).map((t) => tapar(t).texto))];
  const no = JSON.parse(sql(`select coalesce(json_agg(x), '[]') from json_array_elements_text($comb$${JSON.stringify(l)}$comb$) x where texto_con_secretos(x)`));
  ok(l.length > 10000 && !no.length, `la base acepta lo que tapar() deja en ${l.length} combinaciones (rechaza ${no.length}: ${no.slice(0, 5).join(' ¦ ')})`); }
console.log(`\n${bien} bien · ${mal} mal`);
process.exit(mal ? 1 : 0);
