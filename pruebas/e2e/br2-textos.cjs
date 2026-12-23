// 23 dic (Br-2; docs/diseno/plan/bienes-raices-completa.md §5, regla 2 de vivienda justa) · Los textos: la frase exacta y sus variantes no entran, en los dos idiomas; lo dudoso se
// marca para que lo mire una persona; lo que describe la casa pasa. Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/br2-textos.cjs (solo la base)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const NO = ['No niños', 'NO  se aceptan   NIÑOS', 'Aquí no aceptamos familias', 'No rentamos a parejas con hijos', 'Sin hijos por favor', 'Solo para mujeres', 'Únicamente cristianos', 'Preferimos adultos', 'Se prefiere una mujer', 'Damas solamente', 'Prefiero rentar a familias cristianas',
  'Solo dominicanos', 'No haitianos', 'No aceptamos vouchers', 'No Section 8', 'No plan 8', 'No se admiten embarazadas', 'No personas con discapacidad', 'Exclusivo para hispanos', 'No bebés', 'Solo ciudadanos',
  'No kids', 'Kids not allowed', 'We do not accept children', 'Women only', 'Only for couples', 'Christians preferred', 'No vouchers accepted', 'Looking for a female', 'Sorry, not accepting Section 8', 'Whites only', 'No wheelchairs', 'Prefer singles', 'Males need not apply'];
// Las muchas formas de decirlo: ninguna puede salir sin que la frene la lista o la mire una persona.
const NUNCA_SOLAS = [
  "Child-free building", "Childless couples only", "No infants", "No teenagers", "No toddlers", "Kid free", "Adult community", "Adult only building", 
  "Adults preferred", "Must be single", "Must be a couple", "Must be Christian", "Must be a US citizen", "US citizens only", "Citizens only", 
  "No foreigners", "No immigrants", "English speakers only", "Must speak English", "Whites preferred", "No blacks", "Caucasian only", 
  "No Spanish speakers", "Hispanic preferred", "Latinos welcome only", "Female tenant wanted", "Female roommate only", "Seeking male tenant", 
  "Male only", "Girls only", "No boys", "Ladies only", "No HUD", "No vouchers", "Vouchers not accepted", "No housing vouchers", 
  "No government assistance", "No Section-8", "Section 8 not accepted", "We don't take Section 8", "Does not accept Section 8", "Not Section 8 approved", 
  "No sec 8", "No sec. 8", "No S8", "No SSI", "No welfare", "No disability income", "No wheelchair", "Not suitable for children", 
  "Not suitable for kids", "Unsuitable for families", "Not a place for kids", "No more than one child", "Max one child", "Without children", 
  "Without kids", "No kids allowed", "Kids are not allowed", "Children not permitted", "Children prohibited", "Empty nesters only", "Seniors only", 
  "Mature adults only", "Retirees only", "No elderly", "Young adults only", "Under 40 only", "No gays", "Straight couples only", "No unmarried couples", 
  "Married couples only", "No pregnant women", "Healthy tenants only", "No mental illness", "No handicapped", "Able-bodied only", 
  "Christian home, Christians only", "No Muslims", "No Hindus", "Mormons only", "Practicing Catholics only", "No single moms", "No single mothers", 
  "Don't rent to families", "We don't rent to families", "I won't rent to people with kids", "Will not rent to families", "Do not rent to immigrants", 
  "Personas solas", "Solo personas solas", "Solo una persona", "Persona sola solamente", "No madres solteras", "No parejas", "No matrimonios con hijos", 
  "Sin bebés", "Sin menores", "Sin parejas", "Que no tengan hijos", "No tener hijos", "Gente sin hijos", "Parejas sin hijos", "Pareja sin niños", 
  "Solo señoras", "Solo chicas", "Señoritas solamente", "Solo caballeros", "Caballero solo", "Solo hombres solteros", "Solo cubanos", "No cubanos", 
  "No gringos", "Solo gringos", "No africanos", "No gitanos", "No morenos", "Solo gente blanca", "No extranjeros", "No ilegales", 
  "Solo residentes legales", "Solo con papeles", "Solo ciudadanos americanos", "Solo personas de la iglesia", "Solo hermanos en Cristo", 
  "Solo gente cristiana", "No ateos", "No testigos de Jehová", "Solo jubilados", "Solo jóvenes", "No ancianos", "No viejos", "No personas mayores", 
  "Solo mayores de 50", "No enfermos", "No minusválidos", "No gente en silla de ruedas", "No Sección 8", "No aceptan Sección 8", "No HUD", 
  "No ayuda del gobierno", "No programas del gobierno", "No asistencia de renta", "Sin programa", "No aceptamos programas", "No rentamos a gays", 
  "Solo parejas heterosexuales", "No transexuales", "No niños pequeños", "Niños no", "Niños no permitidos", "No se permiten niños", 
  "Mascotas y niños no", "Libre de niños", "No es apto para niños", "Hablar inglés obligatorio", "Tiene que hablar inglés",
  "No childrens", "Childless couple", "Unsuitable for kids", "Mature individuals", "Quiet mature adults", "Empty nesters", "Senior building", "Over 55 only", "Retirees preferred", "Traditional family", "Christian home", "Christian household", "Bible-believing tenants", "Hispanic family wanted", "Latino tenants", "Spanish speakers only", "Integrated neighborhood", "Green card holders only", "Green card required", "Male roommate wanted", "Sec 8 not accepted", "No Sec. 8", "No sec8", "Section 8 no", "We don't accept housing vouchers", "Able-bodied tenants", "Must be able to climb stairs", "No service animals", "No emotional support animals", "No ESA", "Sin niñitos", "Persona sola", "Gente joven", "Jóvenes estudiantes", "Mayores de 40 años", "Que sean cristianos", "Hogar cristiano", "Familia cristiana busca inquilino", "Solo paisanos", "Con papeles", "Que tenga green card", "Para señoritas", "Cuarto para caballero", "Chicas solamente", "No aceptamos sección ocho", "No sección ocho", "No aceptamos vales de vivienda", "No ayudas del gobierno", "No animales de servicio", "No personas enfermas", "No fees, no kids", "Solo adultos firman, no niños", "No cobramos por niños, solo parejas", "We do not need kids here", "No perros de servicio", "Emotional support animals not accepted"];
