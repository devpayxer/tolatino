/* Tiendas, supermercado, carros, casas y renta: lo de ejemplo */
import { NEG } from './datos.js';
import { DET, ASP, AMEN, H } from './detalle.js';

const T = (s) => s.split(' ').map((x) => { const [t, q] = x.split(':'); return [t, q === undefined ? 5 : +q]; });
const p = (id, g, n, d, c, f, o) => ({ id, g, n, d, p: c, f: 'v-' + f, ...o });

/* ---------- Supermercado: por pasillos, por peso y por caja ---------- */
const lb = (id, g, n, d, c, f, o) => p(id, g, n, d, Math.round(c / 2), f, { lb: 1, pl: c, ...o });
const CORTE = { t: 'Cómo lo cortan', uno: 1, l: [['Como viene', 0], ['En trozos', 0], ['Fino, para guisar', 0], ['Molida', 0]] };
export const SUPER = [
  lb('platano', 'Frutas y vegetales', 'Plátano verde', 'Tres o cuatro por libra.', 99, 'platano'), lb('yuca', 'Frutas y vegetales', 'Yuca', 'Fresca, de Costa Rica.', 149, 'yuca'), p('aguacate', 'Frutas y vegetales', 'Aguacate grande', 'Dominicano, maduro o para mañana.', 199, 'aguacate', { o: [{ t: 'Cómo lo quieres', uno: 1, l: [['Para comer hoy', 0], ['Para dos días', 0]] }] }), p('mango', 'Frutas y vegetales', 'Mango', 'Cada uno.', 125, 'mango', { an: 175 }), lb('guineo', 'Frutas y vegetales', 'Guineo maduro', 'Por libra.', 69, 'guineo'), lb('aji', 'Frutas y vegetales', 'Ají cubanela', 'Por libra.', 249, 'aji'),
  lb('res', 'Carnicería', 'Bistec de res', 'Lo cortan cuando lo pides.', 899, 'res', { o: [CORTE] }), lb('cerdo', 'Carnicería', 'Pernil de cerdo', 'Con hueso.', 349, 'cerdo', { o: [CORTE], ago: 0 }), lb('pescado', 'Carnicería', 'Chillo entero', 'Limpieza gratis.', 799, 'pescado', { o: [{ t: 'Cómo lo preparan', uno: 1, l: [['Limpio y entero', 0], ['En ruedas', 0], ['Sin limpiar', 0]] }] }), lb('camaron', 'Carnicería', 'Camarones pelados', 'Medianos.', 999, 'camaron', { ago: 1 }),
  p('queso', 'Nevera', 'Queso de freír', 'Paquete de 14 onzas.', 649, 'queso'), p('salami', 'Nevera', 'Salami dominicano', 'Dos libras.', 899, 'salami'),
  p('habi', 'Despensa', 'Habichuelas rojas', 'Bolsa de 2 libras.', 429, 'habi'), { id: 'pan', g: 'Despensa', n: 'Pan de agua', d: 'Funda de 6, de hoy.', p: 300, f: 'pan' }, { id: 'cafe', g: 'Despensa', n: 'Café molido', d: 'Una libra.', p: 799, f: 'cafe' },
  p('caja', 'Por caja', 'Caja de plátanos', '50 libras. Precio al por mayor.', 3200, 'platano', { caja: 1 }), p('cajam', 'Por caja', 'Caja de mangos', '12 unidades.', 1200, 'mango', { caja: 1 }),
  { id: 'cerveza', g: 'Cerveza y tabaco', n: 'Cerveza, 6 botellas', d: 'Bien fría. Solo 21 o más.', p: 1099, f: 'cerveza', alc: 1 }, { id: 'tabaco', g: 'Cerveza y tabaco', n: 'Cigarros', d: 'Solo en la tienda, con identificación.', p: 1200, f: 'super', solo: 1 }
];

