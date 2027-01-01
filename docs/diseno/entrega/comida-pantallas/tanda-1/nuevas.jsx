/* Comida, parte 4, cliente (pantallas 1 a 5). Solo lo que se añade a pagar, pedido, Mis pedidos, la hora y el recibo.
   Las reglas son las del motor: lib/propina-comun, propina-despues, recibe-otra, tramos-envio, pagos/carteras, repetir-pedido, tope-franja, linea-pedido. */
import React, { useState, useEffect } from 'react';
import { Ic, Img, Hoja, Ata, $$, neg, subt } from './app.jsx';
import { Fp } from './pago.jsx';

const marca = (t) => `${t.m} ${t.n}`, may = (x) => x[0].toUpperCase() + x.slice(1), primero = (x) => x.split(' ')[0];
export const fmt = (x) => (x.length > 6 ? `(${x.slice(0, 3)}) ${x.slice(3, 6)}-${x.slice(6)}` : x.length > 3 ? `(${x.slice(0, 3)}) ${x.slice(3)}` : x);

/* ---------- Envío según la distancia (Z1, Z2) ---------- */
export const miDe = (d) => d.mi ?? ({ 18201: 0.8, 18202: 2.4 }[d.z] ?? 6.2);
const tramoDe = (n, mi) => n.tramos.find((t) => mi <= t.mi) || n.tramos[n.tramos.length - 1];
export const hasta = (n) => (n.tramos ? n.tramos[n.tramos.length - 1].mi : 5);
export const fueraDe = (n, d) => miDe(d) > hasta(n);
export const envioDe = (n, d, sub) => { const t = n.tramos && tramoDe(n, miDe(d)), fee = t ? t.fee : n.env || 0; return { fee: n.libre && sub >= n.libre ? 0 : fee, min: t ? t.min : 0 }; };
export const faltaDe = (s) => { const n = neg(s.neg); if (!n || s.modo !== 'casa') return 0; const d = s.dirs[s.dir]; return fueraDe(n, d) ? 0 : Math.max(0, envioDe(n, d, 0).min - subt(s.carro)); };
export const dicDir = (n, d) => (!n.tramos ? '' : fueraDe(n, d) ? `A ${miDe(d)} mi. Hasta aquí no llegan` : (() => { const e = envioDe(n, d, 0); return `A ${miDe(d)} mi, envío ${$$(e.fee)}, mínimo ${$$(e.min)}`; })());
export function FilaEnvio({ a, n, dir }) {
  const mi = miDe(dir), sub = subt(a.s.carro), e0 = envioDe(n, dir, sub), e = { ...e0, fee: e0.fee + (a.s.subio === 2 ? 100 : 0) }, f = faltaDe(a.s);
  if (fueraDe(n, dir)) return <div className="caja"><p className="err">{`Tu dirección queda a ${mi} mi y ${n.n} lleva hasta ${hasta(n)} mi. Pide para recoger.`}</p><button className="b2" onClick={() => a.p({ modo: 'recoger' })}>Cambiar a recoger</button></div>;
  return <Fp i="moto" t={e.fee ? `Envío ${$$(e.fee)}` : 'Envío gratis'} d={f ? <span className="err">{`Delivery desde ${$$(e.min)}: te faltan ${$$(f)}.`}</span> : `${a.s.otra ? 'Está' : 'Estás'} a ${mi} mi. Pedido mínimo ${$$(e.min)}`} al={() => a.abre('tramosh', {})} />;
}
export function TramosH({ a, cerrar }) {
  const n = neg(a.s.neg), mia = a.s.modo === 'casa' && !fueraDe(n, a.s.dirs[a.s.dir]) ? tramoDe(n, miDe(a.s.dirs[a.s.dir])) : null;
  return <Hoja t="Envío según la distancia" cerrar={cerrar} pie={<button className="gde" onClick={cerrar}>Listo</button>}><p className="pcam">{`${n.n} cobra según qué tan lejos estás.`}</p><div className="caja">{n.tramos.map((t) => <div className="kv" key={t.mi}><span>{`Hasta ${t.mi} mi`}{t === mia && <b className="abi"> Aquí estás tú</b>}<small>{`Pedido mínimo ${$$(t.min)}`}</small></span><b>{$$(t.fee)}</b></div>)}</div><p className="gris baj">{`Gratis si tu comida pasa de ${$$(n.libre)}. La distancia se mide en línea recta, no por la calle.`}</p></Hoja>;
}

