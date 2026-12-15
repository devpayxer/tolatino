// Prueba al revés de migracionServidaIntacta (15 dic, fallo real: se editó una migración ya aplicada en el sandbox y nada lo cazó). Se cambia el
// contenido de una migración que ya está en la rama servida (la base común con origin/pruebas) y se borra otra: el guardián tiene que fallar con SU
// mensaje; una migración nueva (que no está en la rama servida) no lo hace caer. Se restaura siempre. Solo textos (no toca la base).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'migracionServidaIntacta', MD = 'packages/db/migrations';
let base = '';
try { base = execSync('git merge-base HEAD refs/remotes/origin/pruebas', { cwd: R, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { base = ''; }
if (!base) { console.log(`  ✗ ${G}: sin origin/pruebas en este clon (hace falta la historia: fetch-depth 0)`); process.exit(1); }
const servidas = execSync(`git ls-tree --name-only ${base} ${MD}/`, { cwd: R, encoding: 'utf8' }).split('\n').filter((x) => /\/\d{4}_[^/]*\.sql$/.test(x)).sort();
const vieja = servidas[0], ultima = servidas[servidas.length - 1];
const nueva = `${MD}/${String(Number(fs.readdirSync(path.join(R, MD)).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort().pop().slice(0, 4)) + 1).padStart(4, '0')}_zz_alreves_servida.sql`;
const casos = [
  ['cambia una servida (la última)', ultima, (t) => t + '\n-- zz al revés\n', /cambió de contenido/],
  ['cambia una servida (la primera)', vieja, (t) => t.replace(/;/, '; '), /cambió de contenido/],
  ['borra una servida', ultima, null, /desapareció/],
  // La nueva se marca en git (add -N, como quedaría al hacer commit): así el diff la ve como «A» y el caso mide el filtro DMT (revisión del 15 dic).
  ['una migración nueva no cae', nueva, () => 'select 1;\n', null, true],
];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; }
  catch (e) { return String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? '?'; }
};
for (const [que, f, cambio, esperado, enGit] of casos) {
  total++;
  const ruta = path.join(R, f), existia = fs.existsSync(ruta), orig = existia ? fs.readFileSync(ruta, 'utf8') : null;
  let l;
  try { if (cambio) fs.writeFileSync(ruta, cambio(orig ?? '')); else fs.unlinkSync(ruta); if (enGit) execSync(`git add -N -- ${f}`, { cwd: R, stdio: 'ignore' }); l = correr(); }
  finally {
    if (enGit) try { execSync(`git reset -q -- ${f}`, { cwd: R, stdio: 'ignore' }); } catch {}
    if (existia) fs.writeFileSync(ruta, orig); else if (fs.existsSync(ruta)) fs.unlinkSync(ruta);
  }
  const ok = esperado ? esperado.test(l) : l === '';
  console.log(`  ${ok ? '✓' : '✗'} ${G} al revés: ${que} (${f.split('/').pop()})${l ? ' → ' + l.trim().slice(0, 170) : ''}`); if (ok) bien++;
}
// 15 dic · Sin historia común pero con origin/pruebas (la señal rápida del CI: checkout de 2 commits + un commit de pruebas): un repo aparte que toma los
// objetos de este (alternates), con HEAD huérfano (el mismo árbol, sin padres) y origin/pruebas; el árbol de trabajo es este. Una servida que cambió
// cae contra el árbol de origin/pruebas; una que falta aquí no (la rama puede ir atrás). Se borra al final.
const os = require('os'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'alreves-servida-')), GD = path.join(tmp, 'git');
try {
  const g = (a, env) => execSync(`git ${a}`, { cwd: R, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env }).trim();
  const objetos = path.resolve(R, g('rev-parse --git-common-dir'), 'objects'), pr = g('rev-parse refs/remotes/origin/pruebas'), arbol = g('rev-parse HEAD^{tree}');
  execSync(`git init -q --bare ${GD}`); fs.writeFileSync(path.join(GD, 'objects/info/alternates'), objetos + '\n');
  const env = { ...process.env, GIT_DIR: GD, GIT_WORK_TREE: R, GIT_AUTHOR_NAME: 'x', GIT_AUTHOR_EMAIL: 'x@x', GIT_COMMITTER_NAME: 'x', GIT_COMMITTER_EMAIL: 'x@x' };
  g(`update-ref refs/heads/huerfano ${g(`commit-tree ${arbol} -m huerfano`, env)}`, env); g('symbolic-ref HEAD refs/heads/huerfano', env);
  g(`update-ref refs/remotes/origin/pruebas ${pr}`, env); g('config core.bare false', env); g('read-tree HEAD', env);
  const correrSin = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe', env }); return ''; } catch (e) { return String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? '?'; } };
  for (const [que, f, cambio, esperado] of [['sin historia común: cambia una servida', ultima, (x) => x + '\n-- zz al revés\n', /cambió de contenido \(contra el árbol de origin\/pruebas/], ['sin historia común: una que falta aquí no cae (la rama puede ir atrás)', ultima, null, null]]) {
    total++;
    const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
    let l; try { if (cambio) fs.writeFileSync(ruta, cambio(orig)); else fs.unlinkSync(ruta); l = correrSin(); } finally { fs.writeFileSync(ruta, orig); }
    const ok = esperado ? esperado.test(l) : l === '';
    console.log(`  ${ok ? '✓' : '✗'} ${G} al revés: ${que} (${f.split('/').pop()})${l ? ' → ' + l.trim().slice(0, 170) : ''}`); if (ok) bien++;
  }
} catch (e) { total++; console.log(`  ✗ ${G} al revés: no pude armar el clon sin historia común (${String(e.message).split('\n')[0].slice(0, 160)})`); }
finally { fs.rmSync(tmp, { recursive: true, force: true }); }
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
