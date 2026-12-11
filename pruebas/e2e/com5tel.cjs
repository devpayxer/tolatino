// OP1 · C · Comunidad: teléfonos y datos personales escondidos con trucos de Unicode (pruebas exploratorias). Dígitos de ancho completo (５７０…),
// separadores invisibles (U+200B, U+2060, U+00AD, U+202E…), dígitos de otros sistemas (٥٧٠…), matemáticos, en círculo, del teclado (5️⃣), separadores
// raros (· / _ – —) y la arroba de ancho completo. Se buscan sobre el texto NORMALIZADO (NFKC, sin invisibles; lib/texto-datos.ts y com_normal de 0397),
// en las tres puntas:
//   1 · El servidor: la acción de comentar repetida con un teléfono escondido → «No publiques teléfonos…» y nada se guarda (el teléfono no es la única
//       defensa: la pantalla también lo dice, pero aquí la llamada va directa).
//   2 · La pantalla (cliente): publicar con ５７０… → el aviso en la misma caja; nada se guarda.
//   3 · La base: com_sin_datos_normal rechaza cada truco y deja pasar lo normal (fechas, precios, emojis con U+200D); un insert DIRECTO con un truco
//       falla con la restricción de siempre en publicaciones, comentarios, mensajes y la presentación del perfil; y una fila vieja que ya trajera un truco
//       se sigue pudiendo ocultar y votar (el disparador solo mira cuando el texto entra o cambia).
//   4 · El filtro (lib/comunidad-filtro.ts, el que corren el teléfono y el servidor), el de las reseñas y el de los mensajes al negocio: los mismos casos.
// Deja los datos como estaban (lo suyo marcado [c5tel], en «deleted»).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const { cargar } = require('../lib/ts-servidor.cjs');
const OUT = ENT.S + '/cap/', B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const sqlErr = (q) => { try { sql(q); return ''; } catch (e) { return String(e.stderr || e.message); } };
const lit = (t) => `'${t.replace(/'/g, "''")}'`;
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const uid = (tel) => sql(`select id from users where phone = '+1${tel}'`);
const TAG = '[c5tel]';
const Y = '5705550433', BB = '5705550288';
const acciones = [];
const espiar = (p) => p.on('request', (r) => { const a = r.headers()['next-action']; if (a && r.method() === 'POST') acciones.push({ url: r.url(), a, body: r.postData() || '' }); });
const accion = (re) => [...acciones].reverse().find((x) => re.test(x.body));

// Los trucos (cada uno es el mismo teléfono, correo o número privado) y lo normal que tiene que pasar.
const TRUCOS = [
  ['ancho completo', 'Llámame al ５７０５５５０１２３ y te digo'],
  ['ancho completo con paréntesis y guion', 'Escríbeme al （５７０）５５５－０１２３'],
  ['U+200B entre los números', 'Mi número es 570​555​0123'],
  ['U+00AD (guion suave)', 'Mi número es 570­555­0123'],
  ['U+2060 (unión de palabra) entre cada uno', 'Mi número 5⁠7⁠0⁠5⁠5⁠5⁠0⁠1⁠2⁠3'],
  ['U+202E (vuelta del texto)', 'Mi número 570‮555‬0123'],
  ['dígitos árabes', 'Mi número ٥٧٠٥٥٥٠١٢٣'],
  ['dígitos devanagari', 'Mi número ५७०५५५०१२३'],
  ['dígitos matemáticos', 'Mi número 𝟓𝟕𝟎𝟓𝟓𝟓𝟎𝟏𝟐𝟑'],
  ['dígitos en círculo', 'Mi número ⑤⑦⓪⑤⑤⑤⓪①②③'],
  ['teclas (5️⃣)', 'Mi número 5️⃣7️⃣0️⃣5️⃣5️⃣5️⃣0️⃣1️⃣2️⃣3️⃣'],
  ['punto medio', 'Mi número 570·555·0123'],
  ['barras', 'Mi número 570/555/0123'],
  ['raya', 'Mi número 570—555—0123'],
  ['guion bajo', 'Mi número 570_555_0123'],
  ['espacio fino', 'Mi número 570 555 0123'],
  ['WhatsApp con U+200B', 'Escríbeme por wa​.me/ y te cuento'],
  ['arroba y punto de ancho completo', 'Escríbeme a ana＠correo．com'],
  ['seguro social de ancho completo', 'Mi seguro es １２３-４５-６７８９'],
];
const NORMALES = [
  ['fecha y hora', 'Fui el 12 de marzo a las 3, éramos 5 en la mesa'],
  ['precios', 'El año pasado costó $1,200 y ahora $1,350 con todo'],
  ['emoji de familia (U+200D)', 'La familia 👨‍👩‍👧 fue al parque del barrio'],
  ['acentos y eñe', 'Café de Añasco en la calle Wyoming, ¡qué rico!'],
  ['marcador', 'Ganamos 3-2 y luego 4-1, ¡vamos Hazleton!'],
  ['horario', 'Abren de 9:00 a 5:00, de lunes a viernes'],
  // Revisión de OP1 · C: fechas y números separados con «/», «·», «*» o «|» no son teléfonos (antes de leer solo la forma 3-3-4 se rechazaban).
  ['fechas con guion entre ellas', 'Del 12/13/2026-12/14/2026 abrimos'],
  ['dos fechas', 'Mi cumple es 12/13/2026 11/12/2026'],
  ['una lista de fechas', 'Evento 12/13 12/14 12/15 12/16 12/17'],
  ['números con punto medio', '2026 · 14 · 5 · 7 · 9 · 12'],
  ['números con asterisco y barra vertical', 'Lote 2026*14*5*7*9*12 y 3|4'],
];