/* ---------- Tiendas ---------- */
const ROPA = [
  p('vestido', 'Mujer', 'Vestido lila', 'Algodón, con botones al frente.', 4800, 'vestido', { ta: T('S M:0 L XL:1') }), p('abrigo', 'Mujer', 'Abrigo gris', 'De lana, hasta la rodilla.', 6400, 'abrigo', { an: 8000, ta: T('S:1 M L:1'), q: 2 }), p('tenis', 'Zapatos', 'Tenis rosados', 'Suela suave.', 5500, 'tenis', { ta: T('6 6.5 7:0 7.5 8 9:2') }), p('botas', 'Zapatos', 'Botas vaqueras', 'Cuero, hechas a mano.', 12000, 'botas', { ta: T('7 8 8.5 9 10:0 11') }),
  p('camisa', 'Hombre', 'Camisa de vestir', 'Manga larga, no se arruga.', 2800, 'camisa', { ta: T('S M L XL'), co: ['Blanca', 'Azul', 'Rosada'] }), p('overol', 'Niños', 'Overol de niño', 'Con camisa de rayas.', 2200, 'ninos', { ta: T('2T 3T 4T:0 5 6') }), p('anillo', 'Accesorios', 'Anillo de plata', 'Plata 925.', 3500, 'joya', { solo: 1 }),
  p('quince', 'Por encargo', 'Vestido de quince', 'A tu medida, con dos pruebas.', 38000, 'novia', { enc: 21, co: ['Blanco', 'Lila', 'Azul cielo'], per: { t: 'Nombre para bordar', m: 20 } })
];
const CASA = [
  p('sofa', 'Sala', 'Sofá capitoné', 'Tres puestos, tela suave.', 89000, 'sofa', { plan: [20, 4], co: ['Beige', 'Gris', 'Vino'] }), p('sala', 'Sala', 'Sala en L', 'Cinco puestos, incluye mesa.', 129000, 'sala', { an: 149000, plan: [20, 6] }), p('cama', 'Cuarto', 'Cama con colchón', 'Base tapizada y colchón firme.', 54000, 'cama', { plan: [20, 4], ta: T('Full Queen King:0') }), p('nevera', 'Cocina', 'Nevera de dos puertas', 'Acero, 25 pies cúbicos.', 105000, 'nevera', { plan: [25, 6], q: 1 }), p('juego', 'Cuarto', 'Juego de cuarto', 'Cama, mesitas y cómoda.', 118000, 'mueb', { plan: [20, 6], ago: 1 })
];
const FERRE = [
  p('juegoh', 'Herramientas', 'Juego de herramientas', 'Martillo, serrucho, metro y guantes.', 5900, 'martillo'), p('martillos', 'Herramientas', 'Martillo de uña', 'Mango de goma.', 1600, 'herr', { q: 3 }), p('pintura', 'Pintura', 'Pintura de interior', 'Un galón, lavable.', 3200, 'pintura', { co: ['Blanco', 'Crema', 'Gris', 'Azul'] }), p('surtido', 'Herramientas', 'Tornillos y clavos', 'Por libra. Los escoges allá.', 400, 'ferre', { solo: 1 })
];
const g = (id, med, us, n, c, q) => ({ id, g: us ? 'Usadas' : 'Nuevas', n, d: us ? 'Revisada, con 30 días de garantía.' : 'Garantía de 50 mil millas.', p: c, f: us ? 'v-llanta' : 'gomas', med, us, q, nu: us ? 'Usada' : 'Nueva', inst: 1 });
const GOMAS = [g('g1', '205/55R16', 0, 'Goma 205/55R16', 8900), g('g2', '205/55R16', 1, 'Goma 205/55R16', 4500, 2), g('g3', '225/65R17', 0, 'Goma 225/65R17', 12400), g('g4', '265/70R17', 0, 'Goma 265/70R17', 15900), g('g5', '215/60R16', 1, 'Goma 215/60R16', 4000, 4)];

/* ---------- Rentar ---------- */
const r = (id, n, d, c, dep, f, o) => ({ id, n, d, p: c, dep, f, tarde: c, tope: dep, g: 'Herramienta', ...o });
const RENTA = [
  r('nieve', 'Quitanieves', 'De gasolina, limpia 24 pulgadas.', 6500, 15000, 'v-nieve'), r('presion', 'Lavadora a presión', 'Para escaleras, patio y fachada.', 5500, 10000, 'v-presion'), r('cesped', 'Tractor de césped', 'Hasta un acre.', 8000, 20000, 'v-cesped', { hoy: 'Vuelve el miércoles 30' }), r('solda', 'Soldadora', 'Con careta y guantes.', 4500, 12000, 'v-solda'),
  r('camion', 'Camión de 15 pies', 'Para mudarte. Lleva tres cuartos.', 8900, 20000, 'i-truck', { g: 'Camiones', mi: 100, mix: 45, lic: 1 })
];

