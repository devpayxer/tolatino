/* El pedido en vivo, otra vez (tanda 1b): mapa grande y una hoja que sube y baja, los pasos con iconos, quien lo lleva, recoger y calificar.
   Todo sale de piezas que ya existen; lo único nuevo es la hoja que se arrastra (Lamina) y la línea de pasos (Linea). */
import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import './foto.js';
import { Ic, Est, Img, Hoja, Ata, $, $$, neg, CALLES, ancho } from './app.jsx';
import { Fp, Totales, lee, Calif, marca } from './pago.jsx';
import { ayudame } from './compa.jsx';
import * as N from './nuevas.jsx';
import { DET } from './detalle.js';

const pon = (a, x) => a.p((z) => ({ pedido: { ...z.pedido, ...(typeof x === 'function' ? x(z.pedido) : x) } }));
const LOCAL = [46, 40], CASA = [74, 72], RUTA = [LOCAL, [46, 57], [74, 57], CASA], VENGO = [[88, 72], [74, 72], [74, 57], [46, 57], LOCAL];
const enRuta = (R, v) => { const L = R.slice(1).map((p, i) => Math.abs(p[0] - R[i][0]) + Math.abs(p[1] - R[i][1])), T = L.reduce((x, y) => x + y, 0); let d = Math.min(1, Math.max(0, v)) * T; for (let i = 0; i < L.length; i++) { if (d <= L[i]) { const f = L[i] ? d / L[i] : 0; return [R[i][0] + (R[i + 1][0] - R[i][0]) * f, R[i][1] + (R[i + 1][1] - R[i][1]) * f]; } d -= L[i]; } return R[R.length - 1]; };
export const quien = (o) => (o.dd ? 'Kelly' : 'Juan');
const casaDe = (o) => o.modo === 'casa', conMapa = (o) => !o.dd && !o.sinV;
const min = (o) => Math.max(1, Math.round((o.tardeR ? 16 : 9) * (1 - o.av)));

/* ---------- El mapa ---------- */
function Mapa({ o, a, tapa }) {
  const r = useRef(), [z, sz] = useState([390, 600]), [m, sm] = useState([0, 0]), ini = useRef(null);
  useLayoutEffect(() => { const f = () => r.current && sz([r.current.clientWidth, r.current.clientHeight]); f(); const t = new ResizeObserver(f); t.observe(r.current); return () => t.disconnect(); }, []);
  const casa = casaDe(o), va = !casa && o.ubic === 'va', k = z[0] > 560 ? 11 : 5.8, libre = Math.max(160, z[1] - tapa), c = casa ? [60, 55] : va ? [69, 56] : [LOCAL[0], LOCAL[1] + 1];
  const x0 = c[0] - z[0] / k / 2 + m[0], y0 = c[1] - libre / k / 2 + m[1], P = ([x, y]) => ({ left: (x - x0) * k, top: (y - y0) * k });
  const carro = casa && o.paso === 2 ? enRuta(RUTA, o.av) : casa && o.paso === 3 ? [72, 69] : null, yo = va ? enRuta(VENGO, o.avy || 0) : null, falta = casa && o.sinAp && o.paso < 4 && !o.otra;
  const baja = (e) => { if (e.target.closest('button')) return; ini.current = [e.clientX, e.clientY, ...m]; e.currentTarget.setPointerCapture(e.pointerId); }, mueve = (e) => { const i = ini.current; i && sm([i[2] - (e.clientX - i[0]) / k, i[3] - (e.clientY - i[1]) / k]); }, fin = () => { ini.current = null; };
  const resto = (p) => { const d = (q, r) => Math.hypot(q[0] - r[0], q[1] - r[1]), i = VENGO.findIndex((q, n) => n && Math.abs(d(VENGO[n - 1], p) + d(p, q) - d(VENGO[n - 1], q)) < .01); return i < 1 ? VENGO : [p, ...VENGO.slice(i)]; };
  const linea = (R) => <polyline points={R.map((p) => p.join()).join(' ')} fill="none" stroke="#5F43EE" strokeWidth={7 / k} strokeLinejoin="round" strokeLinecap="round" />;
  return <div className="pvap" ref={r} onPointerDown={baja} onPointerMove={mueve} onPointerUp={fin} onPointerCancel={fin}>
    <svg viewBox={`${x0} ${y0} ${z[0] / k} ${z[1] / k}`} aria-hidden="true">{[-100, 0, 100].flatMap((x) => [-100, 0, 100].map((y) => <g key={x + ':' + y} transform={`translate(${x} ${y})`}>{CALLES}</g>))}{casa && o.paso === 2 && linea(RUTA)}{va && linea(resto(yo))}</svg>
    <span className="pvp" style={P(LOCAL)} role="img" aria-label={neg(o.neg).n}><Ic n="tienda" s={19} /></span>
    {casa && <span className="pvp" style={P(CASA)} role="img" aria-label="Tu casa"><Ic n="casa" s={19} /></span>}
    {falta && <button className="pvn" style={P([CASA[0], CASA[1] - 30 / k])} onClick={() => a.abre('indica', {})}>Falta el apartamento</button>}
    {carro && <span className={'pvp mo' + (o.sig ? ' vie' : '')} style={P(carro)} role="img" aria-label={`${quien(o)} va por aquí`}><Ic n="moto" s={20} /></span>}
    {yo && <><span className="pvp yo" style={P(yo)} role="img" aria-label="Tú" /><span className="pvn" style={P([yo[0], yo[1] - 20 / k])}><Ic n={o.pie ? 'yo' : 'carro'} s={17} />{`${o.pie ? 34 : Math.max(1, Math.round(14 * (1 - (o.avy || 0))))} min`}</span></>}
    {va && <div className="pvv" role="group" aria-label="Cómo vas">{[['En carro', 0], ['A pie', 1]].map(([t, v]) => <button key={t} className={!!o.pie === !!v ? 'si' : ''} aria-pressed={!!o.pie === !!v} onClick={() => pon(a, { pie: v })}>{t}</button>)}</div>}
    <button className="red pvc" style={{ bottom: tapa + 14 }} aria-label="Centrar el mapa" onClick={() => sm([0, 0])}><Ic n="cen" s={21} /></button></div>;
}

