import { ayudame } from './compa.jsx';
/* Lo que pasa después: apartados, planes, encargos, compras del mercado, visitas y rentas. Cada uno con todos sus momentos. */
import React, { useState } from 'react';
import { Ic, Est, Img, Hoja, $, $$, neg, Ata, Cant, DIAS } from './app.jsx';
import { Fp } from './pago.jsx';

const baja = (x) => x[0].toLowerCase() + x.slice(1);
/* Los días de este dibujo, para sumar sin equivocarse */
const SEQ = ['Lunes 28', 'Martes 29', 'Miércoles 30', 'Jueves 31', 'Viernes 1', 'Sábado 2', 'Domingo 3', 'Lunes 4', 'Martes 5', 'Miércoles 6', 'Jueves 7', 'Viernes 8', 'Sábado 9', 'Domingo 10', 'Lunes 11', 'Martes 12', 'Miércoles 13'];
export const suma = (f, n) => { const [d, h] = (f || 'Martes 29, 3:00 PM').split(', '), i = SEQ.indexOf(d); return i < 0 ? f : `${SEQ[i + n] || d}, ${h}`; };
const May = (x) => x[0].toUpperCase() + x.slice(1);
const it = (n, f, p, q = 1, o) => ({ n, f, p, q, ...o });
const antes = (o) => ['menv', 'arma', 'nohay', 'msin', 'mcan', 'nopu'].includes(o.e);
export const cuentas = (o) => (o.kR && !antes(o) ? o.kR : o.k);
export const total = (o) => cuentas(o).reduce((s, x) => s + x[1], 0);
/* Lo de ejemplo que ya trae la cuenta */
export const OPS0 = [
  { num: '#3107', ty: 'mk', neg: 'super', e: 'pesado', modo: 'casa', it: [it('Bistec de res', 'v-res', 1978, 1, { d: 'Pediste 2 lb, en trozos', d2: 'Pediste 2 lb, pesó 2.2 lb', foto: 1 }), it('Plátano verde', 'v-platano', 297, 1, { d: 'Pediste 3 lb', d2: 'Pediste 3 lb, pesó 3 lb', foto: 1 }), it('Queso de freír', 'v-queso', 649)], k: [['Productos', 2924], ['Envío', 599], ['Servicio', 234]], ret: 3950, tar: 'Visa 4242', cu: 'Hoy, antes de las 5:00 PM' },
  { num: '#2204', ty: 'ap', neg: 'mila', e: 'talla', modo: 'recoger', it: [it('Vestido lila', 'v-vestido', 4800, 1, { d: 'Talla M' }), it('Camisa de vestir', 'v-camisa', 2800, 1, { d: 'Talla L, azul' })], k: [['Artículos', 7600], ['Impuesto', 0]], cu: 'Martes 29, 3:00 PM', pago: 'loc' },
  { num: '#2188', ty: 'plan', neg: 'familia', e: 'plan', modo: 'recoger', it: [it('Sofá capitoné', 'v-sofa', 89000, 1, { d: 'Beige' })], k: [['Sofá capitoné', 89000], ['Impuesto', 5340]], pl: [['Abono', '4 de diciembre', 18868, 1], ['Pago 1', '18 de diciembre', 18868, 1], ['Pago 2', '1 de enero', 18868], ['Pago 3', '15 de enero', 18868], ['Pago 4', '29 de enero', 18868]], tar: 'Visa 4242' },
  { num: '#5140', ty: 'ren', neg: 'ferre', e: 'tiene', it: [it('Quitanieves', 'v-nieve', 6500, 1, { d: '2 días' })], k: [['Renta, 2 días', 13000], ['Impuesto', 780]], dep: 15000, tarde: 6500, cu: 'Domingo 27, 9:00 AM', dev: 'Martes 29, 6:00 PM', tar: 'Visa 4242' },
  { num: '#7012', ty: 'vis', neg: 'lote', e: 'conf', que: 'Prueba de manejo', it: [it('2019 Honda Civic EX', 'v-civic', 1690000)], cu: 'Miércoles 30, 3:00 PM', don: '1450 W Broad St', dat: [['En la puerta', '$18,313'], ['Licencia', 'La tienes vigente']], car: 1 },
  { num: '#7009', ty: 'vis', neg: 'techo', e: 'otra', que: 'Visita', it: [it('Cuarto amueblado', 'v-cuarto', 55000)], cu: 'Martes 29, 10:00 AM', nueva: 'Martes 29, 5:30 PM', don: 'Cerca de Broad St', dat: [['Precio', '$550 al mes'], ['Para mudarte', '$850']] },
  { num: '#2131', ty: 'ap', neg: 'mila', e: 'reco', viejo: 1, modo: 'recoger', it: [it('Botas vaqueras', 'v-botas', 12000, 1, { d: 'Talla 9' })], k: [['Artículos', 12000], ['Impuesto', 720]], cu: '10 de diciembre', pago: 'loc' }
];
const libre = 'Se suelta lo retenido en tu tarjeta. No se cobró nada.';
/* Pasos de cada camino */
const PAS = { ap: (o) => (o.modo === 'envio' ? ['Enviado', 'Lo preparan', 'En camino', 'Entregado'] : ['Enviado', 'Guardado', 'Recogido']), plan: () => ['Enviado', 'Pagando', 'Listo', 'Recogido'], enc: () => ['Enviado', 'Confirmado', 'Lo hacen', 'Listo'], mk: (o) => (o.modo === 'casa' ? ['Enviado', 'Lo arman', 'Lo pesan', 'En camino', 'Entregado'] : ['Enviado', 'Lo arman', 'Lo pesan', 'Listo']), ren: () => ['Apartada', 'La tienes', 'Devuelta', 'Cerrada'] };
export const NOM = { ap: 'Apartado', plan: 'Plan', enc: 'Encargo', mk: 'Compra', vis: 'Visita', ren: 'Renta' };

