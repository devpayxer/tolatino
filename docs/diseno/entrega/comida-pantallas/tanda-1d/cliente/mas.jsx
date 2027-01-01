/* Comida, tanda 1d, cliente: lo que faltaba antes de abrir (C-5, 9, 11, 21, 48, 55, 63, 64, 66, 95, 96, 97, 112, 115 y C-22).
   Todo va dentro de pantallas ya aprobadas y con sus mismas piezas. */
import React, { useState, useEffect, useRef } from 'react';
import { Ic, Img, Hoja, $, $$, neg, subt, Fila, Sec, Plato } from './app.jsx';
import { Fp, FormTar, lee, marca, cuentas } from './pago.jsx';
import { Marco, Gr, Vac } from './cuenta.jsx';
import { Linea, quien } from './camino.jsx';
import { NEG } from './datos.js';
import * as N from './nuevas.jsx';

const pon = (a, x) => a.p((z) => ({ pedido: { ...z.pedido, ...(typeof x === 'function' ? x(z.pedido) : x) } }));
const IVA = (c) => Math.round(c * 1.06), DIG = (x, n) => x.replace(/\D/g, '').slice(0, n);
export const INI1 = { cups: null, acaba: 'igual', cont: 'todo', oye: 0, cartas: {} };

/* ---------- Pedir otra vez, en la lista de Comida (C-11) ---------- */
export function OtraVez({ a }) {
  const v = new Set(), l = a.s.yo ? a.s.hist.filter((o) => o.e === 'listo' && neg(o.neg).cat === 'comida' && !v.has(o.neg) && v.add(o.neg)) : [];
  if (!l.length) return null;
  return <Sec t="Pide otra vez" ver={() => a.ve('cu', { p: 'pedidos' })}><div className="riel">{l.map((o) => { const n = neg(o.neg), L = o.rep ? o.rep.l : o.c, r = L.reduce((x, y) => x + y.q, 0) - L[0].q; return <button key={o.num} className="camh" onClick={() => N.repite(a, { ...o, rep: o.rep || (n.ab ? undefined : { l: o.c, cam: [], cer: 1 }) })}><Img n={L[0].p.f} /><span><b>{n.n}</b><small>{`${L[0].q > 1 ? `${L[0].q} ` : ''}${L[0].p.n}${r ? ` y ${r} más` : ''}`}</small><small className={n.ab ? '' : 'mdav'}>{n.ab ? $$(subt(L)) : n.h}</small></span></button>; })}</div></Sec>;
}

/* ---------- Se piden juntos (C-112) ---------- */
const CON = { sabor: ['maduros', 'tostones', 'morir', 'limonada', 'moro'], lucho: ['tostones', 'limonada'], jugos: [] };
export function Juntos({ a, n }) {
  const ya = a.s.carro.map((x) => x.p.id), l = (CON[n.id] || []).filter((x) => !ya.includes(x)).map((x) => n.menu.find((m) => m.id === x)).filter((p) => p && !p.ago && !p.alc).slice(0, 3);
  if (!l.length || a.s.sinJ) return null;
  const mete = (p) => { if (p.o && p.o.some((g) => g.uno)) return a.abre('platoj', { p }); a.agrega(n.id, { p, q: 1, u: p.p, ex: [], nota: '' }); a.avisa(`${p.n}, agregado`); };
  return <section className="mdj"><h3>Se piden juntos</h3><div className="riel">{l.map((p) => <button key={p.id} className="camh" onClick={() => mete(p)}><Img n={p.f} /><span><b>{p.n}</b><small>{$$(p.p)}</small></span><span className="red gr"><Ic n="mas" s={20} /></span></button>)}</div></section>;
}
export const PlatoJ = ({ a, d, cerrar }) => <Plato n={neg(a.s.neg)} p={d.p} a={a} cerrar={cerrar} />;

/* ---------- Tipo de lugar, edificio y código del portón (C-9) ---------- */
export const faltaAp = (d) => d && d.lug === 'apto' && !(d.ap || '').trim() && !d.sinNum;
const QUIENCOD = 'Solo lo ve quien te lo lleva, mientras te lo lleva.';
export const Codigo = ({ v, al }) => <label className="campo"><b>Código del portón o la entrada<em className="ln"> si tiene</em></b><input value={v || ''} maxLength="20" autoComplete="off" onChange={(e) => al(e.target.value)} placeholder="#4410" /><small className="gris">{QUIENCOD}</small></label>;
export function Lugar({ f, sf, ve }) {
  const l = f.lug || 'casa';
  return <><h3 className="mdh">¿Qué lugar es?</h3><div className="opps" role="group" aria-label="Qué lugar es">{[['casa', 'Casa sola'], ['apto', 'Apartamento'], ['ofi', 'Oficina'], ['otro', 'Otro']].map(([k, t]) => <button key={k} className={'opp' + (l === k ? ' si' : '')} aria-pressed={l === k} onClick={() => sf({ ...f, lug: k, sinNum: 0 })}>{t}</button>)}</div>
    {!!ve && faltaAp(f) && <div className="caja mdf"><p className="err">Falta el número de apartamento. Sin él, quien te lo lleva no sabe dónde tocar.</p><button className="lnk" onClick={() => sf({ ...f, sinNum: 1 })}>No tiene número</button></div>}{!!f.sinNum && l === 'apto' && <p className="gris baj">Sin número de apartamento. Cuéntalo en la nota.</p>}
    {(l === 'apto' || l === 'ofi') && <label className="campo"><b>Edificio o entrada<em className="ln"> si tiene</em></b><input value={f.ed || ''} maxLength="40" autoComplete="off" onChange={(e) => sf({ ...f, ed: e.target.value })} placeholder="Edificio B, entrada de atrás" /></label>}
    <Codigo v={f.cod} al={(x) => sf({ ...f, cod: x })} /></>;
}
export const AvisoAp = ({ a, dir }) => (!faltaAp(dir) ? null : <div className="caja mdf"><p className="err">Falta el número de apartamento.</p><div className="opps"><button className="b2" onClick={() => a.abre('dire', { i: a.s.dir, ve: 1 })}>Ponerlo</button><button className="lnk" onClick={() => a.p((x) => ({ dirs: x.dirs.map((y, i) => (i === x.dir ? { ...y, sinNum: 1 } : y)) }))}>No tiene número</button></div></div>);

