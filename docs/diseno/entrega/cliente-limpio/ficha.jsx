import { EVT } from './even.js';
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Ic, Est, Img, Ver, Hoja, Plato, Carro, Mapa1, $, $$, neg, linea, subt, ancho, DIAS, dura } from './app.jsx';
import { NEG, OPINA } from './datos.js';
import { DET, semana, AMEN, ASP } from './detalle.js';
import { OPT } from './venta.js';
import { corto, viva } from './op.jsx';
import { Catalogo, Rentas, Vit } from './tienda.jsx';
import { Pasillos, ProdM } from './mercado.jsx';
import { Lote, Casas } from './venta.jsx';
import { Antes as Precio } from './cot.jsx';
import { PiezasF } from './fog.jsx';
import { Items, PropioF, Mayoreo, ProdMay, Video8, Hoy8, Fotos8 } from './propio.jsx';
const PRO = { tienda: ['Productos', 'bolsa', 'Ver productos'], gomas: ['Gomas', 'bolsa', 'Ver gomas'], lote: ['Carros', 'carro', 'Ver carros'], casas: ['Propiedades', 'casa', 'Ver propiedades'] };
const Prod = (F) => (F.n.tp === 'lote' ? <Lote {...F} /> : F.n.tp === 'casas' ? <Casas {...F} /> : <Catalogo {...F} />);

const guarda = {}; // la pestaña en que quedó cada visita, para volver al mismo sitio
const may = (x) => x[0].toUpperCase() + x.slice(1);
const Estrellas = ({ n }) => <span className="es5">{Array.from({ length: 5 }, (_, i) => <Est key={i} s={15} />).slice(0, n)}</span>;
const Cab = ({ t, ver, al }) => <div className="st"><h2>{t}</h2>{ver && <button className="lnk" onClick={al}>{ver}</button>}</div>;