/* Momentos: título, explicación, dibujo, paso, y color de la etiqueta en la lista */
const M = {
  ap: {
    env: (o) => ({ t: 'Esperando a la tienda', d: o.pago === 'loc' ? 'Confirma que lo tiene. No se ha cobrado nada.' : `Confirma que lo tiene. ${$$(total(o))} quedan retenidos; se cobran ${o.modo === 'envio' ? 'al enviarlo' : 'al entregártelo'}.`, i: 'k-pagina', p: 0, c: '' }),
    guar: (o) => ({ t: 'Te lo guardan', d: o.pago === 'loc' ? `Hasta el ${baja(suma(o.cu, 2))}. Pagas en la caja.` : `Hasta el ${baja(suma(o.cu, 2))}. Se cobra cuando te lo entreguen.`, i: 'k-pagina', p: 1, c: 'ok', cod: 'Tu código para recoger', nc: 'Dilo en la caja. Sin el código, muestra tu identificación.' }),
    talla: (o) => ({ t: 'Falta una talla', d: `Ya no queda ${(o.it[0].d || 'Talla M').split(',')[0].replace('Talla', 'la')} de ${o.it[0].n}. Te ofrecen la L al mismo precio.`, i: 'k-pagina', p: 0, c: 'av' }),
    falta: (o) => ({ t: 'Falta un artículo', d: `Ya no tienen ${o.it[o.it.length - 1].n}. Lo demás sí.`, i: 'k-pagina', p: 0, c: 'av' }),
    caja: (o) => ({ t: 'Paga en la caja', d: `Tu tarjeta no pasó. Pagas ${$$(total(o))} cuando lo recojas.`, i: 'k-recibo', p: 1, c: 'av', cod: 'Tu código para recoger' }),
    prep: () => ({ t: 'Lo están preparando', d: 'Te avisamos cuando salga. Se cobra al enviarlo.', i: 'z-chef', p: 1, c: 'vi', env: 1, i2: 'k-pedidos' }),
    pend: () => ({ t: 'Falta el pago', d: 'Tu tarjeta no pasó. Lo envían cuando escojas otra.', i: 'k-recibo', p: 1, c: 'av', env: 1 }),
    cam: () => ({ t: 'Va en camino', d: 'Llega el jueves 31.', i: 'z-moto', p: 2, c: 'vi', env: 1 }),
    entr: () => ({ t: 'Entregado', d: 'Llegó el jueves 31, 2:10 PM.', i: 'z-llego', p: 4, c: '', env: 1, fin: 1 }),
    reco: () => ({ t: 'Recogido', d: 'Gracias por comprar en tu ciudad.', i: 'z-llego', p: 4, c: '', fin: 1 }),
    nolo: () => ({ t: 'No lo tienen', d: 'Se vendió antes de apartarlo. No se cobró nada.', i: 'k-pagina', c: 'ro', fin: 2 }),
    sinr: () => ({ t: 'No contestaron a tiempo', d: 'No se cobró nada. Puedes apartarlo en otra tienda.', i: 'k-pagina', c: 'ro', fin: 2 }),
    venc: () => ({ t: 'Se pasaron las 48 horas', d: 'Volvió al estante. No se cobró nada.', i: 'k-pagina', c: '', fin: 2 }),
    canc: (o) => ({ t: 'Cancelaste el apartado', d: o.pago === 'loc' ? 'No se cobró nada.' : libre, i: 'k-pagina', c: '', fin: 2 })
  },
  plan: {
    penv: (o) => ({ t: 'Esperando a la tienda', d: `Confirma que lo tiene. Tu abono de ${$$(o.pl[0][2])} está retenido.`, i: 'k-pagina', p: 0, c: '' }),
    plan: (o) => { const f = o.pl.find((x) => !x[3]), y = o.pl.filter((x) => x[3]).reduce((s, x) => s + x[2], 0); return { t: `Llevas pagado ${$$(y)}`, d: f ? `Próximo pago: ${$$(f[2])}, el ${f[1]}.` : '', i: 'k-monedas', p: 1, c: 'vi' }; },
    patr: (o) => ({ t: `Debes ${$$(toca(o)[2])}`, d: `Era para el ${toca(o)[1]}. Con 15 días de atraso la tienda puede cancelar el plan.`, i: 'k-recibo', p: 1, c: 'ro' }),
    plis: () => ({ t: 'Ya terminaste de pagar', d: 'Pasa a recogerlo. Te lo guardan 7 días.', i: 'z-llego', p: 2, c: 'ok', cod: 'Tu código para recoger' }),
    prec: () => ({ t: 'Recogido', d: 'Pagado completo, sin intereses.', i: 'z-llego', p: 4, c: '', fin: 1 }),
    pcan: (o) => ({ t: 'Plan cancelado', d: 'Te devuelven lo abonado menos el 10%. Lo pagado con tarjeta vuelve en 3 a 5 días hábiles.', i: 'k-recibo', c: '', fin: 2 })
  },
  enc: {
    eenv: (o) => ({ t: 'Esperando a la tienda', d: `Contesta antes de mañana, 5:00 PM. ${$$(total(o))} quedan retenidos y se cobran cuando confirme.`, i: 'k-pagina', p: 0, c: '' }),
    econ: () => ({ t: 'Confirmado y pagado', d: 'Empiezan el lunes 4. Hasta ese día cancelas gratis.', i: 'k-recibo', p: 1, c: 'ok' }),
    epen: () => ({ t: 'Confirmado, falta el cobro', d: 'Tu banco todavía no contesta. Lo seguimos intentando.', i: 'k-recibo', p: 1, c: 'av' }),
    ehac: () => ({ t: 'Lo están haciendo', d: 'Ya no se puede cancelar desde aquí.', i: 'i-bc-corte', p: 2, c: 'vi' }),
    elis: () => ({ t: 'Listo para recoger', d: 'Ya está pagado. No pagas nada en la tienda.', i: 'z-llego', p: 3, c: 'ok', cod: 'Tu código para recoger' }),
    erec: () => ({ t: 'Recogido', d: 'Gracias por comprar en tu ciudad.', i: 'z-llego', p: 4, c: '', fin: 1 }),
    enop: () => ({ t: 'No pueden hacerlo', d: libre, i: 'k-pagina', c: 'ro', fin: 2 }),
    etar: () => ({ t: 'Tu tarjeta no pasó', d: 'El encargo no quedó. No se cobró nada: hazlo otra vez con otra tarjeta.', i: 'k-recibo', c: 'ro', fin: 2 }),
    edev: (o) => ({ t: 'Te devolvieron el dinero', d: `${$$(total(o))} vuelven a tu tarjeta en 3 a 5 días hábiles.`, i: 'k-monedas', c: '', fin: 2 }),
    ecan: () => ({ t: 'Cancelaste el encargo', d: libre, i: 'k-pagina', c: '', fin: 2 })
  },
  mk: {
    menv: (o) => ({ t: 'Esperando al mercado', d: o.ret ? `Contesta en 10 minutos. ${$$(o.ret)} quedan retenidos; solo se cobra el peso real.` : 'Contesta en 10 minutos. Pagas al recoger.', i: 'z-hora', p: 0, c: '' }),
    corr: () => ({ t: 'Están corrigiendo tu compra', d: 'Te mandan el total otra vez. El de antes ya no vale.', i: 'k-recibo', p: 2, c: 'vi' }),
    arma: () => ({ t: 'Están armando tu compra', d: 'Te mandan la foto de la balanza de lo que va por peso.', i: 'mercado', p: 1, c: 'vi' }),
    nohay: () => ({ t: 'No hay cilantro', d: 'Te proponen recao, al mismo precio. Contesta antes de las 2:40 PM; si no, se quita y no se cobra.', i: 'mercado', p: 1, c: 'av' }),
    masd: (o) => ({ t: 'Pesó más de lo que pediste', d: `Son ${$$(420)} más de lo que retuvimos. Contesta antes de las 2:40 PM; si no, cortan menos.`, i: 'mercado', p: 2, c: 'av' }),
    pesado: (o) => ({ t: 'Así lo pesaron', d: 'Revísalo. Se cobra cuando digas que está bien.', i: 'mercado', p: 2, c: 'av' }),
    mpen: (o) => ({ t: 'Falta el cobro', d: 'Tu banco todavía no lo confirma. Te avisamos.', i: 'k-recibo', p: 2, c: 'av' }),
    list: (o) => (o.modo === 'casa' ? { t: 'Van por tu compra', d: 'Ya está pagada. Sale en unos minutos.', i: 'k-pedidos', p: 2, c: 'vi' } : { t: 'Lista para recoger', d: 'En el mostrador del supermercado.', i: 'z-llego', p: 3, c: 'ok', cod: 'Tu código para recoger' }),
    mcam: () => ({ t: 'Va en camino', d: 'Llega antes de las 5:00 PM.', i: 'z-moto', p: 3, c: 'vi', cod: 'Tu código para recibir', nc: 'Dáselo solo cuando tengas tu compra en la mano.', rep: 1 }),
    ment: (o) => ({ t: o.modo === 'casa' ? 'Entregada' : 'Recogida', d: o.ret ? `Pagaste ${$$(total(o))}. Se soltaron ${$$(o.ret - total(o))} de tu tarjeta.` : `Pagaste ${$$(total(o))} en la caja.`, i: 'z-llego', p: 5, c: '', fin: 1 }),
    nopu: () => ({ t: 'El mercado no puede hoy', d: libre, i: 'mercado', c: 'ro', fin: 2 }),
    msin: () => ({ t: 'No contestaron a tiempo', d: libre, i: 'z-hora', c: 'ro', fin: 2 }),
    mdev: () => ({ t: 'Volvió a la tienda', d: 'DoorDash no encontró a nadie. Tienes 7 días para pedir ayuda si no estás de acuerdo.', i: 'k-pedidos', c: 'ro', fin: 2 }),
    mcan: (o) => ({ t: 'Cancelaste la compra', d: o.ret ? libre : 'No se cobró nada.', i: 'mercado', c: '', fin: 2 })
  },
  vis: {
    pend: () => ({ t: 'Esperando respuesta', d: 'Te avisamos cuando contesten. Hoy no pagas nada.', i: 'z-hora', c: '' }),
    conf: (o) => ({ t: 'Confirmada', d: o.tel ? 'Te llaman a esa hora.' : o.casa ? 'Van a tu casa. Ten tu licencia a la mano.' : 'Llega 5 minutos antes.', i: o.car ? 'autos' : 'casas', c: 'ok' }),
    otra: (o) => ({ t: `Te proponen ${o.nueva ? baja(o.nueva) : 'el jueves 31, 11:00 AM'}`, d: 'No pueden a la hora que pediste.', i: 'k-citas', c: 'av' }),
    rev: () => ({ t: 'Espera nuestro aviso', d: 'Estamos revisando este anuncio. No vayas todavía. No se cobró nada.', i: 'k-voz', c: 'av' }),
    paso: () => ({ t: '¿Cómo te fue?', d: 'Tu reseña sale como visita confirmada.', i: 'k-estr', c: '', fin: 1 }),
    vend: (o) => ({ t: o.car ? 'Ya se vendió' : 'Ya se rentó', d: 'Se canceló la visita. No es culpa tuya.', i: o.car ? 'autos' : 'casas', c: 'ro', fin: 2 }),
    nopu: () => ({ t: 'No pueden a esa hora', d: 'Pide otra hora o busca otras opciones.', i: 'k-citas', c: 'ro', fin: 2 }),
    vsin: () => ({ t: 'No contestaron', d: 'No se cobró nada.', i: 'z-hora', c: 'ro', fin: 2 }),
    nofu: () => ({ t: 'Dicen que no fuiste', d: 'No hay multa. Si es un error, escríbeles.', i: 'k-citas', c: '', fin: 2 }),
    vcan: () => ({ t: 'Cancelaste la visita', d: 'No se cobró nada.', i: 'k-citas', c: '', fin: 2 })
  },
  ren: {
    rapa: (o) => ({ t: 'Apartada a tu nombre', d: `Te la guardan 48 horas. Recógela ${o.cu ? 'el ' + baja(o.cu) : 'mañana'}. Hoy no se cobró nada.`, i: 'k-taller', p: 0, c: 'ok' }),
    rban: (o) => ({ t: 'Tu banco quiere confirmar', d: `Para entregártela se cobran ${$$(total(o))} y se retiene el depósito de ${$(o.dep)}. Tienes 15 minutos.`, i: 'k-recibo', p: 0, c: 'av' }),
    rant: () => ({ t: 'Te la quieren entregar antes', d: 'Dicen que ya está lista hoy. Si no contestas, sigue para su día.', i: 'k-taller', p: 0, c: 'av' }),
    rtar: () => ({ t: 'Tu tarjeta no pasó', d: 'Escoge otra y avísale al negocio.', i: 'k-recibo', p: 0, c: 'ro' }),
    tiene: (o) => ({ t: `Devuélvela ${o.dev ? 'el ' + baja(o.dev) : 'mañana'}`, d: `Ya pagaste ${$$(total(o))}. El depósito de ${$(o.dep)} sigue retenido.`, i: 'k-taller', p: 1, c: 'vi' }),
    tarde: (o) => ({ t: 'Se pasó el día', d: `Cada día tarde cuesta ${$(o.tarde)}, hasta ${$(o.dep)}. Si ya la devolviste, dilo aquí.`, i: 'z-hora', p: 1, c: 'ro' }),
    devo: () => ({ t: 'Falta que ellos confirmen', d: 'Dijiste que la devolviste hoy. Desde hoy no suman días. Contestan en 48 horas.', i: 'k-taller', p: 2, c: '' }),
    cuen: (o) => ({ t: 'La cuenta de los días tarde', d: `Dos días tarde a ${$(o.tarde)}. Sale de tu depósito.`, i: 'k-recibo', p: 2, c: 'av' }),
    dano: () => ({ t: 'Dicen que llegó dañada', d: 'Mira la foto y decide. Tienes 48 horas; si no contestas, lo revisa To’Latino.', i: 'k-taller', p: 2, c: 'av' }),
    revi: () => ({ t: 'Lo está revisando To’Latino', d: 'Hablamos con los dos y decidimos. Mientras tanto no se cobra nada.', i: 'k-voz', p: 2, c: '' }),
    cerr: (o) => ({ t: 'Devuelta. Gracias', d: `Tu depósito de ${$(o.dep)} ya se soltó.`, i: 'z-llego', p: 4, c: '', fin: 1 }),
    rcan: () => ({ t: 'Ya no la necesitas', d: 'Volvió a la tienda. No se cobró nada.', i: 'k-taller', c: '', fin: 2 }),
    rven: () => ({ t: 'Pasaron las 48 horas', d: 'Volvió a la tienda. No se cobró nada.', i: 'z-hora', c: '', fin: 2 })
  }
};
/* El pago que toca */
const toca = (o) => o.pl.find((y) => !y[3]) || o.pl[o.pl.length - 1];
const CORTO = { ap: { talla: 'Falta una talla', falta: 'Falta un artículo', guar: 'Te lo guardan', prep: 'Lo preparan' }, plan: { plan: 'Vas pagando', patr: 'Pago atrasado' }, mk: { pesado: 'Dale tu OK al peso' }, vis: { otra: 'Te proponen otra hora', conf: 'Confirmada' }, ren: { tiene: 'La tienes', rapa: 'Apartada' }, enc: {} };
export const enOp = (o) => M[o.ty][o.e](o);
export const corto = (o) => (CORTO[o.ty] || {})[o.e] || enOp(o).t;
export const viva = (o) => !enOp(o).fin;
export const cuandoOp = (o) => (o.cu ? o.cu : o.ty === 'plan' ? 'Sin intereses' : '');

