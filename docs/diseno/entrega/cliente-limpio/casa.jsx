import { pasoDe } from './pago.jsx';
import React, { useState, useEffect, useRef } from 'react';
import { Ic, Img, Ver, Hoja, neg, Tarj, Sec, Ata, Nota, Mapa, mueve, ancho } from './app.jsx';
import { CATS, NEG, HOY, ESTA, LIB, SUBS } from './datos.js';
import { POST, VEC } from './comun.js';

const carga = Date.now();
const may = (x) => x[0].toUpperCase() + x.slice(1);
/* Lo que le queda a un especial de hoy; baja solo */
function Queda({ min }) {
  const [, r] = useState(0); useEffect(() => { const t = setInterval(() => r((x) => x + 1), 20000); return () => clearInterval(t); }, []);
  const q = Math.max(0, min - Math.floor((Date.now() - carga) / 60000)); return q ? <em className="queda">Quedan {q >= 60 ? Math.floor(q / 60) + ' h ' : ''}{q % 60} min</em> : <em className="queda">Terminó</em>;
}
export const Publica = ({ a }) => <section className="publi"><Img n="k-pagina" /><div><h2>¿Tienes un negocio?</h2><p>Ponlo en To'Latino gratis, aunque estés empezando.</p><button className="b1" onClick={() => a.ve('publica')}>Publicar mi negocio</button></div></section>;

export function Inicio({ a }) {
  const { s } = a, cerca = NEG.filter((n) => n.mi <= s.radio), hoy = ESTA[0];
  return <div className="pag ini">
    {!s.sinAviso && <div className="anun" role="note"><Ic n="camp" s={20} /><p><b>Nieve el miércoles.</b> Llama antes de salir.</p><button className="red" onClick={() => a.p({ sinAviso: 1 })} aria-label="Quitar aviso"><Ic n="x" s={18} /></button></div>}
    <div className="cats">{CATS.slice(0, 7).map(([id, l, i]) => <button key={id} onClick={() => a.ve('lista', { cat: id })}><span><Img n={i} /></span>{l}</button>)}<button onClick={() => a.ve('cats')}><span className="mast"><Ic n="mas" s={26} /></span>Todas (17)</button></div>
    {s.pedido && s.pedido.paso < 4 && <button className="vivo" onClick={() => a.ve('vivo')}><Img n="z-moto" /><span><b>{pasoDe(s.pedido)[0]}</b><small>{neg(s.pedido.neg).n}</small></span><Ic n="sig" s={20} /></button>}
    <Sec t="Abierto ahora" ver={() => a.ve('lista', { cat: 'todo', sel: { ahora: ['ab'] } })}><div className="riel reja">{cerca.filter((n) => n.ab).slice(0, 8).map((n) => <Tarj key={n.id} n={n} a={a} />)}</div></Sec>
    <Sec t="Hoy en el barrio" ver={() => a.ve('chismes')}><div className="riel hoyr">{HOY.slice(0, 5).map((h) => <Hoy key={h[2]} h={h} a={a} />)}</div></Sec>
    <Sec t="Esta semana" ver={() => a.tab('evt')}><div className="semn">
      <button className="hoyn" onClick={() => a.abre('visor', { i: 0 })}><Img n={hoy.f} /><span className="hnt"><em className="queda cl">Esta noche</em>{hoy.fin && <Queda min={hoy.fin} />}</span><span className="hnb"><b>{hoy.t}</b><span>{hoy.l}, {hoy.h}</span><span className="esps">{hoy.esp.map((x) => <i key={x}>{x}</i>)}</span></span></button>
      <div className="riel afis">{ESTA.slice(1).map((e, i) => <button key={e.id} className="afi" onClick={() => a.abre('visor', { i: i + 1 })}><span className="afo"><Img n={e.f} /><em>{e.d}</em></span><b>{e.t}</b><span>{e.l}</span><span>{e.p}</span></button>)}</div></div></Sec>
    <section className="sec"><div className="st"><h2>El barrio está hablando</h2><button className="lnk" onClick={() => a.tab('com')}>Ver todo</button></div>
      <div className="envi"><span className="caras">{['c-alta', 'c-ramon', 'c-camila', 'c-kelvin'].map((x) => <Img key={x} n={x} />)}</span><p><b>38 vecinos hoy</b><small><i className="pto" />En vivo, 12 respuestas hoy</small></p></div>
      <div className="convs">{['sastre', 'basura', 'pasteles'].map((id) => <Conv key={id} id={id} a={a} />)}</div>
      <div className="unete">{s.yo ? <button className="b1" onClick={() => a.ve('nuevo', { ty: 'pregunta' })}>Preguntar al barrio</button> : <><p><b>Únete a tus vecinos</b><small>Te damos 100 monedas de bienvenida.</small></p><button className="b1" onClick={() => a.abre('entrar', { por: 'Entra para preguntar, responder y votar.' })}>Unirme</button></>}</div></section>
    <Sec t="Cerca de ti" ver={() => a.ve('lista', { cat: 'todo', mapa: 1 })}><div className="cerm"><div className="cermm"><Mapa res={cerca.filter((n) => n.ab && n.mi <= 1).slice(0, 7)} pin={null} sp={(id) => id && a.ve('neg', { id })} /></div><Publica a={a} /></div></Sec>
  </div>;
}
const Hoy = ({ h: [id, f, t, d], a }) => <button className="hoy" onClick={() => a.ve('neg', { id })}><Img n={f} /><span><small>{neg(id).n}</small><b>{t}</b><small>{d}</small></span></button>;
/* Una conversación: se ve la respuesta más votada y se abre su página */
const Conv = ({ id, a }) => { const p = POST.find((x) => x.id === id), v = VEC[p.q], c = [...p.c].sort((x, y) => y[3] - x[3])[0], w = VEC[c[1]]; return <button className="conv" onClick={() => a.ve('hilo', { id })}><span className="cvq"><Img n={v.f} /><span><small>{v.n}, {p.h.toLowerCase()}</small><b>{p.t}</b></span></span><span className="cvr"><small>La más votada, {c[3] + (a.s.megus[c[0]] ? 1 : 0)} votos</small><span><Img n={w.f} /><em><b>{w.n.split(' ')[0]}:</b> {c[2]}</em></span></span></button>; };