/* ---------- Si algo se acaba (C-21) ---------- */
const ACA = { igual: ['Uno parecido, con mi OK', 'Te lo proponen por aquí y tú decides'], llama: ['Llámame', 'Hablan contigo antes de cambiar algo'], no: ['No lo cambien', 'Se quita y no se cobra'] };
export const FilaAcaba = ({ a }) => <Fp i="giro" t="Si algo se acaba" d={ACA[a.s.acaba][0]} al={() => a.abre('acaba', {})} />;
export function AcabaH({ a, cerrar }) {
  const [v, sv] = useState(a.s.acaba), l = Object.keys(ACA).filter((k) => k !== 'llama' || a.s.cont !== 'msj');
  return <Hoja t="Si algo se acaba" cerrar={cerrar} pie={<button className="gde" onClick={() => { a.p({ acaba: v }); cerrar(); }}>Guardar</button>}>{l.map((k) => <label key={k} className="opc gdo"><input type="radio" name="aca" checked={v === k} onChange={() => sv(k)} /><span><b>{ACA[k][0]}</b><small>{ACA[k][1]}</small></span></label>)}<p className="gris baj">Nunca pagas más de lo que pediste. Si no contestas en 10 minutos, se quita y te lo devuelven.</p></Hoja>;
}

/* ---------- Mis cupones (C-48) ---------- */
export const CUP0 = [{ c: 'BARRIO5', neg: 'sabor', v: 500, min: 1500, ven: 'Vence hoy a las 3:00 PM' }, { c: 'SABOR8', neg: 'sabor', v: 800, min: 4000, ven: 'Vence el domingo 3' }, { c: 'POLLO3', neg: 'lucho', v: 300, min: 2000, ven: 'Vence mañana a las 12:30 PM' }, { c: 'JUGO2', neg: 'jugos', v: 200, min: 1000, ya: 'Usado el 20 de diciembre' }, { c: 'FRIO5', neg: 'sabor', v: 500, min: 2000, ya: 'Venció el 12 de diciembre' }];
const LOC = [{ c: 'TL-4137', id: 'cafe', t: 'Café gratis con tu desayuno' }];
const cups = (s) => s.cups || CUP0, el = (s) => cups(s).find((x) => x.c === s.cupon), sirve = (s, x) => (x.ya ? x.ya : x.sig ? 'Solo para quien sigue al negocio' : subt(s.carro) < x.min ? `Te faltan ${$$(x.min - subt(s.carro))}` : '');
export const rebaja = (s) => { const x = el(s); return x && x.neg === s.neg && !sirve(s, x) ? Math.min(x.v, subt(s.carro)) : 0; };
const aqui = (s) => cups(s).filter((x) => x.neg === s.neg && !x.ya);
export function FilaCupon({ a }) {
  const s = a.s, x = el(s), no = x && sirve(s, x), hay = aqui(s).filter((y) => !sirve(s, y)).length;
  return <Fp i="cup" t={x ? `${x.c}, ${$(x.v)} menos` : 'Agregar un cupón'} d={x ? (no ? <span className="err">{`${no}. Ahora no baja nada.`}</span> : 'Aplicado') : hay ? (hay === 1 ? 'Tienes 1 para este pedido' : `Tienes ${hay} para este pedido`) : ''} der={x ? <span className="b2">Quitar</span> : undefined} al={() => (x ? a.p({ cupon: 0 }) : a.abre('cupon', {}))} />;
}
export function CuponH({ a, cerrar }) {
  const s = a.s, [c, sc] = useState(''), [e, se] = useState(''), l = aqui(s), usa = (x) => { a.p({ cupon: x.c }); cerrar(); a.avisa(`Cupón aplicado: ${$(x.v)} menos`); };
  const prueba = () => { const t = c.trim(), x = cups(s).find((y) => y.c === t), y = x && (x.neg !== s.neg ? `Ese cupón es de ${neg(x.neg).n}.` : sirve(s, x)); if (!x) return se('Ese código no existe o ya venció.'); if (y) return se(y.replace(/\.?$/, '.')); usa(x); };
  return <Hoja t="Cupón" cerrar={cerrar} pie={<button className="gde" disabled={!c.trim()} onClick={prueba}>Aplicar</button>}><label className="campo"><b>Escribe el código</b><input value={c} onChange={(x) => { sc(x.target.value.toUpperCase()); se(''); }} placeholder="CÓDIGO" /></label>{e && <p className="err">{e}</p>}
    <h3>{`Tuyos en ${neg(s.neg).n}`}</h3>{l.map((x) => { const no = sirve(s, x); return <button key={x.c} className="fcon" disabled={!!no && !x.sig} onClick={() => { if (!x.sig) return usa(x); a.p((z) => ({ cups: cups(z).map((y) => (y.c === x.c ? { ...y, sig: 0 } : y)) })); a.avisa(`Ahora sigues a ${neg(s.neg).n}`); }}><span className="cir"><Ic n="cup" /></span><span><b>{`${$(x.v)} menos`}</b><small>{`Desde ${$(x.min)}. ${x.ven}`}</small>{no && <small className="mdav">{no}</small>}</span>{x.sig ? <span className="b2">Seguirlo</span> : !no && <span className="b2">Usar</span>}</button>; })}{!l.length && <p className="gris">No tienes cupones de este negocio.</p>}
    <p className="gris baj">Un cupón por pedido.</p><button className="lnk" onClick={() => { cerrar(); a.ve('cu', { p: 'cupones' }); }}>Ver todos mis cupones</button></Hoja>;
}
export const CupF = ({ a }) => { const l = a.s.yo ? cups(a.s).filter((x) => !x.ya && !x.sig) : [], ns = [...new Set(l.map((x) => neg(x.neg).n))]; return !l.length ? null : <div className="gru mdg"><Fp i="cup" t={l.length === 1 ? 'Tienes 1 cupón para pedir' : `Tienes ${l.length} cupones para pedir`} d={ns.join(', ')} al={() => a.ve('cu', { p: 'cupones' })} /></div>; };
export function Cupones({ a }) {
  const s = a.s, [t, st] = useState(0), l = cups(s), va = l.filter((x) => !x.ya), ya = l.filter((x) => x.ya), lo = s.locN ? [] : s.canje.length ? s.canje : LOC;
  const F = (x) => <button key={x.c} className="fcon" disabled={!!x.ya} onClick={() => a.ve('neg', { id: x.neg })}><Img n={neg(x.neg).f} className="cir fo" /><span><b>{`${$(x.v)} menos en ${neg(x.neg).n}`}</b><small>{x.ya || `Desde ${$(x.min)}. ${x.ven}`}</small></span>{x.ya ? null : <span className="b2">Pedir</span>}</button>;
  return <Marco a={a} p="cupones" t="Mis cupones">{!va.length && !lo.length ? <Vac i="k-monedas" t="No tienes cupones" d="Sigue a tus negocios: cuando den uno, sale aquí." b="Ver negocios de comida" al={() => a.ve('lista', { cat: 'comida' })} /> : <>{va.length > 0 && <Gr t="Para pedir aquí">{va.map(F)}</Gr>}{lo.length > 0 && <Gr t="Para enseñar en el local">{lo.map((x) => <button key={x.c} className="fcon" onClick={() => a.abre('qrc', x)}><Img n={neg(x.id).f} className="cir fo" /><span><b>{x.t}</b><small>{`${neg(x.id).n}, vence el 27 de enero`}</small></span><span className="b2">Ver código</span></button>)}</Gr>}</>}
    {ya.length > 0 && <>{t ? <Gr t="Ya no sirven">{ya.map(F)}</Gr> : <button className="lnk mdv" onClick={() => st(1)}>Ver los que ya no sirven</button>}</>}<div className="gru"><Fp i="mon" t="Cambiar monedas por cupones" d={`Tienes ${s.mone}`} al={() => a.ve('monedas')} /></div></Marco>;
}

