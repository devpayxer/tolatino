// 10 dic (LAUNCH «TOLATINO_ENTORNO sin valor cae a "local"» y «Código de arranque del primer Admin») · De punta a punta, sobre lo construido:
//   1. EL SERVIDOR CONSTRUIDO (el standalone que sirve esta corrida, NODE_ENV=production): sin TOLATINO_ENTORNO, con «local» o con uno que no se conoce
//      NO arranca (sale con código 1 y el motivo del candado); con «pruebas» arranca y contesta. Cada uno en su propio puerto, sin base.
//   2. El servidor de la corrida (TOLATINO_ENTORNO=pruebas) dice su entorno en /api/salud.
//   3. Los archivos reales (lib/entorno.ts y lib/arranque.ts, cargados como en el servidor): la regla de cada entorno y, en producción, la huella del
//      código de arranque solo sale de ADMIN_ARRANQUE_HUELLA (la del repo nunca); con ella, ese código sí y otro no.
//   4. lib/admin.ts › arrancar REAL contra la base de la corrida: tope de intentos fallidos por persona (5) y por conexión (20) en 10 minutos, una fila
//      de auditoría por intento fallido (solo el motivo, nunca el código) y, si la base no responde, «espera» (cerrado).
// Uso: node pruebas/correr.mjs --servir segent9b
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), net = require('net');
const { spawn } = require('child_process');
const { createHash } = require('crypto');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { randomUUID, randomBytes } = require('crypto');