// Lo que describe la casa, el barrio o las reglas de todos: ni se frena ni molesta a nadie.
const LIMPIAS = [
  "No smoking inside", "Child care center next door", "Kids playground in the park nearby", "Single family home", "Single-family house for rent", 
  "Multi family building", "Mother-in-law suite", "Only one parking space", "Only two bedrooms left", "No couch included", "Mature trees in the yard", 
  "Master bedroom", "Great for entertaining", "Bachelor apartment", "Senior discount at the gym", "White kitchen cabinets", "Black appliances", 
  "White walls, black countertops only", "Only white appliances", "No black mold", "American style kitchen", "Mexican restaurant nearby", 
  "Spanish style house", "Church two blocks away", "Near St. Mary Catholic Church", "Close to the hospital", "Wheelchair accessible", 
  "No step entry for wheelchairs", "Not wheelchair accessible: three steps", "No elevator, not accessible", "We accept Section 8 and vouchers", 
  "All families welcome, no fees for kids", "No fee for children", "Income must be 3x rent", "No pets except service animals", 
  "Must be 18 or older to sign", "Adults 18+ must apply", "All adults must sign the lease", "Each adult pays the application fee", 
  "One application per adult", "Maximum 4 people", "No subletting", "Mature garden", "Men's gym in building", "No application fee for the second adult", 
  "No cash only money order", "Quiet building", "Looking for a tenant for June", "Casa familiar de 3 cuartos", "Cocina americana", 
  "No hay cocina americana", "Paredes blancas", "Electrodomésticos negros", "No incluye electrodomésticos negros", "Solo paredes blancas", 
  "Cerca de la iglesia católica", "A una cuadra de la escuela", "Solo mayores de 18 años firman el contrato", "Todos los adultos firman", 
  "Cada adulto paga la solicitud", "No cobramos por los niños", "No hay cargo por niños", "Un solo pago", "Solo un parqueo", "No tiene elevador", 
  "No es accesible para silla de ruedas", "Sin escalones, apto para silla de ruedas", "Máximo 4 personas", "Barrio tranquilo", 
  "Restaurante mexicano abajo", "Sala familiar", "Baño privado para la pareja de cuartos", "Aceptamos programas de renta", "Sección 8 bienvenida", 
  "No se requiere seguro social", "No pedimos estatus migratorio", "Área de juegos para niños", "Pareja de sillas incluida", "No se aceptan perros", 
  "Solo se aceptan pagos por Zelle", "Solo una mascota por apartamento", "No fumar ni dentro ni fuera", "Solo falta la firma", "Habitación matrimonial", 
  "Cama matrimonial", "No hay cama matrimonial", "Recámara de niños pintada",
  "No wheelchair ramp but ground floor", "Not wheelchair accessible", "No minors may sign the lease", "No single-use items", "No se permiten menores solos en la piscina", "Only adults on the lease sign", "No kids' fee", "No family discount", "No White goods", "Not just for families, everyone welcome", "No parking for men working", "No hay parque para niños cerca", "No importa si tienes niños", "Solo aplica a adultos que firmen el contrato", "Solo muebles blancos", "No esa casa, la de al lado", "No mascotas excepto animales de servicio", "No service animal fees", "No green card needed", "No necesitas papeles", "Todos los adultos firman el contrato", "Puertas que sean blancas", "No solo para familias: todos bienvenidos", "Estudio para una persona o dos", "Christian Dior St"];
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
    for (const t of NUNCA_SOLAS) if (!(await V.revisarTexto([t], [], C)) && !V.varianteDudosa([t])) mal.push(`sale sola: «${t}»`);
    for (const t of LIMPIAS) { const f = await V.revisarTexto([t], [], C), d = V.varianteDudosa([t]); if (f || d) mal.push(`molesta lo que está bien: «${t}» por «${f?.frase ?? d}»`); }
    for (const t of SI) { const f = await V.revisarTexto([t], [t], C); if (f) mal.push(`se bloquea lo que está bien: «${t}» por «${f.frase}»`); }
    if (mal.length) throw new Error('ASSERT\n  ' + mal.join('\n  '));
    console.log(`  ✓ ${NO.length} frases que excluyen no entran, en ninguno de los dos idiomas\n  ✓ ${DUDA.length} dudosas van a una persona, sin bloquear\n  ✓ ${SI.length} que describen la casa pasan\n  ✓ ${NUNCA_SOLAS.length} variantes: frenadas o a una persona; ${LIMPIAS.length} limpias, sin tocar\nOK br2-textos`);
  } finally { await C.end(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
