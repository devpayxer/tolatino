export const CATS = [
  ['comida', 'Comida', 'k-menu'], ['belleza', 'Belleza', 'k-corte'], ['hogar', 'Hogar', 'hogar'], ['autos', 'Taller', 'llave'], ['doctores', 'Doctores', 'doctores'], ['mercados', 'Mercados', 'mercado'], ['fiestas', 'Fiestas', 'fiestas'],
  ['noche', 'Vida nocturna', 'noche'], ['tiendas', 'Tiendas', 'k-pagina'], ['transporte', 'Transporte', 'transporte'], ['prof', 'Profesionales', 'prof'], ['cursos', 'Cursos', 'cursos'], ['ninos', 'Niños', 'ninos'], ['deporte', 'Deporte', 'deporte'], ['iglesias', 'Iglesias', 'iglesias'], ['casas', 'Casas', 'casas'], ['venta', 'Autos en venta', 'autos']
];
const m = (id, n, d, p, f, g = 'Platos', o) => ({ id, n, d, p, f, g, o });
const con = (p, o) => ({ ...p, ...o });
const carne = { t: '¿Con qué carne?', uno: 1, l: [['Res guisada', 0], ['Pollo guisado', 0], ['Cerdo', 0], ['Chivo', 400]] };
const extra = { t: 'Agrégale algo', l: [['Tostones', 300], ['Aguacate', 200], ['Ensalada', 200]] };
const P = {
  bandera: m('bandera', 'La bandera', 'Arroz, habichuelas, carne y ensalada.', 1200, 'bandera', 'Platos', [carne, extra]),
  cerveza: con(m('cerveza', 'Cerveza, paquete de 6', 'Botellas de 12 onzas.', 1299, 'cerveza', 'Bebidas'), { alc: 1 }),
  picapollo: m('picapollo', 'Pica pollo', 'Cuarto de pollo frito con tostones.', 1200, 'picapollo', 'Platos', [extra]),
  chivo: m('chivo', 'Chivo guisado', 'Con arroz blanco y tostones.', 1600, 'chivo', 'Platos', [extra]),
  mofongo: m('mofongo', 'Mofongo', 'Plátano majado con ajo y chicharrón.', 1200, 'mofongo', 'Platos', [{ t: '¿Cómo lo quieres?', uno: 1, l: [['Chicharrón', 0], ['Pollo', 0], ['Camarones', 500]] }, extra]),
  pescado: m('pescado', 'Pescado frito', 'Chillo entero con tostones y ensalada.', 1800, 'pescado', 'Platos', [extra]),
  sancocho: m('sancocho', 'Sancocho', 'De siete carnes, con arroz y aguacate.', 1400, 'sancocho', 'Platos', [extra]),
  tostones: m('tostones', 'Tostones', 'Ocho piezas, con sal y ajo.', 500, 'tostones', 'Acompañantes'),
  maduros: m('maduros', 'Maduros', 'Plátano maduro frito.', 500, 'maduros', 'Acompañantes'),
  moro: m('moro', 'Moro de guandules', 'Con coco. Alcanza para dos.', 600, 'moro', 'Acompañantes'),
  morir: m('morir', 'Morir soñando', 'Jugo de naranja con leche, bien frío.', 500, 'morir', 'Bebidas'),
  limonada: m('limonada', 'Limonada', 'Con mucho hielo.', 400, 'limonada', 'Bebidas'),
  leches: m('leches', 'Tres leches', 'Una porción, hecha en casa.', 500, 'leches', 'Postres'),
  flan: m('flan', 'Flan de leche', 'Con caramelo.', 450, 'flan', 'Postres'),
  mangu: m('mangu', 'Mangú con los tres golpes', 'Queso, salami y huevo frito.', 1100, 'mangu', 'Desayunos'),
  cafe: m('cafe', 'Café con leche', 'Colado, grande.', 325, 'cafe', 'Café'),
  latte: m('latte', 'Cortadito', 'Corto y fuerte.', 275, 'latte', 'Café'),
  pan: m('pan', 'Pan de agua', 'Seis panes, salen a las 7 AM.', 300, 'pan', 'Panadería'),
  vitrina: m('vitrina', 'Surtido de dulces', 'Doce piezas de la vitrina.', 1500, 'vitrina', 'Panadería'),
  empanadas: m('empanadas', 'Empanadas', 'Tres, de pollo, res o queso.', 900, 'empanadas', 'Panadería', [{ t: '¿De qué las quieres?', uno: 1, l: [['Pollo', 0], ['Res', 0], ['Queso', 0], ['Mixtas', 0]] }]),
  brasa: m('brasa', 'Medio pollo a la brasa', 'Con papas y ensalada.', 1400, 'pollo', 'Pollo', [{ t: 'Acompañante', uno: 1, l: [['Papas fritas', 0], ['Arroz', 0], ['Tostones', 100]] }]),
  tacos: m('tacos', 'Tres tacos', 'Cilantro, cebolla y limón.', 1050, 'tacos', 'Tacos', [{ t: '¿De qué los quieres?', uno: 1, l: [['Pastor', 0], ['Asada', 0], ['Pollo', 0], ['Lengua', 150]] }]),
  mar: m('mar', 'Camarones al ajillo', 'Con arroz blanco.', 1900, 'mariscos', 'Mariscos', [extra]),
  chimi: m('chimi', 'Chimi de res', 'Con repollo y salsa rosada.', 900, 'camion', 'Chimis', [extra]),
  paisa: m('paisa', 'Picada paisa', 'Carne, chorizo, papa y yuca.', 1700, 'paisa', 'Platos', [extra]),
  tamC: m('tamC', 'Tamal de cerdo', 'En hoja de plátano.', 350, 'tam-cerdo', 'Hoy'),
  tamP: m('tamP', 'Tamal de pollo', 'En salsa verde.', 300, 'tam-pollo', 'Hoy'),
  atole: m('atole', 'Champurrado', 'Chocolate caliente con masa.', 400, 'latte', 'Hoy'),
  platano: m('platano', 'Mano de plátanos verdes', 'Unos seis plátanos.', 399, 'tostones', 'Frutas y vegetales'),
  jugo: m('jugo', 'Jugo natural', 'Piña, naranja o chinola.', 600, 'jugos', 'Jugos', [{ t: '¿De qué fruta?', uno: 1, l: [['Piña', 0], ['Naranja', 0], ['Chinola', 0]] }])
};
const s = (n, d, min, p) => ({ n, d, min, p });
export const NEG = [
  { id: 'sabor', n: 'Sabor Dominicano', cat: 'comida', sub: 'Cocina dominicana', f: 'pescado', r: 4.8, nr: 212, mi: 0.3, ab: 1, h: 'Cierra a las 9 PM', eta: '25 a 35 min', env: 499, ver: 1, dir: '412 N Wyoming St', x: 46, y: 40, menu: [P.bandera, P.picapollo, P.chivo, con(P.mofongo, { an: 1400 }), P.pescado, P.sancocho, P.tostones, P.maduros, P.moro, P.morir, P.limonada, P.leches, con(P.flan, { ago: 1 })] },
  { id: 'primo', n: 'Barbería El Primo', cat: 'belleza', sub: 'Barbería', f: 'barberia', r: 4.9, nr: 176, mi: 0.4, ab: 1, h: 'Cierra a las 8 PM', sin: 'Sin cita: 15 min de espera', desde: 2000, ver: 1, dir: '88 W Broad St', x: 38, y: 55, fotos: ['corte', 'fade'], equipo: [['Junior', 'c-junior'], ['Kelvin', 'c-kelvin'], ['Don Ramón', 'c-ramon']], serv: [s('Corte', 'Máquina o tijera, con lavado.', 30, 2000), s('Corte y barba', 'Con toalla caliente.', 45, 3000), s('Barba', 'Perfilada a navaja.', 20, 1500), s('Corte de niño', 'Hasta 12 años.', 25, 1500), s('Cejas', '', 10, 800)] },
  { id: 'espiga', n: 'Panadería La Espiga', cat: 'comida', sub: 'Panadería', f: 'pan', r: 4.9, nr: 301, mi: 0.7, ab: 1, h: 'Cierra a las 7 PM', eta: '10 min', ver: 1, dir: '230 W Broad St', x: 28, y: 62, menu: [P.pan, P.empanadas, P.vitrina, P.leches, P.cafe] },
  { id: 'cafe', n: 'Café Quisqueya', cat: 'comida', sub: 'Desayunos y café', f: 'cafe', r: 4.8, nr: 120, mi: 0.4, ab: 1, h: 'Cierra a las 3 PM', eta: '10 min', ver: 1, dir: '19 E Broad St', x: 55, y: 57, menu: [P.mangu, P.cafe, P.latte, P.empanadas] },
  { dd: 1, id: 'lucho', n: 'Pollo a la Brasa Don Lucho', cat: 'comida', sub: 'Pollo asado', f: 'pollo', r: 4.6, nr: 97, mi: 1.2, ab: 1, h: 'Cierra a las 10 PM', eta: '30 a 40 min', env: 399, ver: 1, dir: '540 Alter St', x: 70, y: 32, menu: [P.brasa, P.tostones, P.maduros, P.limonada, P.cerveza] },
  { id: 'guero', n: 'Tacos El Güero', cat: 'comida', sub: 'Tacos', f: 'tacos', r: 4.7, nr: 140, mi: 0.9, ab: 1, h: 'Cierra a las 2 AM', eta: '15 min', dir: '77 S Church St', x: 60, y: 74, menu: [P.tacos, P.limonada, P.flan] },
  { id: 'bahia', n: 'Mariscos La Bahía', cat: 'comida', sub: 'Mariscos', f: 'mariscos', r: 4.5, nr: 88, mi: 1.6, ab: 0, h: 'Abre a las 4 PM', eta: '40 a 50 min', env: 499, ver: 1, dir: '1020 E Broad St', x: 84, y: 52, menu: [P.mar, P.pescado, P.tostones, P.morir] },
  { id: 'jugos', n: 'Jugos Tropical', cat: 'comida', sub: 'Jugos y batidos', f: 'jugos', r: 4.6, nr: 73, mi: 0.5, ab: 1, h: 'Cierra a las 6 PM', eta: '20 a 30 min', env: 299, ver: 1, dir: '51 N Laurel St', x: 50, y: 26, menu: [P.jugo, P.morir, P.limonada] },
  { id: 'glamour', n: 'Salón Glamour Dominicano', cat: 'belleza', sub: 'Salón de belleza', f: 'salon', r: 4.8, nr: 143, mi: 0.7, ab: 1, h: 'Cierra a las 7 PM', sin: 'Sin cita: 30 min de espera', desde: 3500, ver: 1, dir: '315 W Broad St', x: 22, y: 48, fotos: ['blower'], equipo: [['Marisol', 'c-marisol'], ['Altagracia', 'c-alta']], serv: [s('Lavado y blower', 'Con rolos si quieres.', 60, 3500), s('Tinte de raíz', 'Incluye lavado y secado.', 90, 6500), s('Keratina', 'Depende del largo.', 150, 14000)] },
  { id: 'yaritza', n: 'Trenzas by Yaritza', cat: 'belleza', sub: 'Trenzas', f: 'trenzas', r: 4.9, nr: 52, mi: 1.6, ab: 1, h: 'Cierra a las 6 PM', desde: 6000, ver: 1, dir: 'N Laurel St', x: 74, y: 20, equipo: [['Yaritza', 'c-yami']], serv: [s('Trenzas pegadas', 'Hasta la cintura.', 120, 6000), s('Box braids', 'Pelo incluido.', 240, 16000), s('Trenzas de niña', 'Con ligas o cuentas.', 75, 4500)] },
  { id: 'pena', n: 'Taller Hermanos Peña', cat: 'autos', sub: 'Mecánico general', f: 'taller', r: 4.8, nr: 211, mi: 0.6, ab: 1, h: 'Cierra a las 6 PM', desde: 4500, ver: 1, dir: '318 N Wyoming St', x: 42, y: 22, fotos: ['frenos', 'aceite'], serv: [s('Cambio de aceite', 'Hasta 5 cuartos, con filtro.', 30, 4500), s('Pastillas de freno', 'De cerámica, por eje.', 90, 14900), s('Diagnóstico con escáner', 'Luz del motor, ruidos o fallas.', 60, 8900)] },
  { id: 'cibao', n: 'Llantera El Cibao', cat: 'autos', sub: 'Gomas y rines', f: 'gomas', r: 4.8, nr: 256, mi: 1.4, ab: 1, h: 'Cierra a las 7 PM', sin: 'Sin cita: llega cuando quieras', desde: 1500, ver: 1, dir: '233 W Broad St', x: 12, y: 60, serv: [s('Montaje y balanceo', 'Por goma.', 15, 1500), s('Reparar una goma', 'Pinchazo.', 20, 2000), s('Rotación', 'Las cuatro.', 20, 2500)] },
  { id: 'plomeria', n: 'Plomería Rodríguez 24/7', cat: 'hogar', sub: 'Plomero', f: 'plomero', r: 4.7, nr: 241, mi: 1.2, ab: 1, h: 'Abierto 24 horas', desde: 0, ver: 1, dir: 'Va a tu casa', x: 66, y: 60, serv: [s('Visita para darte el precio', 'Revisa el problema y te manda el presupuesto.', 45, 0), s('Destapar un desagüe', 'Fregadero, bañera o inodoro.', 60, 12000), s('Cambiar una llave de agua', 'La pieza va aparte.', 60, 9500)] },
  { id: 'esperanza', n: 'Clínica Esperanza', cat: 'doctores', sub: 'Clínica de bajo costo', f: 'clinica', r: 4.7, nr: 318, mi: 0.3, ab: 1, h: 'Cierra a las 5 PM', desde: 4000, ver: 1, dir: '100 W Broad St', x: 34, y: 34, serv: [s('Consulta general', 'Con o sin seguro.', 30, 4000), s('Consulta de niños', 'Con pediatra.', 30, 4500), s('Vacunas', 'Pregunta cuáles hay.', 15, 2000)] },
  { id: 'sonrisa', n: 'Dental Sonrisa', cat: 'doctores', sub: 'Dentista', f: 'dental', r: 4.7, nr: 233, mi: 0.6, ab: 0, h: 'Abre mañana a las 9 AM', desde: 8000, ver: 1, dir: '64 N Church St', x: 58, y: 44, serv: [s('Limpieza', 'Con revisión incluida.', 45, 8000), s('Dolor de muela', 'Te atienden el mismo día.', 30, 6000)] },
  { id: 'yuli', n: 'Meal Prep by Yuli', cat: 'comida', sub: 'Comida por semana', f: 'semana', r: 4.9, nr: 38, mi: 0.8, ab: 1, h: 'Cierra a las 6 PM', eta: '15 min', ver: 1, dir: 'Cerca de E Broad St', x: 63, y: 48, menu: [P.flan, P.jugo] },
  { id: 'lupe', n: 'Tamales Doña Lupe', cat: 'comida', sub: 'Cocina en casa', f: 'tam-pollo', r: 4.9, nr: 57, mi: 0.5, ab: 1, h: 'Cierra a las 6 PM', eta: '10 min', ver: 1, dir: 'Cerca de Diamond Ave', x: 36, y: 30, menu: [P.tamC, P.tamP, P.atole] },
  { id: 'carmen', n: 'Dulces Carmen', cat: 'comida', sub: 'Repostería en casa', f: 'pas-flores', r: 4.8, nr: 41, mi: 1.1, ab: 1, h: 'Cierra a las 6 PM', eta: '15 min', ver: 1, dir: 'Cerca de Alter St', x: 78, y: 66, menu: [P.leches, P.flan] },
  { id: 'taquero', n: 'Tacos Don Chuy', cat: 'comida', sub: 'Camión de tacos', f: 'tacos', r: 4.6, nr: 48, mi: 0.7, ab: 0, h: 'Llega hoy a las 4 PM', eta: '15 min', ver: 1, dir: 'Wyoming y 9th', x: 22, y: 40, menu: [P.tacos, P.limonada] },
  { id: 'chimi', n: 'Chimi El Primo', cat: 'comida', sub: 'Camión de comida', f: 'camion', r: 4.7, nr: 64, mi: 0.6, ab: 1, h: 'Cierra a las 11 PM', eta: '15 min', ver: 1, dir: 'Walmart, Airport Rd', x: 40, y: 72, menu: [P.chimi, P.tostones, P.limonada] },
  { id: 'paisa', n: 'El Rincón Paisa', cat: 'comida', sub: 'Cocina colombiana', f: 'paisa', r: 0, nr: 0, mi: 1.1, ab: 1, h: 'Cierra a las 9 PM', eta: '30 a 40 min', env: 0, envG: 1, dir: '410 S Pine St', x: 52, y: 82, menu: [P.paisa, P.jugo, P.flan] },
  { id: 'nina', n: 'Uñas by Nina', cat: 'belleza', sub: 'Uñas', f: 'unas', r: 4.8, nr: 41, mi: 0.9, ab: 1, h: 'Cierra a las 6 PM', desde: 2500, ver: 1, dir: 'Va a tu casa', x: 30, y: 28, serv: [s('Manicura', 'Con esmalte normal.', 40, 2500), s('Acrílico', 'Largo a tu gusto.', 90, 5000), s('Gel', 'Dura hasta tres semanas.', 60, 3500)] },
  { id: 'rayo', n: 'Electricista El Rayo', cat: 'hogar', sub: 'Electricista', f: 'electric', r: 4.8, nr: 92, mi: 1.0, ab: 1, h: 'Abierto 24 horas', desde: 0, ver: 1, dir: 'Va a tu casa', x: 24, y: 36, serv: [s('Visita para darte el precio', 'Revisa el problema y te manda el presupuesto.', 45, 0), s('Cambiar un tomacorriente', 'La pieza va incluida.', 45, 8500)] },
  { id: 'brillo', n: 'Limpieza Brillo', cat: 'hogar', sub: 'Limpieza de casas', f: 'limpieza', r: 4.9, nr: 118, mi: 0.8, ab: 1, h: 'Cierra a las 5 PM', desde: 9000, ver: 1, dir: 'Va a tu casa', x: 78, y: 68, serv: [s('Limpieza de casa', 'Dos personas, hasta 3 cuartos.', 180, 9000), s('Limpieza profunda', 'Horno, nevera y ventanas.', 300, 18000)] },
  { id: 'pincel', n: 'Pintura Los Hermanos', cat: 'hogar', sub: 'Pintura', f: 'pintura', r: 4.6, nr: 47, mi: 2.1, ab: 1, h: 'Cierra a las 6 PM', desde: 0, dir: 'Va a tu casa', x: 90, y: 34, serv: [s('Visita para darte el precio', 'Mide y te manda el presupuesto.', 45, 0)] },
  { id: 'super', n: 'Supermercado La Isla', cat: 'mercados', sub: 'Supermercado latino', f: 'super', r: 4.6, nr: 205, mi: 0.5, ab: 1, h: 'Cierra a las 10 PM', eta: '45 a 60 min', env: 599, ver: 1, dir: '600 W Broad St', x: 18, y: 72, menu: [P.platano, P.pan, P.cafe, P.cerveza] }
];
/* Lo que cada negocio marcó en su panel; de aquí salen los filtros */
const MAS = {
  sabor: { ne: ['mesa'], an: ['casera', 'mariscos'], pa: ['do'], lu: ['rest'], co: ['deliv', 'rec', 'aqui', 'cater'], of: 'Mofongo a $12', di: ['sg'], pr: 2, rap: 45, sp: 1, de: 1 },
  espiga: { ne: ['encargo'], an: ['pan', 'pasteles'], pa: ['do'], lu: ['bakery'], co: ['rec', 'aqui'], di: ['veg'], pr: 1, de: 1 }, cafe: { ne: ['mostrador'], an: ['cafe', 'desayuno'], pa: ['do'], lu: ['cafe'], co: ['rec', 'aqui'], di: ['veg'], pr: 1 },
  lucho: { ne: ['mostrador'], an: ['parrilla'], pa: ['pe'], lu: ['rest'], co: ['deliv', 'rec', 'aqui'], of: 'Pollo entero $19', pr: 2, rap: 45, sp: 1 }, guero: { ne: ['mostrador'], an: ['tacos'], pa: ['mx'], lu: ['rest'], co: ['rec', 'aqui'], noc: 1, pr: 1 },
  bahia: { ne: ['mesa'], an: ['mariscos'], pa: ['do'], lu: ['rest'], co: ['deliv', 'rec', 'aqui'], di: ['sg'], pr: 3 }, jugos: { ne: ['mostrador'], an: ['jugos'], pa: ['do'], lu: ['cafe'], co: ['deliv', 'rec'], di: ['veg', 'vegano', 'sg'], pr: 1, rap: 30 },
  carmen: { ne: ['encargo'], an: ['pasteles'], pa: ['co'], lu: ['casa'], co: ['rec'], di: ['veg'], pr: 2, nu: 1, et: 'Hecho en casa' }, lupe: { ne: ['casera'], an: ['tacos'], pa: ['mx'], lu: ['casa'], co: ['rec'], di: ['veg'], pr: 1, nu: 1, et: 'Hecho en casa' }, taquero: { ne: ['calle'], an: ['tacos'], pa: ['mx'], lu: ['truck'], co: ['rec'], noc: 1, pr: 1, et: 'Camión' },
  yuli: { ne: ['casera'], an: ['casera'], pa: ['pr'], lu: ['casa'], co: ['rec', 'cater'], di: ['veg'], pr: 2, nu: 1, et: 'Hecho en casa' }, chimi: { ne: ['calle'], an: ['rapida'], pa: ['do'], lu: ['truck'], co: ['rec'], noc: 1, pr: 1, et: 'Camión' }, paisa: { ne: ['mesa'], an: ['casera', 'parrilla'], pa: ['co'], lu: ['rest'], co: ['deliv', 'rec', 'aqui'], pr: 2, nu: 1, rap: 45, et: 'Delivery gratis' },
  primo: { ne: ['barberia'], lu: ['barb'], qu: ['h', 'n'], co: ['walkin', 'cita', 'kids'], of: 'Corte y barba $30', de: 1, sp: 1 }, glamour: { ne: ['cabello', 'rostro'], lu: ['salon'], qu: ['m', 'n'], co: ['walkin', 'cita', 'kids'], of: 'Blower a $35' }, yaritza: { ne: ['cabello'], lu: ['casa'], qu: ['m', 'n'], co: ['cita', 'kids'], et: 'En su casa' }, nina: { ne: ['unas', 'dom'], lu: ['dom'], qu: ['m', 'q'], co: ['cita'], nu: 1, et: 'Va a tu casa' },
  pena: { ne: ['taller', 'rapido'], co: ['cita', 'precio'], sint: ['luz', 'ruido'], sp: 1, et: 'Listo hoy' }, cibao: { ne: ['llantas', 'domicilio'], co: ['walkin', 'dom'], sint: ['goma'], de: 1 },
  plomeria: { ne: ['plom'], cu: ['hoy', 'h24'], ko: ['gratis', 'trabajo'], cf: ['gar', 'seg', 'lic', 'y10'], ta: ['p', 'm'], em: 1, sp: 1, et: 'Emergencias' }, rayo: { ne: ['elec'], cu: ['hoy', 'h24'], ko: ['gratis', 'hora'], cf: ['gar', 'seg', 'lic'], ta: ['p', 'm'], em: 1, et: 'Emergencias' }, brillo: { ne: ['limp'], cu: ['hoy'], ko: ['trabajo'], cf: ['seg'], ta: ['p', 'm'], de: 1 }, pincel: { ne: ['pint'], ko: ['gratis', 'trabajo'], cf: ['gar'], ta: ['m', 'g'], nu: 1 },
  esperanza: { ne: ['primaria'], sg: ['medicaid', 'sin', 'bajo'], co: ['cita', 'hoy', 'esp'], de: 1 }, sonrisa: { ne: ['dental'], sg: ['medicaid', 'sin', 'plan'], co: ['cita', 'esp'] }, super: { ne: ['despensa'], co: ['deliv', 'rec'], pg: ['ebt', 'wic'], de: 1 }
};
NEG.forEach((n) => Object.assign(n, MAS[n.id]));
export const OPINA = {
  carmen: [['Altagracia N.', 'c-alta', 5, 'El de los quince de mi hija quedó igual a la foto.', 'Hace 2 días'], ['Kelvin A.', 'c-kelvin', 5, 'Me puso precio el mismo día.', 'La semana pasada']],
  lupe: [['Altagracia N.', 'c-alta', 5, 'Los de mole negro son los mejores que he probado aquí.', 'Hace 2 días'], ['Kelvin A.', 'c-kelvin', 5, 'Llegué a mi hora y ya estaban listos, calientes.', 'La semana pasada'], ['Ramón P.', 'c-ramon', 4, 'Pidan temprano, se acaban.', 'Hace 2 semanas']],
  yuli: [['Altagracia N.', 'c-alta', 5, 'Me resuelve los almuerzos de toda la semana.', 'Hace 2 días'], ['Kelvin A.', 'c-kelvin', 5, 'Porciones grandes y buen precio.', 'La semana pasada'], ['Ramón P.', 'c-ramon', 4, 'Muy bueno. Salté una semana sin problema.', 'Hace 2 semanas']],
  chimi: [['Altagracia N.', 'c-alta', 5, 'El chimi como en la capital.', 'Hace 2 días'], ['Kelvin A.', 'c-kelvin', 5, 'Pagué antes y recogí sin fila.', 'La semana pasada'], ['Ramón P.', 'c-ramon', 4, 'Muy bueno. Miren la parada antes de ir.', 'Hace 2 semanas']],
  taquero: [['Altagracia N.', 'c-alta', 5, 'El de pastor es otra cosa.', 'Hace 2 días'], ['Kelvin A.', 'c-kelvin', 5, 'Tortilla recién hecha.', 'La semana pasada']],
  comida: [['Altagracia N.', 'c-alta', 5, 'El mofongo sabe como el de mi casa. Llegó caliente.', 'Hace 2 días'], ['Kelvin A.', 'c-kelvin', 5, 'Porciones grandes y buen precio.', 'La semana pasada'], ['Ramón P.', 'c-ramon', 4, 'Muy bueno. El domingo hay que pedir temprano.', 'Hace 2 semanas'], ['Marisol G.', 'c-marisol', 5, 'Siempre fresco y me atienden rápido.', 'Hace 3 semanas']],
  otro: [['Kelvin A.', 'c-kelvin', 5, 'Puntuales. Entré a la hora que decía la cita.', 'Ayer'], ['Marisol G.', 'c-marisol', 5, 'Muy buen trato, vuelvo seguro.', 'La semana pasada'], ['Ramón P.', 'c-ramon', 4, 'Buen trabajo. El parqueo es pequeño.', 'Hace 3 semanas'], ['Altagracia N.', 'c-alta', 5, 'Me explicaron todo antes de empezar.', 'Hace un mes'], ['Camila T.', 'c-camila', 4, 'Buen precio y sin sorpresas.', 'Hace un mes']]
};
export const HOY = [
  ['sabor', 'mofongo', 'Mofongo de chicharrón a $12', 'Hasta que se acabe'], ['espiga', 'vitrina', 'Pan de agua caliente', 'Desde las 7 AM'], ['primo', 'corte', 'Corte y barba en $30', 'Hoy hasta las 5 PM'], ['lucho', 'pollo', 'Pollo entero con papas, $19', 'Los martes'], ['glamour', 'blower', 'Blower y planchado, $35', 'Solo hoy'], ['yuli', 'semana', 'Menú de la semana que viene', 'Pide hasta el viernes']
];
/* Esta semana: especiales de los negocios de noche y eventos */
export const ESTA = [
  { id: 'karaoke', t: 'Noche de karaoke', l: 'La Terraza', d: 'Hoy', h: '7 PM a 12 AM', f: 'karaoke', p: 'Entrada gratis', esp: ['Cervezas 2 por 1', 'Alitas a $8'], fin: 80, rep: 'Todos los lunes', dir: '24 W Broad St', mi: 0.5, rsv: 1 },
  { id: 'bachata', t: 'Jueves de bachata en vivo', l: 'La Terraza', d: 'Jue 31', h: '10 PM', f: 'bachata', p: 'Desde $15', esp: ['Mujeres gratis hasta las 11'], rep: 'Todos los jueves', dir: '24 W Broad St', mi: 0.5, bol: 1 },
  { id: 'concierto', t: 'Concierto de año nuevo', l: 'Salón Quisqueya', d: 'Vie 1', h: '8 PM', f: 'concierto', p: 'Desde $25', esp: [], dir: '90 E Broad St', mi: 0.8, bol: 1 },
  { id: 'feria', t: 'Feria de comida latina', l: 'Parque Memorial', d: 'Sáb 2', h: '12 PM a 6 PM', f: 'feria', p: 'Entrada gratis', esp: ['Doce puestos de comida'], dir: '1300 N Church St', mi: 1.3 },
  { id: 'ladies', t: 'Noche de amigas', l: 'Club Caribe', d: 'Sáb 2', h: '9 PM', f: 'ladies', p: 'Desde $10', esp: ['Mesa para seis con botella, $120'], rep: 'Todos los sábados', dir: '310 S Wyoming St', mi: 0.9, rsv: 1, bol: 1 }
];
export const CONV = [
  { id: 'sastre', c: 'c-alta', n: 'Altagracia N.', t: '¿Quién conoce un buen sastre en Hazleton?', h: 'Hace 1 h', r: [['c-ramon', 'Ramón P.', 'Don Luis, en la Wyoming. Me arregló un traje en dos días.', 18], ['c-marisol', 'Marisol G.', 'En la lavandería de la Broad también hacen ruedos.', 7]] },
  { id: 'basura', c: 'c-ramon', n: 'Ramón P.', t: 'El jueves no pasa la basura en North End. Sáquenla el viernes.', h: 'Hace 3 h', r: [['c-kelvin', 'Kelvin A.', 'Gracias. El reciclaje tampoco pasa.', 12]] },
  { id: 'pasteles', c: 'c-camila', n: 'Camila T.', t: '¿Dónde venden pasteles en hoja para el 31?', h: 'Hace 5 h', r: [['c-camila', 'Camila T.', 'Sabor Dominicano los hace por encargo. Pídelos antes del martes.', 23], ['c-alta', 'Altagracia N.', 'Mi tía vende también, escríbeme.', 5]] }
];
export const LIB = { comida: [['Comedor Doña Ana', 'Comida casera', 0.8, '(570) 555-0171', '15 E Diamond Ave'], ['Pizzería Roma', 'Pizza', 1.0, '(570) 555-0172', '702 N Vine St'], ['Antojitos Puebla', 'Antojitos', 1.5, '(570) 555-0173', '88 S Poplar St']], belleza: [['Barbería Los Compadres', 'Barbería', 1.2, '(570) 555-0174', '140 E Broad St']], hogar: [['Cerrajería Pérez', 'Cerrajero', 1.9, '(570) 555-0175', 'Va a tu casa']], autos: [['Auto Eléctrico Gómez', 'Eléctrico automotriz', 1.7, '(570) 555-0176', '905 Alter St']], doctores: [['Farmacia del Pueblo', 'Farmacia', 0.6, '(570) 555-0177', '41 W Broad St']] };
export const SUBS = { comida: 'Dominicana, tacos, panadería', belleza: 'Barbería, salón, uñas', hogar: 'Plomero, electricista, limpieza', autos: 'Frenos, aceite, gomas', doctores: 'Clínica, dentista, farmacia', mercados: 'Súper, carnicería, bodega', fiestas: 'Salón, DJ, decoración', noche: 'Discoteca, bar, karaoke', tiendas: 'Ropa, celulares, muebles', transporte: 'Viajes, envíos, mudanza', prof: 'Abogado, impuestos, notario', cursos: 'Inglés, ciudadanía, CDL', ninos: 'Guardería, tareas, deportes', deporte: 'Gimnasio, zumba, ligas', iglesias: 'Misa, iglesia, despensa', casas: 'Renta, venta, cuartos', venta: 'Usados, con ITIN, camionetas' };
/* Dónde estamos y dónde nos esperan */
export const CIUD = [['Hazleton', 412, 9], ['Allentown', 386, 12], ['Wilkes-Barre', 174, 5], ['Scranton', 158, 4], ['Reading', 341, 8]];
export const PRONTO = [['Bethlehem', 212], ['Easton', 96], ['Lancaster', 340], ['York', 187]];
export const PUEB = { 1: '', 2: 'West Hazleton', 5: 'West Hazleton, Freeland y Conyngham', 10: 'West Hazleton, Freeland, Drums y McAdoo' };
export const POP = ['pasteles en hoja', 'barbería abierta', 'comida dominicana', 'trenzas', 'cambio de aceite', 'dentista sin seguro'];