/* ---------- La hoja que se arrastra: dedo, teclado o botón ---------- */
function Lamina({ cab, children, alto, pos, spos }) {
  const r = useRef(), g = useRef(null), [dy, sdy] = useState(0), A = alts(alto), h = Math.max(A[0], Math.min(A[2], A[pos] - dy));
  const suelta = () => { const i = g.current; if (!i) return; g.current = null; if (Math.abs(dy) < 6) { sdy(0); return; } const j = A.reduce((b, x, q) => (Math.abs(x - h) < Math.abs(A[b] - h) ? q : b), 0); spos(j === pos && Math.abs(dy) > 46 ? Math.max(0, Math.min(2, pos + (dy < 0 ? 1 : -1))) : j); sdy(0); };
  return <section className={'pvh2' + (g.current ? ' ya' : '')} ref={r} style={{ '--h': h + 'px' }} aria-label="Tu pedido">
    <div className="pvt" onPointerDown={(e) => { if (ancho() || (e.target.closest('button') && !e.target.closest('.pvg'))) return; g.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => g.current && sdy(e.clientY - g.current)} onPointerUp={(e) => { const q = g.current && Math.abs(dy) < 6 && e.clientY - r.current.getBoundingClientRect().top < 34; suelta(); if (q) spos(pos === 2 ? 1 : pos + 1); }} onPointerCancel={suelta}>
      <button className="pvg" aria-label={pos === 2 ? 'Bajar la hoja' : 'Subir la hoja'} aria-expanded={pos === 2} onKeyDown={(e) => { const d = { ArrowUp: 1, ArrowDown: -1, Enter: pos === 2 ? -1 : 1, ' ': pos === 2 ? -1 : 1 }[e.key]; if (d) { e.preventDefault(); spos(Math.max(0, Math.min(2, pos + d))); } }}><i /></button>{cab}</div>
    <div className="pvx">{children}</div></section>;
}
const alts = (H) => [Math.min(150, H), Math.max(330, Math.round(H * 0.6)), H - 22];

/* ---------- Los pasos, con su icono y su hora ---------- */
const PASOS = { casa: [['reci', 'Enviado'], ['menu', 'Cocina'], ['moto', 'En camino'], ['casa', 'Tu casa']], rec: [['reci', 'Enviado'], ['menu', 'Cocina'], ['tienda', 'Listo'], ['bolsa', 'Recogido']] };
const HORAS = (o) => (casaDe(o) ? ['12:31 PM', '12:34 PM', '12:58 PM', o.tardeR ? '1:36 PM' : '1:10 PM'] : ['12:31 PM', '12:34 PM', '1:03 PM', '1:20 PM']);
function Linea({ o }) {
  const casa = casaDe(o), L = PASOS[casa ? 'casa' : 'rec'], e = casa ? (o.paso === 4 ? 4 : o.paso) : o.paso === 3 ? 2 : o.paso === 4 ? 4 : o.paso, H = HORAS(o);
  return <ol className="pvl">{L.map(([i, t], q) => { const ya = q < e || e === 4, aq = q === e && e < 4; return <li key={t} className={ya ? 'ya' : aq ? 'aq' : ''} aria-current={aq ? 'step' : undefined}><span className="ci"><Ic n={i} s={19} /></span>{q < 3 && <u><i style={{ width: q < e - 1 || e === 4 || (q === e - 1) ? '100%' : aq && (casa || q < 2) ? Math.max(6, (o.av || 0) * 100) + '%' : 0 }} /></u>}<b>{t === 'Tu casa' && N.paraQ(o) ? 'Su casa' : t}</b><small>{ya || aq ? (casa && q === 3 && o.paso === 3 ? 'Ya llegó' : H[q]) : ''}</small></li>; })}</ol>;
}

/* ---------- Cuando falla: qué pasó, el dinero, cuándo vuelve y por dónde seguir ---------- */
const CAE = (n) => ({ neg: ['Pedido cancelado', `${n.n} canceló tu pedido: se acabó un ingrediente.`], exp: ['No contestaron a tiempo', `${n.n} no aceptó tu pedido a tiempo.`], yo: ['Pedido cancelado', 'Lo cancelaste: iba muy tarde.'] });
const Cayo = ({ o, a }) => <><div className="caja pvm"><Ic n="ok" s={20} /><span><b>{o.cae === 'exp' ? 'No se cobró nada' : `Te devolvemos ${$$(o.k.total)}`}</b><small>{o.cae === 'exp' ? `Soltamos lo apartado en tu ${o.tar}.` : `Todo, a tu ${o.tar}. Llega en 3 a 5 días hábiles.`}</small></span></div><button className="gde pvj" onClick={() => a.ve('lista', { cat: 'comida' })}>Pedir en otro lugar</button></>;
const Demora = ({ o, a }) => <div className="caja prop"><p>{`Puedes seguir esperando o cancelarlo. Si cancelas, te devolvemos ${$$(o.k.total)} a tu ${o.tar}, en 3 a 5 días hábiles.`}</p><button className="gde" onClick={() => { pon(a, { demora: 0, tardeR: 1 }); a.avisa('Seguimos pendientes'); }}>Sigo esperando</button><button className="b2 anc" onClick={() => a.abre('dice', { t: '¿Cancelar el pedido?', x: '', l: [['Te devolvemos', $$(o.k.total)]], y: '', si: 'Sí, cancelar', no: 'No, volver', al: () => pon(a, { demora: 0, cae: 'yo' }) })}>Cancelar el pedido</button></div>;

/* ---------- Qué dice arriba ---------- */
function Cabeza({ o, a }) {
  const casa = casaDe(o), q = quien(o), n = neg(o.neg), P = N.paraQ(o); let t, pil, h, d = '';
  const ok = ['ok', 'A tiempo'], tar = ['av', 'Va con retraso'];
  if (o.ddf) { t = 'DoorDash no pudo entregarlo'; d = "To'Latino lo está revisando: si el problema no fue tuyo, te devolvemos lo que corresponda."; }
  else if (o.cae) { [t, d] = CAE(n)[o.cae]; }
  else if (o.demora) { t = 'Tu pedido se está tardando'; pil = tar; h = 'Era para la 1:10 PM'; d = `Ya le avisamos a ${n.n}.`; }
  else if (o.otraH) { t = 'El negocio propone otra hora'; d = casa ? 'Era para la 1:10 PM. Te lo llevan a la 1:35 PM.' : 'Era para la 1:05 PM. Está lista a la 1:25 PM.'; }
  else if (o.propone) { t = 'El negocio te contestó'; d = 'Míralo y decide. Todavía no se cobra nada.'; }
  else if (o.paso === 0) { t = 'Esperando que acepten'; d = 'Tienen 10 minutos. Si no contestan, no se cobra nada.'; }
  else if (o.paso === 1) { t = P ? 'Están preparando la comida' : 'Están preparando tu comida'; pil = o.tardeR ? tar : ok; h = casa ? (o.tardeR ? 'Ahora llega a la 1:36 PM' : 'Llega entre 1:10 y 1:25 PM') : 'Listo a la 1:05 PM'; }
  else if (casa && o.paso === 2) { t = `${q} va en camino`; pil = o.tardeR ? tar : ok; h = o.sig || !conMapa(o) ? 'Llega entre 1:10 y 1:25 PM' : `Llega en unos ${min(o)} min`; if (o.tardeR) d = 'Era entre 1:10 y 1:25 PM. Ahora, a la 1:36 PM.'; if (o.sig) d = `Última posición hace 4 min. Puede que ${q} no tenga señal. Se actualiza sola.`; }
  else if (casa && o.paso === 3) { t = P ? `${q} llegó donde ${P}` : `${q} llegó`; d = o.puerta ? 'Lo está dejando en la puerta.' : P ? `${P} le da el código y recibe la comida.` : 'Dale el código y recibe tu comida.'; }
  else if (!casa && o.paso === 3) { t = P ? 'El pedido está listo' : 'Tu pedido está listo'; pil = ['ok', 'Listo']; h = 'Desde la 1:03 PM'; }
  else { t = casa ? 'Entregado' : 'Recogido'; h = casa ? 'A la 1:10 PM' : 'A la 1:20 PM'; d = P ? `Lo recibió ${P}.` : 'Buen provecho.'; }
  const cer = casa && !o.puerta && !o.dd && (o.paso === 3 || (o.paso === 2 && conMapa(o) && !o.sig && !o.tardeR && min(o) <= 3));
  return <><div className="pvk"><h1>{t}</h1>{(pil || h) && <p>{pil && <span className={'pil ' + pil[0]}>{pil[1]}</span>}{h && <b>{h}</b>}</p>}{d && <p className="gris">{d}</p>}{o.red && <p className="err pvr">Sin conexión. Esto es de las 12:58 PM.<button className="lnk" onClick={() => { pon(a, { red: 0 }); a.avisa('Al día otra vez'); }}>Probar otra vez</button></p>}</div>{cer && <Codigo o={o} a={a} />}</>;
}
const Codigo = ({ o, a }) => <><div className="cod pvcod"><span>{N.paraQ(o) ? `Código para ${N.paraQ(o)}` : casaDe(o) ? 'Tu código para recibir' : 'Tu código para recoger'}</span><b>7306</b></div>{casaDe(o) && !N.paraQ(o) && <p className="gris leg">Dáselo cuando tengas tu pedido en la mano.</p>}<N.CodigoOtra a={a} o={o} /></>;

/* ---------- Quien lo lleva ---------- */
const PISTA = { nuevo: "Nuevo en To'Latino", si: '4.9, 312 entregas' };
function Lleva({ o, a }) {
  const n = neg(o.neg), q = quien(o), fin = o.paso === 4, cal = a.s.calR[o.num], tip = o.sumo || a.s.pd[o.num], conT = !o.dd && o.pago !== 'efec';
  return <div className="caja pvq"><div className="quien"><Img n={o.dd ? 'c-camila' : 'c-juan'} /><span><b>{q}</b>{!o.dd && <small>{o.nuevo ? PISTA.nuevo : <><Est s={14} /> {PISTA.si}</>}</small>}<small>{o.dd ? 'Lo lleva DoorDash. Toyota gris' : `Repartidor de ${n.n}`}</small></span></div>
    {o.dd ? (!fin && <div className="pvb dos2"><button className="b2" onClick={() => a.avisa('Se abre el mapa de DoorDash')}><Ic n="mapa" s={19} />Ver el mapa</button><button className="b2" onClick={() => a.avisa('Se abre el enlace de DoorDash')}><Ic n="msj" s={19} />Contactar</button></div>) : o.paso < 2 ? <p className="gris leg">{`${q} te lo lleva cuando esté listo.`}</p> : <div className={'pvb' + (conT && !fin ? '' : conT ? ' cua' : ' dos2')}>{conT && <button className="b2" onClick={() => (fin ? a.abre('calr', { o }) : a.abre('sumap', { o }))} disabled={fin && !!tip}>{!tip && <Ic n="efec" s={19} />}{tip ? `Sumaste ${$(tip.c)}` : 'Propina'}</button>}<button className="b2" onClick={() => a.avisa(`Llamando a ${q}`)}><Ic n="tel" s={19} />Llamar</button><button className="b2" onClick={() => a.ve('chat', { id: n.id, q })}><Ic n="msj" s={19} />Escribir</button>{fin && conT && <button className="b2" disabled={!!cal} onClick={() => a.abre('calr', { o })}><Ic n="estr" s={19} />{cal ? `Le pusiste ${cal.n}` : 'Calificar'}</button>}</div>}</div>;
}
/* Propina mientras viene: se apunta y se cobra al entregar */
const Sumas = ({ v, sv, a, nota }) => <div className="props" role="group" aria-label="Propina">{[100, 200, 500].map((c) => <button key={c} className={v === c ? 'si' : ''} aria-pressed={v === c} onClick={() => sv(v === c ? 0 : c)}>{`+${$(c)}`}</button>)}<button className={v && ![100, 200, 500].includes(v) ? 'si' : ''} onClick={() => a.abre('propina', { min: 100, luego: sv, nota })}>Otra{!!v && ![100, 200, 500].includes(v) && <small>{$$(v)}</small>}</button></div>;
export function SumaP({ a, d, cerrar }) {
  const o = a.s.pedido || d.o, q = quien(o), [v, sv] = useState(o.sumo ? o.sumo.c : 0), t = a.s.tars[a.s.tar], nota = `Toda es para ${q}: el negocio se la paga.`;
  return <Hoja t={`Propina para ${q}`} cerrar={cerrar} pie={<>{o.sumo && <button className="b2" onClick={() => { pon(a, { sumo: null }); cerrar(); a.avisa('Quitada. No se cobra'); }}>Quitar</button>}<button className="gde" disabled={!v} onClick={() => { pon(a, { sumo: { c: v, tar: marca(t) } }); cerrar(); a.avisa(`Sumaste ${$$(v)} para ${q}`); }}>{v ? `Sumar ${$$(v)}` : 'Escoge cuánto'}</button></>}>
    <p className="pcam">{o.k.prop ? `Ya dejaste ${$$(o.k.prop)} al pedir. Puedes sumar. ` : ''}{nota}</p><Sumas v={v} sv={sv} a={a} nota={nota} /><p className="gris leg">{`Se cobra a tu ${marca(t)} cuando te lo entregue, aparte del pedido. Si no llega, no se cobra.`}</p></Hoja>;
}
/* Apartamento e indicaciones, mientras viene */
export function IndicaH({ a, cerrar }) {
  const o = a.s.pedido, q = quien(o), d = o.dir || {}, [ap, sa] = useState(o.sinAp ? '' : d.ap || ''), [x, sx] = useState(o.ind ?? d.n ?? ''), [pu, sp] = useState(!!o.puerta), noP = o.pago === 'efec' ? 'En efectivo se entrega en la mano.' : o.alc ? 'Con alcohol se entrega en la mano.' : '', mal = /\d{3}\D?\d{3}\D?\d{4}|@|https?:|www/i.test(x);
  return <Hoja t="Para encontrarte" cerrar={cerrar} pie={<button className="gde" disabled={mal} onClick={() => { pon(a, { sinAp: o.sinAp && !ap.trim() ? 1 : 0, dir: { ...d, ap: ap.trim().replace(/^(?=\w{1,4}$)/, 'Apt ') }, ind: x.trim(), puerta: pu }); cerrar(); a.avisa(o.paso === 2 ? `${q} ya lo ve` : 'Guardado'); }}>Guardar</button>}>
    <p className="pcam"><b>{d.c}</b></p><label className="campo"><b>Apartamento<em className="ln"> si tiene</em></b><input value={ap} maxLength="20" autoComplete="off" onChange={(e) => sa(e.target.value)} placeholder="Apt 2" /></label>
    <label className="campo"><b>Indicaciones<em className="ln"> si quieres</em></b><input value={x} maxLength="120" autoComplete="off" onChange={(e) => sx(e.target.value)} placeholder="El timbre no sirve. Toca la puerta." /></label>{mal && <p className="err">Sin teléfonos ni enlaces.</p>}
    <div className="opps pvo" role="group" aria-label="Cómo te lo entregan">{[['En la mano', false], ['En la puerta', true]].map(([t, v]) => <button key={t} className={'opp' + (pu === v ? ' si' : '')} aria-pressed={pu === v} disabled={v && !!noP} onClick={() => sp(v)}>{t}</button>)}</div>{noP && <p className="gris baj">{noP}</p>}
    <p className="gris leg">{`${o.paso >= 2 ? q : 'Quien lo lleva'} ve tu nombre, tu dirección, estas indicaciones y lo que pediste. Tu teléfono no.`}</p></Hoja>;
}
const FotoB = ({ o, a }) => <button className="caja pvf" onClick={() => a.abre('fotob', { o })}><Img n={o.paso === 4 ? 'entrega' : 'bolsaf'} /><span><b>{o.paso === 4 ? 'Lo dejó en tu puerta' : `${quien(o)} recogió tu pedido`}</b><small>{o.paso === 4 ? `Si no lo encuentras, escríbele a ${quien(o)} o toca Ayuda.` : 'A las 12:58 PM'}</small></span></button>;
export const FotoBH = ({ d, cerrar }) => { const f = d.o.paso === 4; return <Hoja t={f ? 'Foto de la entrega' : 'Foto al recoger'} cerrar={cerrar}><Img n={f ? 'entrega' : 'bolsaf'} className="pgr" /><p className="pcam">{f ? 'Hoy, 1:10 PM' : 'Hoy, 12:58 PM'}</p></Hoja>; };

/* ---------- Recoger ---------- */
function Recoge({ o, a }) {
  const n = neg(o.neg), P = N.paraQ(o), listo = o.paso === 3, u = o.ubic || '', [x, sx] = useState(''), mal = /\d{3}\D?\d{3}\D?\d{4}|@|https?:|www/i.test(x);
  const llega = () => { pon(a, { llegue: 1, ubic: u === 'va' ? 'fin' : u }); a.avisa(`Le avisamos a ${n.n}`); }, ense = <button className={listo && !P ? 'gde pvj' : 'b2 anc'} onClick={() => a.abre('ensena', {})}>{P ? 'Ver lo que se enseña' : 'Enseñar al personal'}</button>;
  return <>{!P && !o.llegue && u === '' && <div className="caja pvu"><div><Img n="k-pin" /><span><b>Avisa que vas llegando</b><small>{`${n.n} solo ve en cuántos minutos llegas. Se corta al recoger.`}</small></span></div><div><button className="b2" onClick={() => pon(a, { ubic: 'luego' })}>Ahora no</button><button className="b2 pvsi" onClick={() => a.abre('permiso', {})}>Compartir mientras voy</button></div></div>}
    {!o.llegue && u === 'va' && <div className="caja pvs"><span><b>{`Ven que llegas en unos ${o.pie ? 34 : Math.max(1, Math.round(14 * (1 - (o.avy || 0))))} min`}</b><small>{o.web ? 'Deja esta pantalla abierta. Si la cierras, se para.' : 'Con el teléfono bloqueado se para.'}</small></span><button className="b2" onClick={() => { pon(a, { ubic: 'luego' }); a.avisa('Ya no compartes tu ubicación'); }}>Parar</button></div>}
    {!o.llegue && u === 'no' && <div className="caja pvs"><span><b>Tu teléfono no dio permiso</b><small>No hace falta. Cuando llegues, toca «Ya llegué».</small></span><button className="b2" onClick={() => a.avisa('Se abren los ajustes de tu teléfono')}>Ajustes</button></div>}
    {!o.llegue && u === 'para' && <div className="caja pvs"><span><b>Dejaste de compartir a la 1:09 PM</b><small>Se paró al cerrar la pantalla. Cuando llegues, toca «Ya llegué».</small></span><button className="b2" onClick={() => pon(a, { ubic: 'va' })}>Seguir</button></div>}
    {!!o.llegue && <div className="caja pvy"><p><Ic n="ok" s={20} /><b>{listo ? 'Ya saben que estás aquí' : 'Ya saben que estás aquí. Todavía lo preparan'}</b></p>{o.donde ? <p className="gris">{`«${o.donde}»`} <button className="lnk" onClick={() => { sx(o.donde); pon(a, { donde: '' }); }}>Cambiar</button></p> : <><label className="campo"><b>Dónde estás<em className="ln"> si quieres</em></b><span className="fcom"><input value={x} maxLength="60" autoComplete="off" onChange={(e) => sx(e.target.value)} placeholder="Carro gris, lugar 3" /><button className="b1" disabled={x.trim().length < 3 || mal} onClick={() => { pon(a, { donde: x.trim() }); a.avisa('Ya lo ven'); }}>Decirles</button></span></label>{mal && <p className="err">Sin teléfonos ni enlaces.</p>}</>}</div>}
    {(listo || o.llegue) && <Codigo o={o} a={a} />}
    {ense}{listo && <button className={P ? 'gde pvj' : 'b2 anc'} onClick={() => a.abre('dice', { t: P ? `¿${P} ya lo tiene?` : '¿Ya lo tienes?', x: 'El pedido se cierra como recogido.', si: P ? 'Sí, ya lo tiene' : 'Sí, ya lo tengo', no: 'Todavía no', al: () => a.entrega() })}>{P ? `${P} ya lo recogió` : 'Ya lo recogí'}</button>}{!P && !o.llegue && <button className="b2 anc" onClick={llega}>Ya llegué</button>}{!P && !o.llegue && u === 'luego' && <button className="lnk pvlu" onClick={() => a.abre('permiso', {})}>Compartir mi ubicación mientras voy</button>}
    <div className="caja pvi"><div className="quien"><Img n={n.f} /><span><b>{n.n}</b><small>{`${n.dir}, Hazleton`}</small></span></div>{!o.sinN && <p className="pvin"><b>Para recoger</b>Entra por la puerta de la Wyoming y pregunta en la caja.</p>}<button className="b2 anc" onClick={() => a.avisa('Se abre el mapa de tu teléfono')}><Ic n="giro" s={18} />Cómo llegar</button></div></>;
}
export function PermisoH({ a, cerrar }) {
  const di = (x) => { pon(a, { ubic: x, avy: 0 }); cerrar(); };
  return <Hoja t="Tu ubicación" cerrar={() => di('luego')} pie={<><button className="b2" onClick={() => di('no')}>No permitir</button><button className="gde" onClick={() => di('va')}>Permitir</button></>}><div className="listo"><span className="cand"><Ic n="pin" s={38} /></span><h2>Solo mientras vas</h2><p className="gris">Aquí sale la pregunta de tu teléfono. Puedes parar cuando quieras.</p></div></Hoja>;
}
export function EnsenaH({ a, cerrar }) {
  const o = a.s.pedido, P = o.otra && o.otra.n;
  return <Hoja t={neg(o.neg).n} cerrar={cerrar} pie={<button className="gde" onClick={cerrar}>Cerrar</button>}><div className="pve"><h2>{P || 'Laura G.'}</h2><div className="pve2"><div><small>Pedido</small><b>{o.num}</b></div><div><small>Código</small><b>7306</b></div></div><ul>{o.c.map((q, i) => <li key={i}><b>{q.q}</b><span>{q.p.n}{q.ex.length > 0 && <small>{q.ex.join(', ')}</small>}</span></li>)}</ul></div></Hoja>;
}

/* ---------- Calificar: primero quien lo llevó, después el negocio ---------- */
const BIEN = ['Amable', 'Rápido', 'Siguió mis indicaciones', 'Lo cuidó bien'], MAL = ['Tardó', 'No siguió mis indicaciones', 'No encontró la casa', 'El trato', 'Llegó maltratado'];
export function CalR({ a, d, cerrar }) {
  const o = a.s.pedido || d.o, s = a.s, q = quien(o), n = neg(o.neg), rep = casaDe(o) && !o.dd, tar = s.tars[s.tar], ya = s.calR[o.num], tip = o.sumo || s.pd[o.num], [v, sv] = useState(ya ? ya.n : 0), [m, sm] = useState([]), [c, sc] = useState(0), [p, sp] = useState(rep && !(ya && tip) ? 0 : 1), [va, sva] = useState(0), [mal, sma] = useState('');
  const conT = o.pago !== 'efec' && !o.dd, nota = `Toda es para ${q}: el negocio se la paga.`, sigue = () => { a.p((x) => ({ calR: v ? { ...x.calR, [o.num]: { n: v, m } } : x.calR, ...(c ? { pd: { ...x.pd, [o.num]: { c, tar: marca(tar) } } } : {}) })); sva(0); sp(1); };
  const manda = () => { if (!c) return sigue(); sma(''); sva(1); setTimeout(() => { if (tar.n === '0002') { sva(0); return sma('Tu banco no dejó cobrar la propina. No se cobró nada: prueba con otra tarjeta.'); } sigue(); }, 900); };
  if (p) return <Hoja t={n.n} cerrar={cerrar}>{rep && (v > 0 || c > 0) && <p className="pvgr"><Ic n="ok" s={19} />{[v > 0 && `Le pusiste ${v} a ${q}`, c > 0 && `${$$(c)} de propina`].filter(Boolean).join('. ')}</p>}{!rep && conT && !tip && <div className="pvtip"><h2>¿Quieres dejar propina?</h2><p className="gris">{`Es para ${n.n}, entera.`}</p><Sumas v={c} sv={sc} a={a} nota={`Es para ${n.n}, entera.`} />{!!c && <button className="gde" onClick={() => { a.p((x) => ({ pd: { ...x.pd, [o.num]: { c, tar: marca(tar) } } })); a.avisa(`Propina de ${$$(c)} enviada`); }}>{`Dejar ${$$(c)}`}</button>}</div>}<Calif a={a} n={n} o={o} /></Hoja>;
  return <Hoja t="Tu entrega" cerrar={cerrar} pie={<><button className="b2" onClick={cerrar}>Ahora no</button><button className="gde" disabled={(!v && !c) || !!va || !!mal} onClick={manda}>{va ? 'Enviando' : c ? `Enviar, con ${$$(c)}` : 'Enviar'}</button></>}>
    <div className="pvr2"><Img n="c-juan" /><h2>{`¿Cómo estuvo tu repartidor, ${q}?`}</h2><div className="ests">{[1, 2, 3, 4, 5].map((x) => <button key={x} className={v >= x ? 'si' : ''} aria-label={x + ' de 5'} aria-pressed={v === x} disabled={!!ya} onClick={() => { if ((x > 3) !== (v > 3)) sm([]); sv(x); }}><Est s={38} /></button>)}</div></div>
    {v > 0 && !ya && <><div className="opps cen">{(v > 3 ? BIEN : MAL).map((x) => <button key={x} className={'opp' + (m.includes(x) ? ' si' : '')} aria-pressed={m.includes(x)} onClick={() => sm(m.includes(x) ? m.filter((y) => y !== x) : [...m, x])}>{x}</button>)}</div><p className="gris leg pvce">{`Lo ven ${n.n} y To'Latino. ${q} solo ve su promedio, no quién lo puso.`}</p></>}
    {conT && (tip ? <p className="gris leg pvce">{`Ya sumaste ${$$(tip.c)}. Es una por pedido.`}</p> : <div className="pvtip"><h3>{`¿Algo más para ${q}?`}</h3><p className="gris">{o.k.prop ? `Ya dejaste ${$$(o.k.prop)}. ` : ''}{nota}</p><Sumas v={c} sv={(x) => { sma(''); sc(x); }} a={a} nota={nota} />{!!c && <div className="gru"><Fp i="tarj" t={marca(tar)} d={mal ? <span className="err">{mal}</span> : 'Se cobra ahora, aparte del pedido'} der={<span className="b2">Cambiar</span>} al={() => { sma(''); a.abre('tarjetas', { solo: 1 }); }} /></div>}</div>)}</Hoja>;
}

/* ---------- Lo que pidió ---------- */
function Detalle({ a, o }) {
  const n = neg(o.neg), casa = casaDe(o), p = o.paso, [ab, sa] = useState(false), pl = o.c.reduce((x, y) => x + y.q, 0), fin = p === 4, d = o.dir || {}, est = o.cae ? (o.cae === 'exp' ? 'No se cobró nada.' : 'Devuelto.') : o.pago === 'efec' ? (fin ? 'Pagado en efectivo.' : `Pagas en efectivo al ${casa ? 'recibir' : 'recoger'}.`) : p ? `Cobrado a tu ${o.tar}.` : `Apartado en tu ${o.tar}. Se cobra cuando acepten.`;
  const dir = [d.c, d.ap].filter(Boolean).join(', ');
  return <div className="gru acc pvd">{casa && !fin && !o.dd && !o.cae && <Fp i="pin" t={dir} d={[o.puerta ? 'En la puerta' : 'En la mano', o.ind ?? d.n].filter(Boolean).join('. ')} der={<span className="lnk">Cambiar</span>} al={() => a.abre('indica', {})} />}{casa && !fin && o.dd && <Fp i="pin" t={dir} d={o.puerta ? 'En la puerta' : 'En la mano'} der={null} al={() => {}} />}
    <button className="fcon" aria-expanded={ab} onClick={() => sa(!ab)}><span className="cir"><Ic n="bolsa" /></span><span><b>Tu pedido</b><small>{`${pl === 1 ? '1 plato' : `${pl} platos`}, ${$$(o.k.total)}`}</small></span><span className={'pvab' + (ab ? ' si' : '')}><Ic n="abajo" s={20} /></span></button>
    {ab && <div className="pvde"><N.Lineas c={o.c} largo />{o.alergia && <p className="gris leg">{`Alergia: ${o.alergia.c.concat(o.alergia.t || []).join(', ')}`}</p>}<div className="kvl" /><Totales k={o.k} casa={casa} />{o.sumo && !fin && <div className="kv"><span>Propina que sumaste<small>Se cobra al entregar</small></span><b>{$$(o.sumo.c)}</b></div>}<N.TrasPropina a={a} o={o} /><p className="gris leg">{est}</p></div>}
    {p > 0 && <Fp i="reci" t="Ver recibo" al={() => a.abre('recibo', { o })} />}<Fp i="msj" t={`Escribir a ${n.n}`} al={() => a.ve('chat', { id: n.id })} /><Fp i="tel" t={`Llamar a ${n.n}`} al={() => a.avisa('Llamando a ' + n.n)} />{p < 4 && !o.ddf && !o.cae && !o.demora && <Fp i="x" t="Cancelar pedido" d={p ? '' : 'Gratis hasta que acepten'} al={() => a.abre('cancelar', { o })} />}</div>;
}
const Propone = ({ o, a, n }) => <div className="caja prop"><div className="quien"><Img n={DET[n.id].dueno ? DET[n.id].dueno[1] : n.f} /><span><b>{n.n}</b><small>Sobre tu alergia</small></span></div><p>«Sí se puede. Lo hago aparte, con aceite nuevo. Tarda 10 minutos más.»</p><button className="gde" onClick={() => pon(a, { propone: 0, visto: 1, paso: 1, av: 0 })}>Está bien, sigue</button><button className="b2 anc" onClick={() => a.abre('cancelar', { o })}>No, cancelar gratis</button></div>;
const OtraHora = ({ o, a }) => <div className="caja prop"><button className="gde" onClick={() => { pon(a, { otraH: 0, tardeR: casaDe(o) ? 1 : 0 }); a.avisa(casaDe(o) ? 'Quedaron para la 1:35 PM' : 'Quedaron para la 1:25 PM'); }}>Me sirve</button><button className="b2 anc" onClick={() => a.abre('cancelar', { o: { ...o, e: 'tarde' } })}>Cancelar y que me devuelvan todo</button><p className="gris leg">Si no contestas, seguimos pendientes y te avisamos.</p></div>;

/* ---------- La pantalla ---------- */
export function Vivo({ a }) {
  const o = a.s.pedido, [pos, spos] = useState(o && o.pos !== undefined ? o.pos : 1), r = useRef(), [H, sH] = useState(600), [A, sA] = useState(0);
  useLayoutEffect(() => { if (!r.current) return; const f = () => { sA(ancho()); r.current && sH(r.current.clientHeight); }; f(); const t = new ResizeObserver(f); t.observe(r.current); return () => t.disconnect(); }, [!o]);
  const va = o && o.ubic === 'va' && !o.fijo; useEffect(() => { if (!va) return; const t = setInterval(() => pon(a, (z) => ({ avy: Math.min(0.95, (z.avy || 0) + 0.02) })), 400); return () => clearInterval(t); }, [va]);
  const fin = o && o.paso === 4 && !o.vio; useEffect(() => { if (!fin) return; const t = setTimeout(() => { pon(a, { vio: 1 }); a.abre('calr', { o }); }, 900); return () => clearTimeout(t); }, [fin]);
  if (!o) return <div className="pag"><Ata a={a} t="Pedido" /><div className="nada"><Img n="k-pedidos" /><h2>No tienes un pedido en camino</h2><button className="gde" onClick={() => a.ve('cu', { p: 'pedidos' })}>Ver mis pedidos</button></div></div>;
  const n = neg(o.neg), casa = casaDe(o), rep = casa && (o.paso >= 2 || o.rep) && !o.ddf && !o.cae, mapa = conMapa(o), tapa = A ? 0 : alts(H)[Math.min(pos, 1)], img = o.ddf || o.cae || o.demora ? 'z-hora' : o.paso === 0 || o.propone || o.otraH ? 'z-hora' : o.paso === 1 ? 'z-chef' : o.paso === 2 ? 'z-moto' : 'z-llego';
  return <div className="pvpag"><Ata a={{ atras: () => a.atras() }} t={`Pedido ${o.num}`}>{(o.paso > 0 || o.ddf) && o.cae !== 'exp' && <button className="lnk" onClick={() => ayudame(a, o.num)}>{a.s.ayudas[o.num] ? 'Mi ayuda' : 'Ayuda'}</button>}</Ata>
    <div className="pvz" ref={r}>{mapa ? <Mapa o={o} a={a} tapa={tapa} /> : <div className="pvap pvil" style={{ paddingBottom: tapa }}><Img n={img} /></div>}
      <Lamina alto={H} pos={pos} spos={spos} cab={<Cabeza o={o} a={a} />}>
        {!o.ddf && !o.propone && !o.otraH && !o.cae && <Linea o={o} />}{!!o.cae && <Cayo o={o} a={a} />}{!!o.demora && <Demora o={o} a={a} />}{!!o.propone && <Propone o={o} a={a} n={n} />}{!!o.otraH && <OtraHora o={o} a={a} />}
        {casa && !o.puerta && !o.dd && o.paso === 2 && !(mapa && !o.sig && !o.tardeR && min(o) <= 3) && <Codigo o={o} a={a} />}
        {casa && o.paso === 3 && <button className="gde pvj" onClick={() => a.entrega()}>{N.paraQ(o) ? `${N.paraQ(o)} ya lo tiene` : 'Ya lo tengo'}</button>}
        {!!o.alc && o.paso > 0 && o.paso < 4 && <p className="caja pval"><Ic n="ale" s={20} />{casa ? `Lleva alcohol. Ten tu identificación a mano: sin ella ${o.paso > 1 ? quien(o) : 'quien lo lleva'} no lo puede entregar.` : 'Lleva alcohol. Trae tu identificación.'}</p>}
        {!casa && (o.paso === 1 || o.paso === 3) && !o.otraH && <Recoge o={o} a={a} />}
        {o.paso === 4 && casa && o.puerta && !o.dd && <FotoB o={o} a={a} />}{rep && <Lleva o={o} a={a} />}{rep && o.paso < 4 && !o.dd && o.paso >= 2 && <FotoB o={o} a={a} />}
        {o.paso === 4 && (!casa || o.dd || o.pago === 'efec') && !a.s.resen[o.num] && <button className="b2 anc" onClick={() => a.abre('calr', { o })}><Ic n="estr" s={19} />{casa && !o.dd ? 'Calificar' : `Calificar a ${n.n}`}</button>}{o.paso === 4 && <button className="b2 anc" onClick={() => a.otra(o)}>Volver a pedir</button>}
        <N.LineaOtra o={o} /><Detalle a={a} o={o} /></Lamina></div></div>;
}

/* ---------- La lista, y el panel del negocio dentro del mismo dibujo ---------- */
export function PanelP({ a }) {
  const f = useRef();
  useEffect(() => { const o = (e) => { if (!f.current || e.source !== f.current.contentWindow) return; if (e.data === 'panel-lista') { a.atras(); try { history.replaceState(null, '', '#lista'); } catch {} } if (e.data === 'panel-listo') f.current.contentWindow.postMessage({ caso: a.r.pan, idi: a.s.idioma }, '*'); if (e.data && e.data.panelIdi) a.p({ idioma: e.data.panelIdi }); }; addEventListener('message', o); document.body.style.overflow = 'hidden'; return () => { removeEventListener('message', o); document.body.style.overflow = ''; }; }, []);
  return <iframe ref={f} className="pvpan" src="negocio/index.html" title="Panel del negocio" />;
}
export function Guia({ a }) {
  return <div className="pag pgui"><h1>Tu pedido, en camino y al recoger</h1><p className="gris">Toca una para verla. Dentro todo se puede tocar: sube la hoja, prueba y vuelve.</p>{a.casos.map((g) => <section key={g.t}>{g.p && <h2 className="pvgu">{g.p}</h2>}<h2>{g.t}</h2>{g.l.map((c) => <Fp key={c.id} k="simple" i={g.i} t={c.t} d={c.d} al={() => a.caso(c)} />)}</section>)}</div>;
}
