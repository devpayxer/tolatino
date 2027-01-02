/* OB: «Tus carritos» y «Sin terminar». Todo con piezas del modelo aprobado: lo nuevo es el carrito de línea de la cabecera (el juego no trae uno). */
import React, { useEffect, useRef } from 'react';
import { Ic, Img, Hoja, Ata, neg, $$, subt, ancho } from './app.jsx';
import CARRITO from './cart.gen.js';
import { Ren, Pil } from './cuenta.jsx';
import { ev } from './even.js';

/* ---------- Lo de ejemplo ---------- */
const it = (negocio, id, q = 1, ex = []) => { const p = neg(negocio).menu.find((x) => x.id === id); return { p, q, u: p.p, ex, nota: '' }; };
const CERA = { id: 'cera', n: 'Cera para peinar', d: 'Fijación fuerte, sin brillo. Lata de 3 oz.', f: 'barberia', p: 1400 };
const SABOR = () => ({ neg: 'sabor', t: 9, carro: [it('sabor', 'mofongo', 1), it('sabor', 'tostones', 2), it('sabor', 'flan', 1)] });
const BAHIA = () => ({ neg: 'bahia', t: 6, carro: [{ ...it('bahia', neg('bahia').menu[1].id, 2) }] });
const SUPER = () => ({ neg: 'super', t: 5, carro: [it('super', 'platano', 2), it('super', 'pan', 1)] });
const TIENDA = () => { const p = neg('mila').prod[0]; return { neg: 'mila', t: 4, it: [{ p, q: 1, u: p.p, d: '' }] }; };
const POLLO = () => ({ neg: 'lucho', t: 3, carro: [it('lucho', 'brasa', 1)] });
const CERAS = () => ({ neg: 'primo', t: 8, carro: [{ p: CERA, q: 1, u: CERA.p, ex: [], nota: '' }] });
const CITA = (t = 7) => ({ k: 'cita-primo', ty: 'cita', neg: 'primo', t, f: 'barberia', s: 'Corte y barba', quien: 'Junior', d: 'Corte y barba, con Junior' });
const PEND = () => [CITA(), { k: 'mesa', ty: 'mesa', neg: 'sabor', t: 5, f: 'pescado', d: 'Mesa para 4 personas, sábado 2', pers: 4, dia: 4 }, { k: 'renta', ty: 'renta', neg: 'ferre', t: 4, f: 'blower', d: 'Quitanieves, del sábado 2 al lunes 4', x: neg('ferre').ren[0].id, dias: 2, dia: 4 }, { k: 'bol', ty: 'boletos', ev: 'concierto', t: 3, f: 'concierto', d: '2 boletos' }, { k: 'cot', ty: 'cotiza', neg: 'pincel', t: 2, f: 'pintura', d: 'Remodelar el baño: cambiar la bañera', sub: 'bano', lug: 'Baño', que: 'Cambiar la bañera' }];
const TIT = { cita: 'Termina tu cita', mesa: 'Termina tu reserva de mesa', renta: 'Termina tu renta', boletos: 'Termina tus boletos', cotiza: 'Termina tu cotización' };

const limpio = () => ({ neg: null, carro: [], carros: [], bol: null, pend: [], cerrados: {}, agot: '', antes: null, sinPed: '', muchos: 0, modo: 'casa', yo: 'Laura', pedido: null });
const agota = (c, id) => (c.carro ? { ...c, carro: c.carro.map((x) => (x.p.id === id ? { ...x, ag: 1 } : x)) } : c);
const con = (cs0, extra = {}) => { const [a, ...r] = cs0.map((c) => agota(c, extra.agot)); return { ...limpio(), neg: a.neg, carro: a.carro, carros: r.filter((x) => x.carro), bol: r.find((x) => x.it) || null, ...extra }; };
const TODOS = () => [SABOR(), BAHIA(), SUPER(), TIENDA()];
export const ESTADOS = [
  ['inicio', 'Inicio: lo último fue un carrito', () => con(TODOS(), { pend: PEND() }), 'inicio'],
  ['inicio-cita', 'Inicio: lo último fue una cita', () => con([SUPER(), TIENDA()], { pend: [CITA(20)] }), 'inicio'],
  ['comida', 'Comida: recordatorio del carrito', () => con(TODOS(), { pend: PEND() }), 'lista', { cat: 'comida' }],
  ['todo', 'Tus carritos, completo', () => con(TODOS(), { pend: PEND() }), 'carritos'],
  ['solo-carritos', 'Solo carritos', () => con(TODOS()), 'carritos'],
  ['solo-pendiente', 'Solo sin terminar: ícono sin número', () => ({ ...limpio(), pend: PEND() }), 'carritos'],
  ['vacia', 'Nada empezado: sin ícono', () => limpio(), 'carritos'],
  ['cambios', 'Un plato agotado y otro que cambió de precio', () => con(TODOS(), { agot: 'flan', antes: { id: 'mofongo', p: 1100 } }), 'carritos'],
  ['pagar-cambios', 'Antes de pagar, con esos cambios', () => con(TODOS(), { agot: 'flan', antes: { id: 'mofongo', p: 1100 }, modo: 'recoger' }), 'pagar'],
  ['cerro', 'Un negocio ya no recibe pedidos', () => con([POLLO(), SABOR()], { sinPed: 'lucho' }), 'carritos'],
  ['barberia', 'Barbería que vende y da citas', () => con([CERAS()], { pend: [CITA()], modo: 'recoger' }), 'neg', { id: 'primo', tab: 'cat' }],
  ['barberia-lista', 'La barbería en «Tus carritos»', () => con([CERAS()], { pend: [CITA()], modo: 'recoger' }), 'carritos'],
  ['muchos', 'Cabecera con 99+ avisos', () => con(TODOS(), { pend: PEND(), muchos: 1 }), 'inicio'],
];