/* ---------- Cómo contactarme (C-115) ---------- */
const lect = (s) => (s.cont === 'msj' ? (s.oye ? '«Escríbeme. No oigo el timbre ni las llamadas.»' : '«Escríbeme, no me llames.»') : 'Puede llamarte o escribirte.');
export const FilaCont = ({ a, pagar }) => (pagar && a.s.cont !== 'msj' ? null : <Fp i="msj" t={pagar ? 'Solo escribirme' : 'Cómo contactarme'} d={pagar ? lect(a.s) : a.s.cont === 'msj' ? 'Solo por mensaje' : 'Por llamada o mensaje'} al={() => a.abre('contacto', {})} />);
export function ContactoH({ a, cerrar }) {
  const [v, sv] = useState(a.s.cont), [o, so] = useState(a.s.oye);
  return <Hoja t="Cómo contactarme" cerrar={cerrar} pie={<button className="gde" onClick={() => { a.p((x) => ({ cont: v, oye: v === 'msj' ? o : 0, acaba: v === 'msj' && x.acaba === 'llama' ? 'igual' : x.acaba })); cerrar(); a.avisa('Guardado'); }}>Guardar</button>}><p className="pcam">Para los negocios y quien te lleva el pedido.</p>{[['todo', 'Por llamada o mensaje', 'Como hasta ahora'], ['msj', 'Solo por mensaje', 'No te llaman']].map(([k, t, d]) => <label key={k} className="opc gdo"><input type="radio" name="con" checked={v === k} onChange={() => sv(k)} /><span><b>{t}</b><small>{d}</small></span></label>)}
    {v === 'msj' && <button className="fsw" role="switch" aria-checked={!!o} onClick={() => so(o ? 0 : 1)}><span>Decirles que no oigo<small>Si quieres. Así no esperan en el timbre.</small></span><i className={'sw' + (o ? ' si' : '')} /></button>}<div className="caja"><p className="gris">Lo que leen en tu pedido</p><p><b>{lect({ cont: v, oye: o })}</b></p></div></Hoja>;
}

/* ---------- Segundos para arrepentirse (C-55) ---------- */
export function EnviandoH({ a, d, cerrar }) {
  const s = a.s, n = neg(s.neg), c = d.c || cuentas(s), dir = s.dirs[s.dir], [q, sq] = useState(10), f = useRef(0), casa = s.modo === 'casa', pl = s.carro.reduce((x, y) => x + y.q, 0);
  const va = () => { if (f.current) return; f.current = 1; cerrar(); (d.luego || (() => a.pide(c)))(); };
  useEffect(() => { if (q <= 0) { va(); return; } const t = setTimeout(() => sq(q - 1), 1000); return () => clearTimeout(t); }, [q]);
  return <Hoja t="Enviando tu pedido" cerrar={() => {}} pie={<><button className="b2" onClick={cerrar}>Volver</button><button className="gde" onClick={va}>Enviar ya</button></>}><div className="listo mdq"><span className="cand" role="timer" aria-label="Segundos para volver"><b>{q}</b></span><h2>¿Todo bien?</h2><p className="gris">Se envía solo, aunque cierres la app. Para pararlo, toca «Volver».</p></div><div className="caja"><div className="kv"><span>{pl === 1 ? '1 plato' : `${pl} platos`}</span><b>{n.n}</b></div><div className="kv"><span>{casa ? 'Te lo llevan a' : 'Recoges en'}</span><b>{casa ? lee(dir) : n.dir}</b></div><div className="kv"><span>Cuándo</span><b>{s.cuando || 'Lo antes posible'}</b></div><div className="kvl" /><div className="kv tt"><span>Total</span><b>{$$(c.total)}</b></div></div></Hoja>;
}