export function Negocio({ a }) {
  const n = neg(a.r.id), d = DET[n.id], com = !!n.menu && !n.mk, mk = !!n.mk, pr = n.prod && PRO[n.tp], grupo = ASP[n.cat] ? n.cat : 'autos';
  const [resenas, sres] = useState(!n.nr ? [] : (OPINA[n.id] || OPT[n.cat] || (com ? OPINA.comida : mk ? OPT.tiendas : OPINA.otro)).filter((o) => ![...(d.equipo || []), d.dueno || []].some((e) => e[1] === o[1])).slice(0, 3).map((o, i) => ({ q: o[0], f: o[1], e: o[2], t: o[3], c: o[4], v: i < 2 && n.cat !== 'iglesias', u: [6, 11, 3][i], cita: !com && !mk && !['tienda'].includes(n.tp) && n.cat !== 'mercados', rsv8: ['fiestas', 'noche', 'transporte', 'cursos', 'ninos', 'deporte', 'iglesias'].includes(n.cat), img: n.id === 'sabor' && i === 0 ? ['mofongo'] : null, r: i === 2 && d.dueno ? [d.dueno[0], 'Gracias. Lo tenemos en cuenta.'] : null })));
  const rel = NEG.filter((x) => x.cat === n.cat && x.id !== n.id).slice(0, 4), pinta = a.r.plato;
  const tabs = [['res', 'Resumen', 'casa'], d.nov && ['nov', 'Novedades', 'nov'], pr && n.tp !== 'gomas' && ['prod', pr[0], pr[1]], n.ren && ['renta', 'Rentar', 'hora'], (n.menu || n.serv || n.its || n.pst) && ['cat', n.itT || (com ? 'Menú' : n.minP ? 'Por caja' : mk ? 'Pasillos' : 'Servicios'), n.itI || (com ? 'menu' : mk ? 'bolsa' : n.cat === 'belleza' ? 'tij' : 'lista')], n.tp === 'gomas' && ['prod', pr[0], pr[1]], d.equipo && ['staff', 'Equipo', 'gente'], ['rev', 'Reseñas', 'estr'], d.mesa && ['rsv', 'Reservar', 'cal'], d.evt && ['evt', 'Eventos', 'bol'], d.jobs && ['jobs', 'Jobs', 'mal'], ['hor', d.sinlocal ? 'Dónde va' : 'Horario', 'hora'], (d.faq || d.dep || d.bueno) && ['faq', 'Antes de ir', 'ayu'], (rel.length || d.loc) && ['rel', 'Relacionados', 'tienda']].filter(Boolean);
  const [tab, st] = useState(guarda[a.r.k] || (pinta ? 'cat' : a.r.prod ? (n.prod ? 'prod' : 'cat') : 'res')), [peg, sp] = useState(false), [hoja, sh] = useState(null), [abre, sa] = useState(pinta ? n.menu.find((p) => p.id === pinta) : null), [cuantos, sc] = useState(2), [sig, ssig] = useState(false);
  const barra = useRef(), marca = useRef(), g = a.s.guard[n.id], tuyo = a.s.neg === n.id ? a.s.carro : [], cu = tuyo.reduce((x, y) => x + (y.p.lb ? 1 : y.q), 0), bol = a.s.bol && a.s.bol.neg === n.id ? a.s.bol.it : [], cb = bol.reduce((x, y) => x + y.q, 0), vb = bol.reduce((x, y) => x + y.q * y.u, 0), gr = ancho();
  const alto = () => (gr ? 69 + 52 : 52), tope = () => marca.current.getBoundingClientRect().top + scrollY - alto();
  const ir = (x) => {
    if (gr) { const e = document.getElementById('s-' + x); if (e) scrollTo({ top: x === 'res' ? 0 : e.getBoundingClientRect().top + scrollY - alto() - 74, behavior: 'smooth' }); return; }
    guarda[a.r.k] = x; const y = tope(); st(x); if (scrollY > y) requestAnimationFrame(() => scrollTo({ top: y + 1, behavior: 'instant' }));
  };
  useEffect(() => { const f = () => { sp(marca.current.getBoundingClientRect().top <= alto() + 1); if (gr) { let u = 'res'; for (const [x] of tabs) { const e = document.getElementById('s-' + x); if (e && e.getBoundingClientRect().top < alto() + 130) u = x; } if (innerHeight + scrollY > document.documentElement.scrollHeight - 8 && scrollY > 200) u = tabs[tabs.length - 1][0]; st(u); } }; f(); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f); }, []);
  useLayoutEffect(() => { const b = barra.current, e = b && b.querySelector('.si'); if (e) b.scrollTo({ left: e.offsetLeft - b.clientWidth / 2 + e.offsetWidth / 2, behavior: 'smooth' }); }, [tab]);
  const cita = (o) => a.abre('cita', { neg: n.id, ...o }), plato = (id) => { const p = n.menu.find((x) => x.id === id); if (p) sa(p); };
  const prod = (x) => (mk ? sa(typeof x === 'string' ? n.menu.find((p) => p.id === x) : x) : n.tp === 'lote' ? a.ve('carrod', { id: n.id, x }) : n.tp === 'casas' ? a.ve('casad', { id: n.id, x }) : a.abre('articulo', { neg: n.id, x }));
  const toca = (id) => (n.prod && n.tp !== 'gomas' ? prod(id) : com || mk ? plato(id) : cita({ s: id }));
  const mesa = (p) => { sc(p); ir('rsv'); };
  const F = { a, n, d, com, mk, pr, prod, ir, sh, cita, plato, toca, resenas, sres, grupo, tuyo, cuantos, sc, mesa, sig, seguir: () => a.conCuenta(() => { ssig(!sig); a.avisa(sig ? 'Dejaste de seguirlo' : `Sigues a ${n.n}`); }, 'Entra para seguir a este negocio.'), rel, gr };
  const CUERPO = { res: Resumen, nov: Nov, prod: Prod, renta: Rentas, cat: n.its || n.pst ? Items : com ? Menu : n.minP ? Mayoreo : mk ? Pasillos : Servicios, staff: Equipo, rev: Resenas, rsv: Mesa, evt: Eventos, jobs: Jobs, hor: Horario, faq: Antes, rel: Rel };
  const fotos = d.fotos, TITU = { hor: d.sinlocal ? 'Dónde va' : 'Horario y cómo llegar', rsv: 'Reservar mesa', evt: 'Eventos' };
  const contacto = [['tel', 'Llamar', '(570) 555-01' + (20 + NEG.indexOf(n)), () => a.avisa(`Llamando a ${n.n}`)], ['msj', 'Escribir', 'Un mensaje por To’Latino', () => sh('msj')], !d.sinlocal && ['giro', 'Cómo llegar', n.dir, () => a.avisa(`Abriendo el mapa: ${n.dir}`)]].filter(Boolean);
  const estado = <span className={'estd ' + (n.ab ? 'abi' : 'cer')}>{n.ab ? (n.h.startsWith('Abierto') ? n.h : 'Abierto, c' + n.h.slice(1)) : 'Cerrado, a' + n.h.slice(1)}</span>;
  const comparte = () => a.avisa('Enlace copiado');
  return <div className={'pag negp' + (peg ? ' peg' : '')}>
    <div className={'foton n' + Math.min(fotos.length, 5)}>{fotos.slice(0, 5).map((x, i) => !i && d.video ? <Video8 key={x} f={x} al={() => sh('fotos')} /> : <button key={x} className={i ? 'solo-c' : ''} onClick={() => sh('fotos')} aria-label="Ver las fotos"><Img n={x} /></button>)}
      <button className="red bl" onClick={a.atras} aria-label="Volver"><Ic n="atras" /></button><button className="red bl med solo" onClick={comparte} aria-label="Compartir"><Ic n="comp" /></button><button className={'red bl der solo' + (g ? ' cs' : '')} onClick={() => a.guarda(n.id)} aria-label={g ? 'Quitar de guardados' : 'Guardar'} aria-pressed={!!g}><Ic n="cor" ll={g} /></button>
      <button className="nfo" onClick={() => sh('fotos')}><Ic n="img" s={18} />{fotos.length === 1 ? '1 foto' : `${fotos.length} fotos`}</button></div>
    <div className="cabn"><div className="nm"><h1>{n.n} {n.ver ? <Ver /> : null}</h1><p><button className="lnota" onClick={() => ir('rev')}>{n.nr ? <><b>{n.r}</b><Est /> {n.nr} reseñas</> : 'Nuevo, sin reseñas todavía'}</button></p><p>{n.sub}, a {n.mi} mi</p><p>{estado}</p></div>
      <div className="accs"><button className="b2 solo" onClick={() => sh('contacto')} aria-haspopup="dialog">Contactar<Ic n="abajo" s={18} /></button>
        <button className={'b2 solo-c' + (g ? ' cs' : '')} onClick={() => a.guarda(n.id)} aria-pressed={!!g}><Ic n="cor" s={19} ll={g} />{g ? 'Guardado' : 'Guardar'}</button><button className="b2 solo-c" onClick={comparte}><Ic n="comp" s={19} />Compartir</button><button className="b2 solo-c" onClick={() => sh('contacto')}><Ic n="tel" s={19} />Contactar</button></div></div>
    {n.id === 'sabor' && a.s.yo && !(a.s.tras && a.s.tras.e === 'si') && <a className="p8mio" href="https://claude.ai/artifact/3BR39AuQctNYKqwFmyR7G4" target="_blank" rel="noreferrer"><Ic n="tienda" s={20} /><span><b>Es tu página</b><small>Así la ven los vecinos</small></span><span className="b1">Mi panel</span></a>}
    <div className="npeg" aria-hidden={!peg}><div><button className="red" tabIndex={peg ? 0 : -1} onClick={() => scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Volver arriba"><Ic n="atras" /></button><b>{n.n}</b>{n.ver ? <Ver /> : null}<span className="solo-c">{estado}</span></div></div>
    <div ref={marca} /><nav className="tabs" ref={barra} aria-label={'Opciones de ' + n.n}>{tabs.map(([x, t, i]) => <button key={x} className={tab === x ? 'si' : ''} aria-current={tab === x ? 'true' : undefined} onClick={() => ir(x)}><Ic n={i} s={20} />{t}</button>)}</nav>
    <div className="dosc"><div className="izq">{gr ? tabs.map(([x, t]) => { const C = CUERPO[x]; return <section key={x} id={'s-' + x} className="secn">{x === 'res' ? null : <h2 className="tsec">{TITU[x] || t}</h2>}<C {...F} /></section>; }) : (() => { const C = CUERPO[tab]; return <div className="secm" key={tab}><C {...F} /></div>; })()}</div>
      <aside className="lado">{n.its || n.pst ? <><h2>{n.bar[0]}</h2><p className={n.ab ? 'abi' : 'cer'}>{n.h}</p><p className="gris">{n.bar[1]}</p><button className="gde" onClick={() => ir('cat')}>{n.bar[2]}</button></> : com || mk ? <Carro a={a} lado n={n} /> : n.tp === 'tienda' ? <>{bol.length ? <><h2>Tu apartado</h2>{bol.map((x, i) => <div className="ren" key={i}><Img n={x.p.f} /><div><b>{x.q > 1 ? x.q + ' ' : ''}{x.p.n}</b>{x.d && <small>{x.d}</small>}<small>{$$(x.u * x.q)}</small></div></div>)}<button className="gde bar" onClick={() => a.ve('apartar', { id: n.id })}><span>Ver mi apartado</span><span>{$$(vb)}</span></button></> : <><h2>Aparta gratis</h2><p className={n.ab ? 'abi' : 'cer'}>{n.h}</p><p className="gris">Te lo guardan 48 horas y pagas al recoger.</p><button className="gde" onClick={() => ir('prod')}>Ver productos</button>{n.ren && <button className="b2 anc" onClick={() => ir('renta')}>Rentar</button>}</>}</> : n.tp === 'lote' || n.tp === 'casas' ? <><h2>{n.tp === 'lote' ? 'La prueba es gratis' : 'Ver es gratis'}</h2><p className={n.ab ? 'abi' : 'cer'}>{n.h}</p><button className="gde" onClick={() => ir('prod')}>{pr[2]}</button><button className="b2 anc" onClick={() => cita({ s: n.serv[0].n })}>Precalificación gratis</button></> : <><h2>{n.desde ? `Desde ${$(n.desde)}` : 'La visita es gratis'}</h2><p className={n.ab ? 'abi' : 'cer'}>{n.h}</p>{d.equipo && <p className="gris">Próxima hora: {d.equipo[0][3]}</p>}{n.sin && <p className="gris">{n.sin}</p>}<button className="gde" onClick={() => cita()}>Hacer cita</button></>}</aside></div>
    {n.tp && (n.tp !== 'gomas' || cb || tab === 'prod') ? cb > 0 ? <div className="barra solo"><button className="gde bar" key={'b' + cb} onClick={() => a.ve('apartar', { id: n.id })}><span>Ver mi apartado ({cb})</span><span>{$$(vb)}</span></button></div> : !['prod', 'renta'].includes(tab) && <div className="barra solo dosl"><span><b>{n.tp === 'lote' ? 'Prueba gratis' : n.tp === 'casas' ? 'Ver es gratis' : 'Aparta gratis'}</b><small>{n.tp === 'tienda' ? 'Te lo guardan 48 horas' : n.lin}</small></span><button className="b1" onClick={() => ir('prod')}>{pr[2]}</button></div>
      : com || mk ? cu > 0 ? <div className="barra solo"><button className="gde bar" key={cu} onClick={() => a.ve('pagar')}><span>{mk ? 'Ver mi compra' : 'Ver mi pedido'} ({cu})</span><span>{$$(subt(tuyo))}</span></button></div>
      : tab !== 'cat' && tab !== 'rsv' && <div className="barra solo dosl"><span><b>{mk ? 'Delivery o recoger' : `Desde ${$(Math.min(...n.menu.map((p) => p.p)))}`}</b><small>{n.ab ? (n.eta.startsWith('el ') ? 'Llega ' : n.env || n.envG ? 'Llega en ' : 'Listo en ') + n.eta : n.h}</small></span><button className="b1" onClick={() => ir('cat')}>{mk ? 'Comprar' : n.ab ? 'Ordenar' : 'Ver el menú'}</button></div>
      : n.its || n.pst ? tab !== 'cat' && <div className="barra solo dosl"><span><b>{n.bar[0]}</b><small>{n.bar[1]}</small></span><button className="b1" onClick={() => ir('cat')}>{n.bar[2]}</button></div>
      : <div className="barra solo dosl"><span><b>{n.desde ? 'Desde ' + $(n.desde) : 'Visita gratis'}</b><small>{d.equipo ? 'Próxima: ' + d.equipo[0][3] : n.sin || n.h}</small></span><button className="b1" onClick={() => cita()}>Hacer cita</button></div>}
    {abre && (n.minP ? <ProdMay n={n} p={abre} a={a} cerrar={() => sa(null)} /> : mk ? <ProdM n={n} p={abre} a={a} cerrar={() => sa(null)} /> : <Plato n={n} p={abre} a={a} cerrar={() => sa(null)} />)}
    {hoja === 'fotos' && <Fotos8 n={n} l={fotos} a={a} mia={n.id === 'sabor'} cerrar={() => sh(null)} />}
    {hoja === 'contacto' && <Hoja t={`Contactar a ${n.n}`} cerrar={() => sh(null)}>{contacto.map(([i, t, s, al]) => <button key={t} className="fcon" onClick={() => { sh(null); al(); }}><span className="cir"><Ic n={i} /></span><span><b>{t}</b><small>{s}</small></span><Ic n="sig" s={20} /></button>)}</Hoja>}
    {hoja === 'msj' && <Texto t={`Escribe a ${n.n}`} ph="Escribe tu mensaje" b="Enviar" cerrar={() => sh(null)} al={() => a.conCuenta(() => { sh(null); a.avisa('Mensaje enviado. Te avisamos cuando contesten.'); }, 'Entra para enviar el mensaje.')} />}
    {hoja === 'resena' && <Texto t="Escribir una reseña" ph="Cuenta cómo te fue" b="Publicar" est={ASP[grupo]} cerrar={() => sh(null)} al={(t, e, x) => a.conCuenta(() => { sres((l) => [{ q: 'Tú', yo: 1, e, t, c: 'Ahora', u: 0, img: x.img, asp: x.asp }, ...l]); sh(null); ir('rev'); a.avisa('Tu reseña se publicó'); }, 'Entra para publicar tu reseña.')} />}
    {hoja === 'reporta' || hoja === 'reportar' ? <Reporta que={hoja === 'reportar' ? 'esta reseña' : 'este negocio'} cerrar={() => sh(null)} al={() => { sh(null); a.avisa('Gracias. Lo vamos a revisar.'); }} /> : null}
    {hoja && hoja.com && <Comenta p={hoja.com} a={a} cerrar={() => sh(null)} />}
  </div>;
}

