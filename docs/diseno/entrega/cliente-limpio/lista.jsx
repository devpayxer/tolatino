import { Accesos } from './cot.jsx';
import { AccesosF, RielF } from './fog.jsx';
import React, { useState, useEffect } from 'react';
import { Ic, Img, Hoja, Tarj, Sec, Ata, Fila, Mapa, ancho, $ } from './app.jsx';
import { CATS, NEG, LIB } from './datos.js';
import { cfgDe, pasa, cuenta, marcadas, pon } from './filtros.js';

const mem = {}; // cómo quedó cada lista, para volver igual
const ORD = [['rel', 'Relevancia', () => 0], ['cerca', 'Más cerca', (x, y) => x.mi - y.mi], ['nota', 'Mejor calificados', (x, y) => y.r - x.r || y.nr - x.nr], ['res', 'Más reseñas', (x, y) => y.nr - x.nr]];
const cuantos = (n) => (n === 1 ? '1 negocio' : n + ' negocios');
const sinAc = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function Grupos({ gs, sel, set, base }) {
  const [mas, sm] = useState({});
  return gs.filter((x) => !x.oculto).map((x) => { const l = x.ops.map((o) => [o, cuenta(base, sel, gs, x, o)]).filter(([o, c]) => c || (sel[x.id] || []).includes(o[0])), v = mas[x.id] ? l : l.slice(0, 6), nada = x.nada && !(sel[x.id] || []).length; if (!l.length) return null;
    return <fieldset key={x.id} className="grf"><legend>{x.t}</legend><div>{x.nada && <button className={'opp' + (nada ? ' si' : '')} aria-pressed={!!nada} onClick={() => set({ ...sel, [x.id]: [] })}>{x.nada}</button>}{v.map(([o, c]) => { const si = (sel[x.id] || []).includes(o[0]); return <button key={o[0]} className={'opp' + (si ? ' si' : '')} aria-pressed={si} onClick={() => set(pon(sel, x, o[0]))}>{o[1]}{!x.nada && <small>{c}</small>}</button>; })}{l.length > 6 && !mas[x.id] && <button className="lnk" onClick={() => sm({ ...mas, [x.id]: 1 })}>Ver los {l.length}</button>}</div></fieldset>; });
}

