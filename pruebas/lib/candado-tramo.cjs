// 5 dic (9w-12k1; LAUNCH «El barrido sinRepartidorDetalle corre sin candado») · Lo retenido de un tramo se suelta SOLO por soltarTramoConCandado
// (apps/web/lib/repartidor-ofertas.ts, con el candado de ESE tramo; guardián soltarConCandadoDeTramo): repartidor-dinero.ts, mandao-barrido.ts y
// mandao-cliente.ts lo importan en el momento. Una prueba que carga su PROPIO repartidor-dinero.ts (con su Stripe de mentira) le pasa esto como
// './repartidor-ofertas', para que lo que se suelta salga por el candado REAL y con ESE repartidor-dinero (no con el de otra prueba).
//   candadoCon(B, () => RD): B es la base de la prueba ({ db, tx }); RD, el módulo que se carga a la vez (se pide al usarse, no al montar).
// Si la base de la prueba es UNA conexión sin connect() (o un pg.Client), el candado se toma y se suelta en esa misma conexión (re-entrante): lo que se
// prueba aquí es el camino; la espera entre dos conexiones la prueba rep9w12j4.
const { cargar } = require('./ts-servidor.cjs');

// `anotar` (opcional): un arreglo donde queda cada llamada { tramo, espera } (espera: la de quien llama, o null = la de fábrica); lo usa seg9w12k1.
function candadoCon(B, rd, anotar = null) {
  let O = null;
  const base = {
    ...B,
    db: () => {
      const d = B.db();
      if (d && typeof d.connect === 'function' && d.constructor?.name !== 'Client') return d;
      return { query: (...a) => d.query(...a), connect: async () => ({ query: (...a) => d.query(...a), release() {} }) };
    },
  };
  const of = () => (O ??= cargar('apps/web/lib/repartidor-ofertas.ts', { './repartidor-pase': require('./pase-real.cjs')(base), './db': base, './admin': { auditar: async () => {} }, './reparto-comun': {}, './ruta': {}, './config': {},
    './ruta-servidor': {}, './repartidor-dinero': rd() }));
  return {
    get SOLTAR_ESPERA_MS() { return of().SOLTAR_ESPERA_MS; },
    get SOLTAR_ESPERA_WEB_MS() { return of().SOLTAR_ESPERA_WEB_MS; },
    soltarTramoConCandado: (t, o) => { if (anotar) anotar.push({ tramo: String(t), espera: o?.esperaMs ?? null }); return of().soltarTramoConCandado(t, o); },
  };
}

module.exports = { candadoCon };
