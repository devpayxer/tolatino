// 22 dic (CA-7a, porción P; comprobaciones 3, 6 y 9) · Iglesias: cargar no cambia nada, encender cambia solo lo esperado (pruebas/lib/catalogo-sin-cambios.cjs).
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/iglesias-sin-cambios.cjs
const { sinCambios, cadaUno } = require('../lib/catalogo-sin-cambios.cjs');
const { plano } = require('../lib/hogar-foto.cjs');

sinCambios({
  escribe: (bien, m) => console.log(`  ${bien ? '✓' : '✗'} ${m}`),
  CAT: 'NEG-FE', lista: 'iglesias', edita: { sub: 'NEG-FE-01', key: 'misa_en_espanol' }, cifras: { f: 9, p: 43, t: 360, permiso: 0, abogado: 4, subs: 0 },
  buscar: ['misa', 'bautizo', 'iglesia', 'funeraria', 'despensa', 'consejeria', 'catecismo', 'oracion'],
  publica: async (X, id) => ({ pub: plano(await (X.fe ??= X.L('fe-publico')).fePublica(id)) }),
  esperado: [[/^panel\.[^.]+\.sug/, 'salen los sugeridos del panel'], [/^lista\..*perfilSub/, 'cambia el botón de la tarjeta'], [/^vista\./, 'salen los chips de familia'], [/^alta/, 'el alta sale del catálogo']],
  extra: (h) => cadaUno(h, {}),
});
