/* Presupuestos, piezas y urgencias: los negocios y lo de ejemplo */
import { NEG } from './datos.js';
import { DET, H } from './detalle.js';

const s = (n, d, min, p) => ({ n, d, min, p });
const neg = (id, n, cat, sub, f, r, nr, mi, dir, x, y, o) => ({ id, n, cat, sub, f, r, nr, mi, ab: 1, h: 'Cierra a las 6 PM', ver: 1, dir, x, y, ...o });
const VIS = s('Visita para darte el precio', 'Mide y te manda el presupuesto.', 45, 0), HOR = ['8 AM a 6 PM', '8 AM a 2 PM', 'Cerrado'], DIA = ['24 horas', '24 horas', '24 horas'];
NEG.push(
  neg('taveras', 'Remodelaciones Taveras', 'hogar', 'Baños y cocinas', 'p-bano', 4.9, 73, 1.9, 'Va a tu casa', 82, 22, { desde: 0, serv: [VIS, s('Remodelar un baño', 'Loza, plomería y pintura.', 480, 280000), s('Pintar por cuarto', 'Con dos manos.', 240, 22000)], ne: ['remo', 'pint'], ko: ['gratis', 'trabajo'], cf: ['gar', 'seg', 'lic', 'y10'], ta: ['m', 'g'], et: 'Presupuesto gratis' }),
  neg('color', 'Color y Casa', 'hogar', 'Pintura', 'v-pintura', 4.7, 58, 0.9, 'Va a tu casa', 30, 74, { desde: 0, serv: [VIS, s('Pintar por cuarto', 'Pintura incluida.', 240, 19000)], ne: ['pint'], ko: ['gratis', 'trabajo'], cf: ['seg'], ta: ['p', 'm'] }),
  neg('acosta', 'Frenos y Más Acosta', 'autos', 'Frenos y suspensión', 'p-freno', 4.6, 132, 1.1, '455 E Broad St', 72, 58, { desde: 3500, serv: [s('Revisión de frenos', 'Las cuatro ruedas.', 30, 3500), s('Alineación', 'Las cuatro ruedas.', 45, 7900)], ne: ['taller'], co: ['cita', 'precio'], sint: ['ruido'] }),
  neg('peralta', 'Body Shop Peralta', 'autos', 'Golpes y pintura', 'v-solda', 4.8, 89, 2.3, '1890 N Church St', 74, 10, { desde: 0, serv: [s('Presupuesto en persona', 'Traes el carro y te dan el precio.', 20, 0), s('Sacar golpes sin pintura', 'Por panel.', 120, 12000)], ne: ['taller'], co: ['cita', 'precio'], et: 'Trabaja con seguros' }),
  neg('yunque', 'Auto Piezas El Yunque', 'autos', 'Piezas nuevas', 'p-piezas', 4.7, 144, 0.8, '210 S Poplar St', 48, 70, { sin: 'Sin cita: llega cuando quieras', desde: 1000, serv: [s('Cambiar batería', 'Si la compras aquí es gratis.', 15, 1000), s('Leer la luz del motor', 'Con escáner.', 10, 0)], ne: ['piezas'], co: ['walkin'] }),
  neg('ruta', 'Yonke La Ruta', 'autos', 'Piezas usadas', 'v-herr', 4.4, 61, 3.2, '77 Route 924', 90, 88, { sin: 'Sin cita: llega cuando quieras', desde: 0, serv: [s('Buscar una pieza', 'La sacan mientras esperas.', 30, 0)], ne: ['piezas'], co: ['walkin'] }),
  neg('santana', 'Grúas Santana 24/7', 'autos', 'Grúa y auxilio', 'p-grua', 4.8, 167, 1.3, 'Va donde estás', 36, 12, { h: 'Abierto 24 horas', desde: 6500, serv: [s('Paso de corriente', 'Donde estés.', 20, 6500), s('Remolque', 'Hasta 10 millas.', 45, 9500)], ne: ['urgencia', 'domicilio'], co: ['dom'], sint: ['arranca', 'goma'], em: 1, et: 'Auxilio 24/7' }),
  neg('mejia', 'Traslados Mejía', 'autos', 'Llevan carros a otro estado', 'p-traslado', 4.6, 38, 2.7, 'Va donde estás', 8, 30, { desde: 0, serv: [s('Traslado a otro estado', 'Te dan el precio por la ruta.', 60, 0)], ne: ['urgencia'], co: ['precio'] })
);
const D = (desde, txt, hoy, f, o) => ({ desde, txt, hoy, fotos: f, ...o });
Object.assign(DET, {
  taveras: D(2011, 'Baños, cocinas y sótanos, de la medida al último detalle.', ['La visita es gratis', [['Presupuesto', 'En 48 horas'], ['Garantía', '2 años'], ['Pago', 'Por partes']]], ['p-bano', 'p-loza', 'p-obra', 'pintura'], { pop: ['Visita para darte el precio', 'Remodelar un baño'], sinlocal: 'Hazleton y 25 millas alrededor', ley: 'Contratista registrado en Pennsylvania, PA 118402', dueno: ['Junior', 'c-junior', 'Dueño'], faq: [['¿Cuánto piden al empezar?', 'Si pasa de $1,000, nunca más de un tercio. Es la ley de Pennsylvania.']] }),
  color: D(2016, 'Pintura de casas por dentro y por fuera.', ['La visita es gratis', [['Pintura', 'Incluida'], ['Garantía', '1 año'], ['Pago', 'Al terminar']]], ['v-pintura', 'pintura'], { pop: ['Visita para darte el precio', 'Pintar por cuarto'], sinlocal: 'Hazleton y 12 millas alrededor' }),
  acosta: D(2010, 'Frenos, suspensión y alineación, con el precio antes de empezar.', ['Precio antes de empezar', [['Revisión', '$35'], ['Garantía', '12 meses'], ['Pago', 'En el local']]], ['p-freno', 'frenos', 'taller'], { pop: ['Revisión de frenos', 'Alineación'] }),
  peralta: D(2008, 'Golpes, rayones y pintura. Hablan con tu seguro por ti.', ['Presupuesto gratis', [['Con tu seguro', 'Sí'], ['Garantía', 'De por vida en la pintura'], ['Pago', 'En el local']]], ['v-solda', 'taller'], { pop: ['Presupuesto en persona', 'Sacar golpes sin pintura'] }),
  yunque: D(2013, 'Piezas nuevas y reconstruidas para carros y camionetas.', ['Pregunta antes de venir', [['Te guardan la pieza', '24 horas'], ['Garantía', 'Según la pieza'], ['Pago', 'En la caja']]], ['p-piezas', 'p-bateria', 'aceite'], { pop: ['Cambiar batería', 'Leer la luz del motor'], faq: [['¿Se puede devolver?', 'Sí, hasta 30 días y sin usar. Las eléctricas no.']] }),
  ruta: D(2005, 'Piezas usadas de más de 300 carros.', ['Pregunta antes de venir', [['Te guardan la pieza', '48 horas'], ['Garantía', '90 días'], ['Pago', 'En la caja']]], ['v-herr', 'p-piezas'], { pop: ['Buscar una pieza'] }),
  santana: D(2012, 'Grúa, paso de corriente, gomas ponchadas y llaves adentro, de día y de noche.', ['Llegan donde estés', [['Llegan en', '25 min'], ['Paso de corriente', '$65'], ['Pago', 'Al terminar']]], ['p-grua', 'p-auxilio', 'p-bateria'], { pop: ['Paso de corriente', 'Remolque'], sinlocal: 'Hazleton y 20 millas alrededor' }),
  mejia: D(2017, 'Llevan tu carro a cualquier estado, con seguro de carga.', ['Precio por la ruta', [['Seguro de carga', 'Incluido'], ['Aviso', 'Dos días antes'], ['Pago', 'Al entregar']]], ['p-traslado', 'p-grua'], { pop: ['Traslado a otro estado'], sinlocal: 'Todo Estados Unidos', ley: 'Licencia del Departamento de Transporte, USDOT 3318842' })
});
Object.assign(H, { taveras: HOR, color: HOR, acosta: HOR, peralta: HOR, yunque: HOR, ruta: HOR, santana: DIA, mejia: HOR });