/* ---------- Cambiar la dirección con el pedido enviado (C-64) ---------- */
export function CambiaD({ a, cerrar }) {
  const o = a.s.pedido, n = neg(o.neg), q = quien(o), act = lee(o.dir), L = a.s.dirs.filter((d) => lee(d) !== act), [v, sv] = useState(-1);
  if (o.paso >= 2) return <Hoja t="Cambiar la dirección" cerrar={cerrar} pie={<button className="gde" onClick={() => { cerrar(); a.ve('chat', { id: n.id, q }); }}>{`Escribirle a ${q}`}</button>}><p className="pcam">{`${q} ya va en camino, así que aquí no se puede cambiar. Escríbele y dile dónde verlo, cerca de tu dirección.`}</p></Hoja>;
  const de = (d) => { const e = N.envioDe(n, d, o.k.sub).fee, x = o.k.env - e; return N.fueraDe(n, d) ? [1, 'Hasta aquí no llegan'] : x < 0 ? [1, `El envío ahí cuesta ${$$(-x)} más`] : [0, x ? `${o.paso ? 'Te devolvemos' : 'Pagas'} ${$$(x)}${o.paso ? '' : ' menos'}` : 'El mismo envío', x]; }, el = v >= 0 && de(L[v]);
  const va = () => { const d = L[v], x = el[2]; pon(a, (z) => ({ dir: d, ind: undefined, sinAp: 0, k: { ...z.k, env: z.k.env - x, total: z.k.total - x }, mud: { d: lee(d), x, ya: z.paso > 0 } })); cerrar(); a.avisa(`${n.n} ya lo sabe`); };
  return <Hoja t="Cambiar la dirección" cerrar={cerrar} pie={<button className="gde" disabled={v < 0} onClick={va}>{v < 0 ? 'Escoge una' : 'Llevarlo aquí'}</button>}><p className="pcam">{`Ahora va a ${act}. La puedes cambiar hasta que salga.`}</p>{L.map((d, i) => { const [no, t] = de(d); return <label key={i} className={'opc gdo' + (no ? ' no' : '')}><input type="radio" name="cdi" disabled={!!no} checked={v === i} onChange={() => sv(i)} /><span><b>{lee(d)}</b><small>{d.t}</small><small className={no ? 'mdav' : ''}>{t}</small></span></label>; })}<button className="lnk agr" onClick={() => a.abre('dire', { i: -1 })}><Ic n="mas" s={18} />Agregar dirección</button><p className="gris baj">{o.paso ? 'Si ahí el envío cuesta más, no se puede cambiar. Habla con el negocio.' : 'Si ahí el envío cuesta más, cancela gratis y pide de nuevo.'}</p></Hoja>;
}
export const Mudo = ({ o }) => (!o.mud ? null : <div className="caja pvm"><Ic n="ok" s={20} /><span><b>{`Ahora va a ${o.mud.d}`}</b><small>{!o.mud.x ? 'Cuesta lo mismo.' : o.mud.ya ? `Te devolvemos ${$$(o.mud.x)} a tu ${o.tar}, en 3 a 5 días hábiles.` : `Pagas ${$$(o.mud.x)} menos.`}</small></span></div>);

/* ---------- Compartir el seguimiento (C-63) ---------- */
const ENL = 'tolatino.com/s/9KX4T2';
export const FilaSeg = ({ a, o }) => (o.modo !== 'casa' || o.cae || o.paso < 1 || o.paso > 3 ? null : <Fp i="comp" t="Compartir el seguimiento" d={o.comp ? 'Compartido. Toca para verlo o pararlo' : 'Para que alguien más vea cuándo llega'} al={() => a.abre('segui', {})} />);
export function SeguiH({ a, cerrar }) {
  const o = a.s.pedido, pa = () => pon(a, { comp: 1 });
  return <Hoja t="Compartir el seguimiento" cerrar={cerrar} pie={<><button className="b2" onClick={() => { pa(); a.avisa('Enlace copiado'); }}>Copiar</button><button className="gde" onClick={() => { pa(); a.avisa('Se abre para mandarlo'); }}>Mandar el enlace</button></>}><p className="pcam">Quien lo abra ve cómo va tu pedido y cuándo llega. No hace falta tener cuenta.</p><div className="caja mdl"><Ic n="comp" s={20} /><b>{ENL}</b></div>
    <ul className="mdu"><li><Ic n="ok" s={19} />Ve los pasos, la hora y el negocio</li><li><Ic n="x" s={19} />No ve tu dirección, el mapa, tu código ni lo que pediste</li><li><Ic n="hora" s={19} />Se cierra solo cuando te lo entreguen</li></ul><div className="opps"><button className="lnk" onClick={() => { cerrar(); a.ve('segpub'); }}>Ver lo que ven</button>{!!o.comp && <button className="lnk rojo" onClick={() => { pon(a, { comp: 0 }); cerrar(); a.avisa('Ese enlace ya no abre'); }}>Dejar de compartir</button>}</div></Hoja>;
}
export function SegPub({ a }) {
  const o = a.s.pedido, n = o && neg(o.neg);
  if (!o || o.segF) return <div className="pag mdp"><Vac i="z-hora" t="Este enlace ya se cerró" d="El pedido se entregó o dejaron de compartirlo." b="Ir a To'Latino" al={() => a.tab('inicio')} /></div>;
  const [t, h] = o.paso === 1 ? ['Están preparando la comida', 'Llega entre 1:10 y 1:25 PM'] : o.paso === 2 ? [`${quien(o)} va en camino`, 'Llega en unos 5 min'] : ['Ya llegó', 'A la 1:10 PM'];
  return <div className="pag mdp"><p className="gris">{`Pedido de Laura G. en ${n.n}`}</p><h1>{t}</h1><p className="mdhh">{h}</p><div className="caja"><Linea o={{ ...o, otra: { n: 'Laura' } }} /></div><p className="gris leg">Se actualiza solo. Se cierra cuando lo entreguen.</p><button className="b2" onClick={() => a.ve('neg', { id: n.id })}>{`Ver ${n.n}`}</button></div>;
}

/* ---------- Otros, si no contestan (C-97) ---------- */
export function Otros({ a, o }) {
  const casa = o.modo === 'casa', l = o.nadie ? [] : NEG.filter((n) => n.cat === 'comida' && n.ab && n.id !== o.neg && n.menu && (casa ? n.env > 0 || n.envG : n.mi < 2) && !['yuli', 'lupe', 'carmen'].includes(n.id)).sort((x, y) => x.mi - y.mi).slice(0, 3);
  if (!l.length) return <><p className="gris leg">{casa ? 'Ahora no hay otro abierto que llegue a tu dirección.' : 'Ahora no hay otro abierto cerca.'}</p><button className="gde pvj" onClick={() => a.ve('lista', { cat: 'comida' })}>{casa ? 'Ver dónde puedes recoger' : 'Ver todos'}</button></>;
  return <section className="mdo"><h2>{casa ? 'Abiertos que llegan a tu dirección' : 'Abiertos cerca de ti'}</h2>{l.map((n) => <Fila key={n.id} n={n} a={a} />)}<button className="b2 anc" onClick={() => a.ve('lista', { cat: 'comida' })}>Ver más</button></section>;
}

