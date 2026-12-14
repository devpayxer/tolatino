// E5 (BM) · El doble de apps/web/lib/acceso-db.ts para las pruebas que cargan un módulo del servidor con su './db' de mentira (ts-servidor.cjs › cargar):
// esas pruebas entran a la base como el dueño (superusuario: RLS no le aplica) y su tx() de mentira no abre una transacción, así que la declaración de
// quién pide no cambiaría nada y la real (ponerAcceso) se negaría fuera de una transacción. El doble sí exige la FORMA de quién pide (la misma
// textoAcceso de la app: un id mal armado lanza igual que en el servidor) y corre la consulta con el './db' de la prueba. Lo que RLS deja ver a cada
// quien lo prueba de verdad pruebas/alreves/alrevesRls.cjs contra la base, como el rol de la app.
// ts-servidor.cjs lo resuelve solo (cargar('apps/web/lib/x.ts', { './db': B, … }) usa B); una prueba que quiera mirar lo declarado lo pasa en stubs.
const { cargar } = require('./ts-servidor.cjs');
module.exports = function accesoDoble(B) {
  const real = cargar('apps/web/lib/acceso-db.ts', { './db': B ?? {} });
  const tx = (f) => { if (!B) throw new Error("acceso-doble: la prueba no pasó './db' (o '../db') en stubs: qAcceso y txAcceso no tienen base"); return typeof B.tx === 'function' ? B.tx(f) : f(B.db()); };
  const declarados = [];
  return {
    declarados, // lo que se declaró, en orden (texto de tolatino.acceso), por si la prueba quiere mirarlo
    textoAcceso: real.textoAcceso,
    ponerAcceso: async (_c, a) => { declarados.push(real.textoAcceso(a)); },
    // Su tx() no abre una transacción: nunca hay una declaración previa que respetar (quien llama declara siempre, como antes de hayAcceso).
    hayAcceso: async () => false,
    txAcceso: (a, f) => { declarados.push(real.textoAcceso(a)); return tx(f); },
    qAcceso: (a, texto, valores = []) => { declarados.push(real.textoAcceso(a)); return tx((c) => c.query(texto, valores)); },
  };
};
