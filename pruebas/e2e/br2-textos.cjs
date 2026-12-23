// 23 dic (Br-2; docs/diseno/plan/bienes-raices-completa.md §5, regla 2 de vivienda justa) · Los textos: la frase exacta y sus variantes no entran, en los dos idiomas; lo dudoso se
// marca para que lo mire una persona; lo que describe la casa pasa. Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/br2-textos.cjs (solo la base)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const NO = ['No niños', 'NO  se aceptan   NIÑOS', 'Aquí no aceptamos familias', 'No rentamos a parejas con hijos', 'Sin hijos por favor', 'Solo para mujeres', 'Únicamente cristianos', 'Preferimos adultos', 'Se prefiere una mujer', 'Damas solamente', 'Prefiero rentar a familias cristianas',
  'Solo dominicanos', 'No haitianos', 'No aceptamos vouchers', 'No Section 8', 'No plan 8', 'No se admiten embarazadas', 'No personas con discapacidad', 'Exclusivo para hispanos', 'No bebés', 'Solo ciudadanos',
  'No kids', 'Kids not allowed', 'We do not accept children', 'Women only', 'Only for couples', 'Christians preferred', 'No vouchers accepted', 'Looking for a female', 'Sorry, not accepting Section 8', 'Whites only', 'No wheelchairs', 'Prefer singles', 'Males need not apply'];
const DUDA = ['Ideal para una pareja joven', 'Perfecto para estudiantes', 'Perfect for young professionals', 'Barrio latino muy tranquilo', 'Family neighborhood', 'Con papeles en regla', 'No hay espacio para niños', 'Gente decente', 'Prefiero que sean dos adultos'];
const SI = ['2 recámaras, cocina nueva y patio', 'Aceptamos vouchers y Section 8', 'Se habla español', 'Entrada sin escalones, con espacio para silla de ruedas', 'A dos cuadras de la escuela y del parque', 'No se aceptan mascotas; los animales de servicio sí',
  'No fumar', 'Solo efectivo o cheque', 'Contrato de 12 meses. Familias bienvenidas', 'No smoking, no pets', 'Close to schools and playground', 'Section 8 welcome', 'Family room and two baths', 'Only 5 minutes from downtown', 'Sin seguro social: con ITIN también', 'Incluye agua. No incluye luz',
  'No discriminamos: familias, niños y vouchers bienvenidos', 'Master bedroom, walk-in closet', 'Baño para hombres y baño para mujeres en el local', 'No hay lavandería. Niños bienvenidos'];
(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  try {
    const V = cargarApp('apps/web/lib/vivienda-justa.ts', { 'apps/web/lib/db.ts': { db: () => C } }), mal = [];
    for (const t of NO) { if (!(await V.revisarTexto([t], [], C))) mal.push(`entra: «${t}»`); if (!(await V.revisarTexto([], ['ok', t], C))) mal.push(`entra por el otro idioma: «${t}»`); }
    for (const t of DUDA) { if (await V.revisarTexto([t], [], C)) mal.push(`se bloquea a ciegas: «${t}»`); if (!V.varianteDudosa([t])) mal.push(`no va a revisión: «${t}»`); }
    for (const t of SI) { const f = await V.revisarTexto([t], [t], C); if (f) mal.push(`se bloquea lo que está bien: «${t}» por «${f.frase}»`); }
    if (mal.length) throw new Error('ASSERT\n  ' + mal.join('\n  '));
    console.log(`  ✓ ${NO.length} frases que excluyen no entran, en ninguno de los dos idiomas\n  ✓ ${DUDA.length} dudosas van a una persona, sin bloquear\n  ✓ ${SI.length} que describen la casa pasan\nOK br2-textos`);
  } finally { await C.end(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