/* ---------- Mensajes con quien lo lleva, traducidos (C-95) ---------- */
/* Quien reparte escribe en el otro idioma que el de la app: [como lo escribió, traducido] */
const DEL = { es: [['Hi, I am picking up your order now.', 'Hola, ya estoy recogiendo tu pedido.'], ['I am outside. Which door is it?', 'Estoy afuera. ¿Cuál es la puerta?']], en: [['Hola, estoy recogiendo su pedido.', 'Hi, I am picking up your order.'], ['Ya llegué. ¿Qué puerta es?', 'I am here. Which door is it?']] };
const RAP = ['Ya salgo.', 'Déjalo en la puerta, gracias.', 'El timbre no sirve, toca la puerta.', 'Avísame cuando llegues.'];
export function ChatR({ a }) {
  const o = a.s.pedido, q = a.r.q, n = neg(a.r.id), idi = a.s.idioma === 'en' ? 'en' : 'es', otro = idi === 'es' ? 'inglés' : 'español', [tr, str] = useState(a.r.ini && a.r.ini.ori ? { 0: 1 } : a.r.ini && a.r.ini.mal ? { 0: 1 } : { 0: 1, 1: 1 }), [mal, sm] = useState((a.r.ini && a.r.ini.mal) || 0), [va, sva] = useState(0), [t, st] = useState(''), [er, se] = useState(''), mio = a.s.cartas[q] || [], fin = useRef(), nue = a.r.ini && a.r.ini.vacio;
  useEffect(() => { mio.length && fin.current && fin.current.scrollIntoView({ block: 'end' }); }, [mio.length]);
  const manda = (x) => { if (!x.trim()) return; if (/\d{3}\D?\d{3}\D?\d{4}/.test(x)) return se('Por seguridad, sin teléfonos en los mensajes.'); se(''); st(''); a.p((z) => ({ cartas: { ...z.cartas, [q]: [...(z.cartas[q] || []), x.trim()] } })); }, ve = (i) => { sm(0); sva(i + 1); setTimeout(() => { sva(0); str((z) => ({ ...z, [i]: 1 })); }, 700); };
  return <Marco a={a} p="mensajes" t={`${q}, ${n.n}`} der={<button className="red" aria-label={`Llamar a ${q}`} onClick={() => a.avisa(`Llamando a ${q}`)}><Ic n="tel" /></button>}><div className="cht"><p className="gris chh">{`${q} escribe en ${otro}. Las frases de abajo le llegan en su idioma.`}</p>
    {!nue && DEL[idi].map(([x, y], i) => <div key={i} className="glo"><p>{tr[i] ? y : x}</p>{mal === i + 1 ? <small className="err">La traducción no está disponible ahora. <button className="lnk" onClick={() => ve(i)}>Reintentar</button></small> : <button className="lnk trd" disabled={!!va} onClick={() => (tr[i] ? str({ ...tr, [i]: 0 }) : ve(i))}>{va === i + 1 ? 'Traduciendo' : tr[i] ? `Traducido del ${otro}. Ver original` : 'Ver traducción'}</button>}<small>{i ? '1:08 PM' : '12:58 PM'}</small></div>)}{mio.map((x, i) => <div key={i} className="glo mio"><p>{x}</p><small>Ahora</small></div>)}<i ref={fin} /></div>
    <form className="barra chb" onSubmit={(e) => { e.preventDefault(); manda(t); }}>{er && <p className="err">{er}</p>}<div className="riel mdr">{RAP.map((x) => <button key={x} type="button" className="chip" onClick={() => manda(x)}>{x}</button>)}</div><div className="fcom"><input value={t} maxLength="160" onChange={(e) => { st(e.target.value); se(''); }} placeholder="Escribe un mensaje" aria-label="Mensaje" /><button className="red ngr" aria-label="Enviar" disabled={!t.trim()}><Ic n="env" s={21} /></button></div></form></Marco>;
}

/* ---------- Cambiar la tarjeta con el pedido en curso (C-96) ---------- */
export const FilaTar = ({ a, o }) => (o.pago === 'efec' || o.cae || o.paso > 0 || o.ddf ? null : <Fp i="tarj" t={o.tar} d={o.sinPago ? 'No dejó cobrar' : 'Apartado. Todavía no se cobra'} der={<span className="lnk">Cambiar</span>} al={() => a.abre('tarped', {})} />);
export function TarPed({ a, d, cerrar }) {
  const s = a.s, o = s.pedido, [v, sv] = useState(-1), [va, sva] = useState(0), [mal, sm] = useState(d.mal ? '0002' : ''), [ag, sa] = useState(0);
  if (ag) return <FormTar a={a} cerrar={cerrar} atras={() => sa(0)} listo={() => { sv(s.tars.length); sa(0); }} />;
  const usa = () => { const t = s.tars[v]; sm(''); sva(1); setTimeout(() => { sva(0); if (t.n === '0002') { sv(-1); return sm(t.n); } pon(a, (z) => ({ tar: marca(t), ...(z.sinPago ? { sinPago: 0, paso: 1, av: 0 } : {}) })); cerrar(); a.avisa(o.sinPago ? 'Cobrado. Tu pedido sigue' : `Ahora va con ${marca(t)}`); }, 1000); };
  return <Hoja t="Cambiar la tarjeta" cerrar={cerrar} pie={<button className="gde" disabled={v < 0 || !!va} onClick={usa}>{va ? 'Un momento' : v < 0 ? 'Escoge una' : o.sinPago ? `Pagar ${$$(o.k.total)}` : 'Usar esta tarjeta'}</button>}>{mal && <p className="err">{o.sinPago ? 'Tu banco tampoco aceptó esa. Prueba con otra.' : `Tu banco no la aceptó. Tu pedido sigue igual, con ${o.tar}.`}</p>}<p className="pcam">{o.sinPago ? 'Se cobra ahora, porque ya aceptaron tu pedido.' : `Apartamos ${$$(o.k.total)} en la nueva y soltamos ${o.tar}. Se cobra cuando acepten.`}</p>{s.tars.map((t, i) => { const es = marca(t) === o.tar, no = es || mal === t.n; return <label key={i} className={'opc gdo' + (no ? ' no' : '')}><input type="radio" name="tpe" disabled={no} checked={v === i} onChange={() => sv(i)} /><Ic n="tarj" /><span><b>{marca(t)}</b><small>{es ? (o.sinPago ? 'No dejó cobrar' : 'La de ahora') : mal === t.n ? 'Rechazada hace un momento' : `Vence ${t.v}`}</small></span></label>; })}<button className="lnk agr" onClick={() => sa(1)}><Ic n="mas" s={18} />Agregar tarjeta</button></Hoja>;
}
export const SinPago = ({ o, a }) => (!o.sinPago ? null : <div className="caja prop"><div className="kv"><span>{o.tar}</span><b>{$$(o.k.total)}</b></div><button className="gde" onClick={() => a.abre('tarped', {})}>Cambiar la tarjeta</button><p className="gris leg">No se cobró nada todavía.</p></div>);

