// Equipo E-1 (docs/diseno/plan/carril-equipo.md) · Quién es del equipo hoy y con qué partes sale de UN sitio (equipo_hoy, migración 1240). Aquí, con las funciones
// reales de la app y con sesiones reales: las mismas seis personas pasan por cada puerta y todas responden igual.
//   dueña: todo · encargada («all»): todo · mostrador («msg»): Mensajes y nada más · cocina («cat»): nada de esto · pausada («msg» y «all», con su acceso quitado) y
//   exempleada (ya no está): nada, en ninguna puerta.
//   S-118 (1353) · suspendida (su cuenta, no su puesto): nada mientras dure, ni avisos; yaCumplio (la suspensión venció) y silenciada (solo en la comunidad): lo suyo.
// Datos propios (vale dos veces seguidas). Uso: node pruebas/e2e/equipo-una-puerta.cjs
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { telLibre } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, RUN = crypto.randomBytes(4).toString('hex'), N = `eup-${RUN}`;
let malas = 0;
const ok = (c, m, x) => { if (c) return console.log('  ✓', m); malas++; console.log('  ✗', m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); };
const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const usuario = async (tel, n) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, 'Puerta', 'hzl', 'es', true) returning id::text`, [`+1${tel}`, n])).id;
async function entrar(tel) {
  const pide = (u, b, cookie = '') => fetch(B + u, { method: 'POST', headers: { 'content-type': 'application/json', origin: B, cookie }, body: JSON.stringify(b) });
  const galletas = (r) => r.headers.getSetCookie().map((x) => x.split(';')[0]).join('; ');
  await db.query('delete from otp_codes');
  const ra = await pide('/api/cuenta/codigo', { telefono: tel }), a = await ra.json(), aparato = galletas(ra); // S-94 · el código solo vale en el aparato que lo pidió
  const r = await pide('/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }, aparato);
  const c = [aparato, galletas(r)].filter(Boolean).join('; ');
  if (!r.ok || !c) throw new Error('no entró ' + r.status + ' ' + JSON.stringify(a).slice(0, 200));
  return c;
}
/* quién → [partes, ¿Mensajes?, ¿todo?, ¿es del equipo hoy?] */
const GENTE = { duena: ['owner', '{all}', 1, 1, 1], encargada: ['staff', '{all}', 1, 1, 1], mostrador: ['staff', '{msg}', 1, 0, 1], cocina: ['staff', '{cat}', 0, 0, 1], pausada: ['staff', '{msg}', 0, 0, 0], pausadaTodo: ['staff', '{all}', 0, 0, 0], exempleada: ['staff', '{msg}', 0, 0, 0],
  suspendida: ['staff', '{all}', 0, 0, 0], yaCumplio: ['staff', '{msg}', 1, 0, 1], silenciada: ['staff', '{msg}', 1, 0, 1] };
const quienes = (o) => Object.entries(GENTE).filter(([, g]) => g[o]).map(([k]) => k).sort().join(',');

(async () => {
  try {
    const TEL = {}, ID = {}, DE = {};
    for (const k of ['cliente', ...Object.keys(GENTE)]) { TEL[k] = telLibre(); ID[k] = await usuario(TEL[k], k[0].toUpperCase() + k.slice(1)); DE[ID[k]] = k; }
    await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id, geo, address, phone) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}', $3, st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton', '+15705550100')`, [N, `Una Puerta ${RUN}`, ID.duena]);
    for (const [k, g] of Object.entries(GENTE)) {
      await db.query(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status, panel_off_at, panel_off_by, panel_off_reason, removed_at, removed_reason)
        values ($1, $2, $3, $4, $5, $6, case when $7 then now() end, case when $7 then $8::uuid end, case when $7 then 'prueba' end, case when $6 = 'removed' then now() end, case when $6 = 'removed' then 'owner' end)`,
      [N, ID[k], g[0], k, g[1], k === 'exempleada' ? 'removed' : 'active', k.startsWith('pausada'), ID.duena]);
    }
    await db.query(`update users set status = 'suspended', status_until = null where id = $1`, [ID.suspendida]); await db.query(`update users set status = 'suspended', status_until = now() - interval '1 minute' where id = $1`, [ID.yaCumplio]); await db.query(`update users set status = 'muted', status_until = null where id = $1`, [ID.silenciada]);
    const cada = async (f) => { const L = []; for (const k of Object.keys(GENTE)) if (await f(ID[k], k)) L.push(k); return L.sort().join(','); };

    // Mensajes
    const M = cargarApp('apps/web/lib/mensajes.ts');
    const env = await M.enviarCliente(ID.cliente, N, 'Hola, ¿tienen mesa para hoy?');
    ok(env.ok, 'la clienta escribe', env);
    const h = (await M.hilosNegocio(N)).hilos[0].id;
    const avisadas = (await q(`select distinct user_id::text as id from notifications where user_id = any($1::uuid[])`, [Object.values(ID)])).map((x) => DE[x.id]).filter((k) => k !== 'cliente').sort().join(',');
    ok(avisadas === quienes(2), 'el mensaje avisa a quien lleva Mensajes hoy, y a nadie más', avisadas);
    const conv = await M.conversacionNegocio(N, h, ID.duena);
    ok(conv.equipo.map((x) => DE[x.id]).sort().join(',') === quienes(2), 'la lista para pasar la conversación es la misma', conv.equipo.map((x) => DE[x.id]));
    const asig = await cada(async (u) => (await M.asignarHilo(N, h, u)).ok);
    ok(asig === quienes(2), 'y la conversación solo se le pasa a una de ellas', asig);

    // Ayuda de To'Latino para el negocio
    const S = cargarApp('apps/web/lib/soporte.ts');
    const caso = await S.abrirCaso({ userId: ID.duena, negocio: N }, { tema: 'tecnico', texto: 'No encuentro dónde cambiar mi horario del domingo.' }, { dispositivo: { device: 'prueba', version: 'web' } });
    ok(caso.ok, 'la dueña abre un caso', caso);
    const ven = await cada(async (u) => !!(await S.casoVecino({ userId: u, negocio: N }, caso.numero)));
    ok(ven === quienes(3), 'el caso del negocio lo ve quien lleva todo hoy', ven);
    const listan = await cada(async (u) => (await S.misCasos({ userId: u, negocio: N })).length > 0);
    ok(listan === quienes(3), 'y así sale en su lista', listan);
    const abren = await cada(async (u) => (await S.abrirCaso({ userId: u, negocio: N }, { tema: 'tecnico', texto: 'Necesito ayuda para cambiar una foto de la página.' }, { dispositivo: { device: 'prueba', version: 'web' } })).ok);
    ok(abren === quienes(4), 'un caso a nombre del negocio lo abre quien es del equipo hoy', abren);

    // El Compa del panel y la ayuda
    const C = cargarApp('apps/web/lib/compa/contexto-panel.ts');
    const ctx = await cada(async (u) => !!(await C.contextoPanel(u, N, 'es')));
    ok(ctx === quienes(4), 'El Compa del panel responde a quien es del equipo hoy', ctx);
    const A = cargarApp('apps/web/lib/compa/ayuda-indice.ts', { '../../../../scripts/ayuda/forma.mjs': {} });
    const aud = await cada(async (u) => (await A.audienciasDe(u)).includes('negocio'));
    ok(aud === quienes(4), 'la ayuda para negocios, también', aud);
    const por = await cada(async (u) => (await A.audienciasDe(u)).includes('portero'));
    ok(por === quienes(3), 'y la de la puerta, a quien lleva Eventos', por);

    // Tus negocios (para entrar al panel) y la base directa
    const P = cargarApp('apps/web/lib/panel.ts');
    const mios = await cada(async (u) => (await P.misNegocios(u)).some((x) => x.id === N));
    ok(mios === quienes(4), 'el panel se le ofrece a quien es del equipo hoy', mios);

    // La foto de un caso (la ruta real, con la entrega del almacén de mentira)
    const foto = crypto.randomUUID();
    const cid = (await q1(`select id::text from support_cases where number = $1`, [caso.numero])).id;
    await db.query(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, private, sort) values ($1::uuid, 'support', $2, 'privado/a/' || $1::uuid::text || '.webp', 10, 10, $3, 'visible', true, 0)`, [foto, cid, ID.duena]);
    let quien = null;
    const R = cargarApp('apps/web/app/api/ayuda/foto/[id]/route.ts', { '@/lib/cuenta': { yo: async () => (quien ? { id: quien } : null) }, '@/lib/admin': { staff: async () => null }, '@/lib/entrega-privada': { entregarPrivado: async () => new Response('foto', { status: 200 }) } });
    const fotoVen = await cada(async (u) => { quien = u; return (await R.GET(new Request(`${B}/api/ayuda/foto/${foto}`), { params: Promise.resolve({ id: foto }) })).status === 200; });
    ok(fotoVen === quienes(3), 'la foto del caso la ve quien ve el caso', fotoVen);

    // Lo servido, con su sesión: Publicar un evento
    const publican = [];
    for (const k of Object.keys(GENTE)) if (k !== 'suspendida') { // suspendida: no puede ni entrar a su cuenta
      const p = await (await fetch(`${B}/eventos/publicar`, { headers: { cookie: await entrar(TEL[k]) } })).text();
      // 27 dic (LO) · El nombre viaja también en el menú de arriba, a quien abre el panel (id, name, dueno, foto): esa copia se quita y solo se mira la oferta de la página.
      const sinMenu = p.replace(/\{\\?"id\\?":\\?"[^"\\]+\\?",\\?"name\\?":\\?"[^"\\]+\\?",\\?"dueno\\?":(?:true|false),\\?"foto\\?":(?:null|\\?"[^"\\]*\\?")\}/g, '');
      if (sinMenu.includes(`Una Puerta ${RUN}`)) publican.push(k);
    }
    ok(publican.sort().join(',') === quienes(3), 'Publicar un evento ofrece el negocio a quien lleva Eventos hoy', publican);
  } finally {
    await db.query(`update businesses set status = 'closed' where id = $1`, [N]).catch(() => undefined);
    await db.end().catch(() => undefined);
  }
  console.log(malas ? `✗ equipo-una-puerta: ${malas} fallas` : '✓ equipo-una-puerta');
  process.exit(malas ? 1 : 0);
})().catch((e) => { console.error('✗', e.stack || e); process.exit(1); });