/* ---------- Resumen ---------- */
function Resumen({ a, n, d, com, mk, pr, prod, ir, sh, cita, toca, resenas, grupo, mesa, plato, cuantos }) {
  const tie = n.tp === 'tienda' || mk, pop = tie ? d.pop.map((i) => (n.prod || n.menu).find((p) => p.id === i)).filter(Boolean) : com ? d.pop.map((i) => n.menu.find((p) => p.id === i)).filter(Boolean) : (d.pop || []).map((x) => (n.serv || []).find((s) => s.n === x)).filter(Boolean), mia = a.s.citas.find((c) => c.neg === n.id);
  return <div className="resn">{a.s.yo && a.s.ops.filter((o) => o.neg === n.id && viva(o)).slice(0, 2).map((o) => <button key={o.num} className="mia" onClick={() => a.ve('op', { num: o.num })}><Ic n={o.ty === 'vis' ? 'cal' : 'bolsa'} /><span><b>{corto(o)}</b><small>{o.it.map((x) => x.n).join(', ')}</small></span><Ic n="sig" s={20} /></button>)}
    {mia && <button className="mia" onClick={() => a.tab('yo')}><Ic n="cal" /><span><b>{mia.s}</b><small>{may(mia.dia)}, {mia.hora}</small></span><Ic n="sig" s={20} /></button>}
    <div className="hoyc"><small>Hoy, lunes 28</small><h2>{d.hoy[0]}</h2><dl>{d.hoy[1].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>
    {d.hoy24 && <Hoy8 a={a} n={n} d={d} />}
    <PiezasF a={a} n={n} ir={ir} />
    {(n.its || n.pst || n.minP || d.seg) && <PropioF a={a} n={n} d={d} ir={ir} />}
    {d.oferta && <button className="ofer" onClick={() => toca(d.oferta[1])}><Ic n="rayo" s={20} /><b>{d.oferta[0]}</b><Ic n="sig" s={20} /></button>}
    {d.fila && <Fila1 a={a} n={n} />}
    <div className="sobre"><p>{d.txt}</p>{d.dueno && <button className="quien" onClick={() => d.equipo && ir('staff')} disabled={!d.equipo}><Img n={d.dueno[1]} /><span><b>{d.dueno[0]}</b><small>{d.dueno[2]}</small></span>{d.equipo && <Ic n="sig" s={20} />}</button>}
      <ul className="hech">{n.ver ? <li><Ver />Verificado por To’Latino</li> : null}{d.desde && <li><Ic n="tienda" s={18} />En Hazleton desde {d.desde}</li>}{d.ley && <li><Ic n="ok" s={18} />{d.ley}</li>}</ul></div>
    {(n.tp === 'lote' || n.tp === 'casas') && <section className="blq"><Cab t={n.tp === 'lote' ? 'En el lote' : 'Para mudarte ya'} ver={`Ver ${n.tp === 'lote' ? 'los' : 'las'} ${n.prod.length}`} al={() => ir('prod')} /><div className="riel pops">{n.prod.filter((x) => !x.apa).slice(0, 4).map((x) => <button key={x.id} className="pop" onClick={() => prod(x.id)}><span className="popf"><Img n={x.f[0]} /></span><b>{x.a ? x.a + ' ' : ''}{x.n}</b><em>${(x.p / 100).toLocaleString('en-US')}{x.a || x.com ? '' : ' al mes'}</em></button>)}</div></section>}
    {n.tp === 'gomas' && <section className="blq"><Cab t="Gomas" ver="Ver todas" al={() => ir('prod')} /><div className="riel vitr">{n.prod.slice(0, 4).map((p) => <Vit key={p.id} p={p} al={() => prod(p.id)} />)}</div></section>}
    {n.its && <section className="blq"><Cab t={n.itT} ver={n.its.length > 3 ? `Ver ${n.itT === 'Membresías' ? 'las' : 'los'} ${n.its.length}` : ''} al={() => ir('cat')} /><Items a={a} n={{ ...n, its: n.its.slice(0, 3), cat: '' }} d={d} /></section>}
    {!n.its && !n.pst && <section className="blq"><Cab t={n.tp === 'lote' || n.tp === 'casas' ? 'Servicios' : 'Lo más pedido'} ver={com ? 'Ver el menú' : mk ? (n.minP ? 'Ver todo' : 'Ver los pasillos') : tie ? 'Ver todo' : `Ver los ${n.serv.length}`} al={() => ir(n.tp === 'tienda' ? 'prod' : 'cat')} />{tie ? <div className="riel vitr">{pop.map((p) => <Vit key={p.id} p={p.lb ? { ...p, p: p.pl } : p} al={() => prod(p.id)} />)}</div> : com ? <div className="riel pops">{pop.map((p) => <button key={p.id} className="pop" onClick={() => plato(p.id)}><span className="popf"><Img n={p.f} /><i><Ic n="mas" s={20} /></i></span><b>{p.n}</b><em>{$$(p.p)}</em></button>)}</div> : pop.map((s) => <Serv key={s.n} s={s} al={() => cita({ s: s.n })} />)}</section>}
    <Precio a={a} n={n} />
    {d.mesa && <section className="blq"><Cab t="Reservar mesa" ver="Más horarios" al={() => ir('rsv')} /><p className="gris">¿Cuántos son?</p><div className="cuan">{['1', '2', '3', '4', '5', '6', '7+'].map((x, i) => <button key={x} onClick={() => mesa(i + 1)}>{x}</button>)}</div></section>}
    {d.equipo && <section className="blq"><Cab t="Equipo" ver="Ver todos" al={() => ir('staff')} /><div className="riel eqr">{d.equipo.map((e) => <button key={e[0]} onClick={() => (com || !n.serv ? ir('staff') : cita({ quien: e[0] }))}><Img n={e[1]} /><b>{e[0]}</b><small>{e[2]}</small></button>)}</div></section>}
    <section className="blq"><Cab t="Reseñas" ver={`Ver las ${n.nr}`} al={() => ir('rev')} /><Notas n={n} g={grupo} />{resenas.slice(0, 2).map((r, i) => <Resena key={i} r={r} sh={sh} />)}</section>
    {d.libre && <button className="tuyo" onClick={() => a.ve('recupera', { id: n.id })}><span className="cir"><Ic n="tienda" /></span><span><b>¿Es tu negocio?</b><small>Reclámalo gratis y manéjalo desde tu panel.</small></span><Ic n="sig" s={20} /></button>}
    {!(n.id === 'sabor' && a.s.yo) && <button className="rep" onClick={() => sh('reporta')}>Reportar este negocio</button>}
  </div>;
}
function Fila1({ a, n }) {
  const en = a.s.fila === n.id;
  return <div className="fila1"><span className="cir"><Ic n="gente" /></span><span><b>{en ? 'Estás en la fila' : 'Fila de hoy'}</b><small>{en ? 'Eres el tercero, unos 20 min. Te avisamos.' : '2 grupos delante, unos 20 min'}</small></span><button className={en ? 'b2' : 'b1'} onClick={() => (en ? (a.p({ fila: null }), a.avisa('Saliste de la fila')) : a.conCuenta(() => { a.p({ fila: n.id }); a.avisa('Estás en la fila. Te avisamos cuando esté tu mesa.'); }, 'Entra para anotarte en la fila.'))}>{en ? 'Salir' : 'Anotarme'}</button></div>;
}
const Serv = ({ s, al }) => <button className="sv" onClick={al}><span><b>{s.n}</b><small>{s.d}{s.d ? ' ' : ''}{dura(s.min)}</small><em>{s.p ? $(s.p) : 'Gratis'}</em></span><span className="b2">Escoger</span></button>;
const Notas = ({ n, g }) => <div className="notas"><div><b>{n.r}</b><Estrellas n={Math.round(n.r)} /><small>{n.nr} reseñas</small></div><dl>{ASP[g].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}%</dd><u><i style={{ width: v + '%' }} /></u></div>)}</dl></div>;
function Resena({ r, sh }) {
  const [u, su] = useState(false);
  return <article className="rsn"><header>{r.yo ? <span className="cir"><Ic n="yo" /></span> : <Img n={r.f} />}<span><b>{r.q}</b><small><Estrellas n={r.e} /> {r.c}</small></span></header>{r.v && <p className="vrf"><Ic n="ok" s={17} />{r.cita ? (r.rsv8 ? 'Reserva confirmada' : 'Cita confirmada') : 'Compra confirmada'}</p>}<p>{r.t}</p>{r.asp && r.asp.length > 0 && <p className="gris">{r.asp.join(', ')}</p>}{r.img && <div className="rfo">{r.img.map((x) => x.startsWith('blob:') ? <img key={x} src={x} alt="" /> : <Img key={x} n={x} />)}</div>}{r.r && <div className="resp"><b>Respuesta de {r.r[0]}</b><p>{r.r[1]}</p></div>}{!r.yo && <footer><button className={'util' + (u ? ' si' : '')} aria-pressed={u} onClick={() => su(!u)}><Ic n="gus" s={18} />Me sirvió ({r.u + (u ? 1 : 0)})</button><button className="util" onClick={() => sh('reportar')}>Reportar</button></footer>}</article>;
}