/* ---------- Propina al pagar (P1) ---------- */
export const PCT = [15, 18, 20];
const propNada = { k: null, c: 0 };
export const propinaDe = (s) => { const v = (s.tip || {})[s.modo] || propNada, sub = subt(s.carro); return v.k === 'otro' ? v.c : PCT.includes(v.k) ? Math.round((sub * v.k) / 100) : 0; };
export const Porciento = ({ sub, v, pon, otra, nada = 1, min = 0 }) => <div className="props" role="group" aria-label="Propina">{[nada ? 0 : null, ...PCT].filter((x) => x === 0 || (x && Math.round((sub * x) / 100) >= min)).map((x) => <button key={x} className={v.k === x ? 'si' : ''} aria-pressed={v.k === x} onClick={() => pon({ k: x, c: 0 })}>{x ? `${x}%` : 'Nada'}<small>{$$(Math.round((sub * x) / 100))}</small></button>)}<button className={v.k === 'otro' ? 'si' : ''} aria-pressed={v.k === 'otro'} onClick={otra}>Otra{v.k === 'otro' && <small>{$$(v.c)}</small>}</button></div>;
export function PropinaPagar({ a, n, casa }) {
  const s = a.s, v = s.tip[s.modo] || propNada, pon = (x) => a.p((y) => ({ tip: { ...y.tip, [y.modo]: x } }));
  return <section id="q-prop"><h2>Propina<small className="ln">{casa ? '' : ' si quieres'}</small></h2><p className="gris">{casa && n.dd ? 'Toda es para quien te lo lleva. Después de la entrega ya no se puede dar.' : casa ? `Es para quien ${s.otra ? 'lo' : 'te lo'} lleva: el negocio se la paga.` : `Es para ${n.n}, entera.`}</p><Porciento sub={subt(s.carro)} v={v} pon={pon} otra={() => a.abre('propina', { luego: (c) => pon({ k: 'otro', c }), nota: casa ? `Es para quien ${s.otra ? 'lo' : 'te lo'} lleva: el negocio se la paga.` : `Es para ${n.n}, entera.` })} /></section>;
}
export function OtraP({ d, cerrar }) {
  const [v, sv] = useState(''), n = Math.round(parseFloat(v || '0') * 100), min = d.min || 1, mal = v && (n > 10000 || (n > 0 && n < min)) ? (d.min ? 'La propina va de $1 a $100.' : 'La propina va hasta $100.') : '';
  return <Hoja t="Otra propina" cerrar={cerrar} pie={<button className="gde" disabled={!(n >= min && n <= 10000)} onClick={() => { d.luego(n); cerrar(); }}>{n > 0 && !mal ? `Poner ${$$(n)}` : 'Escribe cuánto'}</button>}><label className="tel"><span>$</span><input autoFocus inputMode="decimal" value={v} onChange={(e) => sv(e.target.value.replace(/[^\d.]/g, '').slice(0, 6))} aria-label="Cuánto" placeholder="5" /></label>{mal && <p className="err">{mal}</p>}<p className="gris baj">{d.nota}</p></Hoja>;
}

