// QA2 · (D) El chat nuevo del vecino con un negocio: la píldora de arriba («CONVERSACIÓN NUEVA») salía con un HUECO a la izquierda (el avatar era solo la
// foto del negocio; si la foto no carga —enlace roto, sin red— no quedaba nada) y el mismo texto se repetía justo arriba, bajo el nombre. Ahora el avatar
// lleva siempre la inicial debajo de la foto y el subtítulo del encabezado es la categoría del negocio, no el mismo texto.
// (C) El editor de un paquete de Fiestas decía «0.75 horas» / «0.75 h»: ahora «45 min» (y «1 h 45 min» para 1.75), como el resto de la app.
// El dueño es temporal: se le da una fila de equipo a un teléfono de prueba en fiestas-magicas y se quita al terminar.
// Precondición propia (CI 48742983118, parte 9/12): el vecino era 5705550994, una cuenta que solo existía en una base local vieja (en una base recién
// sembrada no está y /cuenta/mensajes no abre la conversación). Ahora es una persona nueva de esta corrida: no tiene conversación con nadie.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
(async () => {
  const VEC = telefonoLibre('5705552'), ID = String(Date.now()).slice(-6);
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${VEC}', now(), 'Vera', 'Chat${ID}', 'hzl', 'es', true)`);
  const b = await chromium.launch();
  // D · chat nuevo (un negocio sin conversación con esa persona)
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'm'], [{ width: 1280, height: 800 }, 'd']]) {
    const c = await b.newContext({ viewport: vp, isMobile: tag === 'm' }); const p = await c.newPage();
    await entrar(p, VEC);
    await p.goto(B + '/cuenta/mensajes/fiestas-magicas'); await p.getByText('CONVERSACIÓN NUEVA').first().waitFor();
    const pastilla = p.locator('[data-screen-label="Mi cuenta · chat con el negocio"] [role=link]').first();
    ok((await pastilla.locator('span').first().innerText()).trim() === 'F', `${tag} · el avatar de la píldora lleva la inicial «F» aunque la foto no cargue`);
    ok((await p.getByText('CONVERSACIÓN NUEVA').count()) === 1, `${tag} · «CONVERSACIÓN NUEVA» sale una sola vez (no repetido bajo el título)`);
    await c.close();
  }
  // C · horas del paquete en el editor del panel
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true }); const p = await c.newPage();
  await entrar(p, '5705550133');
  const uid = sql(`select id from users where phone = '+15705550133'`);
  sql(`delete from business_members where business_id = 'fiestas-magicas' and display_name = 'QA2 temporal'`);
  sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ('fiestas-magicas', '${uid}', 'owner', 'QA2 temporal', '{all}', 'active')`);
  try {
    const id = sql(`select id from items where business_id = 'fiestas-magicas' and svc_attrs->>'h' = '0.75' limit 1`);
    ok(!!id, `precondición: hay un paquete de 0.75 horas (${id})`);
    await p.goto(B + `/panel/fiestas-magicas/vendes/servicios?det=svc%3A${id}`); await p.getByText('Horas del paquete').waitFor();
    const t = await p.locator('body').innerText();
    ok(!/0\.75/.test(t), 'el editor no dice «0.75»');
    ok(/Horas del paquete\n+45 min\n+45 min/.test(t) || (/45 min/.test(t.split('Horas del paquete')[1] ?? '')), 'el editor dice «45 min»');
  } finally { sql(`delete from business_members where business_id = 'fiestas-magicas' and display_name = 'QA2 temporal'`); }
  await b.close();
  console.log(`\n${n} comprobaciones`);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
