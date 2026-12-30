// AUT-60 (24 dic) · Lo que un aviso abre existe. Había avisos (reseña nueva, equipo, quedan pocos, alcohol) que abrían «No encontramos esta página».
//   1. cada enlace al panel escrito en el código (avisos y botones) se abre en la app real con el dueño de un negocio: ninguno da 404;
//   2. cada otro enlace de un aviso (/pedido/…, /cuenta/…) tiene su pantalla en apps/web/app;
//   3. las direcciones viejas de los avisos ya mandados llevan a su sitio; una inventada sigue dando 404;
//   4. al tocar el aviso en la campana (teléfono) se abre lo que dice.
// Uso: node pruebas/e2e/avisos-abren.cjs [carpeta de capturas]
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'), { execSync } = require('child_process'), fs = require('fs'), path = require('path');
const { telLibre } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, FOTOS = process.argv[2] || '', APP = path.join(__dirname, '../../apps/web');
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
let n = 0, fallas = 0; const ok = (c, m) => { n++; if (c) console.log('  ✓', m); else { fallas++; console.log('  ✗', m); } };
const archivos = (d, f) => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.name === 'node_modules' || x.name === '.next' ? [] : x.isDirectory() ? archivos(path.join(d, x.name), f) : f.test(x.name) ? [path.join(d, x.name)] : []));
// Una plantilla `…${…}…` con sus llaves anidadas: cada ${…} queda como «§».
const plano = (s, i) => { let o = ''; const q = s[i]; for (i++; i < s.length && s[i] !== q; i++) { if (q === '`' && s[i] === '$' && s[i + 1] === '{') { let k = 1; for (i += 2; k; i++) k += s[i] === '{' ? 1 : s[i] === '}' ? -1 : 0; i--; o += '§'; } else o += s[i]; } return o; };