/* ---------- Novedades ---------- */
function Nov({ a, n, d, sig, seguir, plato, cita, ir, sh }) {
  const [me, sm] = useState({}), [voto, sv] = useState(null);
  return <div className="novs"><div className="segu"><p>{sig ? 'Te avisamos cuando publique algo.' : 'Síguelo y te avisamos cuando publique.'}</p><button className={sig ? 'b2' : 'b1'} aria-pressed={sig} onClick={seguir}>{sig ? 'Siguiendo' : 'Seguir'}</button></div>
    {d.nov.map((p, i) => { const tot = p.enc && p.enc.reduce((x, y) => x + y[1], 0) + (voto === null ? 0 : 1); return <article key={i} className="post"><small>{p.fijo ? 'Fijado, ' + p.q.toLowerCase() : p.q}</small><h3>{p.t}</h3>{p.txt && <p>{p.txt}</p>}{p.f && <Img n={p.f} className="pfo" />}
      {p.enc && <div className="enc">{p.enc.map(([t, v], j) => { const x = v + (voto === j ? 1 : 0), pc = Math.round(x * 100 / tot); return <button key={t} className={voto === j ? 'si' : ''} disabled={voto !== null} onClick={() => sv(j)}>{voto !== null && <i style={{ width: pc + '%' }} />}<span>{t}</span>{voto !== null && <b>{pc}%</b>}</button>; })}<small>{tot} votos</small></div>}
      {p.plato ? <button className="b1" onClick={() => plato(p.plato)}>Agregar al pedido</button> : p.cita ? <button className="b1" onClick={() => cita()}>Hacer cita</button> : p.mesa ? <button className="b1" onClick={() => ir('rsv')}>Reservar mesa</button> : null}
      <footer><button className={me[i] ? 'si' : ''} aria-pressed={!!me[i]} onClick={() => sm({ ...me, [i]: !me[i] })}><Ic n="cor" s={20} ll={me[i]} />{p.me + (me[i] ? 1 : 0)}</button><button onClick={() => sh({ com: p })}><Ic n="msj" s={20} />{p.com.length ? p.com.length : 'Comentar'}</button><button onClick={() => a.avisa('Enlace copiado')}><Ic n="comp" s={20} />Compartir</button></footer></article>; })}</div>;
}
function Comenta({ p, a, cerrar }) {
  const [l, sl] = useState(p.com), [t, sett] = useState('');
  const pon = () => a.conCuenta(() => { const x = [...l, ['Tú', null, t.trim()]]; p.com = x; sl(x); sett(''); }, 'Entra para comentar.');
  return <Hoja t="Comentarios" cerrar={cerrar} pie={<form className="fcom" onSubmit={(e) => { e.preventDefault(); if (t.trim()) pon(); }}><input value={t} onChange={(e) => sett(e.target.value)} placeholder="Escribe un comentario" aria-label="Comentario" /><button className="b1" disabled={!t.trim()}>Enviar</button></form>}>{l.length ? l.map((c, i) => <div className="op" key={i}>{c[1] ? <Img n={c[1]} /> : <span className="cir"><Ic n="yo" /></span>}<div><b>{c[0]}</b>{c[3] ? <small>Del negocio</small> : null}<p>{c[2]}</p></div></div>) : <p className="gris pvac">Todavía no hay comentarios.</p>}</Hoja>;
}