/* ---------- Propina después (P2 a P5) ---------- */
export function PropinaDespues({ a, o }) {
  const [v, sv] = useState(propNada), [mal, sm] = useState(''), [va, sva] = useState(false);
  const n = neg(o.neg), s = a.s, ya = s.pd[o.num] || o.pd, sub = o.k.sub, t = s.tars[s.tar], rep = o.modo === 'casa' ? 'Juan' : null, tuya = rep ? `Es para ${rep}, que ${paraQ(o) ? 'lo' : 'te lo'} llevó: el negocio se la paga.` : `Es para ${n.n}, entera.`;
  const c = v.k === 'otro' ? v.c : v.k ? Math.round((sub * v.k) / 100) : 0;
  if (ya) return <section className="propd"><h2>{ya.dev ? 'Te devolvimos la propina' : 'Gracias por la propina'}</h2><p className="gris">{ya.dev ? 'Volvió con el pedido, a la misma tarjeta.' : rep ? `Para ${rep}, entera.` : `Para ${n.n}, entera.`}</p><div className="caja"><div className="kv"><span>{ya.tar}</span><b>{$$(ya.c)}</b></div></div></section>;
  if (o.viejo || o.pago === 'efec' || o.dd) return null;
  const cobra = () => { sm(''); sva(true); setTimeout(() => { sva(false); if (t.n === '0002') return sm('Tu banco no dejó cobrar la propina. No se cobró nada: prueba con otra tarjeta.'); a.p((x) => ({ pd: { ...x.pd, [o.num]: { c, tar: marca(t) } } })); a.avisa(`Propina de ${$$(c)} enviada`); }, 900); };
  const deja = () => (t.m === 'Mastercard' ? a.abre('banco', { m: c, luego: cobra }) : cobra());
  return <section className="propd"><h2>{rep ? `¿Una propina para ${rep}?` : '¿Quieres dejar propina?'}</h2><p className="gris">{tuya}{o.k.prop ? ` Ya dejaste ${$$(o.k.prop)} al pedir.` : ''}</p><Porciento sub={sub} v={v} pon={sv} nada={0} min={100} otra={() => a.abre('propina', { min: 100, luego: (x) => sv({ k: 'otro', c: x }), nota: tuya })} />
    {c > 0 && <><div className="gru"><Fp i="tarj" t={marca(t)} d={mal ? <span className="err">{mal}</span> : 'Se cobra ahora, aparte del pedido'} der={<span className="b2">Cambiar</span>} al={() => { sm(''); a.abre('tarjetas', { solo: 1 }); }} /></div><button className="gde" disabled={va || !!mal} onClick={deja}>{va ? 'Enviando' : `Dejar ${$$(c)}`}</button></>}
    <p className="gris leg">{`Una por pedido, hasta el ${o.hasta || 'lunes 4, 1:14 PM'}.`}</p></section>;
}

