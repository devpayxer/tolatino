/* Catering, chef, barra sin alcohol y camión para un evento. Datos inventados; las reglas son las del motor (apps/web/lib/catering*.ts, chef-semana.ts) y del plan (C1 a C24). */
const DS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'], DC = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'], MS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const aD = (f) => new Date(`${f}T12:00:00Z`);
export const HOY = '2026-12-28';
export const mas = (f, n) => { const d = aD(f); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const dia = (f) => { const d = aD(f); return `${DS[d.getUTCDay()]} ${d.getUTCDate()} de ${MS[d.getUTCMonth()]}`; };
export const May = (x) => x[0].toUpperCase() + x.slice(1);
export const dias = (desde, n) => Array.from({ length: n }, (_, i) => { const f = mas(desde, i), d = aD(f); return [DC[d.getUTCDay()], d.getUTCDate(), dia(f), 0, f]; });
export const HORAS = ['10:00 AM', '11:00 AM', '12:00 PM', '1:00 PM', '2:00 PM', '3:00 PM', '4:00 PM', '5:00 PM', '6:00 PM', '7:00 PM', '8:00 PM'];
export const hMas = (h, n) => { const [x, p] = h.split(' '), [a, b] = x.split(':'), t = ((+a % 12) + (p === 'PM' ? 12 : 0) + n) % 24; return `${t % 12 || 12}:${b} ${t < 12 ? 'AM' : 'PM'}`; };

export const CL = { catering: ['Catering', 'mesero'], chef: ['Chef para tu evento', 'mariscos'], barra: ['Barra sin alcohol', 'limonada'], camion: ['Camión de comida', 'camion'] };
export const MODOS = [['bandeja', 'Bandejas', 'Las dejan listas para servir'], ['buffet', 'Buffet', 'Lo montan y cada quien se sirve'], ['servicio', 'Servicio en la mesa', 'Van meseros']];
const b = (id, n, f, c, al) => ({ id, n, f, c, por: 'bandeja', al }), x = (id, n, f, c, por) => ({ id, n, f, c, por });
/* min y max de personas, días de anticipación, depósito en %, plazo en días y hasta cuántas millas va */
export const OF = {
  sabor: { cl: 'catering', min: 15, max: 200, dias: 5, no: ['2027-01-06', '2027-01-10', '2027-01-17', '2027-01-18'] /* llenos o que no trabaja: no se dice cuál */, pct: 25, plazo: 3, mi: 20, modos: ['bandeja', 'buffet', 'servicio'], pl: [b('guis', 'Pollo guisado', 'pollo', 6500, 12), b('pern', 'Pernil asado', 'chicharron', 9500, 12), b('moro', 'Moro de guandules', 'moro', 4500, 12), b('mad', 'Maduros', 'maduros', 3000, 15), b('lech', 'Tres leches', 'leches', 4800, 20), x('buf', 'Buffet criollo completo', 'bandera', 1800, 'persona')] },
  lucho: { cl: 'catering', min: 10, max: 120, dias: 2, pct: 20, plazo: 2, mi: 15, modos: ['bandeja'], pl: [b('bra', 'Pollo a la brasa', 'pollo', 8500, 10), b('tos', 'Tostones', 'tostones', 3000, 12)] },
  paisa: { cl: 'catering', min: 20, max: 80, dias: 4, pct: 25, plazo: 3, mi: 10, modos: ['bandeja', 'buffet'], pl: [] },
  yuli: { cl: 'chef', min: 2, max: 20, dias: 3, pct: 25, plazo: 3, mi: 15, sem: 1, pl: [x('tres', 'Cena de tres platos', 'pescado', 5500, 'persona'), x('vis', 'Comida de la semana, en tu cocina', 'semana', 15000, 'visita'), x('hor', 'Hora adicional', 'cocina', 4000, 'hora')] },
  jugos: { cl: 'barra', min: 20, max: 150, dias: 4, pct: 20, plazo: 2, mi: 5, pl: [x('bar', 'Barra de jugos y limonadas', 'jugos', 9000, 'hora'), x('mor', 'Morir soñando y batidas', 'morir', 500, 'persona')] },
  chimi: { cl: 'camion', min: 40, max: 250, dias: 2, pct: 30, plazo: 3, mi: 25, pl: [x('cam', 'El camión en tu evento', 'camion', 12000, 'hora'), x('chi', 'Chimi o yaroa por persona', 'chicharron', 1100, 'persona')] }
};
export const POR = { bandeja: 'la bandeja', persona: 'por persona', hora: 'la hora', visita: 'la visita', fijo: '' };
const li = (n, q, u, por, al) => ({ n, q, u, por, al });
const LSAB = () => [li('Pollo guisado', 4, 6500, 'bandeja', 12), li('Pernil asado', 3, 9500, 'bandeja', 12), li('Moro de guandules', 4, 4500, 'bandeja', 12), li('Tres leches', 2, 4800, 'bandeja', 20), li('Entrega y montaje', 1, 4000, 'fijo')];
/* Un evento de cada clase */
export const EV = {
  sabor: () => ({ num: 'EP-118', neg: 'sabor', cl: 'catering', modo: 'bandeja', f: '2027-01-23', h: '4:00 PM', dur: 4, per: 40, dir: 0, pls: ['guis', 'pern', 'moro', 'lech'], al: { c: ['Maní'], t: '' }, pre: '900', nota: 'Es un cumpleaños. Pueden llegar desde las 2:00 PM.', lin: LSAB(), inc: ['Bandejas calientes y con su base', 'Platos, cubiertos y servilletas'], noi: ['Meseros', 'Bebidas'], dice: 'Todo va sin maní, hecho aparte.', e: 'env' }),
  yuli: () => ({ num: 'EP-121', neg: 'yuli', cl: 'chef', f: '2027-01-16', h: '7:00 PM', dur: 3, per: 8, dir: 0, pls: ['tres'], al: { c: [], t: '' }, pre: '', nota: 'Cena en casa. La estufa es de gas.', lin: [li('Cena de tres platos', 8, 5500, 'persona')], inc: ['Las compras', 'Cocinar y servir', 'Dejar la cocina limpia'], noi: ['Platos y copas'], dice: '', va: ['Kelvin', 'c-kelvin'], e: 'conf' }),
  jugos: () => ({ num: 'EP-123', neg: 'jugos', cl: 'barra', f: '2027-01-30', h: '2:00 PM', dur: 3, per: 60, dir: 0, pls: ['bar'], al: { c: [], t: '' }, pre: '', nota: '', lin: [li('Barra de jugos y limonadas', 3, 9000, 'hora'), li('Morir soñando y batidas', 60, 500, 'persona')], inc: ['Barra montada, hielo y vasos', 'Una persona sirviendo'], noi: ['Mesas y manteles'], dice: '', va: ['Camila', 'c-camila'], e: 'prop' }),
  chimi: () => ({ num: 'EP-125', neg: 'chimi', cl: 'camion', f: '2026-12-31', h: '6:00 PM', dur: 3, per: 60, dir: 0, pls: ['cam', 'chi'], al: { c: [], t: '' }, pre: '', nota: 'Hay sitio para estacionar en la entrada.', lin: [li('El camión en tu evento', 3, 12000, 'hora'), li('Chimi o yaroa por persona', 60, 1100, 'persona')], inc: ['Cocinar y servir desde el camión', 'Platos y servilletas'], noi: ['Mesas y sillas'], dice: 'Necesitamos 30 pies libres para estacionar.', e: 'prop' }),
  sem: () => ({ num: 'EP-130', neg: 'yuli', cl: 'chef', sem: 1, f: '2027-01-09', h: '10:00 AM', dur: 3, per: 4, dir: 0, pls: ['vis'], al: { c: [], t: '' }, pre: '', nota: 'Comida para cuatro, de lunes a viernes.', lin: [li('Comida de la semana, en tu cocina', 1, 15000, 'visita')], inc: ['El menú y la lista de compras', 'Cocinar, guardar y etiquetar', 'Dejar la cocina limpia'], noi: ['Las compras: pagas el recibo de la tienda'], dice: '', va: ['Kelvin', 'c-kelvin'], e: 'prop' })
};