let fallas = 0;
const ok = (c, m) => { if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const SERVER = path.join(ENT.RAIZ, 'apps/web/.next/standalone/apps/web/server.js');
const libre = () => new Promise((res, rej) => { const s = net.createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });

/* Arranca el servidor construido con SOLO este entorno (nada del proceso de la prueba: ni base ni secretos) y espera: o sale, o contesta. */
async function arrancar(extra) {
  const puerto = await libre();
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: 'production', PORT: String(puerto), HOSTNAME: '127.0.0.1', TOLATINO_SMS_MODO: 'telnyx', ...extra };
  for (const k of Object.keys(env)) if (env[k] === undefined) delete env[k];
  const p = spawn(process.execPath, [SERVER], { cwd: path.dirname(SERVER), env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  p.stdout.on('data', (d) => { log += d; }); p.stderr.on('data', (d) => { log += d; });
  const salio = new Promise((res) => p.once('exit', (code) => res(code)));
  const limite = Date.now() + 30000;
  let contesta = null, codigo = null;
  while (Date.now() < limite) {
    const r = await Promise.race([salio.then((c) => ({ c })), new Promise((res) => setTimeout(() => res(null), 500))]);
    if (r) { codigo = r.c; break; }
    try { const x = await fetch(`http://127.0.0.1:${puerto}/robots.txt`, { signal: AbortSignal.timeout(3000) }); contesta = x.status; break; } catch { /* todavía no */ }
  }
  if (codigo === null) { p.kill('SIGTERM'); await Promise.race([salio, new Promise((r) => setTimeout(r, 5000))]); if (p.exitCode === null) p.kill('SIGKILL'); } // ESPERA-FIJA: tope de 5 s para que el servidor hijo salga tras SIGTERM (termina antes si sale)
  return { codigo, contesta, log };
}

(async () => {
  console.log('1. El servidor construido: sin un entorno conocido no arranca');
  if (!fs.existsSync(SERVER)) { ok(false, `no está construido (${path.relative(ENT.RAIZ, SERVER)}): corre con --servir`); }
  else {
    for (const [valor, que] of [[undefined, 'sin TOLATINO_ENTORNO'], ['', 'con TOLATINO_ENTORNO vacía'], ['local', 'con «local» (solo el desarrollo)'], ['produccion ', 'control raro: «produccion » con espacio (se recorta: arranca)'], ['prueba', 'con un valor que no se conoce («prueba»)']]) {
      // Seguridad · S-03 · producción además pide la llave que firma quién pide: el control raro la lleva (su falta se mira abajo).
      const r = await arrancar({ TOLATINO_ENTORNO: valor, AUTH_SECRET: 'x'.repeat(40), ...(valor === 'produccion ' ? { DB_ACCESO_LLAVE: randomBytes(32).toString('hex') } : {}) });
      if (valor === 'produccion ') ok(r.codigo === null && r.contesta !== null, `${que}: contesta (${r.contesta})`);
      else ok(r.codigo === 1 && /CANDADO: TOLATINO_ENTORNO/.test(r.log) && r.contesta === null, `${que}: sale con 1 y el motivo («${(/CANDADO:[^\n]*/.exec(r.log) ?? [''])[0].slice(0, 90)}»)`);
    }
    const sinLlave = await arrancar({ TOLATINO_ENTORNO: 'produccion', AUTH_SECRET: 'x'.repeat(40) });
    ok(sinLlave.codigo === 1 && /CANDADO: falta DB_ACCESO_LLAVE/.test(sinLlave.log) && sinLlave.contesta === null, `producción sin DB_ACCESO_LLAVE: sale con 1 y el motivo («${(/CANDADO:[^\n]*/.exec(sinLlave.log) ?? [''])[0].slice(0, 90)}»)`);
    const r = await arrancar({ TOLATINO_ENTORNO: 'pruebas', TOLATINO_SMS_MODO: 'pruebas', AUTH_SECRET: 'x'.repeat(40) });
    ok(r.codigo === null && r.contesta === 200, `control: con «pruebas» arranca y contesta (${r.contesta})`);
  }

  console.log('\n2. El servidor de la corrida dice su entorno');
  try {
    const j = await (await fetch(`${ENT.B}/api/salud`, { signal: AbortSignal.timeout(15000) })).json();
    ok(j.entorno === 'pruebas', `/api/salud: entorno «${j.entorno}»`);
  } catch (e) { ok(false, `/api/salud no contesta: ${e.message}`); }

  console.log('\n3. Los archivos reales');
  const antes = { e: process.env.TOLATINO_ENTORNO, n: process.env.NODE_ENV, h: process.env.ADMIN_ARRANQUE_HUELLA };
  const poner = (k, v) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; };
  try {
    poner('NODE_ENV', undefined); poner('ADMIN_ARRANQUE_HUELLA', undefined);
    const E = cargar('apps/web/lib/entorno.ts');
    poner('TOLATINO_ENTORNO', undefined);
    ok(E.entornoActual() === 'local', 'una prueba de Node sin la variable: local');
    poner('TOLATINO_ENTORNO', 'ensayo');
    ok(E.entornoActual() === 'produccion', 'el ensayo se comporta como producción');
    poner('NODE_ENV', 'production'); poner('TOLATINO_ENTORNO', undefined);
    ok(E.entornoActual() === 'produccion', 'un servidor construido sin la variable: producción');
    let negado = false; try { E.exigirEntorno(); } catch { negado = true; }
    ok(negado, '… y el candado se niega');
    poner('NODE_ENV', undefined);

    const CIF = cargar('apps/web/lib/cifrado.ts');
    const dat = process.env.DATOS_SECRET; delete process.env.DATOS_SECRET;
    try {
      poner('TOLATINO_ENTORNO', 'produccion');
      let cayo = false; try { CIF.cifrar('x'); } catch { cayo = true; }
      ok(cayo, 'cifrado: en producción sin DATOS_SECRET no cifra con la llave del sandbox');
      poner('NODE_ENV', 'production'); poner('TOLATINO_ENTORNO', undefined);
      cayo = false; try { CIF.cifrar('x'); } catch { cayo = true; }
      ok(cayo, 'cifrado: en un servidor sin la variable, tampoco (antes: llave del sandbox)');
      poner('NODE_ENV', undefined); poner('TOLATINO_ENTORNO', 'pruebas');
      ok(CIF.descifrar(CIF.cifrar('hola')) === 'hola', 'control: en el sandbox, la derivada');
    } finally { if (dat !== undefined) process.env.DATOS_SECRET = dat; }

    const A = cargar('apps/web/lib/arranque.ts');
    const C = 'K7QM-2HXP-9RTV-WC4N-JL8D', OTRO = 'K7QM-2HXP-9RTV-WC4N-JL8E';
    const h = createHash('sha256').update(C).digest('hex');
    ok(A.huellaDeCodigo(' k7qm 2hxp-9rtv wc4n jl8d ') === h, 'la huella es la del código normalizado (como lo escribe el fundador)');
    poner('TOLATINO_ENTORNO', 'produccion');
    ok(A.huellaVigente() === null && !A.codigoDeArranqueValido(C), 'producción sin ADMIN_ARRANQUE_HUELLA: no hay arranque (la del repo no sirve)');
    poner('ADMIN_ARRANQUE_HUELLA', A.HUELLA_SANDBOX);
    ok(A.huellaVigente() === null, 'producción con la huella del sandbox en el entorno: tampoco');
    poner('ADMIN_ARRANQUE_HUELLA', h);
    ok(A.codigoDeArranqueValido(C) && !A.codigoDeArranqueValido(OTRO) && !A.codigoDeArranqueValido('K7QM'), 'producción con SU huella: ese código sí; otro o uno corto, no');
    poner('ADMIN_ARRANQUE_HUELLA', undefined); poner('NODE_ENV', 'production'); poner('TOLATINO_ENTORNO', undefined);
    ok(A.huellaVigente() === null, 'un servidor sin entorno: tampoco usa la del repo');
    poner('NODE_ENV', undefined); poner('TOLATINO_ENTORNO', 'pruebas');
    ok(A.huellaVigente() === A.HUELLA_SANDBOX && !A.codigoDeArranqueValido(C), 'control: en el sandbox, la del repo');
  } finally { poner('TOLATINO_ENTORNO', antes.e); poner('NODE_ENV', antes.n); poner('ADMIN_ARRANQUE_HUELLA', antes.h); }

  console.log('\n4. El tope de intentos fallidos del arranque (lib/admin.ts real, la base de la corrida)');
  {
    const { Pool } = require(require.resolve('pg', { paths: [path.join(ENT.RAIZ, 'apps/web')] }));
    const pg = new Pool({ connectionString: ENT.DBURL, max: 2 });
    const S = { u: null, ip: null };
    const A = cargarApp('apps/web/lib/admin.ts', { 'apps/web/lib/cuenta.ts': { yo: async () => S.u, ipCliente: async () => S.ip } });
    // Direcciones de documentación (RFC 3849) al azar: cada corrida tiene su propia conexión y sus propias personas (los topes viven 10 minutos).
    const ipNueva = () => `2001:db8:${randomBytes(2).toString('hex')}::${randomBytes(2).toString('hex')}`;
    const MALO = 'ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ';
    try {
      S.u = { id: randomUUID(), first_name: 'Prueba' }; S.ip = ipNueva();
      const r = [];
      for (let k = 0; k < 6; k++) r.push(await A.arrancar(MALO));
      ok(r.slice(0, 5).every((x) => x === 'no') && r[5] === 'espera', `por persona: 5 códigos malos dicen «no» y el 6.º «espera» sin mirar el código (${r.join(', ')})`);
      const filas = (await pg.query(`select after, reason from audit_entries where action = 'equipo.arranque_fallido' and actor_id = $1 order by id`, [S.u.id])).rows;
      const motivos = filas.map((f) => f.after?.motivo);
      ok(filas.length === 6 && motivos.filter((m) => m === 'codigo').length === 5 && motivos[5] === 'tope', `una fila de auditoría por intento fallido (${filas.length}: ${motivos.join(', ')})`);
      ok(!JSON.stringify(filas).includes('ZZZZ'), 'la auditoría nunca guarda el código escrito');
      S.u = { id: randomUUID(), first_name: 'Otra' };
      ok((await A.arrancar(MALO)) === 'no', 'otra persona en la misma conexión sigue pudiendo intentar (el tope es de cada una)');
      // Por conexión: 20 fallos de personas distintas desde la misma IP llenan su tope.
      S.ip = ipNueva();
      for (let k = 0; k < 20; k++) { S.u = { id: randomUUID(), first_name: 'P' }; await A.arrancar(MALO); }
      S.u = { id: randomUUID(), first_name: 'Nueva' };
      ok((await A.arrancar(MALO)) === 'espera', 'por conexión: tras 20 fallos de personas distintas desde la misma IP, una persona nueva espera');
      S.ip = ipNueva();
      ok((await A.arrancar(MALO)) === 'no', 'control: esa persona desde otra conexión, sí intenta');
      S.u = null;
      ok((await A.arrancar(MALO)) === 'no', 'sin sesión: «no» (y nada que contar)');
    } finally { await pg.end().catch(() => undefined); }
    const caida = { db: () => ({ query: async () => { throw new Error('sin base'); } }), tx: async () => { throw new Error('sin base'); } };
    const AC = cargarApp('apps/web/lib/admin.ts', { 'apps/web/lib/cuenta.ts': { yo: async () => ({ id: randomUUID(), first_name: 'X' }), ipCliente: async () => null }, 'apps/web/lib/db.ts': caida });
    ok((await AC.arrancar(MALO)) === 'espera', 'si la base no responde, el tope está lleno: «espera» (cerrado)');
  }

  console.log(fallas ? `\n✗ ${fallas} fallo(s)` : '\n✓ segent9b: todo en verde');
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('✗', e.stack || e.message); process.exit(1); });
