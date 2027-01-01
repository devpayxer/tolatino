/* Pedir para otro día: Fogón (venta con fecha), pastel a la medida, comida por semana y camión con paradas */
const i = (id, n, d, p, f, g, q, x) => ({ id, n, d, p, f, g, q, ...x });
const h1 = [['11:00 AM'], ['11:30 AM', 1], ['12:00 PM'], ['12:30 PM'], ['1:00 PM'], ['1:30 PM']], h2 = [['10:00 AM', 1], ['10:30 AM'], ['11:00 AM'], ['11:30 AM'], ['12:00 PM', 1], ['12:30 PM']], h3 = [['1 a 2 PM'], ['2 a 3 PM'], ['3 a 4 PM', 1], ['4 a 5 PM'], ['5 a 6 PM']];
export const FOG = {
  lupe: { neg: 'lupe', t: 'Tamales de Año Nuevo', f: 'tam-pollo', e: 'abierta', cierra: 'martes 29, 8:00 PM', cuando: 'Recoges miércoles 30 o jueves 31, de 10 AM a 2 PM', nota: 'Salen calientes de la olla. Trae una bolsa.', casa: 0, tope: 4, topd: 'Máximo 4 docenas por persona', dias: [['Mié', 30, 'miércoles 30', h1], ['Jue', 31, 'jueves 31', h2]], it: [
    i('cerdo', 'Docena de cerdo, oaxaqueños', 'En hoja de plátano, con mole negro.', 3000, 'tam-cerdo', 'Docenas', 14, { o: [{ t: 'Salsa aparte', max: 2, l: [['Verde', 200], ['Roja', 200]] }] }),
    i('pollo', 'Docena de pollo en salsa verde', 'En hoja de maíz.', 2800, 'tam-pollo', 'Docenas', 3),
    i('rajas', 'Docena de rajas con queso', 'Sin carne.', 2600, 'tam-rajas', 'Docenas', 9),
    i('surt', 'Docena surtida', 'Tú escoges cuántos de cada uno.', 3000, 'tam-cerdo', 'Docenas', 6, { pz: 12, sab: ['Cerdo', 'Pollo', 'Rajas con queso'] }),
    i('champ', 'Champurrado, medio galón', 'Chocolate caliente con masa.', 1400, 'latte', 'Para tomar', 0)] },
  sabor: { neg: 'sabor', t: 'La cena del 31, lista', f: 'moro', e: 'abierta', cierra: 'miércoles 30, 12:00 PM', cuando: 'Recoges o te lo llevan el jueves 31, de 1 a 6 PM', nota: 'Bandejas para 8 personas. Solo calientas y sirves.', casa: 599, tope: 6, dias: [['Jue', 31, 'jueves 31', h3]], it: [
    i('pesc', 'Pescado entero al horno', 'Para 4, con limón y ajo.', 4500, 'pescado', 'Platos fuertes', 7),
    i('moroB', 'Moro de guandules, bandeja', 'Para 8.', 3500, 'moro', 'Acompañantes', 12),
    i('madB', 'Maduros, bandeja', 'Para 8.', 2200, 'maduros', 'Acompañantes', 15),
    i('lechB', 'Tres leches, bandeja', 'Doce porciones.', 3000, 'leches', 'Postres', 5)] },
  espiga: { neg: 'espiga', t: 'Rosca de Reyes', f: 'pan', e: 'prog', abre: 'sábado 2, 9:00 AM', cierra: 'lunes 4, 8:00 PM', cuando: 'Recoges el miércoles 6, de 7 AM a 5 PM', nota: 'Con frutas secas y tres muñequitos adentro.', casa: 0, tope: 3, dias: [['Mié', 6, 'miércoles 6', h1]], it: [
    i('rosM', 'Rosca mediana', 'Para 10 personas.', 2400, 'pan', 'Roscas', 40), i('rosG', 'Rosca grande', 'Para 20 personas.', 3600, 'vitrina', 'Roscas', 25)] }
};
const B = [['Jue', 31, 'jueves 31', 1], ['Sáb', 2, 'sábado 2', 1], ['Dom', 3, 'domingo 3'], ['Lun', 4, 'lunes 4'], ['Mié', 6, 'miércoles 6'], ['Vie', 8, 'viernes 8'], ['Sáb', 9, 'sábado 9'], ['Dom', 10, 'domingo 10']], Z = [['Vie', 15, 'viernes 15'], ['Sáb', 16, 'sábado 16', 1], ['Dom', 17, 'domingo 17'], ['Sáb', 23, 'sábado 23'], ['Dom', 24, 'domingo 24'], ['Sáb', 30, 'sábado 30']];
const S = ['Vainilla', 'Chocolate', 'Zanahoria', 'Tres leches'], R = ['Piña', 'Guayaba', 'Dulce de leche', 'Fresa'];
export const PAS = { espiga: [{ id: 'cumple', n: 'Bizcocho de cumpleaños', f: 'pas-azul', min: 10, max: 80, de: 4500, lead: 3, sab: S, rel: R, dias: B }, { id: 'quince', n: 'Bizcocho de quince', f: 'pas-flores', min: 30, max: 150, de: 15000, lead: 14, sab: S, rel: R, dias: Z }, { id: 'boda', n: 'Bizcocho de boda', f: 'pas-rosa', min: 50, max: 200, de: 24000, lead: 14, sab: S, rel: R, dias: Z }], carmen: [{ id: 'fiesta', n: 'Bizcocho decorado', f: 'pas-flores', min: 12, max: 60, de: 6500, lead: 5, sab: S, rel: R, dias: B }, { id: 'pisos', n: 'Bizcocho de pisos', f: 'pas-rosa', min: 40, max: 150, de: 19000, lead: 10, sab: S, rel: R, dias: Z }] };
export const HPAS = ['9:00 AM', '11:00 AM', '1:00 PM', '2:00 PM', '4:00 PM', '6:00 PM'];
export const ALER = ['Maní', 'Nueces', 'Leche', 'Huevo', 'Trigo', 'Soya', 'Pescado', 'Mariscos', 'Ajonjolí'];
export const SEM = { neg: 'yuli', tam: [[3, 3900], [5, 6000], [7, 8000]], corte: 'viernes 1, 8:00 PM', dia: 'domingo 3', horas: '2:00 PM a 6:00 PM', zona: 'Cerca de E Broad St', dire: '318 E Broad St, apto 1', platos: [
  ['bandera', 'Pollo guisado con moro', 'bandera', []], ['sanco', 'Sancocho de tres carnes', 'sancocho', []], ['pesca', 'Pescado con vegetales', 'pescado', ['Pescado']], ['vege', 'Bolas de garbanzo con arroz', 'semana', ['Ajonjolí']], ['mofo', 'Mofongo con pollo', 'mofongo', []], ['mari', 'Camarones al ajillo', 'mariscos', ['Mariscos']]], casa: { bandera: 2, sanco: 1, pesca: 1, vege: 1 }, sig: ['domingo 10', 'domingo 17', 'domingo 24'] };