/* ---------- Es para otra persona (O1, O2) ---------- */
export const ALC = 'Un pedido con alcohol se entrega a quien lo pidió, con su identificación. Quita el alcohol o recíbelo tú.', DDASH = 'Este pedido lo entrega DoorDash a tu nombre: por ahora no puede ser para otra persona.';
export const otraNo = (s) => (!s.otra ? '' : s.carro.some((x) => x.p.alc) ? ALC : neg(s.neg).dd && s.modo === 'casa' ? DDASH : '');
export function FilaOtra({ a }) {
  const s = a.s, n = neg(s.neg), o = s.otra, no = s.carro.some((x) => x.p.alc) ? ALC : n.dd && s.modo === 'casa' ? DDASH : '';
  return <><Fp i="yo" t={o ? `Lo recibe ${o.n}` : 'Es para otra persona'} d={o ? [o.t && fmt(o.t), o.x && `«${o.x}»`].filter(Boolean).join('. ') || 'Sin teléfono' : 'La comida es para alguien más'} al={() => (no && !o ? a.abre('dice', { t: 'Es para otra persona', x: no, si: 'Entendido', no: 0, al: () => {} }) : a.abre('otrah', {}))} />{o && no && <p className="err" id="q-otra">{no} <button className="lnk" onClick={() => a.p({ otra: null })}>Lo recibo yo</button></p>}</>;
}
export function OtraH({ a, cerrar }) {
  const v = a.s.otra || { n: '', t: '', x: '' }, [f, sf] = useState(v), [ve, sve] = useState(0), casa = a.s.modo === 'casa', dato = (x) => /\d[\d\s().-]{6,}|@|www|https?:|\.com/i.test(x);
  const mn = f.n.trim().length < 2 || dato(f.n) ? 'Escribe el nombre de quien lo recibe, sin teléfonos ni enlaces.' : '', mt = f.t && f.t.length < 10 ? 'Revisa el teléfono de quien lo recibe.' : casa && !f.t ? 'Escribe el teléfono de quien lo recibe, para poder encontrarlo en la puerta.' : '', mx = dato(f.x) ? 'En la nota no van teléfonos, correos ni enlaces.' : '';
  return <Hoja t="Es para otra persona" cerrar={cerrar} pie={<>{a.s.otra && <button className="b2" onClick={() => { a.p({ otra: null }); cerrar(); }}>Lo recibo yo</button>}<button className="gde" onClick={() => { if (mn || mt || mx) return sve(1); a.p({ otra: { n: f.n.trim(), t: f.t, x: f.x.trim() } }); cerrar(); }}>Listo</button></>}>
    <p className="pcam">{casa ? 'Sus datos los ven el negocio y quien lo lleva. No le escribimos: avísale tú.' : 'Sus datos los ve el negocio. No le escribimos: avísale tú.'}</p>
    <label className="campo"><b>Nombre</b><input value={f.n} maxLength="60" autoComplete="off" onChange={(e) => sf({ ...f, n: e.target.value })} placeholder="Nombre y apellido" /></label>{!!ve && mn && <p className="err">{mn}</p>}
    <label className="campo"><b>Teléfono{!casa && <em className="ln"> si quieres</em>}</b><input inputMode="tel" autoComplete="off" value={fmt(f.t)} onChange={(e) => sf({ ...f, t: e.target.value.replace(/\D/g, '').slice(0, 10) })} placeholder="(570) 555-0147" /></label>{!!ve && mt && <p className="err">{mt}</p>}
    <label className="campo"><b>Nota<em className="ln"> si quieres</em></b><input value={f.x} maxLength="120" onChange={(e) => sf({ ...f, x: e.target.value })} placeholder="Feliz cumpleaños, mami" /></label>{!!ve && mx && <p className="err">{mx}</p>}
    <p className="gris baj">El recibo y los avisos te llegan a ti. Los datos de esa persona se borran 30 días después del pedido.</p></Hoja>;
}
export const paraQ = (o) => (o && o.otra && o.otra.n ? primero(o.otra.n) : '');
export const pasoOtra = (o, x) => { const q = paraQ(o); if (!q || o.propone || o.paso === 0) return x; const [t, d, i] = x, rep = o.dd ? 'Kelly' : 'Juan';
  if (o.modo !== 'casa') return [['', ''], ['Están preparando la comida', d], ['El pedido está listo', `${q} pasa a recogerlo y dice el código.`], ['El pedido está listo', `${q} pasa a recogerlo y dice el código.`], [`${q} ya lo recogió`, '']][o.paso].concat(i);
  return [['', ''], ['Están preparando la comida', d], [t, d], o.puerta ? [`${rep} lo dejó en la puerta de ${q}`, d] : [`${rep} llegó donde ${q}`, `${q} le da el código y recibe la comida.`], [`Entregado a ${q}`, '']][o.paso].concat(i); };
export const CodigoOtra = ({ a, o }) => (o.otra && o.otra.n ? <p className="gris leg">{o.modo === 'casa' ? `Pásaselo a ${primero(o.otra.n)}: se lo piden al entregar. No le escribimos.` : `Pásaselo a ${primero(o.otra.n)} para que lo recoja. No le escribimos.`} <button className="lnk" onClick={() => a.avisa('Código copiado')}>Copiar</button></p> : null);
export const LineaOtra = ({ o }) => (!o.otra ? null : <div className="caja otr"><div className="fcon"><span className="cir"><Ic n="yo" /></span><span>{o.otra.n ? <><b>{`Lo recibe ${o.otra.n}`}</b>{o.otra.t && <small>{fmt(o.otra.t)}</small>}{o.otra.x && <small>{`«${o.otra.x}»`}</small>}</> : <><b>Fue para otra persona</b><small>Sus datos ya se borraron.</small></>}</span></div></div>);

