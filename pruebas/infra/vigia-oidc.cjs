/* Seguridad · S-12 · verificarVigia (lo corre pruebas/infra/vigia-oidc.test.sh con el oidc.ts real compilado aparte). Un token de «Estado del sandbox»
   o de «Ayuda editada» (main o pruebas, schedule o workflow_dispatch, audiencia tolatino-vigia) entra solo en la ruta de SU flujo; sale con su motivo:
   la audiencia de las tiendas, otro repo o id, otro dueño, un entorno, otra rama o una etiqueta, un push o un pull request, otro flujo, el flujo de
   otra rama, un runner propio, vencido, sin jti o con un jti raro, firma de otra llave y alg none. */
const path = require('path');
const O = require(path.join(process.env.CONTRATO_OUT, 'oidc.js')), gh = require(path.join(__dirname, '../../scripts/tiendas-sim/github.cjs'));
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const R = 'devpayxer/tolatino';
const vig = (flujo, o = {}) => {
  const ref = o.ref ?? 'refs/heads/main', w = `${R}/.github/workflows/${flujo}.yml@${ref}`;
  return gh.claims({ aud: 'tolatino-vigia', environment: null, sub: `repo:${R}:ref:${ref}`, event_name: 'schedule', job_workflow_ref: w, workflow_ref: w, ...o, ref });
};
(async () => {
  const S = await gh.arrancar({});
  try {
    const L = O.llavesDe(S.url + '/.well-known/jwks', async (u) => (await fetch(u)).json());
    const ESP = { ramas: ['refs/heads/main', 'refs/heads/pruebas'], flujos: ['estado-sandbox'] };
    const v = (c, esp = ESP) => O.verificarVigia(S.firmar(c), L, esp);
    console.log('La vigía del CI (tokens de prueba)');
    let r = await v(vig('estado-sandbox'));
    ok(r.ok && r.flujo === 'estado-sandbox', 'Estado del sandbox (main, schedule) entra en su ruta');
    ok((await v(vig('estado-sandbox', { ref: 'refs/heads/pruebas', event_name: 'workflow_dispatch' }))).ok, 'desde pruebas y a mano también');
    r = await v(vig('ayuda-ediciones'), { ...ESP, flujos: ['ayuda-ediciones'] });
    ok(r.ok && r.flujo === 'ayuda-ediciones', 'Ayuda editada entra en la suya');
    const casos = [
      ['Ayuda editada en la ruta del estado', vig('ayuda-ediciones'), 'flujo'],
      ['la audiencia de las tiendas', vig('estado-sandbox', { aud: 'tolatino-tiendas' }), 'aud'],
      ['dos audiencias', vig('estado-sandbox', { aud: ['tolatino-vigia', 'tolatino-tiendas'] }), 'aud'],
      ['otro repositorio', vig('estado-sandbox', { repository: 'ajeno/tolatino' }), 'repo'],
      ['otro id del repositorio', vig('estado-sandbox', { repository_id: '999' }), 'repo'],
      ['otro dueño', vig('estado-sandbox', { repository_owner_id: '1' }), 'dueno'],
      ['con un entorno', vig('estado-sandbox', { environment: 'tiendas' }), 'entorno'],
      ['rama produccion', vig('estado-sandbox', { ref: 'refs/heads/produccion' }), 'rama'],
      ['otra rama', vig('estado-sandbox', { ref: 'refs/heads/parche' }), 'rama'],
      ['una etiqueta', vig('estado-sandbox', { ref_type: 'tag' }), 'rama'],
      ['sub de otra rama', vig('estado-sandbox', { sub: `repo:${R}:ref:refs/heads/parche` }), 'sub'],
      ['evento push', vig('estado-sandbox', { event_name: 'push' }), 'evento'],
      ['evento pull_request', vig('estado-sandbox', { event_name: 'pull_request' }), 'evento'],
      ['otro flujo del repo (tiendas.yml)', gh.claims({ aud: 'tolatino-vigia', environment: null, sub: `repo:${R}:ref:refs/heads/main`, ref: 'refs/heads/main', event_name: 'schedule', job_workflow_ref: `${R}/.github/workflows/tiendas.yml@refs/heads/main`, workflow_ref: `${R}/.github/workflows/tiendas.yml@refs/heads/main` }), 'flujo'],
      ['el flujo de otra rama', vig('estado-sandbox', { job_workflow_ref: `${R}/.github/workflows/estado-sandbox.yml@refs/heads/parche` }), 'flujo'],
      ['un flujo reutilizable ajeno', vig('estado-sandbox', { job_workflow_ref: `ajeno/x/.github/workflows/estado-sandbox.yml@refs/heads/main` }), 'flujo'],
      ['runner propio', vig('estado-sandbox', { runner_environment: 'self-hosted' }), 'runner'],
      ['desde un pull request', vig('estado-sandbox', { head_ref: 'parche' }), 'pr'],
      ['vencido', vig('estado-sandbox', { iat: Math.floor(Date.now() / 1000) - 1200, nbf: Math.floor(Date.now() / 1000) - 1800, exp: Math.floor(Date.now() / 1000) - 600 }), 'vencido'],
      ['vida de dos horas', vig('estado-sandbox', { exp: Math.floor(Date.now() / 1000) + 7200 }), 'vida'],
      ['sin jti', vig('estado-sandbox', { jti: undefined }), 'jti'],
      ['jti corto', vig('estado-sandbox', { jti: 'x' }), 'jti'],
      ['otro emisor', vig('estado-sandbox', { iss: 'https://token.actions.githubusercontent.com.ejemplo' }), 'iss'],
    ];
    for (const [que, c, m] of casos) { const x = await v(c); ok(!x.ok && x.motivo === m, `${que} → ${x.motivo}`); }
    ok(!(await v(vig('estado-sandbox'), { ramas: [], flujos: ['estado-sandbox'] })).ok, 'sin ramas permitidas (producción) nada entra');
    const c0 = vig('estado-sandbox'), b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
    const x1 = await O.verificarVigia(S.firmar(c0, { kid: S.llaves[1].kid, kidFalso: S.llaves[0].kid }), L, ESP);
    ok(!x1.ok && x1.motivo === 'firma', 'firma de otra llave → firma');
    const x2 = await O.verificarVigia(`${b64({ alg: 'none', kid: S.llaves[0].kid })}.${S.firmar(c0).split('.')[1]}.AAAA`, L, ESP);
    ok(!x2.ok && x2.motivo === 'alg', 'alg none → alg');
    const x3 = await O.verificar(S.firmar(c0), L, { ramas: ['refs/heads/main'] });
    ok(!x3.ok && x3.motivo === 'aud', 'un token de la vigía no sirve en las tiendas → aud');
    console.log(`\n${n} comprobaciones de la vigía en verde`);
  } finally { await S.cerrar?.(); }
  process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