/* ---------- Se acabó algo de tu pedido (C-66) ---------- */
export const cab = (o) => (o.cae === 'yo' && o.porFalta ? ['Pedido cancelado', 'Lo cancelaste porque se acabó un plato.'] : o.sinPago ? ['Tu banco no dejó cobrar', 'Cambia la tarjeta antes de las 12:44 PM. Si no, el pedido se cancela y no pagas nada.'] : o.falto && o.falto.e === 'pide' ? ['Se acabó algo de tu pedido', 'Contesta antes de las 12:46 PM. Lo demás ya lo están preparando.'] : null);
const plat = (o, id) => neg(o.neg).menu.find((m) => m.id === id);
export function Falto({ o, a }) {
  const [ca, sca] = useState(0), f = o.falto; if (!f) return null;
  const n = neg(o.neg), x = o.c[f.i], nu = f.nu && plat(o, f.nu);
  if (f.e !== 'pide') return <div className="caja pvm"><Ic n="ok" s={20} /><span><b>{f.e === 'si' ? `${nu.n} en lugar de ${f.de}` : `Ya no va: ${f.de}`}</b><small>{f.e === 'si' && !f.x ? 'Pagas lo mismo.' : `${f.e === 'tarde' ? 'No contestaste a tiempo. ' : f.e === 'pref' ? 'Se acabó, y pediste que no lo cambiaran. ' : ''}Te devolvemos ${$$(f.x)} a tu ${o.tar}, en 3 a 5 días hábiles.`}</small></span></div>;
  const solo = o.c.length === 1, viejo = x.u * x.q, pn = Math.min(nu.p * x.q, viejo), dif = IVA(viejo - pn), qu = IVA(viejo);
  const si = () => { pon(a, (z) => ({ c: z.c.map((y, i) => (i === f.i ? { ...y, p: nu, u: pn / y.q, ex: [] } : y)), k: { ...z.k, sub: z.k.sub - (viejo - pn), imp: z.k.imp - (dif - (viejo - pn)), total: z.k.total - dif }, falto: { ...f, e: 'si', x: dif, de: x.p.n } })); a.avisa(`${n.n} ya lo sabe`); };
  const no = () => (solo ? pon(a, { falto: null, cae: 'neg' }) : pon(a, { dv: { i: f.i, n: x.q, d: { sub: viejo, imp: qu - viejo, total: qu } }, falto: { ...f, e: 'no', x: qu, de: x.p.n } }));
  return <div className="caja prop"><div className="quien"><Img n={n.f} /><span><b>{n.n}</b><small>{`Se acabó: ${x.p.n}`}</small></span></div><div className="mdc"><div><Img n={x.p.f} /><b><s>{x.p.n}</s></b><small>{$$(viejo)}</small></div><Ic n="sig" s={22} /><div><Img n={nu.f} /><b>{nu.n}</b><small>{nu.p * x.q > viejo ? <><s>{$$(nu.p * x.q)}</s> {$$(pn)}</> : $$(pn)}</small></div></div><p className="gris">{dif ? `Te devolvemos ${$$(dif)}.` : nu.p * x.q > viejo ? 'Cuesta más, pero pagas lo mismo.' : 'Pagas lo mismo.'}</p><button className="gde" onClick={si}>Sí, cámbialo</button><button className="b2 anc" onClick={no}>{solo ? 'No, cancelar el pedido' : 'No, quítalo'}</button>{!solo && (ca ? <div className="mdx"><p>{`¿Cancelar todo? Te devolvemos ${$$(o.k.total)}.`}</p><button className="lnk" onClick={() => sca(0)}>No</button><button className="lnk" onClick={() => pon(a, { falto: null, cae: 'yo', porFalta: 1 })}>Sí, cancelar</button></div> : <button className="lnk mdl" onClick={() => sca(1)}>Cancelar el pedido</button>)}<p className="gris leg">{solo ? 'Era lo único de tu pedido. Si no lo quieres, se cancela y te devolvemos todo.' : `Si lo quitas o no contestas, te devolvemos ${$$(qu)}.`}</p></div>;
}