/* ---------- Carros en venta ---------- */
const car = (id, n, a, mi, c, f, o) => ({ id, n, a, mi, p: c, f, imp: Math.round(c * 0.06), car: 39900, tit: 'Limpio', tr: 'Automática', co: 'Gasolina', tra: 'Delantera', his: 'Sin accidentes, un dueño', ins: 'Vence en agosto de 2027', ...o });
const CARROS = [
  car('civic', 'Honda Civic EX', 2019, '58,400', 1690000, ['v-civic', 'v-llaves'], { itin: 1, pago: ['$1,500 de inicial', '$318 al mes', '60 meses'], cas: 1, gar: 'Del dealer: 3 meses o 3,000 millas' }), car('camry', 'Toyota Camry SE', 2021, '41,200', 2290000, ['v-camry', 'v-llaves'], { itin: 1, pago: ['$2,000 de inicial', '$412 al mes', '60 meses'], cas: 1 }), car('eco', 'Ford EcoSport SE', 2018, '86,900', 1290000, ['v-eco'], { tra: '4x4', his: 'Un choque leve en 2020', ret: ['Cámara de atrás', 'La cámara puede fallar. El arreglo es gratis en un dealer Ford.'], cas: 1 }),
  car('van', 'Chrysler Pacifica', 2017, '102,300', 1390000, ['v-van', 'v-sienna'], { bhph: '$999 de inicial y $95 a la semana', his: 'Dos dueños', ret: ['Bolsa de aire', 'Puede romperse al abrir. El arreglo es gratis en un dealer Chrysler.', 1] }), car('silverado', 'Chevrolet Silverado', 2022, '29,800', 3390000, ['v-silverado'], { tra: '4x4', apa: 1, gar: 'De fábrica: 3 años o 36,000 millas' }),
  car('bote', 'Bayliner VR5, bote', 2019, '', 2450000, ['v-bote'], { hr: '140', tr: '', tra: '', his: 'Un dueño', ins: '' }),
  car('accord', 'Honda Accord', 2001, '164,300', 190000, ['v-accord'], { tit: 'Salvage', his: 'Choque de frente en 2023', ins: 'Le falta pasarla', sub: 'Sábado 2, 10:00 AM', nota: 'Título salvage: no se maneja en la calle hasta pasar la inspección de PA.' })
];
const SLOTE = [{ n: 'Precalificación', d: 'Te dicen cuánto te prestan, con ITIN o sin crédito. Es gratis.', min: 20, p: 0, tel: 1 }, { n: 'Oferta por tu carro', d: 'Tráelo y te hacen una oferta por escrito.', min: 30, p: 0 }];

