import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import I from './img.gen.js';
import { NEG } from './datos.js';
import { Negocio } from './ficha.jsx';
import { Inicio, Cats, Visor } from './casa.jsx';
import { Lista, Carro1 } from './lista.jsx';
import { Buscar } from './buscar.jsx';
import { Ciudad, Idioma, Menu } from './ciudad.jsx';
import * as G from './pago.jsx';
import * as C from './cuenta.jsx';
import * as M from './comunidad.jsx';
import * as E from './eventos.jsx';
import { ORD0 } from './even.js';
import * as K from './compa.jsx';
import { CASOS0 } from './compa.js';
import './venta.js';
import { PRO0, PROV } from './propio.js';
import * as Pu from './publica.jsx';
import * as Pp from './propio.jsx';
import * as Ti from './tienda.jsx';
import * as Me from './mercado.jsx';
import * as Ve from './venta.jsx';
import * as Op from './op.jsx';
import * as Co from './cot.jsx';
import { Urgencia, UrgS } from './urg.jsx';
import { COT0 } from './cot.js';
import { ESP0, PAR } from './fog.js';
import * as Fo from './fog.jsx';
import * as Es from './esp.jsx';

const $ = (c) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\.00$/, '');
const $$ = (c) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dura = (m) => (m < 100 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
const neg = (id) => NEG.find((n) => n.id === id);
const T = {
  fue: 'M13.200 2c.400 3.100-1.200 5-2.900 6.900C8.500 10.900 6.500 13 6.500 16a5.500 5.500 0 0 0 11 0c0-2.600-1.100-4.700-2.400-6.200-.200 1.300-.800 2.100-1.600 2.600.900-3.600.900-7.300-.300-10.400z',
  cup2: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8.5 20h7', mon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.500l1.400 2.900 3.100.400-2.300 2.200.600 3.200-2.800-1.600-2.800 1.600.600-3.200-2.300-2.200 3.100-.400z', env2: 'M3.500 6h17v12h-17zM4 7l8 6 8-6',
  ale: 'M12 4L2.500 20h19zM12 10v4.500M12 17.200v.010', lap: 'M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z', cup: 'M4 12V4h8l8.500 8.500-7.500 7.500zM8.500 8.500v.010', cand: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', reci: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9.500 8h5M9.500 12h5', carro: 'M4 17v-5l2.500-6h11L20 12v5zM4 12h16M7.500 17v2M16.500 17v2M7.500 14.500h1M15.500 14.500h1', escu: 'M12 3l7.500 3v5.500c0 4.500-3 7.500-7.500 9.500-4.500-2-7.500-5-7.500-9.500V6zM9 12l2.200 2.200L15 10', pts: 'M5.500 12h.010M12 12h.010M18.500 12h.010', env: 'M12 19V5M6 11l6-6 6 6',
  atras: 'M15 5l-7 7 7 7', sig: 'M9 5l7 7-7 7', abajo: 'M6 9l6 6 6-6', mas: 'M12 5v14M5 12h14', menos: 'M5 12h14', ok: 'M5 12.5l4.500 4.500L19 7.500', x: 'M6 6l12 12M18 6L6 18',
  tel: 'M7 4h3l1.500 4.500L9.500 10a11 11 0 0 0 4.500 4.500l1.500-2L20 14v3a3 3 0 0 1-3 3A13 13 0 0 1 4 7a3 3 0 0 1 3-3z', pin: 'M12 21s7-6.300 7-11.500A7 7 0 0 0 5 9.500C5 14.700 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  hora: 'M12 7v5l3.500 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', giro: 'M8 20V11a3 3 0 0 1 3-3h8M15 4l4 4-4 4', tarj: 'M3 7h18v11H3zM3 11h18', lupa: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5', camp: 'M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 21h4',
  cor: 'M12 20S4 15 4 9.500A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.500C20 15 12 20 12 20z', casa: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', tienda: 'M4 10v10h16V10M3 10l2-6h14l2 6zM9 20v-6h6v6', gente: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20a6.500 6.500 0 0 1 13 0M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14a6.500 6.500 0 0 1 3.500 6',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5', yo: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0', filtro: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM8 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  mapa: 'M9 4L3 6.500V20l6-2.500 6 2.500 6-2.500V4l-6 2.500zM9 4v13.500M15 6.500V20', lista: 'M4 6h16M4 12h16M4 18h16', mic: 'M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zM6 11a6 6 0 0 0 12 0M12 17v4', bolsa: 'M5 8h14l1 12H4zM9 8a3 3 0 0 1 6 0', efec: 'M3 7h18v10H3zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', comp: 'M12 15V4M8 7.500L12 3.500l4 4M5 12v8h14v-8', img: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 9.500v.010', nov: 'M4 5h16v12H9l-5 4zM8 9h8M8 13h5', msj: 'M4 5h16v12H9l-5 4z', menu: 'M7 3v7M4.500 3v4.500a2.500 2.500 0 0 0 5 0V3M7 10v11M17 21v-7M17 14c-2 0-3-2-3-5s1.500-6 3-6z', tij: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.500 7.500L20 18M8.500 16.500L20 6', estr: 'M12 3.500l2.600 5.400 5.900.800-4.300 4.100 1.100 5.900L12 16.900l-5.300 2.800 1.100-5.900L3.500 9.700l5.900-.800z', bol: 'M4 7h16v3.500a1.800 1.800 0 0 0 0 3.500V17H4v-3a1.800 1.800 0 0 0 0-3.500zM14 7v10', mal: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16', ayu: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.500 9.500a2.500 2.500 0 1 1 3.700 2.200c-.800.500-1.200 1-1.200 1.800M12 17v.010', rayo: 'M13 3L5 13.500h6L10 21l8-10.500h-6z', gus: 'M7 11v9H4v-9zM7 11l4-7a2.300 2.300 0 0 1 2.300 2.700L12.800 10H18a2 2 0 0 1 2 2.300l-1 6A2 2 0 0 1 17 20H7', moto: 'M6 18a2.500 2.500 0 1 0 0-.010M18 18a2.500 2.500 0 1 0 0-.010M8.500 17.500h6L17 8h-3M4 12h6l2 5.500'
};
const Ic = ({ n, s = 22, ll }) => <svg width={s} height={s} viewBox="0 0 24 24" fill={ll ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={T[n]} /></svg>;
const Est = ({ s = 15 }) => <svg className="est" width={s} height={s} viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.500l2.900 6.100 6.600.900-4.800 4.700 1.200 6.700L12 17.700 6.100 20.900l1.200-6.700L2.500 9.500l6.600-.900z" /></svg>;
const Img = ({ n, ...p }) => <img src={I[n]} alt="" draggable="false" {...p} />;
const Ver = () => <svg className="ver" width="17" height="17" viewBox="0 0 24 24" role="img" aria-label="Verificado"><circle cx="12" cy="12" r="10" fill="#5F43EE" /><path d="M7.500 12.300l3 3 6-6.300" stroke="#fff" strokeWidth="2.400" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const mueve = (el, k, o) => { if (el && el.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) el.animate(k, { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)', ...o }); };
const ancho = () => innerWidth >= 960;

/* Una hoja: sube desde abajo en el teléfono, en el centro en la computadora */
function Hoja({ t, cerrar, pie, children, atras }) {
  const r = useRef();
  useEffect(() => { mueve(r.current, ancho() ? [{ transform: 'scale(.96)', opacity: 0 }, { transform: 'none', opacity: 1 }] : [{ transform: 'translateY(100%)' }, { transform: 'none' }]); const k = (e) => e.key === 'Escape' && cerrar(); addEventListener('keydown', k); document.body.style.overflow = 'hidden'; if (!r.current.contains(document.activeElement)) r.current.focus({ preventScroll: true }); return () => { removeEventListener('keydown', k); document.body.style.overflow = ''; }; }, []);
  return <div className="velo" onClick={(e) => e.target === e.currentTarget && cerrar()}><section className="hoja" ref={r} role="dialog" aria-modal="true" aria-label={t} tabIndex="-1">
    <header className="hj">{atras ? <button className="red" onClick={atras} aria-label="Volver"><Ic n="atras" /></button> : <span className="red" />}<b>{t}</b><button className="red" onClick={cerrar} aria-label="Cerrar"><Ic n="x" /></button></header>
    <div className="hc">{children}</div>{pie && <footer className="hp">{pie}</footer>}</section></div>;
}
const Cant = ({ q, menos, mas, min = 0, f }) => <div className="cant"><button onClick={menos} disabled={q <= min} aria-label="Quitar uno"><Ic n="menos" s={18} /></button><b>{f ? f(q) : q}</b><button onClick={mas} aria-label="Agregar otro"><Ic n="mas" s={18} /></button></div>;

const Nota = ({ n }) => !n.nr ? <span className="nt"><b>Nuevo</b></span> : <span className="nt"><b>{n.r}</b><Est /> ({n.nr})</span>;
const linea = (n) => n.lin ? n.lin : n.menu ? (n.envG ? `Delivery gratis, ${n.eta}` : n.env ? `Delivery ${$$(n.env)}, ${n.eta}` : `Para recoger, ${n.eta}`) : n.sin || (n.desde ? `Con cita, desde ${$(n.desde)}` : 'Con cita, la visita es gratis');
function Tarj({ n, a, chica }) {
  const g = a.s.guard[n.id];
  return <article className={'tarj' + (chica ? ' ch' : '')}><button className="tb" onClick={() => a.ve('neg', { id: n.id })}><span className="tf"><Img n={n.f} />{!n.ab && <em>{n.h}</em>}{(n.of || n.et) && <i>{n.of || n.et}</i>}</span>
    <span className="tn"><b>{n.n}</b>{n.ver ? <Ver /> : null}</span><span className="td"><Nota n={n} />, a {n.mi} mi, {n.sub.toLowerCase()}</span><span className="td">{linea(n)}</span></button>
    <button className={'cora' + (g ? ' si' : '')} aria-label={(g ? 'Quitar de guardados ' : 'Guardar ') + n.n} aria-pressed={!!g} onClick={(e) => { mueve(e.currentTarget, [{ transform: 'scale(1)' }, { transform: 'scale(1.300)' }, { transform: 'scale(1)' }]); a.guarda(n.id); }}><Ic n="cor" s={21} ll={g} /></button></article>;
}
const Sec = ({ t, ver, children, a }) => <section className="sec"><div className="st"><h2>{t}</h2>{ver && <button className="lnk" onClick={ver}>Ver todo</button>}</div>{children}</section>;

const Fila = ({ n, a }) => <button className="filn" onClick={() => a.ve('neg', { id: n.id })}><Img n={n.f} /><span><span className="tn"><b>{n.n}</b>{n.ver ? <Ver /> : null}</span><small><Nota n={n} />, a {n.mi} mi</small><small>{linea(n)}</small><small className={n.ab ? 'abi' : 'cer'}>{n.h}</small></span></button>;

const Ata = ({ a, t, children }) => <div className="ata"><button className="red" onClick={a.atras} aria-label="Volver"><Ic n="atras" /></button><h1>{t}</h1>{children}</div>;

const CALLES = <><rect width="100" height="100" fill="#EEF0F2" /><path d="M0 78h34l10 22H0zM74 0h26v18L82 14z" fill="#DDEEDD" /><path d="M0 92C20 80 30 96 52 88s30-14 48-6" stroke="#CFE3F5" strokeWidth="4" fill="none" /><g stroke="#fff" fill="none"><path d="M0 57h100M46 0v100" strokeWidth="2.600" /><path d="M0 40h100M0 26h100M0 72h100M22 0v100M34 0v100M60 0v100M74 0v100M88 0v100M10 0v100" strokeWidth="1.200" /><path d="M0 8L100 70" strokeWidth="1.800" /></g></>;
const Mapa = ({ res, pin, sp, k = 1 }) => <div className="mapa" onClick={() => sp(null)}><svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{CALLES}</svg><span className="yo" style={{ left: '48%', top: '48%' }} />{res.map((n) => <button key={n.id} className={'pin' + (pin === n.id ? ' si' : '') + (n.ab ? '' : ' ce')} style={{ left: n.x + '%', top: n.y * k + '%' }} onClick={(e) => { e.stopPropagation(); sp(n.id); }} aria-label={n.n}>{n.r || 'Nuevo'}</button>)}</div>;

/* ---------- Página del negocio ---------- */
const subt = (c) => c.reduce((x, y) => x + y.u * y.q, 0);

function Plato({ n, p, a, cerrar }) {
  const [q, sq] = useState(1), [e, se] = useState(() => (p.o || []).map((g) => (g.uno ? [0] : []))), [nota, sn] = useState(''), [cam, sc] = useState(false);
  const ex = (p.o || []).flatMap((g, i) => e[i].map((k) => g.l[k])), u = p.p + ex.reduce((s, x) => s + x[1], 0);
  const mete = (limpia) => { if (a.s.carro.length && a.s.neg !== n.id && !limpia) return sc(true); a.agrega(n.id, { p, q, u, ex: ex.map((x) => x[0]), nota: nota.trim() }, limpia); cerrar(); };
  return <Hoja t={cam ? 'Tienes otro pedido' : p.n} cerrar={cerrar} pie={cam ? <><button className="b2" onClick={cerrar}>No, dejarlo</button><button className="gde" onClick={() => mete(true)}>Empezar uno nuevo</button></> : <><Cant q={q} min={1} menos={() => sq(q - 1)} mas={() => sq(q + 1)} /><button className="gde bar" onClick={() => mete()}><span>Agregar</span><span>{$$(u * q)}</span></button></>}>
    {cam ? <p className="pcam">Ya tienes comida de {neg(a.s.neg).n}. Un pedido es de un solo negocio. Si empiezas uno nuevo, ese se borra.</p> : <><Img n={p.f} className="pgr" /><p className="pdes">{p.d}</p>
      {(p.o || []).map((g, i) => <fieldset key={g.t} className="ops"><legend>{g.t}<small>{g.uno ? 'Escoge una' : 'Si quieres'}</small></legend>{g.l.map(([l, c], k) => { const si = e[i].includes(k); return <label key={l} className="opc"><input type={g.uno ? 'radio' : 'checkbox'} name={g.t} checked={si} onChange={() => se(e.map((v, j) => (j !== i ? v : g.uno ? [k] : si ? v.filter((z) => z !== k) : [...v, k])))} /><span>{l}</span>{c > 0 && <b>+{$$(c)}</b>}</label>; })}</fieldset>)}
      <label className="campo"><b>Nota para la cocina</b><input value={nota} onChange={(x) => sn(x.target.value)} maxLength="120" placeholder="Sin cilantro" /></label></>}
  </Hoja>;
}
function Carro({ a, lado, n }) {
  const c = a.s.neg === (n ? n.id : a.s.neg) ? a.s.carro : [];
  if (lado && !c.length) return <div className="vac"><Img n={n.mk ? 'mercado' : 'k-pedidos'} /><b>{n.mk ? 'Tu compra está vacía' : 'Tu pedido está vacío'}</b><p>{n.mk ? 'Toca un producto para agregarlo.' : 'Toca un plato para agregarlo.'}</p></div>;
  return <>{lado && <h2>{n.mk ? 'Tu compra' : 'Tu pedido'}</h2>}{c.map((x, i) => <div className="ren" key={i}><Img n={x.p.f} /><div><b>{x.p.n}</b>{x.ex.length > 0 && <small>{x.ex.join(', ')}</small>}{x.nota && <small>«{x.nota}»</small>}<small>{$$(x.u * x.q)}</small></div><Cant q={x.q} f={x.p.lb ? Me.lbs : null} menos={() => a.cant(i, -1)} mas={() => a.cant(i, 1)} /></div>)}{lado && <button className="gde bar" onClick={() => a.ve('pagar')}><span>Ir a pagar</span><span>{$$(subt(c))}</span></button>}</>;
}

/* ---------- Cita ---------- */
const DIAS = [['Lun', 28, 'lunes 28'], ['Mar', 29, 'martes 29'], ['Mié', 30, 'miércoles 30'], ['Jue', 31, 'jueves 31'], ['Sáb', 2, 'sábado 2'], ['Lun', 4, 'lunes 4'], ['Mar', 5, 'martes 5']];
const HORAS = ['10:00 AM', '10:30 AM', '11:30 AM', '1:00 PM', '1:30 PM', '3:00 PM', '4:30 PM', '5:30 PM'];
function Cita({ a, d, cerrar }) {
  const n = neg(d.neg), [sel, ss] = useState(d.s ? [d.s] : []), [paso, sp] = useState(d.s ? 1 : 0), [quien, sq] = useState(d.quien || ''), [dia, sd] = useState(0), [hora, sh] = useState(''), [ya, sy] = useState(false);
  const sv = n.serv.filter((s) => sel.includes(s.n)), tot = sv.reduce((x, s) => x + s.p, 0), min = sv.reduce((x, s) => x + s.min, 0), hs = HORAS.filter((_, i) => (i + dia * 2 + quien.length) % 3 !== 1), casa = n.cat === 'hogar';
  const dura = min >= 60 ? Math.floor(min / 60) + ' h' + (min % 60 ? ' ' + (min % 60) + ' min' : '') : min + ' min', pr = tot ? $(tot) : 'Gratis';
  if (ya) return <Hoja t="Cita" cerrar={cerrar} pie={<button className="gde" onClick={() => { cerrar(); a.ve('cu', { p: 'citas' }); }}>Ver mis citas</button>}><div className="listo"><Img n="k-citas" /><h2>Cita confirmada</h2><p>{DIAS[dia][2][0].toUpperCase() + DIAS[dia][2].slice(1)}, {hora}</p><p>{n.n}{quien ? ', con ' + quien : ''}</p><p className="gris">Te avisamos una hora antes. Puedes cancelarla gratis hasta el día anterior.</p></div></Hoja>;
  const conf = () => a.conCuenta(() => { a.cita({ neg: n.id, s: sel.join(', '), dia: DIAS[dia][2], hora, quien, p: pr }); sy(true); }, 'Entra para hacer la cita. La hora que escogiste se queda igual.');
  return <Hoja t={paso ? 'Escoge la hora' : 'Escoge el servicio'} cerrar={cerrar} atras={paso ? () => sp(0) : null} pie={paso ? <button className="gde bar" disabled={!hora} onClick={conf}><span>{hora ? `Confirmar, ${hora}` : 'Escoge una hora'}</span><span>{pr}</span></button> : <button className="gde bar" disabled={!sel.length} onClick={() => sp(1)}><span>Seguir</span><span>{sel.length ? pr : ''}</span></button>}>
    {!paso ? n.serv.map((s) => <label key={s.n} className="opc gdo"><input type="checkbox" checked={sel.includes(s.n)} onChange={() => ss(sel.includes(s.n) ? sel.filter((x) => x !== s.n) : [...sel, s.n])} /><span><b>{s.n}</b><small>{dura(s.min)}</small></span><b>{s.p ? $(s.p) : 'Gratis'}</b></label>) : <>
      <p className="rescita"><b>{sel.join(' y ')}</b><small>{dura}. {tot ? (casa ? 'Pagas cuando terminen.' : 'Pagas en el local.') : 'No pagas nada por la visita.'}</small></p>
      {n.equipo && n.equipo.length > 1 && <><h3>Con quién</h3><div className="qui"><button className={!quien ? 'si' : ''} onClick={() => { sq(''); sh(''); }}><span className="cq"><Ic n="gente" s={26} /></span>Cualquiera</button>{n.equipo.map(([x, f]) => <button key={x} className={quien === x ? 'si' : ''} onClick={() => { sq(x); sh(''); }}><Img n={f} />{x}</button>)}</div></>}
      <h3>Diciembre y enero</h3><div className="dias">{DIAS.map((x, i) => <button key={i} className={dia === i ? 'si' : ''} onClick={() => { sd(i); sh(''); }}><small>{i ? x[0] : 'Hoy'}</small><b>{x[1]}</b></button>)}</div>
      <h3>Horas libres</h3><div className="hrs">{hs.map((h) => <button key={h} className={hora === h ? 'si' : ''} onClick={() => sh(h)}>{h}</button>)}</div></>}
  </Hoja>;
}

/* ---------- Entrar ---------- */
function Entrar({ a, d, cerrar }) {
  const [paso, sp] = useState(0), [tel, st] = useState(''), [cod, sc] = useState(''), [nom, sn] = useState(''), num = tel.replace(/\D/g, '').slice(0, 10), fmt = (x) => (x.length > 6 ? `(${x.slice(0, 3)}) ${x.slice(3, 6)}-${x.slice(6)}` : x.length > 3 ? `(${x.slice(0, 3)}) ${x.slice(3)}` : x);
  const fin = () => { a.p({ yo: nom.trim() }); cerrar(); d.luego && d.luego(); };
  const env = (e) => { e.preventDefault(); if (paso === 0 && num.length === 10) sp(1); if (paso === 1 && cod.length === 6) sp(2); if (paso === 2 && nom.trim().length > 1) fin(); };
  return <Hoja t="Entrar" cerrar={cerrar} atras={paso ? () => sp(paso - 1) : null}><form className="ent" onSubmit={env} key={paso}>
    {paso === 0 && <><h2>¿Cuál es tu teléfono?</h2><p>{d.por || 'Te mandamos un código por mensaje. No hay contraseñas.'}</p><label className="tel"><span>+1</span><input autoFocus inputMode="tel" autoComplete="tel-national" value={fmt(num)} onChange={(e) => st(e.target.value)} placeholder="(570) 555-0122" aria-label="Teléfono" /></label><button className="gde" disabled={num.length < 10}>Enviarme el código</button></>}
    {paso === 1 && <><h2>Escribe el código</h2><p>Lo mandamos al {fmt(num)}. En este dibujo sirve cualquier número de 6 cifras.</p><label className="cdg"><input autoFocus inputMode="numeric" autoComplete="one-time-code" value={cod} onChange={(e) => sc(e.target.value.replace(/\D/g, '').slice(0, 6))} aria-label="Código de 6 cifras" />{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={i === cod.length ? 'aq' : ''}>{cod[i] || ''}</i>)}</label><button className="gde" disabled={cod.length < 6}>Verificar</button></>}
    {paso === 2 && <><h2>¿Cómo te llamas?</h2><p>Es tu primera vez. Así te reconocen los negocios.</p><label className="tel"><input autoFocus autoComplete="name" value={nom} onChange={(e) => sn(e.target.value)} placeholder="Nombre y apellido" aria-label="Nombre y apellido" /></label><button className="gde" disabled={nom.trim().length < 2}>Listo</button></>}
  </form></Hoja>;
}

/* ---------- La app ---------- */
const PAGS = { inicio: Inicio, buscar: Buscar, cats: Cats, lista: Lista, neg: Negocio, pagar: (x) => { const n = neg(x.a.s.neg); return n && PAR[n.id] ? <Fo.PagCam a={x.a} /> : n && n.mk ? <Me.PagarM a={x.a} /> : <G.Pagar a={x.a} />; }, apartar: Ti.Apartar, rentar: Ti.Rentar, carrod: Ve.CarroD, casad: Ve.CasaD, visita: Ve.Visita, op: Op.Op, ayudaop: Op.AyudaOp, pide: Co.Pide, cotd: Co.CotD, urg: Urgencia, urgs: UrgS, fogon: Fo.VentaF, fogpag: Fo.PagFog, camiones: Fo.Camiones, pastel: Es.Pastel, paspag: Es.PagPas, fogpl: Es.PagLink, semana: Es.Semana, platos: Es.Platos, espd: Es.EspD, vivo: G.Vivo, ped: G.Ped, ayudap: G.AyudaP, compa: K.CompaP, compae: K.CompaE, casonv: K.CasoNv, caso: K.Caso, reporta: K.Reporta, discri: K.Discri, centro: K.Centro, arti: K.Arti, yo: C.Yo, cu: C.Cu, citad: C.CitaD, chat: C.Chat, avisos: C.Avisos, publica: Pu.Publica, recupera: Pu.Recupera, pasar: Pu.Pasar, traspaso: Pu.Traspaso, pidep: Pp.PideP, propd: Pp.PropD, com: M.Muro, hilo: M.Hilo, nuevo: M.Nuevo, recom: M.Recom, vecino: M.Vecino, rango: M.Rango, tabla: M.Tabla, monedas: M.Monedas, chismes: M.Hoyb, dms: M.Dms, dm: M.Dm, evt: E.Eventos, evd: E.Evento, evb: E.Boletos1, evpg: E.PagarE, evo: E.Orden, evr: E.Recibir, evpub: E.PublicaE };
const ZONA = { com: ['hilo', 'nuevo', 'recom', 'vecino', 'rango', 'tabla', 'monedas', 'chismes', 'dms', 'dm'], evt: ['evd', 'evb', 'evpg', 'evo', 'evr', 'evpub'], yo: ['publica', 'recupera', 'pasar', 'traspaso', 'propd', 'cu', 'citad', 'ped', 'op', 'ayudaop', 'cotd', 'urgs', 'espd', 'platos', 'paspag', 'fogpl', 'ayudap', 'compa', 'compae', 'casonv', 'caso', 'reporta', 'centro', 'arti'], cats: ['pidep', 'lista', 'neg', 'apartar', 'rentar', 'carrod', 'casad', 'visita', 'pide', 'urg', 'fogon', 'fogpag', 'camiones', 'pastel', 'semana', 'pagar'] };
const HOJAS = { item8: Pp.ItemH, recib8: Pp.Recib8, visor8: Pp.Visor8, compa: K.CompaH, compaw: K.CompaW, carf: Fo.CarF, prodf: Fo.ProdF, paradas: Fo.ParadasH, pausah: Es.PausaH, horah: Es.HoraH, escog: Co.Escog, apartz: Co.Apartz, pideh: Co.PideH, articulo: Ti.Articulo, devuelve: Op.Devuelve, repv: Ve.RepV, entrar: Entrar, cita: Cita, ciudad: Ciudad, idioma: Idioma, menu: Menu, visor: Visor, reglas: M.ReglasH, edic: M.Edic, busneg: M.BusNeg, qrc: M.QrC, orga: E.Orga, ayo: E.AyudaO, cano: E.CancO, carro: Carro1, direc: G.Direc, dire: G.Dire, entregar: G.Entregar, cuando: G.Cuando, alergia: G.Alergia, cupon: G.Cupon, propina: G.Propina, tarjetas: G.Tarjetas, banco: G.Banco, cancelar: G.Cancelar, recibo: G.Recibo, fotoe: G.FotoE, tarn: C.TarN, dice: C.Dice, llena: C.Llena, mueve: C.Mueve, resena: C.Resena, mas: C.MasH };
const TABS = [['inicio', 'Inicio', 'casa'], ['cats', 'Negocios', 'tienda'], ['com', 'Comunidad', 'gente'], ['evt', 'Eventos', 'cal'], ['yo', 'Yo', 'yo']];
function App() {
  const [s, set] = useState(() => ({ dirs: G.DIR0, dir: 0, tars: G.TAR0, tar: 0, puerta: false, inst: '', cuando: '', alergia: null, cupon: 0, hist: G.HIST(), ayudas: {}, casos: CASOS0, casosG: CASOS0, cmpE: '', resen: {}, citasE: C.CIT0, entre: 0, ords: ORD0, voy: {}, lista: {}, evf: { dia: null, g: '', sel: {}, or: 'Fecha' }, mios: M.MIAS, comen: {}, vp: {}, trad: {}, guardP: {}, enc: {}, megus: {}, sirve: {}, sumo: {}, oculta: {}, callo: {}, bloq: {}, dm: {}, mone: 340, canje: [], msj: {}, toca: {}, hizo: [], equi: [['Calefacción de gas', 'Goodman', 'Garantía hasta 05/2027'], ['Calentador de agua', 'Rheem', 'Garantía vencida']], milla: '84,210', seg: [['Highmark', 'Para mí', '8841'], ['Medicaid', 'Mi hijo o hija', '2093']], vec: {}, avc: {}, turno: 1, foto: 0, correo: '', ciudad: 'Hazleton', radio: 5, guard: {}, carro: [], neg: null, modo: 'casa', pago: 'tarj', prop: 300, yo: '', pedido: null, citas: [], avisos: [], lugar: 'Centro', idioma: 'es', rec: ['mofongo', 'plomero ahora'], guardE: {}, props: PRO0, propv: PROV, pub: null, recu: null, tras: null, recib: '', ops: Op.OPS0, cots: COT0, esps: ESP0, fg: {}, fgv: {}, avF: {}, sigF: {}, par: {}, bol: null, voto: {}, resp: {}, avisar: {}, pidio: {}, carroMio: '' }));
  const [pila, sp] = useState([{ v: 'inicio', k: 0 }]), [hojas, sh] = useState([]), [av, sav] = useState(null), k = useRef(1), pr = useRef(), dir = useRef(0), r = pila[pila.length - 1], tm = useRef();
  const p = (o) => set((x) => ({ ...x, ...(typeof o === 'function' ? o(x) : o) }));
  const ve = (v, o) => { const y = scrollY; dir.current = 1; sp((l) => [...l.slice(0, -1), { ...l[l.length - 1], y }, { v, ...o, k: k.current++ }]); };
  const a = { s, r, p, ve, atras: () => { dir.current = -1; sp((l) => (l.length > 1 ? l.slice(0, -1) : [{ v: 'inicio', k: k.current++ }])); }, cambia: (v, o) => { dir.current = 1; sp((l) => [...l.slice(0, -1), { v, ...o, k: k.current++ }]); }, tab: (v, t) => { dir.current = 0; sp([{ v, t, k: k.current++ }]); },
    abre: (h, d) => sh((l) => [...l, { h, d, k: k.current++ }]), avisa: (t, b, f) => { clearTimeout(tm.current); sav({ t, b, f, k: k.current++ }); tm.current = setTimeout(() => sav(null), b ? 10000 : 2600); },
    guarda: (id) => { a.avisa(s.guard[id] ? 'Quitado de guardados' : 'Guardado'); p({ guard: { ...s.guard, [id]: !s.guard[id] } }); },
    agrega: (id, it, limpia) => p((x) => { const c = limpia || x.neg !== id ? [] : x.carro, i = c.findIndex((y) => y.p.id === it.p.id && y.ex.join() === it.ex.join() && y.nota === it.nota); return { neg: id, modo: neg(id).env || neg(id).envG ? x.modo : 'recoger', carro: i < 0 ? [...c, it] : c.map((y, j) => (j === i ? { ...y, q: y.q + it.q, u: y.p.tr ? Pp.pq(y.p, y.q + it.q) : y.u } : y)) }; }),
    cant: (i, d) => p((x) => ({ carro: x.carro.map((y, j) => (j === i ? { ...y, q: y.q + d, u: y.p.tr ? Pp.pq(y.p, y.q + d) : y.u } : y)).filter((y) => y.q >= (y.p.may ? y.p.min || 1 : 1)) })),
    conCuenta: (f, por) => (s.yo ? f() : a.abre('entrar', { por, luego: f })), cita: (c) => p((x) => ({ citas: [c, ...x.citas], avisos: [[c.neg, `Cita confirmada: ${c.dia}, ${c.hora}`, 'Hoy'], ...x.avisos] })),
    pide: (k) => { p((x) => ({ pedido: { neg: x.neg, c: x.carro, k, total: k.total, modo: x.modo, pago: x.pago, tar: `${x.tars[x.tar] ? x.tars[x.tar].m + ' ' + x.tars[x.tar].n : ''}`, dir: x.dirs[x.dir], puerta: x.puerta && x.modo === 'casa', cuando: x.cuando, alergia: x.alergia, dd: x.modo === 'casa' && neg(x.neg).dd, num: '#1056', paso: 0, av: 0 }, resen: { ...x.resen, '#1056': undefined }, carro: [], modo: 'casa', cupon: 0, alergia: null, cuando: '' })); dir.current = 1; sp([{ v: 'inicio', k: k.current++ }, { v: 'vivo', k: k.current++ }]); }, otra: (o) => G.otra(a, o),
    nueva: (o, p) => { set((x) => ({ ...x, ops: [{ ...o, nu: 1 }, ...x.ops], avisos: [[o.neg, Op.enOp(o).t, 'Ahora'], ...x.avisos] })); dir.current = 1; sp([{ v: 'inicio', k: k.current++ }, { v: 'cu', p, k: k.current++ }, { v: 'op', num: o.num, k: k.current++ }]); },
    cota: (o) => { set((x) => ({ ...x, cots: [{ ...o, nu: 1 }, ...x.cots], avisos: [[o.a[0], `${Co.enCot(o).t}: ${o.n.toLowerCase()}`, 'Ahora'], ...x.avisos] })); dir.current = 1; sp([{ v: 'inicio', k: k.current++ }, { v: 'cu', p: 'cotiza', k: k.current++ }, { v: o.ty === 'em' ? 'urgs' : 'cotd', num: o.num, k: k.current++ }]); },
    esp: (o) => { set((x) => ({ ...x, leidos: 0, esps: [{ ...o, nu: 1 }, ...x.esps.filter((y) => y.num !== o.num && !(o.ty === 'sem' && y.ty === 'sem' && y.e === 'term'))], avisos: [[o.neg, Es.TX(o).t, 'Ahora'], ...x.avisos] })); dir.current = 1; sp([{ v: 'inicio', k: k.current++ }, { v: 'cu', p: 'pedidos', k: k.current++ }, { v: 'espd', num: o.num, k: k.current++ }]); },
    prop: (o) => { set((x) => ({ ...x, leidos: 0, props: [{ ...o, nu: 1 }, ...x.props], avisos: [[o.neg, Pp.TXP(o).t, 'Ahora', o.num], ...x.avisos] })); dir.current = 1; sp([{ v: 'inicio', k: k.current++ }, { v: 'cu', p: 'citas', k: k.current++ }, { v: 'propd', num: o.num, k: k.current++ }]); },
    sale: () => a.abre('dice', { t: '¿Cerrar sesión?', x: 'Para volver a entrar te pedimos tu teléfono.', si: 'Cerrar sesión', al: () => { p({ yo: '' }); a.tab('yo'); a.avisa('Saliste de tu cuenta'); } }),
    borra: () => a.abre('llena', { t: 'Borrar mi cuenta', x: 'Tienes 30 días para arrepentirte. Después se borran tu perfil, tus mensajes y lo que guardaste.', c: [{ k: 'b', t: 'Escribe BORRAR para confirmar', p: 'BORRAR' }], si: 'Borrar mi cuenta', y: 'Los recibos se guardan 7 años, como pide la ley.', al: (f) => (f.b.trim().toUpperCase() === 'BORRAR' ? (p({ borrar: 1 }), a.tab('yo')) : a.avisa('Escribe BORRAR para confirmar')) }), entrega: () => p((x) => ({ pedido: { ...x.pedido, paso: 4 } })) };
  const viva = s.pedido && s.pedido.paso < 3;
  useEffect(() => { if (!viva) return; const t = setInterval(() => set((x) => { const o = x.pedido; if (!o || o.paso > 2 || o.propone) return x; const dur = [5, 8, 12][o.paso], n = o.av + 0.25 / dur; if (n < 1) return { ...x, pedido: { ...o, av: n } }; const rec = o.modo !== 'casa', pp = o.paso === 0 && o.alergia && !o.visto, paso = pp ? 0 : rec && o.paso === 1 ? 3 : o.paso + 1, oo = { ...o, av: 0, paso, propone: pp }; return { ...x, pedido: oo, leidos: 0, avisos: [[o.neg, G.pasoDe(oo)[0], 'Ahora'], ...x.avisos.map((y) => (y[2] === 'Ahora' ? [y[0], y[1], 'Hace un momento'] : y))] }; }), 250); return () => clearInterval(t); }, [viva]);
  const espera = s.ops.find((o) => o.nu && o.sig && o.sig.length); useEffect(() => { if (!espera) return; const t = setTimeout(() => { const o = { ...espera, e: espera.sig[0], sig: espera.sig.slice(1) }; set((x) => ({ ...x, leidos: 0, ops: x.ops.map((y) => (y.num === o.num ? o : y)), avisos: [[o.neg, Op.enOp(o).t, 'Ahora'], ...x.avisos] })); a.avisa(Op.enOp(o).t); }, 7000); return () => clearTimeout(t); }, [espera && espera.num + espera.e]);
  const esperaC = s.cots.find((o) => o.nu && o.sig && o.sig.length); useEffect(() => { if (!esperaC) return; const t = setTimeout(() => { const o = { ...esperaC, e: esperaC.sig[0], sig: esperaC.sig.slice(1) }; set((x) => ({ ...x, leidos: 0, cots: x.cots.map((y) => (y.num === o.num ? o : y)), avisos: [[o.a[0], Co.enCot(o).t, 'Ahora'], ...x.avisos] })); a.avisa(Co.enCot(o).t); }, 6000); return () => clearTimeout(t); }, [esperaC && esperaC.num + esperaC.e]);
  const esperaE = s.esps.find((o) => o.nu && o.sig && o.sig.length); useEffect(() => { if (!esperaE) return; const t = setTimeout(() => { const o = { ...esperaE, e: esperaE.sig[0], sig: esperaE.sig.slice(1) }; set((x) => ({ ...x, leidos: 0, esps: x.esps.map((y) => (y.num === o.num ? o : y)), avisos: [[o.neg, Es.TX(o).t, 'Ahora'], ...x.avisos] })); a.avisa(esperaE.e === 'aler' ? 'Dijeron que sí a tu alergia' : Es.TX(o).t); }, 7000); return () => clearTimeout(t); }, [esperaE && esperaE.num + esperaE.e]);
  const esperaP = s.props.find((o) => o.nu && o.sig && o.sig.length); useEffect(() => { if (!esperaP) return; const t = setTimeout(() => { const o = { ...esperaP, e: esperaP.sig[0], sig: esperaP.sig.slice(1), cu: esperaP.sig[0] === 'ok' && esperaP.cu === 'Cuando te confirmen' ? 'Empieza hoy' : esperaP.cu }; set((x) => ({ ...x, leidos: 0, props: x.props.map((y) => (y.num === o.num ? o : y)), avisos: [[o.neg, Pp.TXP(o).t, 'Ahora', o.num], ...x.avisos] })); a.avisa(Pp.TXP(o).t); }, 7000); return () => clearTimeout(t); }, [esperaP && esperaP.num + esperaP.e]);
  const te = s.tras && s.tras.e, re = s.recu && s.recu.e; useEffect(() => { const sg = { esp: 'acep', acep: 'si' }[te]; if (!sg) return; const t = setTimeout(() => { p((x) => (x.tras && x.tras.e === te ? { tras: { ...x.tras, e: sg } } : {})); a.avisa(sg === 'si' ? 'Ya no es tuyo' : 'Ya lo aceptaron'); }, 9000); return () => clearTimeout(t); }, [te]);
  useEffect(() => { if (re !== 'rev') return; const t = setTimeout(() => { const no = s.recu.doc === 'Otro documento'; p((x) => (x.recu ? { recu: { ...x.recu, e: no ? 'no' : 'si' } } : {})); a.avisa(no ? 'No pudimos aprobarlo' : `${s.recu.n} ya es tuyo`); }, 9000); return () => clearTimeout(t); }, [re]);
  const pasoA = s.pedido && s.pedido.paso + (s.pedido.propone ? 0.5 : 0); useEffect(() => { if (pasoA > 0 && pasoA < 4 && r.v !== 'vivo') a.avisa(G.pasoDe(s.pedido)[0]); }, [pasoA]);
  useLayoutEffect(() => { scrollTo({ top: dir.current < 0 ? r.y || 0 : 0, behavior: 'instant' }); if (dir.current) mueve(pr.current, [{ transform: `translateX(${dir.current * 26}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260 }); }, [r.k]);
  const V = PAGS[r.v], cu = s.carro.reduce((x, y) => x + (y.p.lb ? 1 : y.q), 0), raiz = ['inicio', 'cats', 'com', 'evt', 'yo'].includes(r.v), cierra = (q) => sh((l) => l.filter((x) => x.k !== q)), nav = (x) => r.v === x[0] || !!(ZONA[x[0]] || []).includes(r.v), nue = s.leidos ? 0 : (s.yo ? 3 : 0) + s.avisos.length;
  return <div className={'app v-' + r.v + (s.letra ? ' let' : '')}>
    <header className="top"><div className="topd"><button className="logo" onClick={() => a.tab('inicio')}>To'Latino</button>
      <div className="busq"><button className="bus" onClick={() => ve('buscar')}><Ic n="lupa" s={20} /><span>{ancho() ? 'Busca un negocio, un plato o un servicio' : '¿Qué buscas?'}</span></button><button className="ciu" onClick={() => a.abre('ciudad')} aria-label={`Buscas en ${s.ciudad}, ${s.lugar}, hasta ${s.radio} millas. Cambiar`}><Ic n="pin" s={18} /><b>{s.ciudad}</b><span className="solo-c">{s.lugar}, {s.radio} mi</span><Ic n="abajo" s={15} /></button></div>
      <nav className="solo-c men">{TABS.slice(1, 4).map((x) => <button key={x[1]} className={nav(x) ? 'si' : ''} onClick={() => a.tab(x[0], x[3])}>{x[1]}</button>)}</nav>
      <button className="red idi" onClick={() => a.abre('idioma')} aria-label="Idioma">{s.idioma === 'es' ? 'ES' : 'EN'}</button><button className="red cam" onClick={() => { a.conCuenta(() => ve('avisos'), 'Entra para ver tus avisos.'); }} aria-label="Avisos"><Ic n="camp" />{nue > 0 && <i>{nue}</i>}</button>{cu > 0 && <button className="red cam" onClick={() => ve('pagar')} aria-label={`Tu pedido, ${cu}`}><Ic n="bolsa" /><i>{cu}</i></button>}{s.yo ? <button className="red" onClick={() => a.abre('menu')} aria-label="Tu cuenta"><span className="inic">{s.yo[0].toUpperCase()}</span></button> : <button className="b1 entb" onClick={() => a.abre('entrar', {})}>Entrar</button>}</div></header>
    <main ref={pr} key={r.k}><V a={a} /></main>
    {raiz && <nav className="nav" aria-label="Secciones">{TABS.map((x) => <button key={x[1]} className={nav(x) ? 'si' : ''} aria-current={nav(x) ? 'page' : undefined} onClick={() => a.tab(x[0], x[3])}><Ic n={x[2]} s={24} />{x[1]}</button>)}</nav>}
    {hojas.map((h) => { const H = HOJAS[h.h]; return <H key={h.k} a={a} d={h.d || {}} cerrar={() => cierra(h.k)} />; })}
    <div className="avi" role="status">{av && <span key={av.k}>{av.t}{av.b && <button onClick={() => { sav(null); av.f(); }}>{av.b}</button>}</span>}</div></div>;
}
const Mapa1 = ({ n }) => <div className="mapa"><svg viewBox={`${Math.min(60, Math.max(0, n.x - 20))} ${Math.min(76, Math.max(0, n.y - 12))} 40 24`} preserveAspectRatio="xMidYMid slice" aria-label={'Mapa: ' + n.dir} role="img">{CALLES}<circle cx={n.x} cy={n.y} r="2.6" fill="#5F43EE" opacity=".2" /><circle cx={n.x} cy={n.y} r="1.3" fill="#5F43EE" stroke="#fff" strokeWidth=".5" /></svg></div>;
export { Ic, Est, Img, Ver, Hoja, Plato, Carro, Mapa1, $, $$, neg, linea, subt, ancho, DIAS, Tarj, Sec, Ata, Nota, Fila, Mapa, mueve, Cant, CALLES, HORAS, dura };
createRoot(document.getElementById('app')).render(<App />);
