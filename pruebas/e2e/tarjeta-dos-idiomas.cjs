// 31 dic · La tarjeta de un negocio cuyo dato en dos idiomas viene guardado de otra forma. La semilla guarda la licencia de Profesionales como ["es", "en"]; los negocios de demostración del
//   sandbox, como { es, en }: el chip salía sin texto y tumbaba Negocios y Buscar en la app nueva (500). Aquí se prueban las dos formas, un solo idioma y ninguno, en ES y EN, con la app
//   nueva y con la de siempre; y lo mismo con el estado escrito a mano. El negocio, su horario y el interruptor vuelven a como estaban en finally.
// 1 ene · No depende de la hora ni del día: el negocio se prueba abierto las 24 horas y cerrado toda la semana, y su categoría se recorre por páginas. Cerrado, Negocios puede no enseñarlo
//   («Nuevos» pone delante los abiertos y con foto): ahí se exige que abra y sin chips vacíos; Buscar y la categoría lo enseñan siempre.
const ENT = require('../lib/entorno.cjs');
const { execSync } = require('child_process');
const B = ENT.B, sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const NEG = 'lcda-ines-cabrera', ES = 'Abogada de prueba con licencia', EN = 'Licensed test attorney', HUECO = '\\"label\\":\\"$undefined\\"';

(async () => {
  const antes = sql(`select enabled from feature_flags where key = 'cliente.limpio'`), fila = sql(`select category_attrs::text || '~~' || created_at::text from businesses where id = '${NEG}' and status = 'active' and 'lic' = any(filter_values)`).split('~~');
  if (!antes || !fila[1]) throw new Error(`precondición: falta el interruptor cliente.limpio o ${NEG} con su licencia en la semilla`);
  const horas = sql(`select coalesce(jsonb_agg(to_jsonb(h)), '[]')::text from business_hours h where business_id = '${NEG}'`); if (horas === '[]') throw new Error(`precondición: ${NEG} sin horario en la semilla`);
  const horario = (abre) => sql(`update business_hours set open = ${abre}, ranges = '${abre ? '[["00:00", "00:00"]]' : '[]'}' where business_id = '${NEG}' and module = ''`);
  const base = JSON.parse(fila[0]), pone = (a) => sql(`update businesses set category_attrs = $j$${JSON.stringify(a)}$j$::jsonb, created_at = now() where id = '${NEG}'`);
  const pide = async (ruta, lang) => { const r = await fetch(B + ruta, { headers: { cookie: `tl_lang=${lang}` } }); return { s: r.status, t: await r.text() }; };
  // La lista de una categoría pone los abiertos primero y rota los destacados cada día: el negocio puede caer en cualquier página. Se pasa de página hasta dar con él, y TODAS las que se piden tienen que abrir bien.
  const busca = async (ruta, lang) => { for (let p = 1; ; p++) { const r = await pide(p > 1 ? `${ruta}?p=${p}` : ruta, lang); if (r.s !== 200 || r.t.includes(HUECO) || r.t.includes('Cabrera') || !ruta.startsWith('/c/') || p === 20) return { ...r, p }; } };
  const FORMAS = [['como { es, en }', { es: ES, en: EN }, ES, EN], ['como [es, en]', [ES, EN], ES, EN], ['solo en español', { es: ES }, ES, ES], ['vacía', {}, null, null], ['con textos vacíos', ['', ''], null, null]];
  try {
    for (const nueva of [true, false]) {
      sql(`update feature_flags set enabled = ${nueva} where key = 'cliente.limpio'`); const app = nueva ? 'app nueva' : 'app de siempre';
      for (const abierto of [true, false]) for (const [forma, licL, es, en] of FORMAS) {
        const nom = `${forma} (${abierto ? 'abierto' : 'cerrado'})`; horario(abierto); pone({ ...base, licL }); const mal = []; let visto = 0;
        for (const [lang, texto] of [['es', es], ['en', en]]) for (const ruta of ['/negocios', '/buscar?q=cabrera', '/c/profesionales']) {
          const r = await busca(ruta, lang);
          if (r.s !== 200) mal.push(`${lang} ${ruta} (página ${r.p}) ${r.s}`); else if (r.t.includes(HUECO)) mal.push(`${lang} ${ruta} (página ${r.p}) con un chip sin texto`); else if (!r.t.includes('Cabrera') && (abierto || ruta !== '/negocios')) mal.push(`${lang} ${ruta} sin el negocio`);
          if (texto && r.t.includes(texto)) visto++;
        }
        ok(!mal.length, `${app} · licencia ${nom}: Negocios, Buscar y su categoría abren, en ES y EN${mal.length ? ' · ' + mal.join(' · ') : ''}`);
        if (es) ok(visto >= 4, `${app} · licencia ${nom}: su texto sale en la tarjeta (${visto} de 6)`);
      }
      horario(true); const mal = [];
      for (const [nom, status] of [['vacío', {}], ['solo en español', { es: 'atendemos con cita' }]]) {
        pone({ ...base, tarjeta: { ...(base.tarjeta ?? {}), status } });
        for (const l of ['es', 'en']) for (const ruta of ['/negocios', `/n/${NEG}`]) { const r = await pide(ruta, l); if (r.s !== 200) mal.push(`${nom} ${l} ${ruta} ${r.s}`); }
      }
      ok(!mal.length, `${app} · estado escrito a mano, vacío o en un solo idioma: Negocios y su página abren${mal.length ? ' · ' + mal.join(' · ') : ''}`);
    }
  } finally {
    sql(`update businesses set category_attrs = $j$${fila[0]}$j$::jsonb, created_at = '${fila[1]}' where id = '${NEG}'`);
    sql(`update business_hours h set open = (x->>'open')::boolean, ranges = x->'ranges' from jsonb_array_elements('${horas}'::jsonb) x where h.business_id = '${NEG}' and h.module = x->>'module' and h.weekday = (x->>'weekday')::int`);
    sql(`update feature_flags set enabled = '${antes}' where key = 'cliente.limpio'`);
  }
  console.log(`✓ tarjeta-dos-idiomas: ${n} comprobaciones`);
})().catch((e) => { console.error('✗ tarjeta-dos-idiomas:', e.message); process.exit(1); });