/* ---------- Casas ---------- */
const inm = (id, ty, n, c, f, z, o) => ({ id, ty, n, p: c, f, z, ...o });
const CASAS = [
  inm('cuarto', 'Cuartos', 'Cuarto amueblado', 55000, ['v-cuarto', 'v-cocina', 'v-bano'], 'Cerca de Broad St', { re: '1', pie: '180', inc: ['Luz', 'Agua', 'Internet'], mud: [['Primer mes', 55000], ['Depósito', 30000]], pide: ['Carta de trabajo', 'Una referencia'], ss: 0, con: 'Mes a mes', mas: 'No', amu: 'Sí', lav: 'En el edificio', par: 'En la calle', lib: 'Libre ya' }),
  inm('cuarto2', 'Cuartos', 'Cuarto para pareja', 65000, ['v-cuarto2', 'v-bano'], 'Heights', { re: '1', pie: '220', inc: ['Todo incluido'], mud: [['Primer mes', 65000], ['Depósito', 65000]], pide: ['Identificación', 'Dos talonarios'], ss: 0, con: '6 meses', mas: 'Pequeñas', amu: 'Sí', lav: 'En la casa', par: 'Un puesto', lib: 'Desde el viernes 1' }),
  inm('apto', 'Rentar', 'Apartamento de 2 cuartos', 115000, ['v-apto', 'v-cocina', 'v-bano'], 'Centro', { re: '2', pie: '850', inc: ['Agua', 'Basura'], mud: [['Primer mes', 115000], ['Depósito', 115000], ['Solicitud', 3500]], pide: ['Seguro social o ITIN', 'Dos talonarios'], ss: 1, con: '12 meses', mas: 'Aceptan gatos', amu: 'No', lav: 'En el sótano', par: 'Un puesto', lib: 'Desde el lunes 4', s8: 1 }),
  inm('estudio', 'Rentar', 'Estudio remodelado', 82500, ['v-apto2', 'v-bano'], 'Church St', { re: 'Estudio', pie: '420', inc: ['Calefacción', 'Agua'], mud: [['Primer mes', 82500], ['Depósito', 82500]], pide: ['Talonarios'], ss: 0, con: '12 meses', mas: 'No', amu: 'No', lav: 'No tiene', par: 'En la calle', lib: 'Libre ya', apa: 1 }),
  inm('casa', 'Comprar', 'Casa de 3 cuartos', 18900000, ['v-casa', 'v-cocina', 'v-cuarto3'], 'West Hazleton', { re: '3', pie: '1,640', eng: '$6,615 de inicial, 3.5%', cuo: '$1,390 al mes, con impuestos y seguro', con: 'Escritura limpia', mas: '', amu: 'No', lav: 'Conexiones', par: 'Garaje de 2', lib: 'Lista para mudarse', com: 1, ss: 0 }),
  inm('bodega', 'Locales y bodegas', 'Bodega de 5,000 pies²', 290000, ['v-bodega'], 'Parque industrial', { re: '', pie: '5,000', inc: ['Puerta de carga'], mud: [['Primer mes', 290000], ['Depósito', 290000]], pide: ['Papeles del negocio'], con: '3 años', mas: '', amu: '', lav: '', par: '12 puestos', lib: 'Libre ya' })
];
const SCASA = [{ n: 'Precalificación para comprar', d: 'Con ITIN o sin crédito. No afecta tu crédito.', min: 30, p: 0, tel: 1 }, { n: 'Orientación gratis', d: 'Programas de ayuda con la inicial y derechos del inquilino.', min: 30, p: 0 }];