/* A quién se le puede pedir, por tipo */
export const QUIEN = {
  pintar: [['pincel'], ['color'], ['taveras'], ['', 'Pintores del Valle', 'No llega hasta tu casa'], ['', 'Pinturas Lozada', 'Solo trabaja con dueños de casa']],
  bano: [['taveras'], ['color'], ['plomeria', 0, 'Visita $0']], agua: [['plomeria'], ['taveras']], luz: [['rayo'], ['taveras']], otra: [['taveras'], ['color'], ['pincel'], ['rayo']],
  a3: [['pena'], ['acosta'], ['peralta'], ['cibao']], tras: [['mejia'], ['santana']], flota: [['pena'], ['acosta'], ['cibao']], pz: [['yunque'], ['ruta'], ['pena'], ['acosta']], gom: [['cibao'], ['yunque'], ['ruta']]
};
/* Lo que contesta cada uno: precio de, precio a, qué incluye, cuándo cambia, cuánto tarda, visita, y para piezas la condición y la garantía */
export const DICE = {
  pintar: { color: [62000, 74000, 'Pintura, dos manos y mover los muebles.', 'Si hay humedad en la pared.', '3 días', 0], pincel: [58000, 70000, 'Dos manos. La pintura va aparte.', 'Si hay que tapar hoyos grandes.', '4 días', 0], taveras: [81000, 95000, 'Pintura, reparar paredes y limpieza.', 'No cambia.', '2 días', 2500] },
  bano: { taveras: [280000, 340000, 'Loza, ducha, plomería y pintura.', 'Si hay tubos viejos detrás.', '8 días', 0], color: 'no', plomeria: [310000, 360000, 'Plomería y loza. Sin pintura.', 'Según la loza que escojas.', '10 días', 0] },
  agua: { plomeria: [18000, 26000, 'Buscar la fuga y sellarla.', 'Si hay que abrir la pared.', '1 día', 0], taveras: 'no' }, luz: { rayo: [15000, 22000, 'Materiales y mano de obra.', 'Si hay que cambiar el breaker.', '1 día', 0], taveras: 'no' },
  otra: { taveras: [45000, 60000, 'Materiales y mano de obra.', 'Si cambian las medidas.', '2 días', 0], color: 'no', pincel: 'no', rayo: 'no' },
  a3: { pena: [28000, 34000, 'Pastillas, discos y mano de obra.', 'Si los calipers están pegados.', 'El mismo día', 0], acosta: [24500, 29000, 'Pastillas, discos y alineación.', 'No cambia.', '1 día', 0], peralta: 'no', cibao: 'no' },
  tras: { mejia: [98000, 98000, 'Recoger en tu casa, seguro de carga y entrega.', 'Si el carro no rueda.', '4 días', 0], santana: [124000, 135000, 'Camión solo para tu carro.', 'Según los peajes.', '2 días', 0] },
  flota: { pena: [52000, 58000, 'Aceite, filtros y revisión de todos.', 'Si piden sintético.', '2 días al mes', 0], acosta: [49000, 55000, 'Aceite y frenos de todos.', 'No cambia.', '2 días al mes', 0], cibao: 'no' },
  pz: { yunque: [16500, 0, 'Nueva', '12 meses', 0], ruta: [9500, 0, 'Usada', '90 días', 2], pena: 'no', acosta: [14800, 0, 'Reconstruida', '6 meses', 1] },
  gom: { cibao: [9800, 0, 'Nuevas', '4 años', 0], yunque: [11200, 0, 'Nuevas', '5 años', 3], ruta: [4500, 0, 'Usadas', '30 días', 0] }
};
/* Lo que ya tiene pedido esta cuenta */
const q = (num, ty, sub, n, a, e, dat, fot, o) => ({ num, ty, sub, n, a, e, dat, fot, cu: 'Hoy, 9:20 AM', ...o });
export const COT0 = [
  q('P-1184', 'pz', 'pz', 'Foco delantero derecho', ['yunque', 'ruta', 'pena'], 'rt', [['Vehículo', 'Toyota Camry 2018'], ['Lado', 'Derecho'], ['Número de parte', '81110-06E10']], ['p-auxilio'], { cu: 'Ayer, 5:40 PM' }),
  q('C-0932', 'h3', 'pintar', 'Pintar la sala y dos cuartos', ['color', 'pincel', 'taveras'], 'r2', [['Dónde', 'Sala y dos cuartos'], ['Medidas', '12 x 14 pies la sala'], ['Para cuándo', 'Esta semana']], ['v-sala', 'v-cuarto2'], { cu: 'Ayer, 7:15 PM' }),
  q('E-0418', 'pre', 'a', 'Golpe en la puerta', ['peralta'], 'dio', [['Vehículo', 'Toyota Camry 2018'], ['Qué pasa', 'Me dieron en el parqueo. La puerta abre bien.'], ['Para cuándo', 'Sin prisa']], ['v-camry'], { r: [38000, 52000, 'Enderezar, pintar y pulir.', 'Si la puerta no cierra bien por dentro.', '2 días'] }),
  q('C-0940', 'tras', 'tras', 'Llevar un Civic a Orlando', ['mejia', 'santana'], 'env', [['Vehículo', 'Honda Civic 2014'], ['Sale de', 'Hazleton, PA'], ['Llega a', 'Orlando, FL'], ['Distancia', 'Unas 890 millas'], ['Fecha', 'Lunes 4'], ['Enciende', 'Sí'], ['Rueda', 'Sí']], [], {}),
  q('U-0211', 'em', 'fuga', 'Fuga que no para', ['plomeria'], 'hecha', [['Dónde', '701 N Wyoming St, Apt 2']], ['p-panel'], { cu: '14 de octubre, 11:05 PM', salida: 9500 }),
  q('E-0377', 'pre', 'h', 'El calentador no prende', ['plomeria'], 'venc', [['Dónde', 'Sótano'], ['Equipo', 'Rheem, 9 años']], ['plomero'], { cu: '2 de diciembre, 8:10 AM', r: [15000, 24000, 'Limpieza y termostato.', 'Si hay que cambiar el tanque.', '1 día'] })
];
/* Urgencias: qué pasa, el dibujo, cuántos van, la salida de y a, y la pregunta */
export const URG = {
  casa: { fuga: ['Fuga que no para', 'i-hc-plom', 2, 9500, 14000, '¿Ya cerraste la llave principal?'], calef: ['Sin calefacción', 'i-hc-electro', 2, 9500, 12000, '¿Hay niños o mayores en la casa?'], luz: ['Chispas o sin luz', 'i-hc-elec', 1, 11000, 11000, '¿Es en toda la casa?'], tapado: ['Se desbordó el inodoro o el drenaje', 'i-hc-limp', 1, 9500, 9500, '¿Sigue saliendo agua?'], cerrado: ['Te quedaste afuera', 'casas', 0, 0, 0, ''], tormenta: ['Daño por tormenta', 'i-hc-techo', 1, 15000, 15000, '¿Está entrando agua?'] },
  auto: { grua: ['Remolque', 'i-ac-urgencia', 1, 9500, 9500, '¿El carro rueda?'], ponch: ['Goma ponchada', 'i-ac-llantas', 2, 6500, 7500, '¿Tienes repuesta?'], gas: ['Sin gasolina', 'i-ac-rapido', 1, 6500, 6500, '¿Regular o diésel?'], corr: ['No prende', 'i-hc-electro', 1, 6500, 6500, '¿Encienden las luces?'], llave: ['Llaves adentro', 'casas', 0, 0, 0, ''] }
};
export const VAUTO = { fuga: 'plomeria', calef: 'plomeria', luz: 'rayo', tapado: 'plomeria', tormenta: 'taveras', grua: 'santana', ponch: 'santana', gas: 'santana', corr: 'santana' };
export const DIREC = { cerr: [['Cerrajería Broad', 1.2], ['Llaves El Maestro', 2.4], ['Cerrajería Pérez', 1.9]], casa: [['Plomería y Gas Luna', 3.4], ['Techos del Norte', 4.2]], auto: [['Auxilio Tejada', 3.1]] };
/* Distancia en línea recta desde Hazleton */
export const MILLAS = { newark: 88, 'nueva york': 98, filadelfia: 80, philadelphia: 80, allentown: 37, scranton: 34, reading: 46, orlando: 890, miami: 1060, boston: 280, atlanta: 690, baltimore: 118 };