/* El afiche a pantalla completa, uno tras otro */
export function Visor({ a, d, cerrar }) {
  const [i, si] = useState(d.i), e = ESTA[i], r = useRef(), g = a.s.guardE[e.id];
  const va = (k) => { const j = i + k; if (j < 0 || j >= ESTA.length) return k > 0 ? cerrar() : 0; si(j); };
  useEffect(() => mueve(r.current, [{ opacity: 0.3, transform: 'scale(1.03)' }, { opacity: 1, transform: 'none' }]), [i]);
  useEffect(() => { const f = (x) => (x.key === 'Escape' ? cerrar() : x.key === 'ArrowRight' ? va(1) : x.key === 'ArrowLeft' && va(-1)); addEventListener('keydown', f); document.body.style.overflow = 'hidden'; return () => { removeEventListener('keydown', f); document.body.style.overflow = ''; }; }, [i]);
  return <div className="visor" role="dialog" aria-modal="true" aria-label={e.t}><div className="vic"><div className="vib">{ESTA.map((x, j) => <i key={x.id} className={j <= i ? 'si' : ''} />)}</div>
    <button className="red vix" onClick={cerrar} aria-label="Cerrar"><Ic n="x" /></button><div className="vifo" ref={r}><Img n={e.f} /></div>
    <button className="vz iz" onClick={() => va(-1)} aria-label="Anterior" disabled={!i} /><button className="vz de" onClick={() => va(1)} aria-label="Siguiente" />
    <div className="vip"><div className="hnt"><em className="queda cl">{e.d === 'Hoy' ? 'Esta noche' : e.d}</em>{e.fin && <Queda min={e.fin} />}</div><h2>{e.t}</h2><p>{e.l}, {e.h}</p><p className="vig">{e.dir}, a {e.mi} mi{e.rep ? '. ' + e.rep : ''}</p>{e.esp.length > 0 && <div className="esps">{e.esp.map((x) => <i key={x}>{x}</i>)}</div>}
      <div className="viac"><button className="gde" onClick={() => (cerrar(), a.ve('evd', { id: e.id }))}>{e.bol ? `Boletos, ${e.p.toLowerCase()}` : e.rsv ? 'Apartar lugar' : 'Ver el evento'}</button>
        <button className="red" onClick={() => { a.p((x) => ({ guardE: { ...x.guardE, [e.id]: !g } })); a.avisa(g ? 'Quitado de guardados' : 'Guardado'); }} aria-label={g ? 'Quitar de guardados' : 'Guardar'} aria-pressed={!!g}><Ic n="cor" ll={g} /></button><button className="red" onClick={() => a.avisa('Enlace copiado')} aria-label="Compartir"><Ic n="comp" /></button><button className="red" onClick={() => a.avisa(`Llamando a ${e.l}`)} aria-label="Llamar"><Ic n="tel" /></button></div></div></div></div>;
}