(async () => {
  const panel = new Map(), otros = new Map();
  for (const f of [...archivos(path.join(APP, 'lib'), /\.tsx?$/), ...archivos(path.join(APP, 'app'), /\.tsx?$/)]) {
    const s = fs.readFileSync(f, 'utf8'), en = (i) => `${path.relative(APP, f)}:${s.slice(0, i).split('\n').length}`;
    for (const m of s.matchAll(/`\/panel\/\$\{/g)) { const p = plano(s, m.index).split(/[?#]/)[0]; const r = /^\/panel\/§((?:\/[a-z-]+)*)$/.exec(p); if (r) panel.set(r[1], [...(panel.get(r[1]) ?? []), en(m.index)]); }
    for (const m of s.matchAll(/href: ([`"])\/(?!panel\/)/g)) { const p = plano(s, m.index + 6).split(/[?#]/)[0]; otros.set(p, [...(otros.get(p) ?? []), en(m.index)]); }
  }
  ok(panel.size >= 20 && otros.size >= 50 && panel.has('/pagina/resenas') && otros.has('/pedido/§'), `se leyeron los enlaces (${panel.size} del panel, ${otros.size} de lo demás)`);

  const tel = telLibre(), BIZ = 'sabor-dominicano', MERC = 'mercado-agricultores-hzl', FE = 'iglesia-fuente-de-vida', CAMION = 'chimi-el-primo' /* C-9 · sus paradas solo abren en un negocio con camión */, TURNOS = 'iglesias.turnos', turnosEstaba = sql(`select enabled from feature_flags where key = '${TURNOS}'`) === 't', limpioEstaba = sql(`select enabled from feature_flags where key = 'panel.limpio'`) === 't';
  const id = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test, notif_prefs) values ('+1${tel}', now(), 'Dueña', 'Prueba', 'hzl', 'es', true, '{"quiet": false}') returning id`);
  const m = sql(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ('${BIZ}', '${id}', 'staff', 'Dueña Prueba', 'active', '{all}') returning id`);
  const m2 = sql(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ('${MERC}', '${id}', 'staff', 'Dueña Prueba', 'active', '{all}') returning id`);
  const mCam = sql(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ('${CAMION}', '${id}', 'staff', 'Dueña Prueba', 'active', '{all}') returning id`);
  const m3 = sql(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ('${FE}', '${id}', 'staff', 'Dueña Prueba', 'active', '{all}') returning id`);
  const b = await chromium.launch(), err = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage(); p.on('pageerror', (e) => err.push(e.message));
    await p.goto(B + '/entrar'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba });
    const abre = async (u) => { const r = await p.request.get(B + u); const t = await r.text(); return { st: r.status(), url: r.url().replace(B, ''), no: r.status() === 404 || />\s*(No encontramos esta página|Sin acceso a esta área)\s*</.test(t) }; };

    console.log('1 · El panel');
    // Los puestos son de un mercado de agricultores y los turnos de una iglesia (con su interruptor encendido): esas pantallas se abren en el suyo (en otro negocio no existen).
    sql(`update feature_flags set enabled = true where key = '${TURNOS}'`);
    // 30 dic (LU) · Un enlace que solo está escrito en app/panel/limpio/ solo se pinta con panel.limpio encendido: se abre como se ve, con él encendido; apagado, quien lo tenga guardado cae en Hoy.
    const limpio = (d) => d.every((x) => x.startsWith('app/panel/limpio/')), LIMPIO = (si) => sql(`update feature_flags set enabled = ${si} where key = 'panel.limpio'`);
    LIMPIO(false); for (const [r, d] of [...panel].filter(([, d]) => limpio(d))) { const x = await abre(`/panel/${BIZ}${r}`); ok(!x.no && x.st === 200 && x.url === `/panel/${BIZ}/hoy`, `con el panel nuevo apagado, ${r} lleva a Hoy (${x.st} ${x.url}, ${d.join(', ')})`); }
    for (const [r, donde] of [...panel].sort()) { LIMPIO(limpio(donde)); const de = /(^|\/)puestos$/.test(r) ? MERC : r === '/turnos' ? FE : r === '/paradas' ? CAMION : BIZ, x = await abre(`/panel/${de}${r}`), va = r === '/citas' ? '/hoy' : r, bien = !x.no && x.st === 200 && x.url === `/panel/${de}${va}`; /* «Mis citas» es de quien solo lleva las suyas (mis-citas.cjs la abre con esa persona); a la dueña la lleva a Hoy, con todas */ ok(bien, `/panel/{negocio}${r}${bien ? '' : ` → ${x.st} ${x.url} (${donde.join(', ')})`}`); }

    LIMPIO(limpioEstaba);

    console.log('2 · Lo demás');
    const rutas = archivos(path.join(APP, 'app'), /^(page|route)\.tsx?$/).map((f) => '/' + path.relative(path.join(APP, 'app'), path.dirname(f)).split(path.sep).filter((x) => !/^\(.*\)$/.test(x)).join('/'));
    const cabe = (h) => rutas.some((r) => { const R = r.split('/').filter(Boolean), H = h.split('/').filter(Boolean); return R.length === H.length && R.every((x, i) => (/^\[/.test(x) ? true : x === H[i])); });
    const malos = [...otros].filter(([h]) => !cabe(h)); ok(!malos.length, `todos tienen su pantalla ${malos.map(([h, d]) => `${h} (${d.join(', ')})`).join(' · ')}`);
    ok(!cabe('/pedido') && !cabe('/panel-inventado'), 'y una que no existe se nota');

    console.log('3 · Las direcciones viejas');
    for (const [v, r] of [['resenas', 'pagina/resenas'], ['equipo', 'pagina/equipo'], ['menu', 'vendes/menu'], ['dlv', 'entrega']]) { const x = await abre(`/panel/${BIZ}/${v}`); ok(x.st === 200 && !x.no && x.url === `/panel/${BIZ}/${r}`, `/${v} → /${r}`); }
    ok((await abre(`/panel/${BIZ}/constructor`)).no && (await abre(`/panel/${BIZ}/inventada`)).no, 'una inventada sigue dando «No encontramos esta página»');

    console.log('4 · Tocar el aviso');
    const rid = sql(`select id from reviews where business_id = '${BIZ}' and status = 'visible' order by id limit 1`), item = sql(`select id || '|' || (name->>'es') from items where business_id = '${BIZ}' and module = 'menu' and status = 'live' order by id limit 1`).split('|');
    for (const [k, t, h, ve] of [['resena', 'Reseña de prueba', `/pagina/resenas?det=rev:${rid}`, 'textarea, button:has-text("Guardar cambios"), button:has-text("Editar")'], ['quedan', 'Quedan pocos de prueba', `/vendes/menu?det=item:${item[0]}`, `input[value="${item[1]}"]`], ['equipo', 'Equipo de prueba', '/pagina/equipo', 'text=Dueña Prueba']]) {
      sql(`insert into notifications (user_id, city_id, tpl, title, body, href) values ('${id}', 'hzl', 'biz_resena', '${t}', 'Aviso de prueba', '/panel/${BIZ}${h}')`);
      await p.goto(B + '/avisos'); await p.getByText(t).first().click(); await p.waitForURL((u) => u.pathname.startsWith(`/panel/${BIZ}`), { timeout: 30000 });
      const vio = await p.locator(ve).first().waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false); ok(vio && !(await p.getByText('No encontramos esta página').count()), `${k}: abre lo que dice`);
      if (FOTOS) await p.screenshot({ path: `${FOTOS}/abre-${k}.png` });
    }
    ok(!err.length, `sin errores en la página ${err.join(' | ').slice(0, 200)}`);
  } catch (e) { fallas++; console.log('  ✗ se detuvo:', String(e.stack || e).slice(0, 700)); } finally {
    await b.close(); sql(`delete from business_members where id in ('${m}', '${m2}', '${m3}', '${mCam}'); update feature_flags set enabled = ${turnosEstaba} where key = '${TURNOS}'; update feature_flags set enabled = ${limpioEstaba} where key = 'panel.limpio'; delete from notifications where user_id = '${id}' and body = 'Aviso de prueba'; update sessions set signed_out_at = now() where user_id = '${id}' and signed_out_at is null;`);
  }
  console.log(fallas ? `\n✗ ${fallas} de ${n}` : `\nOK (${n} comprobaciones)`); process.exit(fallas ? 1 : 0);
})();