export function Op({ a }) {
  const o = a.s.ops.find((x) => x.num === a.r.num), [est, se] = useState(0), [foto, sf] = useState(0), [mil, sm] = useState('');
  if (!o) return <div className="pag"><Ata a={a} t="Tu compra" /><div className="nada"><Img n="k-pedidos" /><h2>Esto ya no está</h2></div></div>;
  const n = neg(o.neg), x = enOp(o), pon = (e, av, z) => { a.p((s) => ({ ops: s.ops.map((y) => (y.num === o.num ? { ...y, e, sig: null, ...z } : y)) })); av && a.avisa(av); }, pas = PAS[o.ty] && x.p !== undefined ? PAS[o.ty](o) : null, tl = o.k ? total(o) : 0;
  const quita = (t, y, e, l) => a.abre('dice', { t, l: l || [['Se te cobra', '$0']], y, si: 'Sí, cancelar', no: 'No, volver', al: () => pon(e, 'Cancelado') });
  const tarj = (luego) => a.abre('tarjetas', { luego }), mapa = () => a.avisa('Se abre el mapa de tu teléfono');
  const Dos = ({ si, al, no, alno }) => <div className="opd"><button className="gde" onClick={al}>{si}</button><button className="b2 gr2" onClick={alno}>{no}</button></div>;
  /* Lo que hay que decidir en cada momento */
  const CAJA = {
    talla: () => <><Dos si="Sí, la talla L" al={() => pon('guar', 'Listo: te guardan la L', { it: o.it.map((y, i) => (i ? y : { ...y, d: 'Talla L' })) })} no={o.it.length > 1 ? 'Quitarlo y seguir' : 'Cancelar el apartado'} alno={() => (o.it.length > 1 ? pon('guar', 'Listo: te guardan lo demás', { it: o.it.slice(1), k: [['Artículos', o.it.slice(1).reduce((s, y) => s + y.p, 0)], ['Impuesto', 0]] }) : pon('canc', 'Cancelado'))} /></>,
    falta: () => <Dos si="Quitarlo y seguir" al={() => { const z = o.it.slice(0, Math.max(1, o.it.length - 1)); pon('guar', 'Listo: te guardan lo demás', { it: z, k: [['Artículos', z.reduce((s, y) => s + y.p, 0)], ['Impuesto', 0]] }); }} no="Cancelar todo" alno={() => quita('¿Cancelar el apartado?', 'Vuelve al estante.', 'canc')} />,
    pend: () => o.ty === 'ap' && <button className="gde" onClick={() => tarj(() => pon('prep', 'Listo, con la otra tarjeta'))}>Escoger otra tarjeta</button>,
    patr: () => <button className="gde bar" onClick={() => a.abre('banco', { m: toca(o)[2], luego: () => pon('plan', 'Pagado. Vas al día', { pl: o.pl.map((y) => (y === toca(o) ? [...y.slice(0, 3), 1] : y)) }) })}><span>Pagar ahora</span><span>{$$(toca(o)[2])}</span></button>,
    plan: () => { const i = o.pl.findIndex((y) => !y[3]); return i < 0 ? null : <button className="gde bar" onClick={() => a.abre('banco', { m: o.pl[i][2], luego: () => { const pl = o.pl.map((y, j) => (j === i ? [...y.slice(0, 3), 1] : y)); pon(pl.every((y) => y[3]) ? 'plis' : 'plan', 'Pagado', { pl }); } })}><span>Adelantar un pago</span><span>{$$(o.pl[i][2])}</span></button>; },
    nohay: () => <><div className="camb"><span>Cilantro<b>$0.99</b></span><Ic n="sig" /><span>Recao<b>$0.99</b></span></div><Dos si="Sí, cámbialo" al={() => pon('pesado', 'Aceptaste el cambio')} no="No, quítalo" alno={() => pon('pesado', 'Se quita y no se cobra')} /></>,
    masd: () => <Dos si={`Está bien, cobrar ${$$(o.ret + 420)}`} al={() => pon('list', 'Listo. Se cobra el peso real')} no="No, que corten menos" alno={() => pon('corr', 'Le dijimos al mercado')} />,
    pesado: () => <><div className="caja">{o.it.filter((y) => y.foto).map((y) => <div className="kv" key={y.n}><span>{y.n}, {(y.d2 || '').split(', pesó ').pop()}</span><b>{$$(y.pR || y.p)}</b></div>)}<div className="kv"><span>Lo demás, con envío y servicio</span><b>{$$(tl - o.it.filter((y) => y.foto).reduce((s, y) => s + (y.pR || y.p), 0))}</b></div></div><button className="gde bar" onClick={() => pon('list', 'Cobrado. Te avisamos cuando salga', o.modo === 'casa' ? { sig: ['mcam'] } : {})}><span>Está bien, cobrar</span><span>{$$(tl)}</span></button></>,
    otra: () => <Dos si="Aceptar" al={() => pon('conf', 'Quedó confirmada', { cu: o.nueva || 'Jueves 31, 11:00 AM' })} no="No me sirve" alno={() => pon('vcan', 'Listo. No se cobró nada')} />,
    rban: () => <button className="gde" onClick={() => a.abre('banco', { m: tl, luego: () => pon('tiene', 'Listo: tu banco lo confirmó') })}>Confirmar con mi banco</button>,
    rant: () => <Dos si="Sí, antes" al={() => pon('rapa', 'Ya te la pueden entregar')} no="No, en su día" alno={() => pon('rapa', 'Sigue para su día')} />,
    rtar: () => <button className="gde" onClick={() => tarj(() => pon('rapa', 'Listo, con la otra tarjeta'))}>Escoger otra tarjeta</button>,
    cuen: () => <><div className="caja"><div className="kv"><span>2 días tarde</span><b>{$$(o.tarde * 2)}</b></div><div className="kv"><span>Tu depósito</span><b>{$$(o.dep)}</b></div><div className="kv t"><span>Vuelve a tu tarjeta</span><b>{$$(o.dep - o.tarde * 2)}</b></div></div><Dos si="Está bien" al={() => pon('cerr', 'Aceptaste la cuenta')} no="No estoy de acuerdo" alno={() => pon('revi', 'To’Latino lo revisa')} /></>,
    dano: () => <><button className={'fote bal' + (o.it[0].f.startsWith('i-') ? ' dib' : '')} onClick={() => a.abre('dice', { t: 'Foto del daño', img: o.it[0].f, foto: 1 })} aria-label="Ver la foto del daño"><Img n={o.it[0].f} /><em>Así dicen que llegó</em></button><div className="caja"><div className="kv"><span>Piden descontar</span><b>$45.00</b></div><div className="kv"><span>Vuelve a tu tarjeta</span><b>{$$(o.dep - 4500)}</b></div></div><Dos si="Está bien" al={() => pon('cerr', 'Aceptaste el daño')} no="No estoy de acuerdo" alno={() => pon('revi', 'To’Latino lo revisa')} /></>
  }[o.e];
  const devolver = () => a.abre('devuelve', { o, al: () => pon('devo', 'Listo: el negocio ya lo sabe') });
  /* Lo demás que se puede hacer */
  const FIN = x.fin, G = [
    o.ty === 'ren' && ['tiene', 'tarde'].includes(o.e) && ['ok', 'Ya la devolví', 'Con una foto', devolver],
    o.e === 'tiene' && ['cal', 'Quedármela un día más', `Cuesta ${$(o.it[0].p)}. La devuelves el ${baja(suma(o.dev, 1))}`, () => a.abre('banco', { m: o.it[0].p, luego: () => pon('tiene', 'Listo: un día más', { dev: suma(o.dev, 1) }) })],
    o.e === 'cam' && ['giro', 'Seguir el paquete', 'USPS 9400 1118 9956', () => a.avisa('Se abre la página del correo')],
    (o.e === 'cam' || o.e === 'mcam') && ['ale', 'No me llegó', 'Dilo si tarda más de lo esperado', () => a.ve('ayudaop', { num: o.num })],
    !FIN && !o.tel && !(o.modo === 'casa' || o.modo === 'envio' || o.casa) && ['giro', 'Cómo llegar', o.ty === 'vis' && o.e !== 'conf' && !o.car ? 'La dirección exacta sale al confirmar' : n.dir, mapa],
    ['msj', 'Escribir al negocio', '', () => a.ve('chat', { id: n.id })], ['tel', 'Llamar', '', () => a.avisa('Llamando a ' + n.n)],
    o.ty === 'vis' && ['pend', 'conf'].includes(o.e) && ['cal', 'Cambiar la hora', '', () => a.abre('mueve', { al: (d, h) => pon('pend', 'Se la mandamos al negocio', { cu: `${May(d)}, ${h}`, sig: ['conf'] }) })],
    o.ty === 'vis' && o.e === 'conf' && ['comp', 'Agregar a mi calendario', '', () => a.avisa('Agregada a tu calendario')],
    !FIN && o.tar && o.ty !== 'vis' && ['tarj', o.tar, 'Cambiar la tarjeta', () => tarj(() => a.avisa('Tarjeta cambiada'))],
    o.ty === 'plan' && ['reci', 'El acuerdo que aceptaste', '', () => a.abre('dice', { t: 'El acuerdo', x: `Compras ${o.it[0].n.toLowerCase()} en ${n.n} con un abono y ${o.pl.length - 1} pagos, uno cada 14 días, sin intereses. Te lo entregan al terminar. Si cancelas, te devuelven lo abonado menos el 10%.`, l: [['Aceptado', o.pl[0][1] === 'Hoy' ? 'Hoy' : `${o.pl[0][1]}, 6:12 PM`]] })],
    FIN === 1 && o.k && ['reci', 'Ver recibo', '', () => a.abre('dice', { t: `Recibo ${o.num}`, l: [...cuentas(o).map(([k, v]) => [k, $$(v)]), ['Total', $$(tl)]], y: `${n.n}, ${n.dir}` })],
    ['ayu', o.car ? 'Ayuda con el dealer' : 'Ayuda', o.car ? '¿El precio en la puerta fue más?' : o.ty === 'vis' ? '¿Te cobraron por ver?' : '', () => ayudame(a, o.num)],
    { ap: ['env', 'guar', 'caja', 'talla', 'falta'], plan: ['penv', 'plan', 'patr'], enc: ['eenv', 'econ', 'epen'], mk: ['menv'], vis: ['pend', 'conf', 'rev'], ren: ['rapa', 'rant', 'rtar', 'rban'] }[o.ty].includes(o.e) && ['x', { ap: 'Cancelar el apartado', plan: 'Cancelar el plan', enc: 'Cancelar el encargo', mk: 'Cancelar la compra', vis: 'Cancelar la visita', ren: 'Ya no la necesito' }[o.ty], { plan: 'Te cobran el 10% de lo abonado', enc: 'Gratis hasta el lunes 4' }[o.ty] || 'Es gratis', () => { const ab = o.pl ? o.pl.filter((y) => y[3]).reduce((s, y) => s + y[2], 0) : 0; quita({ ap: '¿Cancelar el apartado?', plan: '¿Cancelar el plan?', enc: '¿Cancelar el encargo?', mk: '¿Cancelar la compra?', vis: '¿Cancelar la visita?', ren: '¿Ya no la necesitas?' }[o.ty], { plan: 'Lo demás vuelve en 3 a 5 días hábiles.', vis: 'Es gratis, con un toque.' }[o.ty] || 'Se suelta todo y vuelve al estante.', { ap: 'canc', plan: 'pcan', enc: 'ecan', mk: 'mcan', vis: 'vcan', ren: 'rcan' }[o.ty], o.ty === 'plan' ? [['Llevas pagado', $$(ab)], ['Cargo de la tienda', $$(Math.round(ab / 10))], ['Vuelve a ti', $$(ab - Math.round(ab / 10))]] : null); }]
  ].filter(Boolean);
  const rese = a.s.resen[o.num];
  return <div className="pag vivp opv"><Ata a={a} t={`${o.que || NOM[o.ty]} ${o.num}`} /><div className="dosc"><div className="izq">
    {o.ty === 'vis' || o.ty === 'ren' ? <button className="citc" onClick={() => o.ty === 'ren' ? a.ve('neg', { id: n.id }) : a.ve(o.car ? 'carrod' : 'casad', { id: n.id, x: o.x || (o.car ? 'civic' : 'cuarto') })}><Img n={o.it[0].f} className={o.it[0].f.startsWith('i-') ? 'dib' : ''} /><div><h1>{x.t}</h1><p>{x.d}</p></div></button> : <><div className="ilu chi2"><Img n={x.i2 || x.i} /></div><div className="tit" key={o.e}><h1>{x.t}</h1><p>{x.d}</p></div></>}
    {pas && <div className="pas">{pas.map((l, i) => <div key={l} className={i <= x.p ? 'si' : ''}><u><i style={{ width: i < x.p ? '100%' : i === x.p ? '55%' : 0 }} /></u>{l}</div>)}</div>}
    {x.cod && <div className="cod"><span>{x.cod}</span><b>4182</b></div>}{x.nc && <p className="gris leg">{x.nc}</p>}
    {!!x.rep && <div className="quien"><Img n="c-camila" /><span><b>Kelly</b><small>Repartidora de DoorDash</small></span><button className="b2" onClick={() => a.avisa('Se abre el mapa de DoorDash')}>Seguir</button></div>}
    {CAJA && <div className="deci" key={'c' + o.e}>{CAJA()}</div>}
    {o.ty === 'vis' && <div className="caja mt2">{[['Qué', o.it[0].n], ['Cuándo', o.cu], ['Dónde', o.tel ? 'Te llaman por teléfono' : o.casa ? 'En tu casa' : o.don], ...(o.dat || [])].map(([k, v]) => <div className="kv" key={k}><span>{k}</span><b>{v}</b></div>)}</div>}
    {o.ty === 'plan' && <ol className="pagos">{o.pl.map(([k, f, c, y0]) => [k, f, c, o.e === 'penv' ? 0 : ['plis', 'prec'].includes(o.e) || y0]).map(([k, f, c, y]) => <li key={k} className={y ? 'ya' : ''}><i>{y ? <Ic n="ok" s={15} /> : null}</i><span><b>{k}</b><small>{f}</small></span><b>{$$(c)}</b></li>)}</ol>}
    {FIN === 1 && !rese && <div className="cali"><h2>{o.car ? '¿Cómo te fue en la prueba?' : '¿Cómo te fue?'}</h2><div className="ests">{[1, 2, 3, 4, 5].map((i) => <button key={i} className={i <= est ? 'si' : ''} aria-label={`${i} de 5`} onClick={() => { se(i); a.abre('resena', { neg: o.neg, k: o.num }); }}><Est s={36} /></button>)}</div></div>}
    {FIN === 2 && <button className="gde" onClick={() => a.ve('neg', { id: n.id })}>{o.ty === 'vis' ? 'Ver otras opciones' : o.ty === 'mk' ? 'Volver al mercado' : 'Volver a la tienda'}</button>}
    {FIN === 1 && !!rese && <button className="gde" onClick={() => a.ve('neg', { id: n.id })}>{o.ty === 'ren' ? 'Rentar otra vez' : 'Volver a la tienda'}</button>}
    <div className="gru acc2">{G.map(([i, t, d, al]) => <Fp key={t} i={i} t={t} d={d} al={al} />)}</div>
    <label className="dibu"><span>Solo en este dibujo: ver otro momento</span><select value={o.e} onChange={(v) => { pon(v.target.value); scrollTo({ top: 0, behavior: 'smooth' }); }}>{Object.keys(M[o.ty]).map((k) => <option key={k} value={k}>{(CORTO[o.ty][k] || M[o.ty][k](o).t)}</option>)}</select></label>
  </div><aside className="lado sal"><h2>{o.ty === 'vis' ? 'Tu dinero' : o.ty === 'ren' ? 'Tu renta' : 'Lo que pediste'}</h2>
    {o.ty === 'vis' ? <><div className="kv"><span>Hoy</span><b>$0</b></div>{o.dat && o.dat.filter((y) => /puerta|mudarte|Precio/.test(y[0])).map(([k, v]) => <div className="kv" key={k}><span>{k === 'En la puerta' ? 'Si lo compras' : k === 'Para mudarte' ? 'Si lo rentas' : k}</span><b>{v}</b></div>)}<p className="gris leg">Es lo que viste al pedir. Queda guardado aunque el anuncio cambie.</p></>
      : <>{o.it.map((y, i) => <div className="ren" key={i}><Img n={y.f} /><div><b>{y.q > 1 ? y.q + ' ' : ''}{y.n}</b>{(antes(o) ? y.d : y.d2 || y.d) && <small>{antes(o) ? y.d : y.d2 || y.d}</small>}<small>{o.ty === 'ren' ? $(y.p) + ' al día' : $$(antes(o) ? y.p : y.pR || y.p)}</small></div>{y.foto && !antes(o) ? <button className="b2" onClick={() => a.abre('dice', { t: 'Foto de la balanza', img: y.f, foto: 1, l: [[y.n, (y.d2 || '').split(', ').pop()], ['Total', $$(y.pR || y.p)]] })}>Balanza</button> : null}</div>)}
        <div className="tots">{cuentas(o).map(([k, v]) => <div className="kv" key={k}><span>{k}</span><b>{k === 'Impuesto' && !v ? 'En la caja' : $$(v)}</b></div>)}<div className="kv t"><span>Total</span><b>{$$(tl)}</b></div>{o.ty === 'ren' && <div className="kv"><span>Depósito</span><b>{$$(o.dep)}, {['tiene', 'tarde', 'devo', 'cuen', 'dano', 'revi'].includes(o.e) ? 'retenido' : o.e === 'cerr' ? 'vuelve a ti' : 'al recoger'}</b></div>}{o.ret && !FIN ? <div className="kv"><span>Retenido</span><b>{$$(o.ret)}</b></div> : null}</div>
        <p className="gris leg">{n.n}. {o.cu}{o.modo === 'casa' || o.modo === 'envio' ? '. A 701 N Wyoming St, Apt 2' : ''}</p></>}</aside></div></div>;
}

