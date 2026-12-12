// 9b-1 · Lo que una prueba necesita y hace OTRA prueba, dicho en voz alta (antes se tomaba «lo último que quedó en la base»: en una base nueva,
// en otro orden o la segunda vez, no estaba). Ejemplos: la reseña y la ayuda de una visita del Hogar necesitan una visita TERMINADA con su
// estimado aprobado y cobrado (la hace est4d de punta a punta); la ayuda con la fiesta, una fiesta terminada con su depósito (fie4v).
//   const CH = requiere('est4d', () => sql(`select … limit 1`));
// Si la consulta ya encuentra algo, se usa. Si no, se corre la prueba que lo hace (el flujo real, con sus propias comprobaciones; su salida
// va con el prefijo [nombre] y no cuenta en las ✓ de esta) y se vuelve a mirar; si sigue sin estar, la prueba falla diciendo qué faltó.
// Con `siempre: true` se corre aunque haya algo (para quien consume lo que encuentra y no puede reusar lo de otra corrida).
const { execFileSync } = require('child_process');
const path = require('path');
const ENT = require('./entorno.cjs');
const corridas = new Set();
// `veces`: lo que pide un umbral (p. ej. 3 noches con «no entró» para abrir una cola) puede necesitar correr la prueba más de una vez.
function requiere(nombre, consulta, { siempre = false, que = '', veces = 1 } = {}) {
  let v = siempre ? '' : consulta();
  if (v) return v;
  for (let vez = 0; vez < veces && !v; vez++) {
    if (vez === 0 && corridas.has(nombre)) { v = consulta(); continue; }
    corridas.add(nombre);
    console.log(`… ${que || 'lo que necesita'} no está: se corre ${nombre} (lo hace de punta a punta)`);
    let out = '';
    try {
      out = execFileSync('node', [path.join(ENT.RAIZ, 'pruebas', 'e2e', `${nombre}.cjs`)], { cwd: ENT.RAIZ, env: process.env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024, timeout: 15 * 60_000 });
    } catch (e) {
      out = `${e.stdout ?? ''}${e.stderr ?? ''}`;
      // La salida entera de la que falló, al lado de las demás (aquí solo van las últimas líneas).
      try { const f = path.join(ENT.S, 'res', `requiere-${nombre}-${Date.now()}.out`); require('fs').mkdirSync(path.dirname(f), { recursive: true }); require('fs').writeFileSync(f, out); console.log(`  [${nombre}] salida entera: ${f}`); } catch { /* sin carpeta de salida */ }
      // 9b-3 · Lo que dice algo (los últimos ✓, el error y adónde había llegado), no la cola del registro de Playwright («waiting… retrying…»).
      // 21 nov · Y POR QUÉ no pudo tocar (deshabilitado, tapado, moviéndose, fuera de pantalla): Playwright lo dice en cada reintento; aquí una vez
      // cada motivo (pro4l2 como requisito de ayu4m y res4m se quedó 30 s en «Pasó la consulta» y el registro no decía por qué).
      const visto = new Set();
      const ls = out.split('\n').filter(Boolean), dice = ls.filter((l) => {
        if (/^\s+at /.test(l)) return false;
        if (/✓|Error|ASSERT|FALLO|Timeout|navigated to|ERROR|waiting for (locator|getBy)|la página dice/.test(l)) return true;
        const m = /(not enabled|not visible|not stable|intercepts pointer events|outside of the viewport|detached|not attached)/.exec(l);
        if (!m || visto.has(m[1])) return false;
        visto.add(m[1]); return true;
      });
      // 12 dic · Y la cola de la salida sin marcos de pila (antes solo 3 líneas, a veces «}» y «name: 'TimeoutError'»: la causa de adm4m/pro4l2 no quedó en el registro).
      const cola = ls.filter((l) => !/^\s+at /.test(l)).slice(-10).filter((l) => !dice.includes(l));
      console.log([...dice.slice(-18), ...cola].map((l) => `  [${nombre}] ${l.slice(0, 400)}`).join('\n'));
      throw new Error(`requiere: ${nombre} falló, así que no hay ${que || 'lo que esta prueba necesita'}`);
    }
    console.log(out.split('\n').filter(Boolean).slice(-4).map((l) => `  [${nombre}] ${l}`).join('\n'));
    v = consulta();
  }
  v = v || consulta();
  if (!v) throw new Error(`requiere: después de ${nombre} sigue sin haber ${que || 'lo que esta prueba necesita'}`);
  return v;
}
module.exports = { requiere };
