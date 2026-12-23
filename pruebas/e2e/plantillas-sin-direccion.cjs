// 20 dic (cierre corto de Auto, decisión CT · migración 0496) · Lo que se COTIZA o se pregunta como pieza en Auto no pide lugares exactos. Una
// cotización o una pieza va a hasta 3 negocios y todos leen las respuestas antes de que la persona elija: las preguntas de plantilla de esas
// subcategorías (perfil con cta 'cotizar' o 'piezas') piden ciudades, nunca direcciones. Sin pantalla; solo lee la base (no crea ni cambia nada):
//   1. Ninguna plantilla viva de Auto con perfil 'cotizar' o 'piezas' tiene una pregunta que pida un lugar exacto, en ES ni en EN (PATRON abajo).
//      El patrón se prueba antes contra los textos que la 0496 reemplazó: si no los reconociera, la prueba no comprobaría nada.
//   2. Las plantillas que cambiaron la 0496 y la 0499 tienen el número de preguntas de la carga inicial (0485) o 0 (la 0499 vacía listas enteras,
//      cambio 11 de docs/diseno/plan/auto-c2b.md: vaciar una lista entera o cambiar el texto en su posición no corre ninguna respuesta), nunca otro
//      número; si tienen preguntas, cada pregunta reemplazada sigue en su misma posición: pide la ciudad o, en la subasta, es la de la 0499.
//   3. La fuente (packages/db/catalogo/auto.json) y la base dicen lo mismo en esas plantillas, y la fuente tampoco pide lugares exactos en ellas.
// Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/plantillas-sin-direccion.cjs   (lee la base de pruebas como las demás: pruebas/lib/entorno.cjs)
const fs = require('fs');
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));

const RAIZ = path.join(__dirname, '..', '..');
// Un lugar exacto: dónde se recoge / a dónde se lleva / dónde está(n), dirección, calle, domicilio, ubicación, código postal; en inglés, address,
// street, pickup / drop-off, location, «where is/are the…», zip. No cuentan «¿En qué parte del carro?» ni «¿Dónde la quieres montar?» (el carro).
const PATRON_ES = /d[oó]nde se (recoge|lleva|entrega|deja)|a d[oó]nde|d[oó]nde est[aá]n?\b|direcci[oó]n|\bcalle\b|domicilio|ubicaci[oó]n|c[oó]digo postal|\bzip\b/i;
const PATRON_EN = /\baddress|\bstreet\b|pick-?up|drop-?off|\blocat(ion|ions|ed)\b|where (is|are) (the|your)\b|\bzip\b/i;
const pideLugar = (p) => PATRON_ES.test(String(p?.es ?? '')) || PATRON_EN.test(String(p?.en ?? ''));
// Las plantillas que cambió la 0496 (subcategoría, key) y las que cambió después la 0499 (las de la 0496 más dos vaciadas enteras).
const TOCADAS_0496 = [['NEG-AUTO-39', 'traslado_local_de_un_vehiculo'], ['NEG-AUTO-39', 'traslado_desde_o_hacia_subasta'], ['NEG-AUTO-30', 'servicio_en_el_local_de_la_empresa']];
const TOCADAS = [...TOCADAS_0496, ['NEG-AUTO-39', 'traslado_a_puerto'], ['NEG-AUTO-30', 'plan_de_mantenimiento_de_flota']];
// Reemplazos de la 0499 que no piden ciudad: la subasta pregunta solo cuál (posición 0).
const DE_0499 = { 'NEG-AUTO-39/traslado_desde_o_hacia_subasta': { 0: { es: '¿Qué subasta?', en: 'Which auction?' } } };

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);