/* ---------- Lo empezado ---------- */
export const carritos = (s) => [...(s.carro.length ? [{ neg: s.neg, carro: s.carro, t: (s.carros.length ? Math.max(...s.carros.map((x) => x.t)) : 8) + 1 }] : []), ...s.carros, ...(s.bol && s.bol.it.length ? [{ ...s.bol, t: s.bol.t || 4 }] : [])].sort((x, y) => y.t - x.t);
export const hay = (s) => carritos(s).length + s.pend.length > 0;
/* Cada negocio guarda su carrito: el que se está mirando pasa a ser el activo */
export const activa = (x, id) => { const c = x.carros.find((y) => y.neg === id); if (!c || (x.neg === id && x.carro.length)) return {}; return { neg: id, carro: c.carro, modo: neg(id).env || neg(id).envG ? x.modo : 'recoger', carros: [...x.carros.filter((y) => y.neg !== id), ...(x.carro.length && x.neg !== id ? [{ neg: x.neg, carro: x.carro, t: c.t + 1 }] : [])] }; };

export function Icono({ a }) {
  const n = carritos(a.s).filter((c) => c.neg !== a.s.sinPed).length; if (!hay(a.s)) return null;
  return <button className="red cam" onClick={() => (ancho() ? a.abre('carritosh') : a.r.v !== 'carritos' && a.ve('carritos'))} aria-label={n ? `Tus carritos, ${n}` : 'Tus carritos'}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 4h2.2l2.3 11h10l2.5-8H6M9 19.5v.01M17 19.5v.01" /></svg>{n > 0 && <i>{n}</i>}</button>;
}

const abrePend = (a, p) => {
  if (p.ty === 'cita') { a.ve('neg', { id: p.neg }); a.abre('cita', { neg: p.neg, s: p.s, quien: p.quien }); }
  else if (p.ty === 'mesa') a.ve('neg', { id: p.neg, tab: 'rsv', pers: p.pers, dia: p.dia });
  else if (p.ty === 'renta') a.ve('rentar', { id: p.neg, x: p.x, d: p.dias, dia: p.dia });
  else if (p.ty === 'boletos') a.ve('evb', { id: p.ev, q: { [ev(p.ev).b[0][0]]: 2 } });
  else a.ve('pide', { m: 'h3', id: p.neg, sub: p.sub, lug: p.lug, que: p.que });
};
const sigue = (a, c) => { a.p((x) => activa(x, c.neg)); a.ve('neg', { id: c.neg, tab: c.it ? 'prod' : neg(c.neg).n && !c.it ? 'cat' : undefined }); };
const nombre = (p) => (p.ev ? ev(p.ev).t : neg(p.neg).n);
const foto = (p) => (p.ev ? ev(p.ev).f : neg(p.neg).f);

