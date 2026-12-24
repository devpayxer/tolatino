// 22 dic (CA-7a, porción P; comprobaciones 1, 3, 6 y 9) · Fiestas: cargar no cambia nada, encender cambia solo lo esperado (pruebas/lib/catalogo-sin-cambios.cjs).
// Las 3 subcategorías enteras en permiso (0533): lo publicado antes sigue a la vista; lo que se publique después no sale sin ese permiso.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/fiestas-sin-cambios.cjs
const { sinCambios, cadaUno } = require('../lib/catalogo-sin-cambios.cjs');
const { plano } = require('../lib/hogar-foto.cjs');
const SUBS = ['NEG-FIESTA-18', 'NEG-FIESTA-49', 'NEG-FIESTA-52'];

sinCambios({
  escribe: (bien, m) => console.log(`  ${bien ? '✓' : '✗'} ${m}`),
  CAT: 'NEG-FIESTA', lista: 'fiestas', edita: { sub: 'NEG-FIESTA-18', key: 'hora_extra' }, cifras: { f: 10, p: 56, t: 540, permiso: 5, abogado: 9, subs: 3 },
  buscar: ['salon', 'brincolin', 'limosina', 'dron', 'dj', 'pastel', 'sillas', 'mariachi', 'fotografo', 'globos'],
  publica: async (X, id) => {
    const M = X.fiesta ??= { P: X.L('fiestas-publico'), R: X.L('fiestas-reservas') };
    const pub = plano(await M.P.fiestaPublico(id, null)), reserva = {};
    for (const i of (await X.q(`select id::text from items where business_id = $1 and module = 'svc' and removed_at is null order by items.id`, [id])).rows) reserva[i.id] = plano(await M.R.bookingFiesta(id, i.id, null));
    return { pub, reserva };
  },
  esperado: [[/^panel\.[^.]+\.sug/, 'salen los sugeridos del panel'], [/^lista\..*perfilSub/, 'cambia el botón de la tarjeta'], [/^vista\./, 'salen los chips de familia'], [/^alta/, 'el alta sale del catálogo']],
  extra: async (h) => {
    const { C, X, ok } = h;
    await cadaUno(h, { visita: 45 }); // P7: la visita queda a $0 a la fuerza hasta que el negocio pueda marcarla «Gratis»
    const viejos = (await C.query(`select i.id, i.business_id from items i join businesses b on b.id = i.business_id where b.category_id = 'NEG-FIESTA' and b.subcategory_ids <> '{}' and b.subcategory_ids <@ $1::text[] and i.module = 'svc' and i.removed_at is null and i.sell`, [SUBS])).rows;
    const vive = async (ids) => (await C.query(`select count(*)::int as n from items i where i.id = any($1::bigint[]) and ${X.VP.SERVICIO_VIVO('i')}`, [ids])).rows[0].n;
    ok(viejos.length > 0 && await vive(viejos.map((v) => v.id)) === viejos.length, `lo ya publicado de los negocios con todo en permiso sigue a la vista (${viejos.length} servicios de ${new Set(viejos.map((v) => v.business_id)).size} negocios)`);
    await C.query('savepoint nuevo');
    const n = (await C.query(`insert into items (business_id, module, section_id, name, price_cents, svc_kind, duration_min, sell, created_at) select business_id, module, section_id, name, price_cents, svc_kind, duration_min, sell, now() + interval '1 second' from items where id = $1 returning id`, [viejos[0].id])).rows[0].id;
    ok(await vive([n]) === 0, 'lo publicado DESPUÉS en una subcategoría en permiso no sale sin el permiso verificado (vale aun con la categoría apagada)');
    await C.query('rollback to savepoint nuevo');
    for (const s of SUBS) ok((await C.query(`select 1 from subcategory_controls where subcategory_id = $1 and control = 'permiso' and control_grace_until is null and not exists (select 1 from license_rules r where r.license_class = license_need)`, [s])).rowCount === 1, `${s}: en permiso, sin plazo y sin regla (nadie la cumple todavía)`);
  },
});
