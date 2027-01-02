// OP1 · D · Comunidad de otra ciudad (pruebas exploratorias): una publicación de otra ciudad se puede LEER por su enlace, pero comentar y votar solo se
// permite en la Comunidad de tu ciudad (la de tu perfil) o en la que estás viendo (ahí sales como «Invitado · de …»). Lo decide el SERVIDOR
// (lib/comunidad-hilo › participa) en comentar, votar (publicación y comentario) y votar en una encuesta, con el mensaje ES/EN; la pantalla no muestra
// la caja de comentar ni los votos activos (los mismos componentes, sin el toque) y dice por qué.
//   1 · Yesenia (Hazleton, viendo Hazleton) comenta y vota en Hazleton: sí (las llamadas quedan capturadas).
//   2 · Las mismas llamadas repetidas contra la de Reading (comentar, responder, votar la publicación, votar un comentario, votar la encuesta) → el
//       mensaje ES/EN y nada se guarda; en Hazleton sigue pudiendo.
//   3 · Abre por enlace una publicación de Reading: la lee entera; sin caja de comentar, sin votos activos (ni en la publicación ni en los comentarios),
//       sin poder tocar la encuesta y con la nota «Solo comentas y votas en la Comunidad de tu ciudad…» (escritorio y teléfono).
// Deja los datos como estaban (lo suyo marcado [c5ciu], en «deleted»; el voto de Hazleton se quita).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const uid = (tel) => sql(`select id from users where phone = '+1${tel}'`);
const TAG = '[c5ciu]';
const Y = '5705550433', BB = '5705550288';
const acciones = [];
const espiar = (p) => p.on('request', (r) => { const a = r.headers()['next-action']; if (a && r.method() === 'POST') acciones.push({ url: r.url(), a, body: r.postData() || '' }); });
// La base se consulta sin soltar el hilo: la fila puede verse antes de que llegue el aviso de la llamada. Se espera a ese aviso; si no llega, falta de verdad.
const accion = async (re) => { let x; const llego = await espera(() => (x = [...acciones].reverse().find((y) => re.test(y.body)))); return llego ? x : null; };
const MSG_ES = 'Solo comentas y votas en la Comunidad de tu ciudad', MSG_EN = 'You only comment and vote in your own city';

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
  sql(`update com_comments set created_at = created_at - interval '2 days' where author_user_id = '${RY}' and body like '%${TAG}%' and created_at > now() - interval '2 days'`);
  ok(sql(`select home_city_id || '|' || coalesce(viewing_city_id, home_city_id) from users where id = '${RY}'`) === 'hzl|hzl', 'Yesenia vive en Hazleton y está viendo Hazleton');
  // Una publicación de Hazleton y una de Reading (con un comentario y una encuesta), de Héctor.
  const H = sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, topic, body) values ('hzl', 'user', '${RB}', 'pregunta', 'hogar', '¿Alguien conoce un buen electricista en Hazleton? ${TAG}') returning id`).split('\n')[0];
  const HC = sql(`insert into com_comments (post_id, author_user_id, body) values (${H}, '${RB}', 'Yo también busco uno, el mío se mudó ${TAG}') returning id`).split('\n')[0];
  const HE = sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, body, poll_options, poll_ends_at) values ('hzl', 'user', '${RB}', 'encuesta', '¿Qué parque les gusta más en Hazleton? ${TAG}', '{"Pagoda Park","Hazle Park"}', now() + interval '3 days') returning id`).split('\n')[0];
  const R = sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, topic, body) values ('rdg', 'user', '${RB}', 'pregunta', 'comida', '¿Dónde venden pan de agua fresco en Reading? ${TAG}') returning id`).split('\n')[0];
  const RC = sql(`insert into com_comments (post_id, author_user_id, body) values (${R}, '${RB}', 'En la panadería de la Penn, temprano ${TAG}') returning id`).split('\n')[0];
  const RE = sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, body, poll_options, poll_ends_at) values ('rdg', 'user', '${RB}', 'encuesta', '¿Qué parque les gusta más en Reading? ${TAG}', '{"City Park","Penn''s Common"}', now() + interval '3 days') returning id`).split('\n')[0];
  const huella = () => sql(`select (select count(*) from com_comments where post_id in (${R}, ${RE}) and author_user_id = '${RY}') || '|' || (select count(*) from com_votes where user_id = '${RY}' and ((target_kind = 'post' and target_id in (${R}, ${RE})) or (target_kind = 'comment' and target_id = ${RC}))) || '|' || (select count(*) from com_poll_votes where post_id = ${RE} and user_id = '${RY}')`);
  const br = await chromium.launch();
  try {
    const cd = await br.newContext({ viewport: { width: 1360, height: 900 } }), d = await cd.newPage(); espiar(d);
    await entrar(d, Y);
    const repetir = async (cap, cuerpo) => (await (await cd.request.post(cap.url, { headers: { 'next-action': cap.a, 'content-type': 'text/plain;charset=UTF-8', origin: B, accept: 'text/x-component' }, data: cuerpo })).text());

    // ── 1 · En su ciudad: comenta y vota (las llamadas quedan capturadas) ──
    await d.goto(B + `/comunidad/p/${H}`);
    ok(await d.getByLabel('Tu comentario').count() > 0, 'Hazleton: la caja de comentar está');
    await d.getByLabel('Tu comentario').first().fill(`Pregunta en la ferretería de la Broad ${TAG}`);
    await d.getByRole('button', { name: 'Comentar', exact: true }).click();
    ok(await espera(() => sql(`select count(*) from com_comments where post_id = ${H} and author_user_id = '${RY}' and status = 'visible'`) === '1'), 'Hazleton: comenta');
    const capCm = await accion(new RegExp(`^\\["${H}",\\{"body"`));
    const card = d.locator('[data-screen-label="APP-COM-POST · publicación"]');
    const sinVoto = await card.innerText();
    await card.getByRole('button', { name: 'Votar a favor' }).click();
    ok(await espera(() => sql(`select count(*) from com_votes where user_id = '${RY}' and target_kind = 'post' and target_id = ${H}`) === '1'), 'Hazleton: vota la publicación');
    // La fila se guarda antes de que el aviso vuelva a la página, y mientras espera no atiende otro toque: se espera a ver el número nuevo.
    if (!await espera(async () => await card.innerText() !== sinVoto)) console.log('DEPURA', JSON.stringify(sinVoto), '|||', JSON.stringify(await card.innerText()), d.url(), await d.locator('[data-screen-label="APP-COM-POST · publicación"]').count(), await texto(d));
    ok(await espera(async () => await card.innerText() !== sinVoto), 'Hazleton: el voto se ve en la publicación');
    const capVoto = await accion(new RegExp(`^\\["${H}",1\\]$`));
    await card.getByRole('button', { name: 'Votar a favor' }).click(); // el mismo toque lo quita
    ok(await espera(() => sql(`select count(*) from com_votes where user_id = '${RY}' and target_kind = 'post' and target_id = ${H}`) === '0'), 'Hazleton: el mismo toque quita el voto');
    await d.locator(`#c${HC}`).getByRole('button', { name: 'Me gusta', exact: true }).first().click();
    ok(await espera(() => sql(`select count(*) from com_votes where user_id = '${RY}' and target_kind = 'comment' and target_id = ${HC}`) === '1'), 'Hazleton: vota un comentario');
    const capVotoCm = await accion(new RegExp(`^\\["${HC}",1\\]$`));
    await d.locator(`#c${HC}`).getByRole('button', { name: 'Me gusta', exact: true }).first().click();
    ok(await espera(() => sql(`select count(*) from com_votes where user_id = '${RY}' and target_kind = 'comment' and target_id = ${HC}`) === '0'), 'Hazleton: y lo quita');
    await d.goto(B + `/comunidad/p/${HE}`);
    await d.getByRole('button', { name: 'Pagoda Park' }).click();
    ok(await espera(() => sql(`select count(*) from com_poll_votes where post_id = ${HE} and user_id = '${RY}'`) === '1'), 'Hazleton: vota en la encuesta');
    const capEnc = await accion(new RegExp(`^\\["${HE}",0\\]$`));
    ok(!!capCm && !!capVoto && !!capVotoCm && !!capEnc, 'las llamadas de comentar, votar y la encuesta quedaron capturadas');

    // ── 2 · El servidor: las mismas llamadas contra Reading ──
    const h0 = huella();
    ok(h0 === '0|0|0', `antes: nada de Yesenia en Reading (${h0})`);
    const veredicto = (r) => /"ok":true/.test(r) ? 'ok' : (r.includes(MSG_ES) && r.includes(MSG_EN) ? 'no (ES/EN)' : r.replace(/\s+/g, ' ').slice(-120));
    const rCm = await repetir(capCm, JSON.stringify([R, { body: `Yo compro en la de la 5ta ${TAG}`, business: null, parent: null, replyTo: null }]));
    ok(veredicto(rCm) === 'no (ES/EN)', `comentar en Reading → ${veredicto(rCm)}`);
    const rResp = await repetir(capCm, JSON.stringify([R, { body: `Yo también ${TAG}`, business: null, parent: RC, replyTo: null }]));
    ok(veredicto(rResp) === 'no (ES/EN)', `responder en Reading → ${veredicto(rResp)}`);
    const rV = await repetir(capVoto, JSON.stringify([R, 1])), rV2 = await repetir(capVoto, JSON.stringify([RE, -1]));
    ok(veredicto(rV) === 'no (ES/EN)' && veredicto(rV2) === 'no (ES/EN)', `votar publicaciones de Reading → ${veredicto(rV)} · ${veredicto(rV2)}`);
    const rVC = await repetir(capVotoCm, JSON.stringify([RC, 1]));
    ok(veredicto(rVC) === 'no (ES/EN)', `votar un comentario de Reading → ${veredicto(rVC)}`);
    const rE = await repetir(capEnc, JSON.stringify([RE, 0]));
    ok(veredicto(rE) === 'no (ES/EN)', `votar la encuesta de Reading → ${veredicto(rE)}`);
    ok(huella() === '0|0|0', `nada se guardó en Reading (${huella()})`);
    // Y en Hazleton sigue pudiendo (la regla no apagó su ciudad).
    const rH = await repetir(capVoto, JSON.stringify([H, 1]));
    ok(/"ok":true/.test(rH), 'en Hazleton sigue votando');
    await repetir(capVoto, JSON.stringify([H, 1])); // lo quita
    ok(sql(`select count(*) from com_votes where user_id = '${RY}' and target_kind = 'post' and target_id = ${H}`) === '0', 'y lo quita');
    // ── 3 · Por enlace, una de Reading: se lee; sin caja de comentar ni votos activos ──
    await d.goto(B + `/comunidad/p/${R}`);
    ok((await texto(d)).includes('¿Dónde venden pan de agua fresco en Reading?') && (await texto(d)).includes('En la panadería de la Penn'), 'Reading: la publicación y su comentario se leen por el enlace');
    ok(await espera(async () => (await texto(d)).includes(MSG_ES)), `Reading: la nota «${MSG_ES}…»`);
    ok(await d.getByLabel('Tu comentario').count() === 0 && await d.locator('[data-screen-label="Publicación · comentar desktop"]').count() === 0, 'Reading: sin caja de comentar (escritorio)');
    ok(await d.locator('[data-screen-label="APP-COM-POST · publicación"] [aria-label="Votar a favor"]').count() === 0 && await d.locator('[data-screen-label="APP-COM-POST · publicación"] [aria-label="Votar en contra"]').count() === 0, 'Reading: los votos de la publicación no son botones');
    ok(await d.locator(`#c${RC}`).getByRole('button', { name: 'Me gusta', exact: true }).count() === 0 && await d.getByRole('button', { name: 'Responder' }).count() === 0, 'Reading: los votos del comentario tampoco, ni «Responder»');
    await d.screenshot({ path: OUT + 'c5ciu-otra-ciudad-d.png', fullPage: true });
    const cm = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), m = await cm.newPage(); await entrar(m, Y);
    await m.goto(B + `/comunidad/p/${R}`);
    ok(await espera(async () => (await texto(m)).includes(MSG_ES)) && await m.locator('[data-screen-label="Publicación · comentar"]').count() === 0, 'Reading en el teléfono: la nota y sin la barra de comentar');
    await m.screenshot({ path: OUT + 'c5ciu-otra-ciudad-m.png', fullPage: true });
    await m.goto(B + `/comunidad/p/${RE}`);
    ok(await espera(async () => (await texto(m)).includes('City Park')) && await m.locator('button:has-text("City Park"):not([disabled])').count() === 0, 'Reading: las opciones de la encuesta no se pueden tocar');

  } finally {
    // Lo que el servidor de antes dejó guardar en Reading (sin el arreglo): fuera, para no ensuciar la semilla.
    sql(`delete from com_votes where user_id = '${RY}' and ((target_kind = 'post' and target_id in (${R}, ${RE}, ${H})) or (target_kind = 'comment' and target_id in (${RC}, ${HC})))`);
    // Un voto de encuesta no se cambia (la base lo impide): se saca sin disparadores, solo de estas encuestas de prueba.
    sql(`set session_replication_role = replica; delete from com_poll_votes where user_id = '${RY}' and post_id in (${RE}, ${HE})`);
    limpiar();
    await br.close();
  }
  console.log(`\ncom5ciudad: ${n} comprobaciones en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
})().catch((e) => { console.error(e.message || e); process.exit(1); });