// Las preguntas de una plantilla en la carga inicial (0485, generada desde la versión 1 de la fuente).
const v1 = fs.readFileSync(path.join(RAIZ, 'packages/db/migrations/0485_catalogo_auto_v1.sql'), 'utf8');
const preguntasV1 = (sub, key) => {
  const l = v1.split('\n').find((x) => x.startsWith(`  ('${sub}', '${key}', `));
  const m = l && /, '(\[[^']*(?:''[^']*)*\])'::jsonb, (?:true|false)\),?$/.exec(l);
  return m ? JSON.parse(m[1].replace(/''/g, "'")) : null;
};
const fuente = JSON.parse(fs.readFileSync(path.join(RAIZ, 'packages/db/catalogo/auto.json'), 'utf8'));
const deFuente = (sub, key) => fuente.subcategorias.find((s) => s.id === sub)?.servicios.find((t) => t.key === key) ?? null;

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  try {
    parte('0 · El patrón reconoce un lugar exacto (y no la parte del carro)');
    const viejas = TOCADAS_0496.map(([s, k]) => preguntasV1(s, k));
    ok(TOCADAS.every(([s, k]) => (preguntasV1(s, k) ?? []).length > 0), `las ${TOCADAS.length} plantillas tocadas están en la carga inicial (0485)`);
    ok(viejas.every((x) => (x ?? []).some(pideLugar)), 'el patrón reconoce las tres preguntas que la 0496 reemplazó (ES o EN)');
    ok(PATRON_ES.test('¿Cuál es la dirección?') && PATRON_EN.test('What is the pickup address?'), 'el patrón reconoce «dirección» y «address»');
    ok(!pideLugar({ es: '¿En qué parte del carro?', en: 'Where on the car?' }) && !pideLugar({ es: '¿Dónde la quieres montar?', en: 'Where do you want it mounted?' }), 'el patrón no confunde la parte del carro con un lugar');
    ok(!pideLugar({ es: '¿De qué ciudad a qué ciudad?', en: 'From which city to which city?' }), 'pedir la ciudad no es un lugar exacto');

    parte('1 · Ninguna plantilla viva de cotizar o piezas de Auto pide un lugar exacto');
    const vivas = (await C.query(`select t.subcategory_id as sub, t.key, t.questions as q from service_templates t
        join subcategory_profiles p on p.subcategory_id = t.subcategory_id
       where t.subcategory_id like 'NEG-AUTO-%' and p.cta in ('cotizar', 'piezas') and t.status = 'on'
       order by t.subcategory_id, t.sort, t.id`)).rows;
    ok(vivas.length > 0, `hay plantillas vivas de cotizar o piezas en Auto (${vivas.length})`);
    const conLugar = vivas.flatMap((t) => (t.q ?? []).map((p, i) => ({ t, p, i })).filter((x) => pideLugar(x.p)));
    ok(conLugar.length === 0, conLugar.length ? `piden un lugar exacto: ${conLugar.map((x) => `${x.t.sub}/${x.t.key}#${x.i + 1} «${x.p.es}»`).join('; ')}` : 'ninguna pregunta pide un lugar exacto');
    const subsVivas = new Set(vivas.map((t) => t.sub));
    ok(subsVivas.has('NEG-AUTO-39') && subsVivas.has('NEG-AUTO-30'), 'traslado (39) y flotas (30) están entre las revisadas');

    parte('2 y 3 · Las plantillas que cambiaron la 0496 y la 0499: mismo número o vaciadas, mismas posiciones y la fuente dice lo mismo que la base');
    for (const [sub, key] of TOCADAS) {
      const b = (await C.query(`select t.questions as q, p.cta from service_templates t join subcategory_profiles p on p.subcategory_id = t.subcategory_id
         where t.subcategory_id = $1 and t.key = $2 order by t.id limit 1`, [sub, key])).rows[0];
      const f = deFuente(sub, key), antes = preguntasV1(sub, key);
      ok(!!b && ['cotizar', 'piezas'].includes(b.cta), `${sub}/${key}: está en la base con perfil de cotizar o piezas`);
      ok(!!b && !!antes && [antes.length, 0].includes(b.q.length), `${sub}/${key}: ${b?.q.length} preguntas, las de la carga inicial (${antes?.length}) o 0 (vaciada entera)`);
      ok(!!f && !!antes && [antes.length, 0].includes((f.preguntas ?? []).length), `${sub}/${key}: la fuente tiene el número de la carga inicial o 0`);
      ok(!!b && !!f && JSON.stringify((f.preguntas ?? []).map((p) => [p.es, p.en ?? ''])) === JSON.stringify(b.q.map((p) => [p.es, p.en ?? ''])), `${sub}/${key}: la fuente y la base dicen lo mismo`);
      ok(!!f && !(f.preguntas ?? []).some(pideLugar), `${sub}/${key}: la fuente no pide un lugar exacto`);
      ok(!!b && !b.q.some(pideLugar), `${sub}/${key}: la base no pide un lugar exacto`);
      const esp = DE_0499[`${sub}/${key}`] ?? {};
      ok(!!b && !!antes && b.q.every((p, i) => esp[i] ? p.es === esp[i].es && p.en === esp[i].en : !pideLugar(antes[i]) || /ciudad/i.test(p.es) && /city/i.test(p.en ?? '')),
        `${sub}/${key}: ${b?.q.length ? 'cada pregunta reemplazada sigue en su misma posición (pide la ciudad o es la de la 0499, ES y EN)' : 'vaciada entera'}`);
      for (const [i, p] of Object.entries(esp)) ok(!!b && b.q[i]?.es === p.es && b.q[i]?.en === p.en && !pideLugar(b.q[i]), `${sub}/${key}: la pregunta ${Number(i) + 1} es «${p.es}» / «${p.en}» (0499), no un lugar`);
    }
  } finally {
    await C.end();
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