/* ---------- Recuperar la cuenta con el correo (C-5) ---------- */
const Seis = ({ v, sv }) => <label className="cdg"><input autoFocus inputMode="numeric" autoComplete="one-time-code" value={v} onChange={(e) => sv(DIG(e.target.value, 6))} aria-label="Código de 6 cifras" />{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={i === v.length ? 'aq' : ''}>{v[i] || ''}</i>)}</label>;
export function RecupH({ a, d, cerrar }) {
  const [p, sp] = useState(d.p || 'correo'), [c, sc] = useState(d.p && d.p !== 'correo' ? 'laura@correo.com' : ''), [k, sk] = useState(d.mal ? '000000' : ''), [t, st] = useState(d.p === 'sms' || d.p === 'espera' ? '5705550188' : ''), [mal, sm] = useState(d.mal || ''), va = (x) => { sp(x); sk(''); sm(''); }, AT = { codigo: 'correo', tel: 'codigo', sms: 'tel', persona: 'correo' }[p];
  const env = (e) => { e.preventDefault(); if (p === 'correo') return va('codigo'); if (p === 'codigo') return k === '000000' ? sm('Ese código no es. Revisa el último correo.') : va('tel'); if (p === 'tel') return va('sms'); if (p === 'sms') return k === '000000' ? sm('Ese código no es. Revisa el último mensaje.') : t === '5705550100' ? sp('ocupado') : va('espera'); };
  const H = (x, y) => <Hoja t="Recuperar mi cuenta" cerrar={cerrar} atras={AT ? () => va(AT) : null} pie={y}>{x}</Hoja>;
  const L = (i, h, x) => <div className="listo"><span className="cand"><Ic n={i} s={38} /></span><h2>{h}</h2><p className="gris">{x}</p></div>, cod = <button className="gde" disabled={k.length < 6}>Verificar</button>;
  if (p === 'persona') return H(L('ayu', 'Te ayuda una persona', 'Cuéntanos qué pasó. Revisamos que la cuenta es tuya antes de cambiar el número. Contestamos en 48 horas.'), <button className="gde" onClick={() => { cerrar(); a.ve('cu', { p: 'ayuda' }); }}>Escribir a Soporte</button>);
  if (p === 'ocupado') return H(L('tel', 'Ese número ya tiene cuenta', 'Entra con él, o usa otro número para recuperar la tuya.'), <><button className="b2" onClick={() => va('tel')}>Usar otro</button><button className="gde" onClick={() => { cerrar(); a.abre('entrar', {}); }}>Entrar con él</button></>);
  if (p === 'espera') return H(<>{L('hora', 'Entras mañana a la 1:15 PM', 'Esperamos 24 horas por seguridad. Te avisamos en tu correo y en tu número nuevo.')}<div className="caja"><div className="kv"><span>Número nuevo</span><b>{N.fmt(t)}</b></div><div className="kv"><span>Número de antes</span><b>Termina en 44</b></div></div><p className="gris leg">También avisamos al número de antes. Si no fuiste tú, desde ahí se para.</p></>, <button className="gde" onClick={cerrar}>Entendido</button>);
  if (p === 'lista') return H(L('ok', 'Tu cuenta te espera', 'Ya puedes entrar con tu número nuevo. Tus pedidos, tarjetas y cupones siguen ahí.'), <button className="gde" onClick={() => { cerrar(); a.abre('entrar', {}); }}>Entrar</button>);
  if (p === 'aviso') return H(L('escu', '¿Quieres cambiar tu número?', 'Alguien pidió pasar tu cuenta a otro teléfono. El cambio se hace mañana a la 1:15 PM.'), <><button className="b2" onClick={() => { cerrar(); a.avisa('Gracias. El cambio sigue'); }}>Sí, fui yo</button><button className="gde" onClick={() => va('parado')}>No fui yo</button></>);
  if (p === 'parado') return H(L('ok', 'Lo paramos', 'Tu cuenta sigue con este número. Nadie más entró.'), <button className="gde" onClick={cerrar}>Listo</button>);
  return H(<form className="ent" onSubmit={env} key={p}>{p === 'correo' && <><h2>¿Cuál es tu correo?</h2><p>El que confirmaste en tu cuenta. Te mandamos un código.</p><label className="tel"><input autoFocus type="email" autoComplete="email" value={c} onChange={(e) => sc(e.target.value)} placeholder="nombre@correo.com" aria-label="Correo" /></label><button className="gde" disabled={!/^\S+@\S+\.\S+$/.test(c)}>Enviarme el código</button><button type="button" className="lnk" onClick={() => va('persona')}>No tengo ese correo</button></>}
    {p === 'codigo' && <><h2>Escribe el código</h2><p>{`Si ${c} es de una cuenta, ya te llegó. Dura 10 minutos.`}</p><Seis v={k} sv={(x) => { sk(x); sm(''); }} />{mal && <p className="err">{mal}</p>}{cod}<button type="button" className="lnk" onClick={() => a.avisa('Te mandamos otro')}>Mandar otro</button></>}
    {p === 'tel' && <><h2>¿Cuál es tu número nuevo?</h2><p>Con este vas a entrar desde ahora.</p><label className="tel"><span>+1</span><input autoFocus inputMode="tel" autoComplete="tel-national" value={N.fmt(t)} onChange={(e) => st(DIG(e.target.value, 10))} placeholder="(570) 555-0122" aria-label="Teléfono" /></label><button className="gde" disabled={t.length < 10}>Enviarme el código</button></>}
    {p === 'sms' && <><h2>Escribe el código</h2><p>{`Lo mandamos al ${N.fmt(t)}.`}</p><Seis v={k} sv={(x) => { sk(x); sm(''); }} />{mal && <p className="err">{mal}</p>}{cod}</>}</form>, null);
}

/* ---------- La lista para el fundador (no es parte de la app) ---------- */
export const Guia = ({ a }) => <div className="pag pgui"><h1>Lo que faltaba para pedir</h1><p className="gris">Toca una para verla. Dentro todo se puede tocar.</p>{a.casos.map((g) => <section key={g.t}>{g.p && <h2 className="pvgu">{g.p}</h2>}<h2>{g.t}</h2>{g.l.map((c) => <Fp key={c.id} k="simple" i={g.i} t={c.t} d={c.d} al={() => a.caso(c)} />)}</section>)}</div>;