/* ---------- Apple Pay, Google Pay y Cash App (W1, W2) ---------- */
export const CART = { apple: 'Apple Pay', google: 'Google Pay', cash: 'Cash App' };
const cashVa = (s) => !s.carro.some((x) => x.p.alc) && (!s.cuando || s.cuando.startsWith('Hoy'));
export const carteras = (s) => [s.tel === 'android' ? 'google' : 'apple', ...(cashVa(s) ? ['cash'] : [])];
export const cartNo = (s) => (s.cartera && !carteras(s).includes(s.cartera) ? `${CART[s.cartera]} no está disponible para este pedido. Elige otra forma de pago.` : '');
export const OpsCartera = ({ a }) => carteras(a.s).map((k) => <label key={k} className="opc gdo"><input type="radio" name="tar" checked={a.s.cartera === k} onChange={() => a.p({ cartera: k, pago: 'tarj' })} /><Ic n="tarj" /><span><b>{CART[k]}</b><small>{k === 'cash' ? 'Lo apruebas en Cash App. Solo para este pago' : 'Solo para este pago'}</small></span></label>);
export function CarteraH({ a, d, cerrar }) {
  const [v, sv] = useState(0), cash = d.k === 'cash', N = CART[d.k], no = () => { cerrar(); d.no(cash ? 'No lo aprobaste en Cash App. No hay pedido y no se cobró nada.' : `Cerraste ${N}. No hay pedido y no se cobró nada.`); };
  return <Hoja t={N} cerrar={no} pie={v ? null : <><button className="b2" onClick={no}>Cerrar sin pagar</button><button className="gde" onClick={() => { sv(1); setTimeout(() => { cerrar(); d.luego(); }, 1200); }}>{cash ? 'Ya lo aprobé' : 'Confirmar'}</button></>}><div className="listo"><span className={'cand' + (v ? ' va' : '')}><Ic n={v ? 'hora' : 'tarj'} s={38} /></span><h2>{v ? 'Un momento' : $$(d.m)}</h2><p className="gris">{v ? 'Estamos enviando tu pedido.' : cash ? 'Aprueba el pago en Cash App y seguimos; no se cobró nada todavía.' : `Aquí sale la pantalla de ${N} de tu teléfono. Se cobra cuando el negocio acepta.`}</p></div></Hoja>;
}
export const conQue = (s) => { const t = s.tars[s.tar]; return s.cartera === 'cash' ? 'Cash App' : s.cartera ? `${CART[s.cartera]}, Visa 4242` : t ? marca(t) : ''; };

/* ---------- Repetir (R1) ---------- */
const QUE = { precio: (c) => `Ahora cuesta ${$$(c.ahora)}. Antes, ${$$(c.antes)}.`, opcion: (c) => `Ya no tiene ${c.op}. Va sin eso.`, quedan: (c) => `Quedan ${c.ahora}. Antes pediste ${c.antes}.`, elige: () => 'Cambiaron sus opciones. Escógelo otra vez en el menú.', hoy_no: () => 'Hoy no hay.', no_esta: () => 'Ya no lo venden.' };
export function repite(a, o) {
  const r = o.rep, L = r ? r.l : o.c, listo = () => { a.p({ neg: o.neg, carro: L, modo: o.modo, cartera: null, otra: null, cuando: '' }); };
  if (r && (r.cam.length || r.cer)) return a.abre('repiteh', { o, listo });
  listo(); a.ve('pagar'); a.avisa('El mismo pedido, con los precios de hoy');
}
export function RepiteH({ a, d, cerrar }) {
  const { o } = d, n = neg(o.neg), r = o.rep, sub = subt(r.l), va = r.cam.filter((c) => ['precio', 'opcion', 'quedan'].includes(c.q)), no = r.cam.filter((c) => !va.includes(c)), menu = () => { if (r.l.length) d.listo(); cerrar(); a.ve('neg', { id: n.id, plato: undefined }); };
  const F = (c) => <div className="ren" key={c.n + c.q}><Img n={c.f} /><div><b>{c.n}</b><small>{QUE[c.q](c)}</small></div></div>;
  return <Hoja t="Volver a pedir" cerrar={cerrar} pie={r.l.length ? <><button className="b2" onClick={menu}>Ver el menú</button><button className="gde bar" onClick={() => { d.listo(); cerrar(); a.ve('pagar'); }}><span>Ir a pagar</span><span>{$$(sub)}</span></button></> : <button className="gde" onClick={menu}>Ver el menú de hoy</button>}><div className="repl">
    <p className="pcam">{!r.cam.length ? 'Todo sigue igual que la última vez.' : r.l.length ? `El menú de ${n.n} cambió desde tu último pedido. Van los precios de hoy.` : `De este pedido hoy no queda nada en ${n.n}.`}</p>
    {r.cer && <p className="nota av1">Ahora está cerrado. Escoges la hora al pagar.</p>}
    {va.length > 0 && <><h3>Cambió</h3>{va.map(F)}</>}{no.length > 0 && <><h3>No va en este pedido</h3>{no.map(F)}</>}
    {r.l.length > 0 && <p className="gris baj">No se cobra nada hasta que lo revises y pagues.</p>}</div></Hoja>;
}