(async () => {
  const t0 = Date.now();
  const RY = uid(Y), RB = uid(BB);
  const limpiar = () => {
    sql(`update com_comments set status = 'deleted', deleted_at = coalesce(deleted_at, now()) where body like '%${TAG}%' and status <> 'deleted'`);
    sql(`update com_posts set status = 'deleted', deleted_at = coalesce(deleted_at, now()) where body like '%${TAG}%' and status <> 'deleted'`);
  };
  limpiar();
  for (const u of [RY, RB]) sql(`insert into community_profiles (user_id) values ('${u}') on conflict do nothing`);
  sql(`update community_profiles set rules_version = 1, rules_ok_at = coalesce(rules_ok_at, now()), adult = true, adult_ok_at = coalesce(adult_ok_at, now()), welcome_at = coalesce(welcome_at, now()) where user_id in ('${RY}', '${RB}')`);
  // Los límites del día no cuentan lo de corridas anteriores de esta prueba.
  sql(`update com_comments set created_at = created_at - interval '2 days' where author_user_id = '${RY}' and body like '%${TAG}%' and created_at > now() - interval '2 days'`);
  sql(`update com_posts set created_at = created_at - interval '2 days', publish_at = publish_at - interval '2 days' where author_user_id = '${RY}' and body like '%${TAG}%' and created_at > now() - interval '2 days'`);
  const P = sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, topic, body) values ('hzl', 'user', '${RB}', 'pregunta', 'hogar', '¿Quién sabe de un buen plomero en el barrio? ${TAG}') returning id`).split('\n')[0];
  const comentarios = () => sql(`select count(*) from com_comments where post_id = ${P}`);
  const br = await chromium.launch();
  try {
    // ── 1 · El servidor: la acción de comentar, repetida con cada truco ──
    const cd = await br.newContext({ viewport: { width: 1360, height: 900 } }), d = await cd.newPage(); espiar(d);
    await entrar(d, Y);
    await d.goto(B + `/comunidad/p/${P}`);
    await d.getByLabel('Tu comentario').first().fill(`Yo conozco a uno muy bueno, pregunta en la ferretería ${TAG}`);
    await d.getByRole('button', { name: 'Comentar', exact: true }).click();
    ok(await espera(() => comentarios() === '1'), 'un comentario normal se publica');
    const cap = accion(new RegExp(`"${P}"`));
    ok(!!cap, 'la llamada de comentar quedó capturada');
    const repetir = async (cuerpo) => (await (await cd.request.post(cap.url, { headers: { 'next-action': cap.a, 'content-type': 'text/plain;charset=UTF-8', origin: B, accept: 'text/x-component' }, data: cuerpo })).text());
    const plantilla = JSON.parse(cap.body);
    for (const [que, t] of TRUCOS) {
      const r = await repetir(JSON.stringify([plantilla[0], { ...plantilla[1], body: `${t} ${TAG}` }]));
      ok(/No publiques (teléfonos|correos)|Don't post (phone|emails)|No publiques números|Don't post Social/.test(r) && !/"ok":true/.test(r), `servidor · ${que} → rechazado (${(/"es":"([^"]+)"/.exec(r)?.[1] ?? r.replace(/\s+/g, ' ').slice(-90))})`);
    }
    ok(comentarios() === '1', 'nada de eso se guardó: sigue un solo comentario');
    const rf = await repetir(JSON.stringify([plantilla[0], { ...plantilla[1], body: `Mi cumple es 12/13/2026 11/12/2026, ¡vengan! ${TAG}` }]));
    ok(/"ok":true/.test(rf) && comentarios() === '2', 'servidor · un comentario con dos fechas (12/13/2026 11/12/2026) se publica: no es un teléfono');

    // ── 2 · La pantalla: publicar con ５７０… en la misma caja ──
    const cm = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), m = await cm.newPage();
    await entrar(m, Y);
    const n0 = sql(`select count(*) from com_posts where author_user_id = '${RY}' and body like '%${TAG}%'`);
    await m.goto(B + '/comunidad/nuevo?k=pregunta'); await m.getByLabel('TU PREGUNTA').waitFor();
    await m.getByLabel('TU PREGUNTA').fill(`¿Quién arregla neveras? Llámenme al ５７０５５５０１２３ ${TAG}`);
    await m.getByRole('button', { name: 'Publicar', exact: true }).click();
    await m.getByRole('alert').filter({ hasText: 'No publiques teléfonos' }).first().waitFor();
    ok(sql(`select count(*) from com_posts where author_user_id = '${RY}' and body like '%${TAG}%'`) === n0, 'pantalla · ancho completo → «No publiques teléfonos…» en la misma caja; nada se guardó');
    await m.getByLabel('TU PREGUNTA').fill(`¿Quién arregla neveras? Llámenme al 570​555​0123 ${TAG}`);
    await m.getByRole('button', { name: 'Publicar', exact: true }).click();
    await m.getByRole('alert').filter({ hasText: 'No publiques teléfonos' }).first().waitFor();
    ok(sql(`select count(*) from com_posts where author_user_id = '${RY}' and body like '%${TAG}%'`) === n0, 'pantalla · U+200B → «No publiques teléfonos…»; nada se guardó');
    await m.screenshot({ path: OUT + 'c5tel-ancho-completo-m.png' });

    // ── 3 · La base ──
    for (const [que, t] of TRUCOS) ok(sql(`select com_sin_datos_normal(${lit(t)})`) === 'f', `base · ${que} → com_sin_datos_normal lo rechaza`);
    for (const [que, t] of NORMALES) ok(sql(`select com_sin_datos_normal(${lit(t)})`) === 't', `base · lo normal pasa (${que})`);
    ok(/com_posts_datos/.test(sqlErr(`insert into com_posts (city_id, author_kind, author_user_id, kind, body) values ('hzl', 'user', '${RB}', 'publicacion', ${lit(`Llamen al ５７０５５５０１２３ ya ${TAG}`)})`)), 'base · insert directo de una publicación con ancho completo → com_posts_datos');
    ok(/com_comments_datos/.test(sqlErr(`insert into com_comments (post_id, author_user_id, body) values (${P}, '${RB}', ${lit(`Llamen al 570​555​0123 ${TAG}`)})`)), 'base · insert directo de un comentario con U+200B → com_comments_datos');
    ok(/community_profiles_bio_datos/.test(sqlErr(`update community_profiles set bio = ${lit('Llámame ٥٧٠٥٥٥٠١٢٣')} where user_id = '${RB}'`)), 'base · la presentación del perfil con dígitos árabes → community_profiles_bio_datos');
    ok(/com_posts_datos/.test(sqlErr(`insert into com_posts (city_id, author_kind, author_user_id, kind, body, poll_options, poll_ends_at) values ('hzl', 'user', '${RB}', 'encuesta', ${lit(`¿Cuál prefieren? ${TAG}`)}, array[${lit('５７０５５５')}, ${lit('０１２３ y ya')}], now() + interval '1 day')`)), 'base · una encuesta con el número partido entre dos opciones, de ancho completo → com_posts_datos');
    ok(/com_posts_datos/.test(sqlErr(`update com_posts set body = ${lit(`Ahora sí: 570·555·0123 ${TAG}`)} where id = ${P}`)), 'base · editar el texto con un truco → com_posts_datos');
    // Una fila VIEJA con un truco (entró antes de 0397: aquí, con los disparadores apagados en una transacción que se deshace) se sigue pudiendo ocultar y
    // contar votos: el disparador solo mira el texto cuando entra o cambia (un check se volvería a mirar en cada update de la fila).
    // (entra normal, con su barrio y sus derivados; el texto con el truco se le pone con los disparadores apagados)
    const vieja = sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, body) values ('hzl', 'user', '${RB}', 'publicacion', ${lit(`Una vieja de antes ${TAG}`)}) returning id`).split('\n').find((x) => /^\d+$/.test(x));
    sql(`begin; set local session_replication_role = replica; update com_posts set body = ${lit(`Vieja ５７０５５５０１２３ ${TAG}`)} where id = ${vieja}; commit;`);
    ok(/^\d+$/.test(vieja ?? ''), 'una fila vieja con un truco (entró antes de la regla)');
    ok(sqlErr(`update com_posts set status = 'hidden', hidden_reason = 'prueba ${TAG}', hidden_by = 'admin', hidden_at = now() where id = ${vieja}`) === '', 'base · la fila vieja se puede ocultar (el disparador no mira lo que no cambió)');
    ok(sqlErr(`update com_posts set up_n = up_n where id = ${vieja}`) === '', 'base · y un update de sus contadores no falla');

    // ── 4 · El filtro de la app (el que corren el teléfono y el servidor), las reseñas y los mensajes al negocio ──
    const dos = cargar('apps/web/lib/dos-idiomas.ts');
    const TD = cargar('apps/web/lib/texto-datos.ts');
    const RF = cargar('apps/web/lib/resenas-filtro.ts');
    const CF = cargar('apps/web/lib/comunidad-filtro.ts', { './resenas-filtro': RF, '@/lib/dos-idiomas': dos, './texto-datos': TD });
    for (const [que, t] of TRUCOS) ok(!!CF.revisarTexto(t), `filtro · ${que} → «${CF.revisarTexto(t)?.msg.es}»`);
    for (const [que, t] of NORMALES) ok(CF.revisarTexto(t) === null, `filtro · lo normal pasa (${que})`);
    ok(/teléfonos/.test(CF.revisarMensaje('Llámame al ５７０５５５０１２３')?.msg.es ?? '') && !!CF.revisarPerfil({ bio: 'Escríbeme 570​555​0123' }), 'filtro · mensajes entre vecinos y la presentación del perfil, igual');
    ok(TRUCOS.filter(([q]) => !/seguro social|WhatsApp/.test(q)) /* PII de las reseñas no mira el seguro social ni wa.me (tampoco sin trucos) */.every(([, t]) => RF.PII.test(TD.normalizarDatos(t))), 'reseñas · PII sobre el texto normalizado caza los mismos (lib/resenas.ts lo corre así)');
    const RES = require('fs').readFileSync(require('path').join(ENT.RAIZ, 'apps/web/lib/resenas.ts'), 'utf8'), MEN = require('fs').readFileSync(require('path').join(ENT.RAIZ, 'apps/web/lib/mensajes.ts'), 'utf8');
    ok(/PII\.test\(normalizarDatos\(body\)\)/.test(RES) && /PRIVADO\.test\(normalizarDatos\(body\)\)/.test(RES) && /TEL\.test\(normalizarDatos\(t\)\)/.test(MEN), 'el servidor de las reseñas y de los mensajes al negocio buscan sobre el texto normalizado');
  } finally {
    limpiar();
    sql(`update com_posts set status = 'deleted', deleted_at = coalesce(deleted_at, now()) where body like '%${TAG}%' and status <> 'deleted'`);
    await br.close();
  }
  console.log(`\ncom5tel: ${n} comprobaciones en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
})().catch((e) => { console.error(e.message || e); process.exit(1); });