export function Lista({ a }) {
  const c = a.r.cat, cat = CATS.find((x) => x[0] === c), cf = cfgDe(c), gs = cf.grupos, todos = NEG.filter((n) => (c === 'todo' || n.cat === c) && n.mi <= a.s.radio), m = mem[a.r.k] || {};
  const [sel, ss] = useState(m.sel || a.r.sel || {}), [q, sq] = useState(m.q || ''), [ord, so] = useState(m.ord || 'rel'), [pg, sp] = useState(m.pg || 0), [tab, st] = useState(m.tab || (cf.tabs || [['']])[0][0]), [map, sm] = useState(m.map || !!a.r.mapa), [pin, spi] = useState(null), [hoja, sh] = useState(null);
  useEffect(() => { mem[a.r.k] = { sel, q, ord, pg, tab, map }; });
  const gr = ancho(), t = sinAc(q.trim()), base = t ? todos.filter((n) => sinAc(`${n.n} ${n.sub} ${[...(n.menu || []), ...(n.prod || []), ...(n.ren || []), ...(n.serv || []), ...(n.its || [])].map((x) => x.n).join(' ')}`).includes(t)) : todos;
  const set = (x) => { ss(x); sp(0); spi(null); }, res = base.filter((n) => pasa(n, sel, gs)).sort(ord === 'rel' && !t && !marcadas(sel, gs).length && c !== 'todo' ? (x, y) => todos.indexOf(x) + (x.sp ? 3.5 : 0) - todos.indexOf(y) - (y.sp ? 3.5 : 0) : ORD.find((o) => o[0] === ord)[2]), mar = marcadas(sel, gs), limpio = !mar.length && !t, por = gr ? 12 : 8, pags = Math.ceil(res.length / por), ver = res.slice(pg * por, pg * por + por), p = pin && res.find((n) => n.id === pin);
  const gt = gs.find((x) => x.id === tab), nom = cat ? cat[1] : a.r.t || 'Negocios cerca de ti', borra = () => { set({}); sq(''); }, lib = limpio ? LIB[c] || [] : [], spon = todos.filter((n) => n.sp), cam = c === 'comida' ? todos.filter((n) => n.et === 'Camión').sort((x, y) => y.ab - x.ab) : [];
  const rap = cf.rap.map(([g, k]) => { const x = gs.find((y) => y.id === g); return [x, x.ops.find((o) => o[0] === k)]; }).filter(([, o]) => todos.some(o[2])), va = (n) => { sp(n); scrollTo({ top: 0, behavior: 'smooth' }); };
  if (!todos.length && !LIB[c]) return <div className="pag lis"><Ata a={a} t={nom} /><Extra c={c} a={a} /><div className="nada"><Img n={cat[2]} /><h2>Todavía no hay negocios aquí</h2><p>¿Conoces uno? Invítalo a publicar gratis, o te avisamos cuando llegue.</p><button className="gde" onClick={() => sh('invita')}>Recomendar un negocio</button><Avisame a={a} k={c} /></div>{hoja === 'invita' && <Invita a={a} cerrar={() => sh(null)} />}</div>;
  return <div className={'pag lis' + (map ? ' conm' : '')}><Ata a={a} t={nom}><button className="red solo" onClick={() => a.ve('buscar')} aria-label="Buscar en todo"><Ic n="lupa" /></button></Ata>
    <div className="lisg"><aside className="filc solo-c"><div className="st"><h2>Filtros</h2>{mar.length > 0 && <button className="lnk" onClick={borra}>Borrar todo</button>}</div><Grupos gs={gs} sel={sel} set={set} base={base} /></aside>
      <div className="lisc">{cat && <div className="lcab"><p className="gris">{cuantos(todos.length + (LIB[c] || []).length)}, {todos.filter((n) => n.ab).length} {todos.filter((n) => n.ab).length === 1 ? 'abierto' : 'abiertos'} ahora</p><label className="bmen"><Ic n="lupa" s={20} /><input value={q} onChange={(e) => { sq(e.target.value); sp(0); }} placeholder={`Buscar en ${nom}`} aria-label={`Buscar en ${nom}`} />{q && <button className="red" onClick={() => sq('')} aria-label="Borrar"><Ic n="x" s={18} /></button>}</label></div>}
        <Extra c={c} a={a} set={set} sel={sel} abre={() => sh('invita')} />
        {cf.tabs && <div className="qtab">{cf.tabs.length > 1 && <div className="qts" role="tablist">{cf.tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'si' : ''} onClick={() => st(k)}>{l}</button>)}</div>}
          <div className="riel icos" key={tab}>{gt.ops.map((o) => [o, cuenta(base, sel, gs, gt, o)]).filter(([o, n]) => n || (sel[tab] || []).includes(o[0])).map(([o, n]) => { const si = (sel[tab] || []).includes(o[0]); return <button key={o[0]} className={si ? 'si' : ''} aria-pressed={si} onClick={() => set(pon(sel, gt, o[0]))}><span className={o[3].startsWith('b-') ? 'ban' : ''}><Img n={o[3]} />{si && <i><Ic n="ok" s={14} /></i>}</span>{o[1]}<small>{n}</small></button>; })}</div></div>}
        <div className="chips"><button className={'chip ic solo' + (mar.length ? ' si' : '')} onClick={() => sh('filtros')}><Ic n="filtro" s={18} />Filtros{mar.length ? ` (${mar.length})` : ''}</button>{rap.map(([x, o]) => { const si = (sel[x.id] || []).includes(o[0]); return <button key={x.id + o[0]} className={'chip' + (si ? ' si' : '')} aria-pressed={si} onClick={() => set(pon(sel, x, o[0]))}>{o[1]}</button>; })}</div>
        {limpio && !map && cam.length > 0 && <Sec t="Camiones hoy" ver={() => a.ve('camiones')}><div className="riel">{cam.map((n) => <button key={n.id} className="camh" onClick={() => a.ve('neg', { id: n.id })}><Img n={n.f} /><span><b>{n.n}</b><small>{n.dir}</small><small className={n.ab ? 'abi' : ''}>{n.ab ? 'Está ahora' : n.h}</small></span></button>)}</div></Sec>}
        {limpio && !map && c === 'comida' && <RielF a={a} />}
        {limpio && !map && cat && spon.length > 0 && <Sec t="Patrocinados"><div className="riel spon">{spon.map((n) => <Tarj key={n.id} n={n} a={a} />)}</div></Sec>}
        <div className="cnt"><h2>{limpio && cat ? `Todos en ${nom}` : cuantos(res.length)}</h2><span className="ordm"><label>Ordenar <select value={ord} style={{ width: ORD.find((o) => o[0] === ord)[1].length + 3 + 'ch' }} onChange={(e) => { so(e.target.value); sp(0); }}>{ORD.map((o) => <option key={o[0]} value={o[0]}>{o[1]}</option>)}</select></label><button className="b2 solo-c" onClick={() => { sm(!map); spi(null); }}><Ic n={map ? 'lista' : 'mapa'} s={18} />{map ? 'Lista' : 'Mapa'}</button></span></div>
        {mar.length > 0 && <div className="marc">{mar.map(([x, o]) => <button key={x.id + o[0]} className="mrc" onClick={() => set(pon(sel, x, o[0]))} aria-label={'Quitar ' + o[1]}>{o[1]}<Ic n="x" s={15} /></button>)}<button className="lnk" onClick={borra}>Borrar todo</button></div>}
        <div className="cuer"><div className="rej">{ver.map((n) => <Tarj key={n.id} n={n} a={a} />)}</div>{map && <div className="mapw"><Mapa res={res} pin={pin} sp={spi} k={gr ? 1 : 0.76} />{p && <div className="mpc"><Fila n={p} a={a} /></div>}</div>}</div>
        {!res.length && !map && <div className="nada"><Img n={cat ? cat[2] : 'k-pagina'} /><h2>Ninguno con esos filtros</h2><p>Quita alguno, o recomienda un negocio que falte.</p><button className="gde" onClick={borra}>Borrar todo</button><button className="lnk" onClick={() => sh('invita')}>Recomendar un negocio</button></div>}
        {!map && pags > 1 && <nav className="pgs" aria-label="Páginas"><button className="b2" disabled={!pg} onClick={() => va(pg - 1)}>Anterior</button><span>Página {pg + 1} de {pags}</span><button className="b2" disabled={pg >= pags - 1} onClick={() => va(pg + 1)}>Siguiente</button></nav>}
        {!map && lib.length > 0 && <Sec t={`También en ${a.s.ciudad}`}><p className="gris">Todavía no manejan su página. Llama o pasa.</p><div className="lbs">{lib.map((l) => <button key={l[0]} className="lib" onClick={() => sh(l)}><span className="cir"><Ic n="tienda" /></span><span><b>{l[0]}</b><small>{l[1]}, a {l[2]} mi</small></span><Ic n="sig" s={20} /></button>)}</div></Sec>}
        {!map && cat && res.length > 0 && <div className="invt"><p><b>¿Falta uno que conoces?</b><small>Invítalo a publicar gratis.</small></p><button className="b2" onClick={() => sh('invita')}>Recomendar</button></div>}</div></div>
    <button className="flot" onClick={() => { sm(!map); spi(null); scrollTo(0, 0); }}><Ic n={map ? 'lista' : 'mapa'} s={20} />{map ? 'Lista' : 'Mapa'}</button>
    {hoja === 'filtros' && <Hoja t="Filtros" cerrar={() => sh(null)} pie={<><button className="b2" onClick={borra}>Borrar todo</button><button className="gde" onClick={() => sh(null)}>Ver {cuantos(res.length)}</button></>}><Grupos gs={gs} sel={sel} set={set} base={base} /></Hoja>}
    {hoja === 'invita' && <Invita a={a} cerrar={() => sh(null)} />}
    {Array.isArray(hoja) && <Hoja t={hoja[0]} cerrar={() => sh(null)}><p className="gris">{hoja[1]}, a {hoja[2]} mi</p>{[['tel', 'Llamar', hoja[3], `Llamando a ${hoja[0]}`], hoja[4] !== 'Va a tu casa' && ['giro', 'Cómo llegar', hoja[4], 'Abriendo el mapa']].filter(Boolean).map(([i, l, s, m]) => <button key={l} className="fcon" onClick={() => a.avisa(m)}><span className="cir"><Ic n={i} /></span><span><b>{l}</b><small>{s}</small></span><Ic n="sig" s={20} /></button>)}<div className="invt"><p><b>¿Es tuyo?</b><small>Reclámalo gratis y maneja tu página.</small></p><button className="b1" onClick={() => a.ve('recupera', { lib: hoja, f: (CATS.find((y) => y[0] === a.r.cat) || [])[2] })}>Reclamar</button></div></Hoja>}
  </div>;
}
function Avisame({ a, k }) { const si = a.s.avisar[k]; return <button className="lnk" onClick={() => a.conCuenta(() => { a.p((x) => ({ avisar: { ...x.avisar, [k]: !si } })); if (!si) a.avisa('Te avisamos cuando llegue uno'); }, 'Entra para que podamos avisarte.')}><Ic n={si ? 'ok' : 'camp'} s={19} />{si ? 'Te avisaremos' : 'Avísame cuando haya'}</button>; }
/* Lo propio de cada categoría: la emergencia de Hogar, tu carro, tu fecha, a dónde vas */
function Extra({ c, a, set, sel }) {
  const [f, sf] = useState({}), carro = a.s.carroMio;
  if (c === 'comida') return <AccesosF a={a} />;
  if (c === 'hogar') return <Accesos a={a} c={c} />;
  if (c === 'autos') return <><Accesos a={a} c={c} /><button className="emer gr" onClick={() => a.abre('carro', {})}><Img n="autos" /><span><b>{carro || '¿Qué carro tienes?'}</b><small>{carro ? 'Toca para cambiarlo' : 'Ponlo una vez y ves quién lo arregla'}</small></span><Ic n="sig" s={20} /></button></>;
  if (c === 'transporte') return <form className="viaj" onSubmit={(e) => { e.preventDefault(); a.avisa('Los viajes se dibujan con su categoría'); }}><label className="campo"><b>¿A dónde vas?</b><input value={f.a || ''} onChange={(e) => sf({ ...f, a: e.target.value })} placeholder="Nueva York, aeropuerto de Newark" /></label><label className="campo"><b>¿Qué día?</b><input type="date" defaultValue="2026-12-31" /></label><button className="gde" disabled={!(f.a || '').trim()}>Buscar viaje</button></form>;
  if (c === 'fiestas') return <div className="viaj"><label className="campo"><b>¿Qué día es tu fiesta?</b><input type="date" onChange={(e) => sf({ d: e.target.value })} /></label><p className="gris">{f.d ? 'Verás primero quién tiene ese día libre.' : 'Así ves solo quién tiene ese día libre.'}</p></div>;
  return null;
}
export function Carro1({ a, cerrar }) {
  const [v, sv] = useState(['Honda', 'Civic', '2014']), pon1 = (i, x) => sv(v.map((y, j) => (j === i ? x : y)));
  return <Hoja t="Tu carro" cerrar={cerrar} pie={<>{a.s.carroMio && <button className="b2" onClick={() => { a.p({ carroMio: '' }); cerrar(); }}>Quitar</button>}<button className="gde" disabled={v.some((x) => !x.trim())} onClick={() => { a.p({ carroMio: v.join(' ') }); a.avisa('Listo, guardamos tu carro'); cerrar(); }}>Guardar</button></>}>{['Marca', 'Modelo', 'Año'].map((l, i) => <label key={l} className="campo"><b>{l}</b><input value={v[i]} inputMode={i === 2 ? 'numeric' : 'text'} onChange={(e) => pon1(i, e.target.value)} /></label>)}<p className="gris baj">El taller lo recibe con tu cita.</p></Hoja>;
}
export function Invita({ a, cerrar }) {
  const [n, sn] = useState(''), [t, st] = useState(''), [ok, so] = useState(false);
  if (ok) return <Hoja t="Recomendar" cerrar={cerrar} pie={<button className="gde" onClick={cerrar}>Listo</button>}><div className="listo"><Img n="k-pagina" /><h2>Gracias por recomendar</h2><p className="gris">Le contamos a {n} cómo publicar gratis.</p></div></Hoja>;
  return <Hoja t="Recomendar un negocio" cerrar={cerrar} pie={<button className="gde" disabled={n.trim().length < 3} onClick={() => so(true)}>Enviar</button>}><label className="campo"><b>¿Cómo se llama?</b><input value={n} onChange={(e) => sn(e.target.value)} placeholder="Nombre del negocio" /></label><label className="campo"><b>Teléfono o dirección, si lo sabes</b><input value={t} onChange={(e) => st(e.target.value)} /></label></Hoja>;
}