/* ---------- Menú y servicios ---------- */
function Menu({ a, n, plato, tuyo, gr, ir }) {
  const [q, sq] = useState(''), grs = [...new Set(n.menu.map((p) => p.g))], [g, sg] = useState(grs[0]), lim = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), ve = n.menu.filter((p) => lim(p.n + ' ' + p.d).includes(lim(q.trim())));
  const off = gr ? 200 : 168, va = (x) => { const e = document.getElementById('g-' + x); if (e) scrollTo({ top: e.getBoundingClientRect().top + scrollY - off, behavior: 'smooth' }); };
  useEffect(() => { const f = () => { const v = grs.filter((x) => { const e = document.getElementById('g-' + x); return e && e.getBoundingClientRect().top < off + 40; }); sg(v.length ? v[v.length - 1] : grs[0]); }; addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f); }, []);
  return <div className="men2">{!gr && <PiezasF a={a} n={n} ir={ir} />}<label className="bmen"><Ic n="lupa" s={20} /><input type="search" value={q} onChange={(e) => sq(e.target.value)} placeholder={`Buscar en ${n.n}`} aria-label="Buscar en el menú" /></label>
    {grs.length > 1 && !q && <div className="chips cmen">{grs.map((x) => <button key={x} className={'chip' + (g === x ? ' si' : '')} onClick={() => va(x)}>{x}</button>)}</div>}
    {!ve.length && <p className="gris pvac">No hay nada con «{q}» en este menú.</p>}
    {grs.map((x) => { const L = ve.filter((p) => p.g === x); return L.length ? <section key={x} id={'g-' + x} className="gmenu"><h3>{x}</h3><div className="pls">{L.map((p) => { const c = tuyo.filter((y) => y.p.id === p.id).reduce((s, y) => s + y.q, 0); return <button key={p.id} className={'pl' + (p.ago ? ' ago' : '')} disabled={!!p.ago} onClick={() => plato(p.id)}><span><b>{p.n}</b><small>{p.d}</small><em>{p.ago ? 'Agotado hoy' : $$(p.p)}{p.an && <s>{$$(p.an)}</s>}</em></span><span className="ph"><Img n={p.f} />{!p.ago && <i className={c ? 'n' : ''}>{c || <Ic n="mas" s={20} />}</i>}</span></button>; })}</div></section> : null; })}</div>;
}
const Servicios = ({ a, n, cita, gr }) => <div className="pls1">{n.serv.map((s) => <Serv key={s.n} s={s} al={() => cita({ s: s.n })} />)}{!gr && <Precio a={a} n={n} />}</div>;
const Equipo = ({ a, n, d, com, cita }) => <div className="equi">{d.equipo.map((e) => <div key={e[0]} className="eqf"><Img n={e[1]} /><span><b>{e[0]}</b><small>{e[2]}</small>{e[3] && <small className="abi">Próxima hora: {e[3].toLowerCase().replace('am', 'AM').replace('pm', 'PM')}</small>}</span>{n.cat === 'prof' ? <button className="b2" onClick={() => a.ve('pidep', { id: n.id, x: 'cons' })}>Pedir cita</button> : !com && n.serv && <button className="b2" onClick={() => cita({ quien: e[0] })}>Hacer cita</button>}</div>)}</div>;