const neg = (id, n, cat, sub, f, rr, nr, mi, dir, x, y, o) => ({ id, n, cat, sub, f, r: rr, nr, mi, ab: 1, h: 'Cierra a las 7 PM', ver: 1, dir, x, y, co: [], ...o });
const sup = NEG.find((n) => n.id === 'super'); Object.assign(sup, { menu: SUPER, mk: 1, may: 1 });
const cib = NEG.find((n) => n.id === 'cibao'); Object.assign(cib, { prod: GOMAS, tp: 'gomas' });
NEG.push(
  neg('mila', 'Boutique Milagros', 'tiendas', 'Ropa y zapatos', 'v-boutique', 4.8, 164, 0.2, '31 E Broad St', 56, 40, { prod: ROPA, tp: 'tienda', cam: 14, envT: [599, 7500, 3], lin: 'Aparta gratis, recoge hoy', of: '20% en abrigos', co: ['rec', 'deliv', 'enc'] }),
  neg('familia', 'Mueblería La Familia', 'tiendas', 'Muebles y colchones', 'v-sala', 4.5, 121, 1.8, '1200 N Church St', 70, 12, { prod: CASA, tp: 'tienda', cam: 7, envT: [4900, 0, 5], lin: 'Plan de pagos sin intereses', co: ['deliv', 'rec', 'plan'] }),
  neg('ferre', 'Ferretería Central', 'tiendas', 'Ferretería y renta', 'v-ferre', 4.7, 198, 1.0, '640 S Wyoming St', 40, 84, { prod: FERRE, ren: RENTA, tp: 'tienda', cam: 30, lin: 'Renta desde $45 al día', h: 'Cierra a las 6 PM', co: ['rec', 'renta'] }),
  neg('lote', 'Autos Quisqueya', 'venta', 'Carros usados', 'v-llaves', 4.6, 87, 1.6, '1450 W Broad St', 8, 66, { prod: CARROS, serv: SLOTE, tp: 'lote', lin: '7 en venta, con ITIN o sin crédito', et: 'Con ITIN', co: ['itin', 'bhph', 'casa'] }),
  neg('techo', 'Almonte Bienes Raíces', 'casas', 'Rentar y comprar', 'v-agente', 4.9, 52, 0.4, '18 N Laurel St', 52, 30, { prod: CASAS, serv: SCASA, tp: 'casas', lin: 'Cuartos desde $550 al mes', h: 'Cierra a las 6 PM', co: ['cuartos', 'rentar', 'comprar', 'local', 'ss'] })
);
Object.assign(DET, {
  super: { ...DET.super, pop: ['platano', 'res', 'aguacate', 'queso'], fotos: ['super', 'v-verdes', 'v-fruta', 'v-platano'], faq: [['¿Aceptan EBT?', 'Sí, en la tienda. Por la app se paga con tarjeta.'], ['¿Cómo cobran lo que va por peso?', 'Pones un aproximado. Lo pesan, te mandan la foto de la balanza y pagas el peso real.'], ['¿Venden por caja?', 'Sí. Está en el pasillo Por caja.']] },
  mila: { desde: 2017, txt: 'Ropa y zapatos para toda la familia. Vestidos de quince a la medida.', hoy: ['Aparta y recoge hoy', [['Te lo guardan', '48 horas'], ['Pago', 'Al recoger o con tarjeta'], ['Envío', '$5.99, gratis desde $75']]], pop: ['vestido', 'abrigo', 'tenis', 'camisa'], oferta: ['Abrigos con 20% menos hasta el jueves', 'abrigo'], fotos: ['v-boutique', 'v-vestido', 'v-abrigo', 'v-novia', 'v-botas'], serv: [['Arreglo de ruedo', 'Desde $10, listo en dos días'], ['Tarjetas de regalo', 'De $10 a $200']], faq: [['¿Aceptan cambios?', 'Sí, con el recibo, hasta 14 días.'], ['¿Cuánto me guardan lo que aparto?', '48 horas desde la hora que escojas.'], ['¿Hacen vestidos a la medida?', 'Sí, con 21 días y dos pruebas.']] },
  familia: { desde: 2012, txt: 'Muebles, colchones y neveras, con plan de pagos y entrega.', hoy: ['Llévalo con plan de pagos', [['Abono', 'Desde el 20%'], ['Intereses', 'No hay'], ['Entrega', 'En 5 días, $49']]], pop: ['sofa', 'sala', 'cama', 'nevera'], fotos: ['v-sala', 'v-sofa', 'v-cama', 'v-mueb'], faq: [['¿Cuándo me lo entregan?', 'Al terminar de pagar.'], ['¿Qué pasa si cancelo el plan?', 'Te devuelven lo abonado menos el 10%.']] },
  ferre: { desde: 2004, txt: 'Herramientas, pintura y renta por día.', hoy: ['Quitanieves disponible', [['Por día', '$65'], ['Depósito', '$150, vuelve a tu tarjeta'], ['Semana', 'Pagas 5 días']]], pop: ['juegoh', 'pintura', 'martillos'], fotos: ['v-ferre', 'v-herr', 'v-pintura', 'v-nieve'], serv: [['Copia de llaves', '$3, en el momento'], ['Mezcla de pintura', 'Trae la muestra del color']], faq: [['¿Qué necesito para rentar?', 'Identificación y una tarjeta. Para el camión, licencia vigente y 21 años.'], ['¿Y si la devuelvo tarde?', 'Pagas otro día por cada día, hasta el valor del depósito.']] },
  lote: { desde: 2015, txt: 'Carros revisados, con el precio total a la vista. Prestan con ITIN.', hoy: ['La prueba de manejo es gratis', [['Con ITIN', 'Sí'], ['Sin crédito', 'Sí, desde $999'], ['También', 'Llevan el carro a tu casa']]], pop: ['Precalificación'], fotos: ['v-llaves', 'v-civic', 'v-camry', 'v-silverado'], ley: 'Licencia de dealer VD-018842, revisada por To’Latino', faq: [['¿El precio es el total?', 'Sí. Cada carro dice el precio en la puerta. Las placas y el título van aparte.'], ['¿Me garantizan la aprobación?', 'No, nadie puede. La tasa y los meses te los dan por escrito.'], ['¿Tengo que comprar la garantía extendida?', 'No. Ni la garantía extendida ni el GAP son obligatorios para el préstamo.'], ['¿Puedo entregar mi carro?', 'Sí. Dilo al pedir la prueba y te hacen una oferta.']] },
  techo: { desde: 2014, txt: 'Cuartos, apartamentos y casas. Todo lo que piden sale en el anuncio.', hoy: ['Ver es gratis', [['Sin seguro social', 'En 4 anuncios'], ['Con ITIN', 'Sí'], ['Visitas', 'Hoy y mañana']]], pop: ['Precalificación para comprar'], fotos: ['v-agente', 'v-apto', 'v-casa', 'v-cuarto', 'v-cocina'], ley: 'Licencia RS-334410 y NMLS 1849920, revisadas', faq: [['¿Cobran por ver?', 'No. Si alguien te cobra por ver, repórtalo.'], ['¿Cuánto cuesta el agente al comprar?', 'Nada. Le paga el vendedor.'], ['¿Dónde reviso la licencia NMLS?', 'En nmlsconsumeraccess.org, con el número 1849920.'], ['¿Precalificar afecta mi crédito?', 'No, y no te compromete.'], ['¿Puedo comprar sin crédito?', 'Hay préstamos con ITIN. Pide la precalificación.']], just: 1 }
});
Object.assign(ASP, { tiendas: [['Tienen lo que dice', 96], ['Guardan lo apartado', 94], ['Buen trato', 95]], mercados: [['Todo fresco', 93], ['Peso exacto', 97], ['Llega a la hora', 89]], venta: [['El precio fue el mismo', 97], ['Carro como en las fotos', 94], ['Sin presión', 92]], casas: [['Igual que en las fotos', 95], ['Cobran lo que dijeron', 98], ['Responden rápido', 90]] });
Object.assign(AMEN, { tiendas: ['Hablan español', 'Aceptan efectivo', 'Parqueo gratis'], venta: ['Hablan español', 'Aceptan ITIN', 'Parqueo gratis'], casas: ['Hablan español', 'Aceptan ITIN', 'Con cita'] });
Object.assign(H, { mila: ['10 AM a 7 PM', '10 AM a 8 PM', '12 PM a 5 PM'], familia: ['10 AM a 7 PM', '10 AM a 7 PM', 'Cerrado'], ferre: ['8 AM a 6 PM', '8 AM a 4 PM', 'Cerrado'], lote: ['9 AM a 7 PM', '10 AM a 5 PM', 'Cerrado'], techo: ['9 AM a 6 PM', '10 AM a 3 PM', 'Cerrado'] });
export const OPT = {
  mercados: [['Altagracia N.', 'c-alta', 5, 'Los plátanos llegaron verdes, como los pedí.', 'Hace 3 días'], ['Camila T.', 'c-camila', 5, 'Me mandaron la foto de la balanza y pesó lo justo.', 'La semana pasada'], ['Kelvin A.', 'c-kelvin', 4, 'Buena carnicería. Los domingos se llena.', 'Hace 2 semanas']],
  tiendas: [['Altagracia N.', 'c-alta', 5, 'Me guardaron el abrigo dos días sin cobrarme nada.', 'Hace 3 días'], ['Camila T.', 'c-camila', 5, 'La talla era la que decía. Todo rápido.', 'La semana pasada'], ['Kelvin A.', 'c-kelvin', 4, 'Buenos precios. Los sábados hay fila.', 'Hace 2 semanas']],
  venta: [['Kelvin A.', 'c-kelvin', 5, 'Pagué lo mismo que decía la app.', 'Hace 4 días'], ['Marisol G.', 'c-marisol', 5, 'Me llevaron el carro a la casa para probarlo.', 'Hace 2 semanas'], ['Ramón P.', 'c-ramon', 4, 'Buen trato. Los papeles tardaron una semana.', 'Hace un mes']],
  casas: [['Camila T.', 'c-camila', 5, 'El cuarto era igual a las fotos.', 'Hace 5 días'], ['Marisol G.', 'c-marisol', 5, 'No me pidieron seguro social.', 'Hace 3 semanas'], ['Kelvin A.', 'c-kelvin', 5, 'Me explicaron el contrato en español.', 'Hace un mes']]
};
export const prodDe = (id, x) => { const n = NEG.find((y) => y.id === id); return (n.prod || []).find((y) => y.id === x); };