function Carrito({ a, c }) {
  const n = neg(c.neg), l = c.carro || c.it, s = a.s, no = s.sinPed === c.neg;
  const ago = l.find((x) => x.ag), sube = s.antes && l.find((x) => x.p.id === s.antes.id);
  const total = subt(l), piezas = l.reduce((x, y) => x + (y.ag ? 0 : y.q), 0);
  const pal = n.mk || n.tp === 'tienda' || c.neg === 'primo' ? (piezas === 1 ? '1 producto' : `${piezas} productos`) : piezas === 1 ? '1 plato' : `${piezas} platos`;
  const borra = () => {
    a.p((x) => (c.it ? { bol: null } : x.neg === c.neg ? { carro: [] } : { carros: x.carros.filter((y) => y.neg !== c.neg) }));
    a.avisa(`Borraste el carrito de ${n.n}`, 'Deshacer', () => a.p((x) => (c.it ? { bol: c } : { carros: [...x.carros.filter((y) => y.neg !== c.neg), { neg: c.neg, carro: c.carro, t: c.t }] })));
  };
  return <div className="ob-uno"><article className="renc"><button className="rct" onClick={() => sigue(a, c)}><Img n={n.f} /><span>{ago && <Pil c="ro">Agotado</Pil>}<b>{n.n}</b><small>{l.map((x) => (x.q > 1 ? `${x.q} ` : '') + x.p.n).join(', ')}</small>
    <small className={no ? 'cer' : n.ab ? 'abi' : 'cer'}>{no ? 'Ya no recibe pedidos en To’Latino' : n.ab ? 'Abierto, c' + n.h.slice(1) : 'Cerrado, a' + n.h.slice(1)}</small></span><Ic n="sig" s={20} /></button>
    {!no && <div className="kv"><span>{`Subtotal, ${pal}`}</span><b>{$$(total)}</b></div>}
    {ago && <p className="err">{`Se agotó: ${ago.p.n}. No cuenta en el subtotal.`}</p>}
    {sube && <p className="ob-aviso">{`Cambió de precio: ${sube.p.n}, ahora ${$$(sube.u)} (antes ${$$(s.antes.p)}).`}</p>}
    <div className="rcb">{no ? <button className="b2" onClick={() => a.avisa(`Llamando a ${n.n}`)}><Ic n="tel" s={19} />Llamar</button> : <button className="b1" onClick={() => sigue(a, c)}>{c.it ? 'Seguir con el apartado' : 'Seguir con el pedido'}</button>}<button className="b2" onClick={borra}>Borrar</button></div></article></div>;
}
function Pendiente({ a, p }) {
  const borra = () => { a.p((x) => ({ pend: x.pend.filter((y) => y.k !== p.k) })); a.avisa(`Borraste lo de ${nombre(p)}`, 'Deshacer', () => a.p((x) => ({ pend: [...x.pend.filter((y) => y.k !== p.k), p] }))); };
  return <Ren img={foto(p)} t={nombre(p)} d={TIT[p.ty]} d2={p.d} al={() => abrePend(a, p)}><button className="b1" onClick={() => abrePend(a, p)}>Terminar</button><button className="b2" onClick={borra}>Borrar</button></Ren>;
}
export function Carritos({ a, panel }) {
  const uno = useRef(), dos = useRef(), va = (r) => r.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const cab = (t) => (panel ? null : <Ata a={a} t={t} />), cl = panel ? 'ob-lista' : 'pag ob-lista';
  const cs = carritos(a.s), ps = [...a.s.pend].sort((x, y) => y.t - x.t);
  if (!cs.length && !ps.length) return <div className={cl}>{cab('Tus carritos')}<div className="nada"><svg className="ob-dib" viewBox="0 0 192 192" aria-hidden="true" dangerouslySetInnerHTML={{ __html: CARRITO }} /><h2>No tienes nada empezado</h2><p>Lo que agregues o dejes a medias te espera aquí.</p><button className="gde" onClick={() => a.tab('cats')}>Ver negocios</button></div></div>;
  return <div className={cl}>{cab(cs.length ? 'Tus carritos' : 'Sin terminar')}
    {cs.length > 0 && ps.length > 0 && <div className="chips quieto"><button className="chip" onClick={() => va(uno)}>{`Carritos ${cs.length}`}</button><button className="chip" onClick={() => va(dos)}>{`Sin terminar ${ps.length}`}</button></div>}
    <div ref={uno} />{cs.length > 0 && <><p className="gris">Cada negocio se paga por separado. Los carritos se guardan 7 días.</p>{cs.map((c) => <Carrito key={c.neg} a={a} c={c} />)}</>}
    <div ref={dos} className="ob-ancla" />{ps.length > 0 && <>{cs.length > 0 && <h2>Sin terminar</h2>}<p className="gris">No está apartado. Al abrir ves lo que queda libre. Se guarda 7 días, o hasta que pase la fecha.</p>{ps.map((p) => <Pendiente key={p.k} a={a} p={p} />)}</>}
  </div>;
}