/* ---------- Reseñas ---------- */
function Resenas({ a, n, resenas, grupo, sh }) {
  const [f, sf] = useState('t'), [o, so] = useState('rec'), Q = [['t', 'Todas'], ['v', 'Confirmadas'], ['i', 'Con fotos'], ['r', 'Con respuesta'], ['5', '5 estrellas']], ve = resenas.filter((r) => f === 't' || (f === '5' ? r.e === 5 : f === 'v' ? r.v : f === 'i' ? r.img && r.img.length : r.r)); if (o === 'uti') ve.sort((x, y) => y.u - x.u);
  return <div>{n.nr > 0 && <Notas n={n} g={grupo} />}<button className="b2 anc" onClick={() => sh('resena')}>Escribir una reseña</button><div className="chips cres">{Q.map(([k, t]) => <button key={k} className={'chip' + (f === k ? ' si' : '')} aria-pressed={f === k} onClick={() => sf(k)}>{t}</button>)}</div><div className="cnt"><b>{ve.length === 1 ? '1 reseña' : `${ve.length} reseñas`}</b><label>Ordenar <select value={o} onChange={(e) => so(e.target.value)}><option value="rec">Más recientes</option><option value="uti">Más útiles</option></select></label></div>{ve.length ? ve.map((r) => <Resena key={r.q + r.t} r={r} sh={sh} />) : <p className="gris pvac">No hay reseñas así todavía.</p>}</div>;
}
function Texto({ t, ph, b, est, al, cerrar }) {
  const [x, sx] = useState(''), [e, se] = useState(0), [as, sas] = useState([]), [img, sim] = useState([]), va = x.trim() && (!est || e);
  return <Hoja t={t} cerrar={cerrar} pie={<button className="gde" disabled={!va} onClick={() => al(x.trim(), e, { asp: as, img })}>{b}</button>}>{est && <div className="ests">{[1, 2, 3, 4, 5].map((i) => <button key={i} className={i <= e ? 'si' : ''} aria-label={`${i} de 5`} onClick={() => se(i)}><Est s={36} /></button>)}</div>}{est && <div className="chips quieto asps">{est.map(([k]) => <button key={k} className={'chip' + (as.includes(k) ? ' si' : '')} aria-pressed={as.includes(k)} onClick={() => sas(as.includes(k) ? as.filter((y) => y !== k) : [...as, k])}>{k}</button>)}</div>}<textarea className="tex" rows="5" value={x} onChange={(v) => sx(v.target.value)} placeholder={ph} aria-label={ph} />{est && <><label className="b2 fot"><Ic n="img" s={19} />Agregar fotos<input type="file" accept="image/*" multiple onChange={(v) => sim([...img, ...[...v.target.files].map((y) => URL.createObjectURL(y))].slice(0, 6))} /></label>{img.length > 0 && <div className="rfo">{img.map((y) => <img key={y} src={y} alt="" />)}</div>}</>}</Hoja>;
}
function Reporta({ que, cerrar, al }) {
  const [x, sx] = useState('');
  return <Hoja t={`Reportar ${que}`} cerrar={cerrar} pie={<button className="gde" disabled={!x} onClick={al}>Enviar</button>}>{(que === 'esta reseña' ? ['No es una experiencia real', 'Insulta o amenaza', 'Muestra datos de una persona', 'Es publicidad', 'Otra cosa'] : ['Cerró para siempre', 'Los datos están mal', 'Las fotos no son del negocio', 'Se hace pasar por otro', 'Otra cosa']).map((o) => <label key={o} className="opc"><input type="radio" name="rep" checked={x === o} onChange={() => sx(o)} /><span>{o}</span></label>)}</Hoja>;
}