/* ---------- Negocios: las 17 categorías ---------- */
const INT = [['Abierto ahora', 'hora', { ahora: ['ab'] }], ['Delivery', 'moto', { como: ['deliv'] }], ['Verificados', 'ok', { ahora: ['ver'] }], ['Con cita en línea', 'cal', { como: ['cita'] }], ['Va a tu casa', 'casa', { como: ['casa'] }], ['Sin cita', 'giro', { como: ['walkin'] }]];
export function Cats({ a }) {
  const cu = (c) => NEG.filter((n) => n.cat === c).length + (LIB[c] || []).length;
  return <div className="pag catp"><h1 className="hola">Negocios en {a.s.ciudad}</h1>
    <div className="chips intc">{INT.map(([t, i, sel]) => <button key={t} className="chip" onClick={() => a.ve('lista', { cat: 'todo', t, sel })}><Ic n={i} s={18} />{t}</button>)}</div>
    <div className="catg">{CATS.map(([id, l, i]) => <button key={id} onClick={() => a.ve('lista', { cat: id })}><Img n={i} /><span><b>{l}</b><small>{SUBS[id]}</small>{cu(id) > 0 && <small className="cun">{cu(id)} {cu(id) === 1 ? 'negocio' : 'negocios'}</small>}</span></button>)}</div>
    <Sec t="Destacados"><div className="riel reja">{NEG.filter((n) => n.de).slice(0, 8).map((n) => <Tarj key={n.id} n={n} a={a} />)}</div></Sec>
    <Sec t="Recomendados por vecinos"><p className="gris">Aquí nada se compra: el orden lo ponen los votos de los vecinos.</p><ol className="reco">{[['cibao', 64], ['espiga', 58], ['primo', 41], ['esperanza', 37], ['plomeria', 29]].map(([id, v], i) => { const n = neg(id); return <li key={id}><button onClick={() => a.ve('neg', { id })}><i>{i + 1}</i><Img n={n.f} /><span><span className="tn"><b>{n.n}</b>{n.ver ? <Ver /> : null}</span><small>{n.sub}, a {n.mi} mi</small><small className="vot">{v} vecinos lo recomiendan</small></span></button></li>; })}</ol></Sec>
    <Sec t="Nuevos en To'Latino"><div className="riel reja">{NEG.filter((n) => n.nu).map((n) => <Tarj key={n.id} n={n} a={a} />)}</div></Sec>
    <div className="sec"><Publica a={a} /></div></div>;
}
