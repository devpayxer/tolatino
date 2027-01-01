/* Los filtros de cada categoría, los mismos que hoy tiene la app. mult: or = cualquiera de los marcados, and = todos, uno = uno solo. */
const en = (c, l) => l.map(([k, t, i]) => [k, t, (n) => (n[c] || []).includes(k), i]);
const g = (id, t, mult, ops, o) => ({ id, t, mult, ops, ...o });
const AHORA = g('ahora', 'Ahora', 'and', [['ab', 'Abierto ahora', (n) => n.ab], ['of', 'Con oferta', (n) => n.of], ['ver', 'Verificados', (n) => n.ver]]);
const CALIF = g('calif', 'Calificación', 'uno', [['r40', '4.0 o más', (n) => n.r >= 4], ['r45', '4.5 o más', (n) => n.r >= 4.5]], { nada: 'Cualquiera' });
const DIST = g('dist', 'Distancia', 'uno', [['1', '1 mi', (n) => n.mi <= 1], ['3', '3 mi', (n) => n.mi <= 3], ['5', '5 mi', (n) => n.mi <= 5]], { nada: 'Todas' });
const need = (l) => g('need', 'Qué necesitas', 'or', en('ne', l), { oculto: 1 });
const COMO = (l) => g('como', 'Cómo te atienden', 'and', en('co', l));
export const CFG = {
  comida: { tabs: [['need', 'Qué necesitas'], ['ant', 'Qué se te antoja'], ['pais', 'Por país'], ['lugar', 'Tipo de lugar']], rap: [['como', 'rec'], ['como', 'deliv'], ['ahora', 'ab'], ['ahora', 'of']], grupos: [
    need([['mesa', 'Restaurante', 'i-fc-lugar-rest'], ['mostrador', 'Para llevar', 'i-fc-taco'], ['encargo', 'Pan y pasteles', 'i-cake'], ['casera', 'Casera y por semana', 'i-bowl'], ['calle', 'Camión', 'i-truck'], ['evento', 'Catering', 'i-cocktail']]),
    g('lugar', 'Tipo de lugar', 'or', en('lu', [['rest', 'Restaurante', 'i-fc-lugar-rest'], ['truck', 'Camión', 'i-fc-lugar-truck'], ['casa', 'Hecho en casa', 'i-fc-lugar-casa'], ['cafe', 'Cafetería', 'i-fc-lugar-cafe'], ['bakery', 'Panadería', 'i-fc-lugar-bakery']])),
    g('pais', 'País', 'or', en('pa', [['do', 'Dominicana', 'b-do'], ['pr', 'Puertorriqueña', 'b-pr'], ['mx', 'Mexicana', 'b-mx'], ['co', 'Colombiana', 'b-co'], ['pe', 'Peruana', 'b-pe']])),
    g('ant', 'Tipo de comida', 'or', en('an', [['tacos', 'Tacos', 'i-fc-taco'], ['pan', 'Panadería', 'i-fc-bread'], ['pasteles', 'Pasteles', 'i-fc-cake'], ['cafe', 'Café', 'i-fc-coffee'], ['desayuno', 'Desayuno', 'i-fc-eggs'], ['parrilla', 'Parrilla', 'i-fc-steak'], ['mariscos', 'Mariscos', 'i-fc-fish'], ['jugos', 'Jugos', 'i-fc-smoothie'], ['casera', 'Casera', 'i-fc-bowl'], ['rapida', 'Rápida', 'i-fc-hotdog']])),
    g('como', 'Cómo lo quieres', 'and', en('co', [['deliv', 'Delivery'], ['rec', 'Recoger'], ['aqui', 'Comer allí'], ['cater', 'Catering']])),
    g('ahora', 'Ahora', 'and', [...AHORA.ops, ['noc', 'Abierto de noche', (n) => n.noc]]),
    g('envio', 'Delivery', 'and', [['gr', 'Gratis', (n) => n.envG], ['m30', '30 min o menos', (n) => n.rap && n.rap <= 30], ['m45', '45 min o menos', (n) => n.rap && n.rap <= 45]]),
    g('dieta', 'Dieta, según el negocio', 'and', en('di', [['veg', 'Vegetariano'], ['vegano', 'Vegano'], ['sg', 'Sin gluten']])), CALIF, DIST,
    g('precio', 'Precio', 'or', [1, 2, 3].map((x) => ['p' + x, '$'.repeat(x), (n) => n.pr === x]))] },
  belleza: { tabs: [['need', 'Qué necesitas']], rap: [['quien', 'h'], ['quien', 'm'], ['como', 'walkin'], ['ahora', 'ab']], grupos: [
    need([['barberia', 'Barbería', 'i-bc-corte'], ['cabello', 'Cabello', 'i-bc-peinado'], ['rostro', 'Cejas y pestañas', 'i-bc-cejas'], ['unas', 'Uñas', 'i-bc-unas'], ['piel', 'Piel', 'i-bc-piel'], ['masaje', 'Masajes', 'i-bc-masajes'], ['dom', 'Va a tu casa', 'i-bc-lugar-dom']]),
    g('lugar', 'Tipo de lugar', 'or', en('lu', [['barb', 'Barbería'], ['salon', 'Salón de belleza'], ['spa', 'Spa y estética'], ['dom', 'A domicilio'], ['casa', 'En su casa']])),
    g('quien', 'Para quién', 'or', en('qu', [['h', 'Hombres'], ['m', 'Mujeres'], ['n', 'Niños'], ['q', 'Quinceañeras']])),
    COMO([['walkin', 'Sin cita'], ['cita', 'Con cita en línea'], ['kids', 'Atiende niños'], ['online', 'Pagas en la app']]), AHORA, CALIF, DIST] },
  hogar: { tabs: [['need', 'Qué necesitas']], rap: [['cuando', 'hoy'], ['cobra', 'gratis'], ['conf', 'gar'], ['ahora', 'ab']], grupos: [
    need([['plom', 'Plomería', 'i-hc-plom'], ['elec', 'Electricista', 'i-hc-elec'], ['limp', 'Limpieza', 'i-hc-limp'], ['pint', 'Pintura', 'i-hc-pint'], ['handy', 'Arreglos', 'i-hc-handy'], ['remo', 'Remodelación', 'i-hc-remo'], ['techo', 'Techo', 'i-hc-techo'], ['jard', 'Jardín', 'i-hc-jard'], ['mud', 'Mudanza', 'i-hc-mud']]),
    g('cuando', 'Cuándo llega', 'or', en('cu', [['hoy', 'Llega hoy'], ['h24', 'Emergencia 24/7']])), g('cobra', 'Cómo cobra', 'or', en('ko', [['gratis', 'Presupuesto gratis'], ['hora', 'Por hora'], ['trabajo', 'Por trabajo'], ['online', 'Tarjeta en la app']])),
    g('conf', 'Confianza', 'and', en('cf', [['gar', 'Garantía del trabajo'], ['seg', 'Seguro declarado'], ['lic', 'Licencia verificada'], ['y10', '10 años o más']])), g('tam', 'Tamaño del trabajo', 'or', en('ta', [['p', 'Pequeño'], ['m', 'Mediano'], ['g', 'Grande']])), AHORA, CALIF, DIST] },
  autos: { tabs: [['need', 'Qué necesitas'], ['sint', '¿Qué le pasa a tu carro?']], rap: [['como', 'walkin'], ['ahora', 'ab']], grupos: [
    need([['taller', 'Taller', 'i-ac-taller'], ['rapido', 'Servicio rápido', 'i-ac-rapido'], ['llantas', 'Gomas y rines', 'i-ac-llantas'], ['domicilio', 'Va donde estás', 'i-ac-domicilio'], ['estetica', 'Lavado', 'i-ac-estetica'], ['cristales', 'Cristales', 'i-ac-cristales'], ['urgencia', 'Grúa', 'i-ac-urgencia'], ['piezas', 'Piezas', 'i-ac-piezas']]),
    g('sint', '¿Qué le pasa a tu carro?', 'or', en('sint', [['luz', 'Luz encendida', 'i-ac-cotiza'], ['ruido', 'Hace ruido', 'i-ac-taller'], ['goma', 'Goma baja', 'i-ac-llantas'], ['arranca', 'No arranca', 'i-ac-urgencia']]), { oculto: 1 }),
    COMO([['walkin', 'Sin cita'], ['cita', 'Con cita en línea'], ['precio', 'Precio antes de empezar'], ['dom', 'Va donde estás']]), AHORA, CALIF, DIST] },
  doctores: { tabs: [['need', 'Qué necesitas']], rap: [['seg', 'medicaid'], ['como', 'esp'], ['como', 'hoy'], ['ahora', 'ab']], grupos: [
    need([['primaria', 'Clínica', 'i-firstaid'], ['dental', 'Dentista', 'i-cross'], ['mujer', 'Mujer', 'i-vase'], ['especialistas', 'Especialistas', 'i-heart']]),
    g('seg', 'Seguro y pago', 'or', en('sg', [['medicaid', 'Acepta Medicaid'], ['sin', 'Atiende sin seguro'], ['bajo', 'Bajo costo'], ['plan', 'Plan de pagos']])), COMO([['esp', 'Hablan español'], ['hoy', 'Cita hoy'], ['cita', 'Con cita en línea']]), AHORA, CALIF, DIST] },
  mercados: { rap: [['pago', 'ebt'], ['como', 'deliv'], ['ahora', 'ab']], grupos: [g('pago', 'Pagos que acepta', 'or', en('pg', [['ebt', 'EBT'], ['wic', 'WIC']])), g('como', 'Cómo lo quieres', 'and', en('co', [['deliv', 'Delivery'], ['rec', 'Recoger']])), AHORA, CALIF, DIST] },
  tiendas: { rap: [['como', 'rec'], ['como', 'plan'], ['ahora', 'ab'], ['ahora', 'of']], grupos: [g('como', 'Cómo compras', 'and', en('co', [['rec', 'Apartar y recoger'], ['deliv', 'Envío'], ['plan', 'Plan de pagos'], ['enc', 'Por encargo'], ['renta', 'Rentan por día']])), AHORA, CALIF, DIST] },
  venta: { rap: [['como', 'itin'], ['como', 'bhph'], ['ahora', 'ab']], grupos: [g('como', 'Cómo compras', 'and', en('co', [['itin', 'Con ITIN'], ['bhph', 'Sin crédito'], ['casa', 'Te lo llevan a tu casa']])), AHORA, CALIF, DIST] },
  casas: { rap: [['como', 'cuartos'], ['como', 'rentar'], ['como', 'comprar'], ['como', 'ss']], grupos: [g('como', 'Qué buscas', 'and', en('co', [['cuartos', 'Cuartos'], ['rentar', 'Rentar'], ['comprar', 'Comprar'], ['local', 'Locales y bodegas'], ['ss', 'Sin seguro social']])), AHORA, CALIF, DIST] },
  otra: { rap: [['ahora', 'ab'], ['ahora', 'ver'], ['como', 'deliv'], ['como', 'cita'], ['como', 'walkin']], grupos: [AHORA, COMO([['deliv', 'Delivery'], ['cita', 'Con cita en línea'], ['walkin', 'Sin cita'], ['casa', 'Va a tu casa']]), CALIF, DIST] }
};
CFG.otra.grupos[1].ops[3][2] = (n) => n.dir === 'Va a tu casa';
export const cfgDe = (c) => CFG[c] || CFG.otra;
const una = (gr, l, n) => !l || !l.length || (gr.mult === 'and' ? gr.ops.filter((o) => l.includes(o[0])).every((o) => o[2](n)) : gr.ops.filter((o) => l.includes(o[0])).some((o) => o[2](n)));
export const pasa = (n, sel, gs, menos) => gs.every((x) => x.id === menos || una(x, sel[x.id], n));
export const cuenta = (base, sel, gs, x, o) => base.filter((n) => pasa(n, sel, gs, x.mult === 'and' ? '' : x.id) && o[2](n)).length;
export const marcadas = (sel, gs) => gs.flatMap((x) => (sel[x.id] || []).map((k) => [x, x.ops.find((o) => o[0] === k)]).filter((y) => y[1]));
export const pon = (sel, x, k) => { const l = sel[x.id] || [], si = l.includes(k); return { ...sel, [x.id]: si ? l.filter((y) => y !== k) : x.mult === 'uno' ? [k] : [...l, k] }; };