/* ---------- Reservar mesa ---------- */
const HM = ['5:00 PM', '5:30 PM', '6:00 PM', '6:30 PM', '7:00 PM', '7:30 PM', '8:00 PM', '8:30 PM'];
function Mesa({ a, n, cuantos: p, sc }) {
  const [dia, sd] = useState(0), [h, sh] = useState(''), [ar, sa] = useState('Cualquiera'), hs = HM.filter((_, i) => (i + dia + p) % 3 !== 1), mia = a.s.citas.find((c) => c.neg === n.id && c.mesa);
  const conf = () => a.conCuenta(() => { a.cita({ neg: n.id, s: `Mesa para ${p}${ar === 'Cualquiera' ? '' : ', ' + ar.toLowerCase()}`, dia: DIAS[dia][2], hora: h, mesa: 1 }); sh(''); a.avisa('Mesa reservada'); scrollTo({ top: Math.max(0, scrollY - 400), behavior: 'smooth' }); }, 'Entra para reservar. Lo que escogiste se queda igual.');
  return <div className="mesa">{mia && <div className="mia est2"><Ic n="ok" /><span><b>{mia.s}</b><small>{may(mia.dia)}, {mia.hora}. Confirmada.</small></span></div>}
    <h3>¿Cuántos son?</h3><div className="cuan">{[1, 2, 3, 4, 5, 6, 7, 8].map((x) => <button key={x} className={p === x ? 'si' : ''} aria-pressed={p === x} onClick={() => { sc(x); sh(''); }}>{x}</button>)}</div>
    <h3>Qué día</h3><div className="dias">{DIAS.map((x, i) => <button key={i} className={dia === i ? 'si' : ''} onClick={() => { sd(i); sh(''); }}><small>{i ? x[0] : 'Hoy'}</small><b>{x[1]}</b></button>)}</div>
    <h3>A qué hora</h3><div className="hrs">{hs.map((x) => <button key={x} className={h === x ? 'si' : ''} onClick={() => sh(x)}>{x}</button>)}</div>
    <h3>Dónde</h3><div className="chips quieto">{['Cualquiera', 'Salón', 'Terraza'].map((x) => <button key={x} className={'chip' + (ar === x ? ' si' : '')} onClick={() => sa(x)}>{x}</button>)}</div>
    <button className="gde" disabled={!h} onClick={conf}>{h ? `Reservar para ${p}, ${h}` : 'Escoge una hora'}</button><p className="gris nota">Queda confirmada al instante. Sin depósito.</p></div>;
}