/* Ayuda de una compra, una renta o una visita */
export function AyudaOp({ a }) {
  const o = a.s.ops.find((x) => x.num === a.r.num) || a.s.ops[0], [r, sr] = useState(''), [t, st] = useState(''), [f, sf] = useState(0), [ya, sy] = useState(false);
  const L = o.ty === 'vis' ? (o.car ? ['El precio en la puerta fue más', 'No me enseñaron el título', 'El carro no era como en las fotos', 'Nadie llegó', 'Otra cosa'] : ['Me cobraron por ver', 'Me pidieron más para mudarme', 'No era como en las fotos', 'Me trataron distinto por mi origen', 'Otra cosa']) : o.ty === 'ren' ? ['No servía', 'Me cobran un daño que no hice', 'El depósito no vuelve', 'Otra cosa'] : o.ty === 'mk' ? ['Falta algo', 'Vino dañado o vencido', 'El peso no era ese', 'No me llegó', 'Otra cosa'] : ['No era lo que aparté', 'Vino dañado', 'No me llegó', 'Me cobraron de más', 'Otra cosa'];
  if (ya) return <div className="pag ayp"><Ata a={a} t="Ayuda" /><div className="nada"><Img n="k-msj" /><h2>Ya lo recibimos</h2><p>{neg(o.neg).n} contesta en 24 horas. Si no se arreglan, lo decide To’Latino.</p><button className="gde" onClick={a.atras}>Listo</button></div></div>;
  return <div className="pag ayp"><Ata a={a} t="Ayuda" /><h2>¿Qué pasó?</h2>{L.map((x) => <label key={x} className="opc"><input type="radio" name="ay" checked={r === x} onChange={() => sr(x)} /><span>{x}</span></label>)}{r && <><textarea className="tex mt" rows="3" value={t} onChange={(e) => st(e.target.value)} placeholder="Cuéntanos con pocas palabras" aria-label="Cuéntanos" /><button className="b2 fot" onClick={() => sf(f + 1)}><Ic n="img" s={19} />{f ? `${f} ${f === 1 ? 'foto' : 'fotos'}` : 'Agregar una foto'}</button><button className="gde mt" onClick={() => sy(true)}>Enviar</button></>}{o.ty === 'vis' && <p className="gris leg">{o.car ? 'Si te cobraron más de lo que decía el anuncio, no firmes.' : 'La ley prohíbe tratarte distinto por tu origen, tu familia o tu religión.'}</p>}{o.ty === 'vis' && !o.car && <button className="lnk" onClick={() => a.ve('discri', { id: o.neg, p: o.it[0].n })}>Creo que me discriminaron</button>}</div>;
}
/* Devolver lo rentado */
export function Devuelve({ d, a, cerrar }) {
  const [f, sf] = useState(0), [m, sm] = useState(''), cam = d.o.it[0].f === 'i-truck';
  return <Hoja t="¿Ya la devolviste?" cerrar={cerrar} pie={<button className="gde" disabled={!f} onClick={() => { cerrar(); d.al(); }}>{f ? 'Sí, ya la devolví' : 'Falta la foto'}</button>}><p className="pcam">Queda con la fecha de hoy. Desde hoy no suman días tarde.</p>{f ? <div className="fotp"><Img n={d.o.it[0].f} /><button className="b2" onClick={() => sf(0)}>Cambiar</button></div> : <button className="subf" onClick={() => sf(1)}><Ic n="img" s={26} /><b>{cam ? 'Foto del tablero, con las millas' : 'Foto de donde la dejaste'}</b><small>Tomar o subir</small></button>}{cam && <label className="campo"><b>Millas que marca<em className="ln"> si quieres</em></b><input inputMode="numeric" value={m} onChange={(e) => sm(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="48210" /></label>}</Hoja>;
}