/* En computadora: el panel de la derecha que ya tiene «Limpio», sin salir de la página */
export function Panel({ a, cerrar }) {
  const sal = (f) => (...x) => { cerrar(); f(...x); }, b = { ...a, ve: sal(a.ve), tab: sal(a.tab) };
  return <Hoja t={carritos(a.s).length || !a.s.pend.length ? 'Tus carritos' : 'Sin terminar'} cerrar={cerrar} lado><Carritos a={b} panel /></Hoja>;
}

/* ---------- El recordatorio: lo último que dejó ---------- */
export function Recuerdo({ a, comida }) {
  const cs = carritos(a.s).filter((c) => c.neg !== a.s.sinPed && (!comida || neg(c.neg).cat === 'comida')), todo = [...cs, ...(comida ? [] : a.s.pend)].sort((x, y) => y.t - x.t), u = todo[0];
  if (!u) return null;
  const k = u.k || 'carro-' + u.neg; if (a.s.cerrados[k]) return null;
  const l = u.carro || u.it;
  return <div className="anun recu"><button onClick={() => (l ? sigue(a, u) : abrePend(a, u))}><Img n={foto(u)} /><span><b>{l ? 'Tu carrito te espera' : TIT[u.ty]}</b><small>{l ? `${nombre(u)}, ${$$(subt(l))}` : `${nombre(u)}: ${u.d}`}</small>{l && cs.length > 1 && <small>{cs.length === 2 ? 'y 1 carrito más' : `y ${cs.length - 1} carritos más`}</small>}</span><Ic n="sig" s={20} /></button>
    <button className="red" onClick={() => a.p((x) => ({ cerrados: { ...x.cerrados, [k]: 1 } }))} aria-label="Quitar recordatorio"><Ic n="x" s={18} /></button></div>;
}

/* ---------- Antes de pagar ---------- */
export const bloquea = (s) => s.carro.some((x) => x.ag);
export function Cambios({ a }) {
  const ago = a.s.carro.find((x) => x.ag), sube = a.s.antes && a.s.carro.find((x) => x.p.id === a.s.antes.id);
  if (!ago && !sube) return null;
  return <div className="anun" role="alert"><Ic n="ale" s={20} /><p>{ago && <><b className="err">{`Se agotó: ${ago.p.n}.`}</b> Quítalo para pagar. </>}{sube && <>{`${sube.p.n} cambió de precio: ahora ${$$(sube.u)} (antes ${$$(a.s.antes.p)}).`}</>}</p>{ago && <button className="b2" onClick={() => a.p((x) => ({ carro: x.carro.filter((y) => !y.ag) }))}>Quitar</button>}</div>;
}

/* ---------- Barbería: vende y da citas ---------- */
export function Cera({ a }) {
  const pon = () => { a.agrega('primo', { p: CERA, q: 1, u: CERA.p, ex: [], nota: '' }); a.avisa('Agregado a tu carrito'); };
  return <section className="blq"><h3>Para llevar a casa</h3><article className="renc"><button className="rct" onClick={pon}><span className="cir"><Ic n="bolsa" /></span><span><b>{CERA.n}</b><small>{CERA.d}</small><small>{$$(CERA.p)}</small></span><Ic n="mas" s={20} /></button></article><p className="gris">Se paga aparte del corte y se recoge en el local.</p></section>;
}
/* Si sale de la cita sin confirmar, queda en «Sin terminar»; si confirma, se quita */
export function useDejar(a, d, sel, quien, ya) {
  const u = useRef(); u.current = { sel, quien, ya };
  useEffect(() => () => { const { sel: l, quien: q, ya: ok } = u.current, k = 'cita-' + d.neg; if (!l.length && !ok) return; a.p((x) => ({ cerrados: { ...x.cerrados, [k]: 0 }, pend: [...x.pend.filter((y) => y.k !== k), ...(ok ? [] : [{ k, ty: 'cita', neg: d.neg, f: neg(d.neg).f, t: Date.now(), s: l[0], quien: q, d: l.join(', ') + (q ? ', con ' + q : '') }])] })); }, []);
}

export const Selector = ({ a, cerrar }) => <Hoja t="Estados del dibujo" cerrar={cerrar}>{ESTADOS.map(([id, t]) => <button key={id} className="fcon" onClick={() => { cerrar(); a.estado(id); }}><span><b>{t}</b></span><Ic n="sig" s={20} /></button>)}</Hoja>;
