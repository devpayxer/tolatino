// 24 dic · Seguridad · S-118 · El canal de mensajes en vivo se corta para quien ya no entra: suspendido, sin sesión, o sin la parte «Mensajes» de ese negocio. Con la app servida.
const ENT = require('../lib/entorno.cjs'), { panelAcciones } = require('../lib/panel-acciones.cjs'), http = require('http');
let n = 0, mal = 0; const ok = (x, m) => { n++; if (!x) mal++; console.log(`  ${x ? '✓' : '✗'} ${m}`); };
const abrir = (token, q = '') => new Promise((listo) => { const r = http.get(`${ENT.B}/api/vivo${q}`, { headers: { cookie: `tl_s=${token}` } }, (res) => { const x = { s: res.statusCode, fin: false, cerrar: () => r.destroy() }; res.on('data', () => undefined); res.on('end', () => { x.fin = true; }); res.on('error', () => { x.fin = true; }); listo(x); }); });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const P = panelAcciones(), { db } = P;
  try {
    const due = await P.persona('Dueña'), b = (await P.negocio('NEG-BELL', due, 'Vivo SC')).id, C = [];
    for (const [que, hace] of [['suspendida', (u) => db.query(`update users set status = 'suspended', status_until = null where id = $1`, [u])], ['con la sesión cerrada', (u) => db.query(`update sessions set signed_out_at = now() where user_id = $1`, [u])],
      ['sin la parte «Mensajes»', (u) => db.query(`update business_members set panel_access = '{ord}' where user_id = $1`, [u])], ['como siempre', async () => undefined]]) {
      const u = await P.persona('Equipo'); await P.equipoCon(b, u, ['msg']); const t = await P.sesion(u); C.push([que, hace, u, t, await abrir(t, `?negocio=${b}`)]);
    }
    ok(C.every(([, , , , c]) => c.s === 200), 'los cuatro escuchan'); await espera(1500); ok(C.every(([, , , , c]) => !c.fin), 'y siguen abiertos');
    for (const [, hace, u] of C) await hace(u); await espera(24000);
    for (const [que, , , t, c] of C) { const sigue = que === 'como siempre'; ok(c.fin === !sigue, `${que}: ${sigue ? 'sigue abierto' : 'se corta en el latido siguiente'}`); if (!sigue) { const o = await abrir(t, `?negocio=${b}`); ok(o.s === 404, `${que}: y no vuelve a entrar (${o.s})`); o.cerrar(); } c.cerrar(); }
    await db.query(`update businesses set status = 'closed' where id = $1`, [b]);
  } catch (e) { mal++; console.log('  ✗ error:', e.message); }
  await P.cerrarSesiones(); console.log(mal ? `✗ vivo-cuenta-suspendida: ${mal} de ${n}` : `✓ vivo-cuenta-suspendida: ${n}/${n}`); process.exit(mal ? 1 : 0);
})();