/* ---------- La hora, con la cocina llena (T1) ---------- */
export const LLENAS = ['1:30 PM', '2:00 PM', '6:00 PM'];
export const llenaHoy = (s, h) => s.coc && (s.coc === 'nada' || LLENAS.includes(h));
export const etaDe = (s, n) => { const casa = s.modo === 'casa', e = casa ? n.eta : n.env || n.envG ? '20 min' : n.eta; return s.coc === 'corre' ? (casa ? '50 a 60 min' : '45 min') : e; };
export const AsapD = ({ s, n }) => <>{s.coc === 'nada' ? 'Hoy ya no queda sitio' : s.coc === 'corre' ? `En ${etaDe(s, n)}. La cocina está llena ahora` : `En ${etaDe(s, n)}`}</>;

/* ---------- Recibo: combo, libras y propina (C1) ---------- */
export const lbT = (x) => `${Math.floor(x) || ''}${x % 1 ? '½' : ''} lb`;
export const libra = (a, i, d) => a.p((x) => ({ carro: x.carro.map((y, j) => (j === i ? { ...y, lb: y.lb + d, u: Math.round(y.p.pl * (y.lb + d)) } : y)).filter((y) => y.lb === undefined || y.lb > 0) }));
export const Lineas = ({ c, largo }) => c.map((q, z) => <div className="kv" key={z}><span>{q.lb ? '' : `${q.q} `}{q.p.n}{q.lb && ` · ${lbT(q.lb)}`}{q.lb && <small>{`${$$(q.p.pl)} la libra`}</small>}{q.pa ? q.pa.map(([g, x, m], i) => <small key={i}>{g}: {x}{m ? ` +${$$(m)}` : ''}</small>) : largo && q.ex.length > 0 && <small>{q.ex.join(', ')}</small>}</span><b>{$$(q.u * q.q)}</b></div>);
export const TrasPropina = ({ a, o }) => { const p = a.s.pd[o.num] || o.pd; return p ? <><div className="kvl" /><div className="kv"><span>{p.dev ? 'Propina después, devuelta' : 'Propina después'}<small>{`${p.tar}, cobro aparte`}</small></span><b>{$$(p.c)}</b></div></> : null; };

/* ---------- La lista para el fundador (no es parte de la app) ---------- */
export function Guia({ a }) {
  return <div className="pag pgui"><h1>Comida: pedir mejor</h1><p className="gris">Toca una para verla. Dentro todo se puede tocar: prueba, equivócate y vuelve.</p>{a.casos.map((g) => <section key={g.t}><h2>{g.t}</h2>{g.l.map((c) => <Fp key={c.id} k="simple" i={g.i} t={c.t} d={c.d} al={() => a.caso(c)} />)}</section>)}</div>;
}