/* ---------- Escoger un combo y las libras (C-22). Lo que se paga y el recibo ya estaban en la tanda 1 ---------- */
const MN = NEG.find((x) => x.id === 'sabor').menu;
if (!MN.some((p) => p.id === 'combo')) { MN.splice(6, 0, { id: 'combo', n: 'Combo familiar', d: 'Un pollo, un arroz y dos acompañantes.', p: 2800, f: 'picapollo', g: 'Platos', par: [
  { t: 'Pollo', q: 1, l: [['Pica pollo entero', 0], ['Pollo guisado', 0], ['Chivo guisado', 400]] }, { t: 'Arroz', q: 1, l: [['Arroz blanco', 0], ['Moro de guandules', 200], ['Mofongo', 300, 1]] }, { t: 'Acompañante', q: 2, l: [['Tostones', 0, 0, 2], ['Maduros', 0], ['Ensalada', 0]] }, { t: 'Postre', q: 1, op: 1, l: [['Tres leches', 300]] }] },
{ id: 'chivolb', n: 'Chivo por libra', d: 'Guisado y listo para servir, sin arroz.', p: 1600, pl: 1600, lbs: [0.5, 1, 10], f: MN.find((p) => p.id === 'chivo').f, g: 'Platos' }); }
export function PlatoD({ n, p, a, cerrar, ini }) {
  const ya = a.s.carro.find((x) => x.p.id === p.id && p.pl), [e, se] = useState(() => (ini && ini.e) || (p.par || []).map(() => [])), [lb, sl] = useState((ini && ini.lb) || (p.lbs ? p.lbs[1] : 0)), [q, sq] = useState(1), [ve, sv] = useState((ini && ini.ve) || 0), [nota, sn] = useState(''), [cam, sc] = useState(false);
  useEffect(() => { if (ve) { const x = document.querySelector('.ops .err'); if (x) x.scrollIntoView({ block: 'center' }); } }, [ve]);
  if (!p.par && !p.pl) return <Plato n={n} p={p} a={a} cerrar={cerrar} />;
  const pa = (p.par || []).flatMap((g, i) => e[i].map((k) => [g.t, g.l[k][0], g.l[k][1]])), u = p.pl ? Math.round(p.pl * lb) : p.p + pa.reduce((x, y) => x + y[2], 0), falta = (g, i) => !g.op && e[i].length < (g.min || g.q), mal = (p.par || []).some(falta);
  const mete = (limpia) => { if (mal) return sv((x) => x + 1); if (a.s.carro.length && a.s.neg !== n.id && !limpia) return sc(true); if (ya && !limpia) { a.p((z) => ({ carro: z.carro.map((y) => (y.p.id === p.id ? { ...y, lb: Math.min(p.lbs[2], y.lb + lb), u: Math.round(p.pl * Math.min(p.lbs[2], y.lb + lb)) } : y)) })); return cerrar(); } a.agrega(n.id, p.pl ? { p, q: 1, u, lb, ex: [], nota: nota.trim() } : { p, q, u, ex: pa.map((x) => x[1]), pa, nota: nota.trim() }, limpia); cerrar(); };
  const toca = (g, i, k) => se(e.map((v, j) => (j !== i ? v : v.includes(k) ? (g.q === 1 && !g.op ? v : v.filter((z) => z !== k)) : g.q === 1 ? [k] : v.length < g.q ? [...v, k] : v)));
  if (cam) return <Hoja t="Tienes otro pedido" cerrar={cerrar} pie={<><button className="b2" onClick={cerrar}>No, dejarlo</button><button className="gde" onClick={() => mete(true)}>Empezar uno nuevo</button></>}><p className="pcam">Ya tienes comida de {neg(a.s.neg).n}. Un pedido es de un solo negocio. Si empiezas uno nuevo, ese se borra.</p></Hoja>;
  const Cu = ({ v, menos, mas, no, tope }) => <div className="cant"><button onClick={menos} disabled={no} aria-label="Quitar uno"><Ic n="menos" s={18} /></button><b>{v}</b><button onClick={mas} disabled={tope} aria-label="Agregar uno"><Ic n="mas" s={18} /></button></div>;
  return <Hoja t={p.n} cerrar={cerrar} pie={<>{p.pl ? <Cu v={N.lbT(lb)} no={lb <= p.lbs[1]} tope={lb >= p.lbs[2]} menos={() => sl(lb - p.lbs[0])} mas={() => sl(lb + p.lbs[0])} /> : <Cu v={q} no={q < 2} menos={() => sq(q - 1)} mas={() => sq(q + 1)} />}<button className="gde bar" onClick={() => mete()}><span>Agregar</span><span>{$$(u * q)}</span></button></>}>
    <Img n={p.f} className="pgr" /><p className="pdes">{p.d}</p>
    {p.pl ? <><p><b>{`${$$(p.pl)} la libra`}</b></p><p className="gris">{`Desde ${N.lbT(p.lbs[1])} hasta ${N.lbT(p.lbs[2])}. Pagas las libras que pides.`}</p></> : p.par.map((g, i) => <fieldset key={g.t} className="ops"><legend>{g.t}<small>{g.op ? 'Si quieres' : g.q === 1 ? 'Escoge una' : g.min && g.min < g.q ? `Escoge de ${g.min} a ${g.q}` : `Escoge ${g.q}`}</small></legend>{ve > 0 && falta(g, i) && <p className="err">{g.q > 1 && e[i].length ? 'Te falta una' : 'Falta escoger aquí'}</p>}
      {g.l.map(([l, c, ag, rep], k) => { if (rep > 1 && !ag) { const t = e[i].filter((z) => z === k).length, pone = (d) => se(e.map((v, j) => { if (j !== i) return v; if (d > 0) return [...v, k]; const L = [...v]; L.splice(L.indexOf(k), 1); return L; })); return <div key={l} className="opc"><span>{l}</span>{c > 0 && <b>+{$$(c)}</b>}<Cu v={t} no={!t} tope={t >= rep || e[i].length >= g.q} menos={() => pone(-1)} mas={() => pone(1)} /></div>; } const si = e[i].includes(k), no = ag || (!si && g.q > 1 && e[i].length >= g.q); return <label key={l} className={'opc' + (no ? ' no' : '')}><input type={g.q === 1 && !g.op ? 'radio' : 'checkbox'} name={g.t} checked={si} disabled={!!no} onChange={() => toca(g, i, k)} /><span>{ag ? <b>{l}</b> : l}{ag && <small className="gris">Agotado hoy</small>}</span>{c > 0 && !ag && <b>+{$$(c)}</b>}</label>; })}</fieldset>)}
    <label className="campo"><b>Nota para la cocina</b><input value={nota} onChange={(x) => sn(x.target.value)} maxLength="120" placeholder="Sin cilantro" /></label>
  </Hoja>;
}
export const DeMenu = ({ a, d, cerrar }) => <PlatoD n={neg('sabor')} p={MN.find((x) => x.id === d.id)} a={a} cerrar={cerrar} ini={d} />;