/* Paradas de los camiones. x,y: en el mapa del dibujo */
export const PAR = {
  chimi: [{ k: 'a', l: 'Walmart, Airport Rd', d: 'hoy', h: '11 AM a 3 PM', aqui: 1, x: 40, y: 72, hs: [['1:15 PM'], ['1:30 PM', 1], ['1:45 PM'], ['2:00 PM'], ['2:15 PM'], ['2:30 PM']] }, { k: 'b', l: 'Broad y Church', d: 'hoy', h: '5 PM a 11 PM', x: 57, y: 57, hs: [['5:00 PM'], ['5:30 PM'], ['6:00 PM', 1], ['6:30 PM'], ['7:00 PM'], ['8:00 PM']] }, { k: 'c', l: 'Parque City View', d: 'mañana', h: '12 PM a 6 PM', x: 74, y: 40, hs: [['12:00 PM'], ['1:00 PM'], ['2:00 PM'], ['3:00 PM', 1], ['4:00 PM'], ['5:00 PM']] }, { k: 'd', l: 'Broad y Church', d: 'jueves 31', h: '5 PM a 1 AM', x: 57, y: 57, hs: [['5:00 PM'], ['6:00 PM'], ['7:00 PM'], ['8:00 PM'], ['9:00 PM', 1], ['10:00 PM']] }],
  taquero: [{ k: 'a', l: 'Wyoming y 9th', d: 'hoy', h: '4 PM a 10 PM', x: 22, y: 40, hs: [['4:00 PM'], ['4:30 PM'], ['5:00 PM'], ['6:00 PM', 1], ['7:00 PM'], ['8:00 PM']] }, { k: 'b', l: 'Wyoming y 9th', d: 'mañana', h: '4 PM a 10 PM', x: 22, y: 40, hs: [['4:00 PM'], ['5:00 PM'], ['6:00 PM'], ['7:00 PM']] }]
};
export const cuenta5 = (sub, env = 0, prop = 0) => { const serv = Math.max(99, Math.min(499, Math.round(sub * 0.08))), imp = Math.round(sub * 0.06), peq = sub < 1200 ? 200 : 0; return { sub, env, serv, imp, peq, prop, total: sub + env + serv + imp + peq + prop }; };
const li = (n, q, tot, f, sub) => ({ n, q, tot, f, sub });
export const ESP0 = [
  { num: '#1061', ty: 'pas', neg: 'espiga', t: 'Bizcocho de cumpleaños, 30 porciones', f: 'pas-azul', e: 'prec', p: 12000, cu: 'Sábado 9, 2:00 PM', modo: 'recoger', idea: 'Dos pisos, azul y blanco, que diga «Feliz 7, Mateo».', fot: ['pas-azul'], dat: [['Porciones', '30'], ['Sabor', 'Vainilla'], ['Relleno', 'Piña'], ['Alergia', 'Maní']], it: [li('Bizcocho de cumpleaños', 1, 12000, 'pas-azul', '30 porciones, vainilla con piña')], sig: [] },
  { num: '#1063', ty: 'fog', neg: 'lupe', t: 'Tamales de Año Nuevo', f: 'tam-pollo', e: 'porp', cu: 'Jueves 31, 11:00 AM', modo: 'recoger', it: [li('Docena de pollo en salsa verde', 1, 2800, 'tam-pollo')], k: cuenta5(2800), sig: [] },
  { num: 'S-204', ty: 'sem', neg: 'yuli', t: 'Comida por semana, 5 platos', f: 'semana', e: 'act', tam: 5, p: 6000, ch: { bandera: 2, sanco: 1, mofo: 1, pesca: 1 }, al: { c: [], t: '' }, tar: 'Visa 4242', sem: {}, sig: [] }
];