/* ---------- Eventos, empleos, horario, antes de ir, relacionados ---------- */
const Eventos = ({ a, d }) => <div>{d.evt.map((e) => <button key={e[0]} className="evf" onClick={() => a.ve('evd', { id: (EVT.find((x) => x.t === e[0]) || EVT.find((x) => x.id === 'cena')).id })}><Img n={e[3]} /><span><b>{e[0]}</b><small>{e[1]}</small><small>{e[2]}</small></span><Ic n="sig" s={20} /></button>)}</div>;
function Jobs({ a, d }) {
  const [ya, sy] = useState({});
  return <div>{d.jobs.map((j) => <div key={j[0]} className="job"><b>{j[0]}</b><em>{j[1]}</em><p>{j[2]}</p><small>{j[3]}</small><button className={ya[j[0]] ? 'b2' : 'b1'} disabled={ya[j[0]]} onClick={() => a.conCuenta(() => { sy({ ...ya, [j[0]]: 1 }); a.avisa('Solicitud enviada. Te escriben por To’Latino.'); }, 'Entra para mandar tu solicitud.')}>{ya[j[0]] ? 'Solicitud enviada' : 'Solicitar'}</button></div>)}</div>;
}
function Horario({ a, n, d }) {
  return <div className="hor"><p className={n.ab ? 'abi' : 'cer'}>{n.h}</p><dl className="sem">{semana(n.id).map(([k, v], i) => <div key={k} className={i === 0 ? 'hy' : ''}><dt>{k}{i === 0 ? ', hoy' : ''}</dt><dd>{v}</dd></div>)}</dl>{d.cam && <><h3>Días distintos</h3><dl className="sem">{d.cam.map(([k, v, x]) => <div key={k}><dt>{k}<small>{x}</small></dt><dd className={v === 'Cerrado' ? 'cer' : ''}>{v}</dd></div>)}</dl></>}
    <div className="mapn"><Mapa1 n={n} /></div><div className="dirn"><span><b>{d.sinlocal || n.dir}</b><small>{d.sinlocal ? 'Va a tu casa' : `Hazleton, PA, a ${n.mi} mi`}</small></span>{!d.sinlocal && <button className="b2" onClick={() => a.avisa(`Abriendo el mapa: ${n.dir}`)}><Ic n="giro" s={19} />Cómo llegar</button>}</div>
    <h3>Lo que tiene</h3><ul className="amen">{(AMEN[n.cat] || AMEN.autos).map((x) => <li key={x}><Ic n="ok" s={18} />{x}</li>)}</ul></div>;
}
function Antes({ d }) {
  const [o, so] = useState(d.dep ? -1 : 0);
  return <div>{d.dep && <div className="depo"><h3>Tu depósito de {$(d.dep)}</h3><dl><div><dt>Llegas a tu cita</dt><dd className="abi">Se descuenta</dd></div><div><dt>El negocio no puede</dt><dd className="abi">Se te devuelve</dd></div><div><dt>Cancelas con 24 horas o más</dt><dd className="abi">Se te devuelve</dd></div><div><dt>Cancelas más tarde o no llegas</dt><dd className="cer">Se cobra {$(d.dep)}</dd></div></dl></div>}
    {d.bueno && <><h3>Bueno saber</h3><ul className="amen">{d.bueno.map((x) => <li key={x}><Ic n="ok" s={18} />{x}</li>)}</ul></>}
    {(d.faq || []).map(([q, r], i) => <div key={q} className={'faq' + (o === i ? ' si' : '')}><button aria-expanded={o === i} onClick={() => so(o === i ? -1 : i)}><b>{q}</b><Ic n="abajo" s={20} /></button>{o === i && <p>{r}</p>}</div>)}</div>;
}
const Rel = ({ a, d, rel }) => <div>{d.loc && <><h3>Sus otros locales</h3>{d.loc.map(([t, x, f, m]) => <button key={t} className="filn p8loc" onClick={() => a.avisa(`Abriendo el mapa: ${x}`)}><Img n={f} /><span><b>{t}</b><span className="td">{x}</span><span className="td">{m}</span></span></button>)}</>}{d.suyos && <h3>Del mismo dueño</h3>}{d.suyos && <LRel a={a} l={d.suyos.map(neg)} />}{(d.loc || d.suyos) && rel.length > 0 && <h3>Parecidos</h3>}<LRel a={a} l={rel.filter((x) => !(d.suyos || []).includes(x.id))} /></div>;
const LRel = ({ a, l }) => <div className="relp">{l.map((x) => <button key={x.id} className="filn" onClick={() => a.ve('neg', { id: x.id })}><Img n={x.f} /><span><span className="tn"><b>{x.n}</b>{x.ver ? <Ver /> : null}</span><span className="td"><span className="nt"><b>{x.r}</b><Est /> ({x.nr})</span>, a {x.mi} mi</span><span className="td">{linea(x)}</span></span></button>)}</div>;