/* El precio completo, línea por línea: pieza, horas, tarifa */
const L = (k, n, g, por, f, pz, h, t, o) => ({ k, n, g, por, f, pz, h, t, ...o });
export const EST = {
  c1: { tipo: 'auto', rev: 4000, revt: 'La revisión de $40 no se cobra si lo arreglan aquí.', imp: 6, dep: 0, gar: '12 meses o 12,000 millas', l: [
    L('disc', 'Pastillas y discos de adelante', 0, 'A las pastillas les quedan 2 mm. Por eso suena.', 'p-freno', 9600, 1.5, 9500, { pre: 1 }), L('aire', 'Filtro de aire', 1, 'Está sucio y gasta más gasolina.', 'taller', 2400, 0.2, 9500), L('caja', 'Aceite de la caja', 2, 'Está oscuro. Aguanta unas 5,000 millas.', 'aceite', 5400, 1, 9500)],
    mas: L('man', 'Manguera del freno', 0, 'Al quitar la rueda la encontramos rajada. Así no es seguro manejar.', 'p-freno', 2800, 0.5, 9500) },
  c5: { tipo: 'casa', rev: 0, revt: 'La visita fue gratis.', imp: 0, dep: 50000, gar: '2 años', l: [
    L('lozab', 'Loza de piso y ducha', 0, 'Quitar la vieja, sellar y poner la nueva.', 'p-loza', 72000, 14, 6000), L('plom', 'Ducha y llaves nuevas', 0, 'Los tubos viejos tienen óxido.', 'plomero', 46000, 8, 6000), L('pint', 'Pintar techo y paredes', 1, 'Pintura para humedad.', 'v-pintura', 9000, 5, 6000), L('vent', 'Extractor de aire', 2, 'El que hay suena, pero todavía saca el vapor.', 'p-bano', 11000, 2, 6000)],
    mas: L('sub', 'Madera debajo del piso', 0, 'Apareció podrida al levantar la loza vieja.', 'p-obra', 18000, 3, 6000) }
};
export const linea1 = (x) => x.pz + Math.round(x.h * x.t);
