// 21 dic (C-2b, segunda parte · pantallas) · El SERVIDOR real (lib/solicitudes.ts, lugar-auto.ts, visitas.ts) cargado con pruebas/lib/ts-servidor.cjs contra la
// base de la prueba, CONFIRMANDO cada operación (las pantallas leen la misma base por el servidor servido). Lo usan traslado-ui.cjs y flota-ui.cjs para
// que los negocios respondan y para crear la cita, sin repetir las 40 líneas de stubs. Quien lo pide cierra con `await S.cerrar()`.
const path = require('path');
const ENT = require('./entorno.cjs');
const { cargar } = require('./ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));

module.exports = async function servidorC2b2() {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  const q = (t, p) => C.query(t, p);
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const tx = async (f) => { await C.query('begin'); try { const r = await f(C); await C.query('commit'); return r; } catch (e) { await C.query('rollback'); throw e; } };
  const B = { db: () => ({ query: q, connect: async () => ({ query: q, release() {} }) }), tx, txAuditada: (al, f) => tx(async (c) => { const r = await f(c); if (r.ok && al) await al(c, r); return r; }) };
  const CFG = { cfgSql: (k) => `cfg_int('${k}')`, valor: async (k) => Number((await v1(`select cfg_int($1) as v`, [k])).v),
    valores: async (...ks) => { const o = {}; for (const k of ks) o[k] = Number((await v1(`select cfg_int($1) as v`, [k])).v); return o; } };
  const avisos = [];
  const AV = { avisarNegocio: async (b, k, d, o) => { avisos.push({ b, k, d, o }); }, avisar: async (u, k, d, o) => { avisos.push({ u, k, d, o }); } };
  const PAS = { pasarela: { cuentaUsable: () => 'acct_prueba', cliente: async () => null, retener: async () => ({ ok: true, pi: `pi_prueba_${require('crypto').randomUUID()}`, estado: 'ok' }) } };
  const COB = { comision: async () => 0, cobrarOperacion: async () => undefined, registrarRetencion: async () => undefined, soltarSuelta: async () => undefined, devolucionesDe: async () => ({ camino: 0, fallida: 0 }) };
  const VER = { bancoPide: () => ({ ok: false, msg: { es: '-', en: '-' } }) };
  const OT = cargar('apps/web/lib/oficios-texto.ts'), SC = cargar('apps/web/lib/solicitudes-comun.ts'), comunSub = cargar('apps/web/lib/catalogo-auto-comun.ts');
  const CS = cargar('apps/web/lib/catalogo-sub.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './attrs-plantilla': cargar('apps/web/lib/attrs-plantilla.ts'), './db': B, './catalogo-auto-comun': comunSub });
  const DIR = cargar('apps/web/lib/direcciones.ts', { './db': B });
  const LA = cargar('apps/web/lib/lugar-auto.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './direcciones': DIR, './punto': { ZONA_GRADOS: 0.005 }, './vista-equipo': { soloLectura: () => false } });
  const S = cargar('apps/web/lib/solicitudes.ts', { './catalogo-auto-comun': cargar('apps/web/lib/catalogo-auto-comun.ts'), './urgencia-ronda': cargar('apps/web/lib/urgencia-ronda.ts', { './config': CFG }), './directorio': { slugCat: (x) => x.toLowerCase() }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './estado-cliente': cargar('apps/web/lib/estado-cliente.ts'),
    './config': CFG, './db': B, './modulo-pausa': cargar('apps/web/lib/modulo-pausa.ts'), './plazo-txt': cargar('apps/web/lib/plazo-txt.ts'),
    './vista-equipo': { soloLectura: () => false }, './catalogo-sub': CS, './oficios-texto': OT, './solicitudes-comun': SC,
    './fotos-privadas': cargar('apps/web/lib/fotos-privadas.ts', { './db': {}, './medios': {}, './fotos-variantes': {} }),
    './lugar-auto': LA, './punto': { ZONA_GRADOS: 0.005 }, './avisos': AV,
  });
  const CIT = cargar('apps/web/lib/citas.ts', { './ayuda-etapa': { frenoPorReclamo: async () => null }, './modelo-precios': cargar('apps/web/lib/modelo-precios.ts'), './cita-por-asignar': cargar('apps/web/lib/cita-por-asignar.ts'), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './citas-salidas': require('./dobles-salidas.cjs')(), './cambio-cita': cargar('apps/web/lib/cambio-cita.ts'), './total-servicio': cargar('apps/web/lib/total-servicio.ts'), './catalogo-sub': CS,
    './dias-especiales': cargar('apps/web/lib/dias-especiales.ts'), './visible-publico': cargar('apps/web/lib/visible-publico.ts'),
    './estimados': { estadoEstimado: async () => null }, './db': B, './acceso-db': { hayAcceso: async () => true, ponerAcceso: async () => undefined, qAcceso: (_a, t, p) => q(t, p), txAcceso: (_a, f) => f(C) },
    './config': CFG, './lugar-auto': LA, './pagos/pasarela': PAS, './pagos/verificacion': VER, './cobros': COB, './oficios-texto': OT,
  });
  const OP = cargar('apps/web/lib/oficios-publico.ts', { './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './total-servicio': cargar('apps/web/lib/total-servicio.ts'), './esp-etiquetas': { etiquetasDeNegocio: async () => [] },
    './db': B, './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './modulo-pausa': cargar('apps/web/lib/modulo-pausa.ts'),
    './catalogo-auto-comun': comunSub, './autos-comun': cargar('apps/web/lib/autos-comun.ts'), './vehiculos': cargar('apps/web/lib/vehiculos.ts', { './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './db': B, './catalogo-auto-comun': comunSub, './autos-comun': cargar('apps/web/lib/autos-comun.ts') }), './solicitudes': { EMER_AUTO: {} }, './config': CFG,
  });
  const V = cargar('apps/web/lib/visitas.ts', { './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './total-servicio': cargar('apps/web/lib/total-servicio.ts'), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './estado-cliente': cargar('apps/web/lib/estado-cliente.ts'),
    './solicitudes': S, './db': B, './cobros': COB, './citas': CIT, './oficios-publico': OP, './pagos/pasarela': PAS, './pagos/verificacion': VER, './catalogo-sub': CS, './lugar-auto': LA, './oficios-texto': OT,
  });
  return { C, q, v1, S, LA, V, avisos, cerrar: () => C.end().catch(() => {}) };
};
