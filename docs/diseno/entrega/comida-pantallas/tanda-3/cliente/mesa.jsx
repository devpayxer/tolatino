/* Comida, parte 3: pedir y pagar en la mesa (pantallas 12 a 17). Las reglas y los avisos son los del motor: lib/mesa-qr, mesa-qr-lee y mesa-qr-cobro.
   La cuenta vive en a.s.mq: { mesa, c: lo que llevas sin mandar, rondas, pagos, est, quien }. */
import React, { useState, useEffect, useRef } from 'react';
import { Ic, Img, Est, Hoja, Cant, Ata, $$, neg } from './app.jsx';
import { Fp } from './pago.jsx';
import { Porciento } from './nuevas.jsx';
import { Qr } from './cuenta.jsx';

const marca = (t) => `${t.m} ${t.n}`, N0 = 'Sabor Dominicano', imp = (x) => Math.round(x * 0.06), VA = ['aceptada', 'preparando', 'servida'];
/* La carta: lo de siempre y, además, algo que desde la mesa no se pide */
export const carta = () => [...neg('sabor').menu, { ...neg('lucho').menu.find((p) => p.id === 'cerveza'), n: 'Cerveza Presidente', d: 'Botella de 12 onzas.', p: 500, no: 1 }];
const subL = (l) => l.filter((x) => !x.quit).reduce((t, x) => t + x.u * x.q, 0);
export function suma(m, yo) {
  const sub = m.rondas.filter((r) => VA.includes(r.e) && (!yo || r.mia)).reduce((t, r) => t + subL(r.l), 0), tax = imp(sub), pagado = m.pagos.filter((p) => !yo || p.mio).reduce((t, p) => t + p.c, 0);
  return { sub, tax, total: sub + tax, pagado, falta: sub + tax - pagado };
}
const pon = (a, o) => a.p((x) => ({ mq: { ...x.mq, ...(typeof o === 'function' ? o(x.mq) : o) } }));
const alTxt = (al) => 'Alergia: ' + al.c.concat(al.t ? [al.t] : []).join(', ');

/* ---------- 12. La carta ---------- */
export function Carta({ a }) {
  const m = a.s.mq, [q, sq] = useState(''), M = carta(), grs = [...new Set(M.map((p) => p.g))], [g, sg] = useState(grs[0]), lim = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), ve = M.filter((p) => lim(p.n + ' ' + p.d).includes(lim(q.trim())));
  const va = (x) => { const e = document.getElementById('g-' + x); sg(x); if (e) scrollTo({ top: e.getBoundingClientRect().top + scrollY - 230, behavior: 'smooth' }); };
  const n = m.c.reduce((t, x) => t + x.q, 0), t = subL(m.c), k = suma(m), hay = m.rondas.length > 0, ajena = hay && !m.sum && !m.rondas.some((r) => r.mia);
  const boton = n ? <button className="gde bar" onClick={() => a.ve('ronda')}><span>{`Ver tu ronda, ${n}`}</span><span>{$$(t)}</span></button> : hay && !ajena ? <button className="gde bar" onClick={() => a.ve('mqc')}><span>Ver la cuenta</span><span>{$$(k.falta)}</span></button> : null;
  return <div className="pag"><Ata a={a} t={N0} /><div className="dosc"><div className="izq">
    <div className="segu"><p><b>{`Mesa ${m.mesa}`}</b><br />{m.est === 'cerrada' ? 'Aquí solo ves la carta. Pide al personal.' : ajena ? 'Ya hay una cuenta abierta. Cada quien paga lo suyo.' : 'Pides desde aquí y pagas al final.'}</p>{ajena ? <button className="b2" onClick={() => a.conCuenta(() => { pon(a, { sum: 1 }); a.avisa('Ya estás en la cuenta de la mesa'); }, 'Entra para sumarte a la mesa.')}>Sumarme</button> : hay && <button className="b2" onClick={() => a.ve('mqc')}>La cuenta</button>}</div>
    {m.est !== 'cerrada' && !ajena && a.s.yo && <button className="lnk agr" onClick={() => a.abre('mqinv', {})}><Ic n="gente" s={18} />Sumar a alguien a la mesa</button>}
    {!a.s.yo && m.est !== 'cerrada' && <Fp i="yo" t="Entra para pedir" d="La carta se ve sin entrar" al={() => a.abre('entrar', { por: 'Entra para pedir y pagar en tu mesa.' })} />}
    <div className="men2 mqm"><label className="bmen"><Ic n="lupa" s={20} /><input type="search" value={q} onChange={(e) => sq(e.target.value)} placeholder={`Buscar en ${N0}`} aria-label="Buscar en el menú" /></label>
      {!q && <div className="chips quieto">{grs.map((x) => <button key={x} className={'chip' + (g === x ? ' si' : '')} onClick={() => va(x)}>{x}</button>)}</div>}
      {!ve.length && <p className="gris pvac">{`No hay nada con «${q}» en este menú.`}</p>}
      {grs.map((x) => { const L = ve.filter((p) => p.g === x); return L.length ? <section key={x} id={'g-' + x} className="gmenu"><h3>{x}</h3><div className="pls">{L.map((p) => { const c = m.c.filter((y) => y.p.id === p.id).reduce((s, y) => s + y.q, 0), no = p.ago || p.no || m.est === 'cerrada'; return <button key={p.id} className={'pl' + (p.ago || p.no ? ' ago' : '')} disabled={!!no} onClick={() => a.abre('platom', { p })}><span><b>{p.n}</b><small>{p.d}</small><em>{p.ago ? 'Agotado hoy' : p.no ? 'Pídela al personal' : $$(p.p)}</em></span><span className="ph"><Img n={p.f} />{!no && <i className={c ? 'n' : ''}>{c || <Ic n="mas" s={20} />}</i>}</span></button>; })}</div></section> : null; })}</div>
  </div><aside className="lado">{n ? <><h2>Tu ronda</h2>{m.c.map((x, i) => <div className="kv" key={i}><span>{x.q} {x.p.n}</span><b>{$$(x.u * x.q)}</b></div>)}{boton}</> : hay ? <><h2>{`Cuenta de la mesa ${m.mesa}`}</h2><Cuentas k={k} />{boton}</> : <div className="vac"><Img n="k-pedidos" /><b>{m.est === 'cerrada' ? 'Pide al personal' : 'Tu ronda está vacía'}</b><p>{m.est === 'cerrada' ? 'Ahora no reciben pedidos desde la mesa.' : 'Toca un plato para agregarlo.'}</p></div>}</aside></div>{boton && <div className="barra solo">{boton}</div>}</div>;
}
export function PlatoM({ a, d, cerrar }) {
  const p = d.p, [q, sq] = useState(1), [e, se] = useState(() => (p.o || []).map((g) => (g.uno ? [0] : []))), [nota, sn] = useState('');
  const ex = (p.o || []).flatMap((g, i) => e[i].map((k) => g.l[k])), u = p.p + ex.reduce((s, x) => s + x[1], 0), mete = () => { pon(a, (m) => ({ c: [...m.c, { p, q, u, ex: ex.map((x) => x[0]), nota: nota.trim() }] })); cerrar(); };
  return <Hoja t={p.n} cerrar={cerrar} pie={<><Cant q={q} min={1} menos={() => sq(q - 1)} mas={() => sq(Math.min(50, q + 1))} /><button className="gde bar" onClick={mete}><span>Agregar</span><span>{$$(u * q)}</span></button></>}>
    <Img n={p.f} className="pgr" /><p className="pdes">{p.d}</p>
    {(p.o || []).map((g, i) => <fieldset key={g.t} className="ops"><legend>{g.t}<small>{g.uno ? 'Escoge una' : 'Si quieres'}</small></legend>{g.l.map(([l, c], k) => { const si = e[i].includes(k); return <label key={l} className="opc"><input type={g.uno ? 'radio' : 'checkbox'} name={g.t} checked={si} onChange={() => se(e.map((v, j) => (j !== i ? v : g.uno ? [k] : si ? v.filter((z) => z !== k) : [...v, k])))} /><span>{l}</span>{c > 0 && <b>+{$$(c)}</b>}</label>; })}</fieldset>)}
    <label className="campo"><b>Nota para la cocina</b><input value={nota} onChange={(x) => sn(x.target.value)} maxLength="120" placeholder="Sin cilantro" /></label></Hoja>;
}

/* ---------- 13. Mi ronda ---------- */
export function RondaP({ a }) {
  const m = a.s.mq, t = subL(m.c), al = a.s.alergia, [mal, sm] = useState(''), [va, sv] = useState(false), [mt, smt] = useState(''), tj = a.s.tars[a.s.tar], ya = m.rondas.some((r) => r.mia && VA.includes(r.e)), espera = m.rondas.some((r) => r.mia && r.e === 'nueva'), ago = (x) => m.agota === x.p.id && mal;
  const cant = (i, d) => { sm(''); pon(a, (x) => ({ c: x.c.map((y, j) => (j === i ? { ...y, q: y.q + d } : y)).filter((y) => y.q > 0) })); };
  useEffect(() => { smt(''); }, [a.s.tar, a.s.tars.length]);
  if (!m.c.length) return <div className="pag"><Ata a={a} t="Tu ronda" /><div className="nada"><Img n="k-pedidos" /><h2>Tu ronda está vacía</h2><p>Escoge algo de la carta y lo mandas a la cocina.</p><button className="gde" onClick={() => a.cambia('carta')}>Ver la carta</button></div></div>;
  const manda = () => a.conCuenta(() => { const X = m.c.find((x) => x.p.id === m.agota); if (X) return sm(`«${X.p.n}» no está disponible ahora. Quítalo de tu ronda.`); if (espera) return sm('Tu ronda anterior todavía espera al personal. Cuando la acepten, pides la siguiente.');
    if (!tj) return a.abre('tarjetas', { solo: 1 });
    if (!m.guar && tj.m === 'Mastercard') return a.abre('banco', { m: 0, luego: va2 }); va2(); }, 'Entra para pedir. Tu ronda se queda igual.');
  const va2 = () => { sv(true); setTimeout(() => { if (!m.guar && tj.n === '0002') { sv(false); return smt('Tu banco no la aceptó. Prueba con otra. No se cobró nada y tu ronda no se ha mandado.'); } pon(a, (x) => ({ c: [], guar: 1, rondas: [...x.rondas, { n: x.rondas.length + 1, e: ya ? 'aceptada' : 'nueva', quien: 'Laura', mia: 1, nu: 1, l: x.c, al }] })); a.p({ alergia: null }); a.cambia('mqc'); a.avisa(ya ? 'Tu ronda va a la cocina' : 'Le avisamos al personal'); }, 900); };
  const boton = <button className="gde bar" disabled={va || !!mt || !!(mal && m.c.some((x) => x.p.id === m.agota))} onClick={manda}><span>{va ? 'Enviando' : tj ? 'Mandar a la cocina' : 'Agregar tarjeta'}</span><span>{$$(t)}</span></button>, err = mal && !m.c.some((x) => x.p.id === m.agota) && <p className="err">{mal}</p>;
  const avi = <p className="mqav"><b>Ahora no se cobra; guardamos tu tarjeta.</b>{` Pagas al final. Si te vas sin pagar, ${N0} puede cobrarle lo que pediste, con impuesto y sin propina.`}</p>;
  return <div className="pag pagr"><Ata a={a} t="Tu ronda" /><div className="dosc"><div className="izq"><h2 className="pn">{`Mesa ${m.mesa}, ${N0}`}</h2>
    {m.c.map((x, i) => <div className="ren" key={i}><Img n={x.p.f} /><div><b>{x.p.n}</b>{x.ex.length > 0 && <small>{x.ex.join(', ')}</small>}{x.nota && <small>«{x.nota}»</small>}<small>{$$(x.u * x.q)}</small>{ago(x) && <p className="err">{mal}</p>}</div>{ago(x) ? <button className="b2" onClick={() => cant(i, -x.q)}>Quitar</button> : <Cant q={x.q} menos={() => cant(i, -1)} mas={() => cant(i, 1)} />}</div>)}
    <button className="lnk agr" onClick={() => a.atras()}><Ic n="mas" s={18} />Agregar algo más</button>
    <div className="gru"><Fp i="ale" k={al ? 'neo' : ''} t={al ? alTxt(al) : '¿Alguna alergia?'} d="La ve el personal antes de cocinar" al={() => a.abre('alergia', { mesa: 1 })} /></div>
    <h2>Tu tarjeta</h2><div className="gru"><Fp i="tarj" t={tj ? marca(tj) : 'Agrega una tarjeta'} d={mt ? <span className="err">No pasó</span> : m.guar ? 'Guardada para esta mesa' : tj ? 'Se guarda al mandar tu primera ronda' : 'Hace falta para mandar tu primera ronda'} der={tj && <span className="b2">Cambiar</span>} al={() => a.abre('tarjetas', { solo: 1 })} /></div>
    {!m.guar && <p className="gris leg">¿Pagas en efectivo? Pide con el mesero.</p>}
    {!ya && !espera && <p className="gris leg">Es tu primera ronda: el personal la acepta y pasa a la cocina. Las siguientes entran solas.</p>}
  </div><aside className="lado"><h2>Tu ronda</h2><div className="kv t"><span>Ronda</span><b>{$$(t)}</b></div>{m.guar ? <p className="gris leg">Ahora no pagas. El impuesto se suma en la cuenta.</p> : mt ? <p className="err">{mt}</p> : avi}{err}{boton}</aside></div>
    {!!m.guar && <p className="gris leg mqt">Ahora no pagas. El impuesto se suma en la cuenta.</p>}<div className="barra solo">{!m.guar && (mt ? <p className="err">{mt}</p> : avi)}{err}{boton}</div></div>;
}

/* ---------- 14. La cuenta ---------- */
const DE = { nueva: ['Esperando al personal', 'av'], aceptada: ['Aceptada', 'vi'], preparando: ['En la cocina', 'vi'], servida: ['Servida', 'ok'], rechazada: ['No se hizo', 'ro'], vencida: ['No se hizo', 'ro'], cancelada: ['Cancelada', ''] };
const Cuentas = ({ k, mio }) => <><div className="kv"><span>Comida</span><b>{$$(k.sub)}</b></div><div className="kv"><span>Impuesto</span><b>{$$(k.tax)}</b></div>{k.pagado > 0 && <><div className="kv"><span>Total</span><b>{$$(k.total)}</b></div><div className="kv"><span>Ya pagado</span><b className="abi">{'-' + $$(k.pagado)}</b></div></>}<div className="kv t"><span>{k.pagado > 0 ? 'Falta' : 'Total'}</span><b>{$$(k.falta)}</b></div>{mio && mio.total > 0 && mio.total < k.total && <p className="gris leg">{mio.falta > 0 ? mio.falta === k.falta ? 'Lo que falta es lo tuyo.' : `De eso, lo tuyo son ${$$(mio.falta)}.` : 'Lo tuyo ya está pagado.'}</p>}</>;
function Ronda({ a, r, m }) {
  const [e, c] = DE[r.e], mata = ['rechazada', 'vencida', 'cancelada'].includes(r.e), q = (al) => pon(a, (x) => ({ rondas: x.rondas.map((y) => (y.n === r.n ? { ...y, ...al } : y)) }));
  return <div className="mqr"><div className="mqh"><b>{`Ronda ${r.n}`}</b><span className={'pil ' + c}>{e}</span></div>
    {r.l.map((x, i) => <div className={'kv' + (x.quit || mata ? ' mqx' : '')} key={i}><span>{x.q} {x.p.n}{x.ex.length > 0 && <small>{x.ex.join(', ')}</small>}{r.mia && x.nota && <small>{`«${x.nota}»`}</small>}{x.quit && <small>{`Lo quitó el personal: ${x.quit}`}</small>}{x.nm && !x.quit && <small>Avisaste que no es tuyo</small>}</span><b>{$$(x.u * x.q)}</b></div>)}
    {r.mia && r.al && <p className="gris">{alTxt(r.al)}</p>}
    {r.e === 'nueva' && <p className="gris">{r.mia ? 'Tienen 15 minutos para aceptarla. Todavía no está en la cuenta.' : 'Todavía no está en la cuenta.'}</p>}
    {r.e === 'rechazada' && <p className="gris">{`Motivo: ${r.motivo}.`} No se te cobró nada.</p>}{r.e === 'vencida' && <p className="gris">El personal no la aceptó a tiempo. No se te cobró nada.</p>}
    {r.mia && m.est !== 'sin_pagar' && ['nueva', 'aceptada'].includes(r.e) && <button className="lnk" onClick={() => a.abre('dice', { t: '¿Cancelar esta ronda?', x: 'Se puede mientras la cocina no empiece.', si: 'Cancelar la ronda', al: () => { q({ e: 'cancelada' }); a.avisa('Ronda cancelada'); } })}>Cancelar esta ronda</button>}
    {r.mia && r.e === 'preparando' && <p className="gris">Para cambiar algo, habla con el personal.</p>}</div>;
}
/* Cada persona con sus rondas; «Ya pagó» cuando lo suyo quedó pagado */
function Persona({ a, m, q, R }) {
  const t = R.filter((r) => VA.includes(r.e)).reduce((n, r) => n + subL(r.l), 0), tot = t + imp(t), pag = m.pagos.filter((x) => x.quien === q).reduce((n, x) => n + x.c, 0), mia = R[0].mia, mios = mia ? R.filter((r) => VA.includes(r.e)).flatMap((r) => r.l.map((x, i) => ({ r: r.n, i, x }))).filter((z) => !z.x.quit && !z.x.nm) : [];
  return <section className="caja mqp"><div className="mqh"><h3>{mia ? 'Tú' : q}{tot > 0 && <small>{`${$$(tot)} con impuesto`}</small>}</h3>{tot > 0 && pag >= tot && <span className="pil ok">Ya pagó</span>}</div>{R.map((r) => <Ronda key={r.n} a={a} r={r} m={m} />)}{mios.length > 0 && m.est !== 'sin_pagar' && pag < tot && <button className="lnk" onClick={() => a.abre('mqnom', { l: mios })}>Algo de aquí no es mío</button>}</section>;
}
export function NoMio({ a, d, cerrar }) {
  const [k, sk] = useState(-1), z = d.l[k];
  return <Hoja t="¿Qué no es tuyo?" cerrar={cerrar} pie={<button className="gde" disabled={!z} onClick={() => { pon(a, (m) => ({ rondas: m.rondas.map((r) => (r.n === z.r ? { ...r, l: r.l.map((x, i) => (i === z.i ? { ...x, nm: 1 } : x)) } : r)) })); cerrar(); a.avisa('Le avisamos al personal'); }}>{z ? 'Avisar al personal' : 'Escoge un plato'}</button>}>
    {d.l.map((y, i) => <label className="opc" key={i}><input type="radio" name="nomio" checked={k === i} onChange={() => sk(i)} /><span>{y.x.q} {y.x.p.n}</span><b>{$$(y.x.u * y.x.q)}</b></label>)}<p className="gris">El personal lo revisa y, si no es tuyo, lo quita de la cuenta.</p></Hoja>;
}
/* Sumar a otra persona desde tu teléfono: el mismo código de la mesa */
export function Invita({ a, cerrar }) {
  const m = a.s.mq;
  return <Hoja t="Suma a alguien a la mesa" cerrar={cerrar} pie={<button className="gde" onClick={() => { cerrar(); a.avisa('Enlace copiado'); }}>Copiar el enlace</button>}><div className="listo"><div aria-hidden="true"><Qr x={'mesa' + m.mesa} /></div><h2>{`Mesa ${m.mesa}`}</h2><p className="gris">Que lo escanee desde tu teléfono, o pásale el enlace. Cada quien pide y paga desde el suyo.</p></div></Hoja>;
}
export function CuentaP({ a }) {
  const m = a.s.mq, k = suma(m), mio = suma(m, 1), dentro = m.rondas.some((r) => r.mia && VA.includes(r.e)), ve = m.rondas.filter((r) => dentro || r.mia), otros = m.rondas.length - ve.length, debe = m.est === 'sin_pagar', nu = m.rondas.find((r) => r.nu && r.mia && ['nueva', 'aceptada', 'preparando'].includes(r.e));
  /* en el dibujo, la ronda recién mandada avanza sola */
  useEffect(() => { if (!nu) return; const t = setTimeout(() => { const e = { nueva: 'aceptada', aceptada: 'preparando', preparando: 'servida' }[nu.e]; pon(a, (x) => ({ rondas: x.rondas.map((y) => (y.n === nu.n ? { ...y, e } : y)) })); if (nu.e === 'nueva') a.avisa('Tu ronda va a la cocina'); }, 6000); return () => clearTimeout(t); }, [nu && nu.n + nu.e]);
  if (!m.rondas.length) return <div className="pag"><Ata a={a} t={`Cuenta de la mesa ${m.mesa}`} /><div className="nada"><Img n="k-recibo" /><h2>Esta mesa no tiene cuenta todavía</h2><p>Se abre con la primera ronda.</p><button className="gde" onClick={() => a.cambia('carta')}>Ver la carta</button></div></div>;
  const suyo = mio.falta > 0 && mio.falta < k.falta, paga = k.falta > 0 ? <button className="gde bar" onClick={() => a.ve('mqp')}><span>{suyo ? 'Pagar lo mío' : 'Pagar'}</span><span>{$$(suyo ? mio.falta : k.falta)}</span></button> : null, mas = !debe && <button className={paga ? 'b2 anc' : 'gde'} onClick={() => a.cambia('carta')}>Pedir algo más</button>;
  return <div className="pag pagr"><Ata a={a} t={`Cuenta de la mesa ${m.mesa}`} /><div className="dosc"><div className="izq"><h2 className="pn">{N0}</h2>
    {debe && <p className="err">{m.np ? `Quedó sin pagar ${m.desde} y tu tarjeta no pasó. Págala con otra o habla con el personal, y después pides.` : `Quedó sin pagar ${m.desde}. Págala o habla con el personal, y después pides.`}</p>}
    {!debe && <p className="gris">{m.pers === 1 ? 'Solo estás tú en esta cuenta.' : `${m.pers} personas en esta cuenta.`}</p>}
    {k.pagado > 0 && <div className="mqbar"><p><b>{`Pagado ${$$(k.pagado)}`}</b>{` de ${$$(k.total)}`}</p><div role="progressbar" aria-label="Pagado" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round((k.pagado / k.total) * 100)}><i style={{ width: Math.min(100, (k.pagado / k.total) * 100) + '%' }} /></div></div>}
    {[...new Set(ve.map((r) => r.quien))].sort((x, y) => (y === 'Laura') - (x === 'Laura')).map((q) => <Persona key={q} a={a} m={m} q={q} R={ve.filter((r) => r.quien === q)} />)}
    {otros > 0 && <p className="gris leg">{m.rondas.some((r) => r.mia) ? 'Cuando acepten tu ronda, ves lo que pidieron los demás.' : 'Lo que pidieron los demás se ve cuando tengas una ronda aceptada. Puedes pagar sin pedir.'}</p>}
    <div className="solo-t">{k.total > 0 && <><h2>{debe ? 'Lo que debes' : 'Hasta ahora'}</h2><Cuentas k={k} mio={mio} /></>}{mas}</div>
  </div><aside className="lado"><h2>{debe ? 'Lo que debes' : k.total ? 'Hasta ahora' : `Mesa ${m.mesa}`}</h2>{k.total > 0 && <Cuentas k={k} mio={mio} />}{paga}{mas}</aside></div>{paga && <div className="barra solo">{paga}</div>}</div>;
}

/* ---------- 15. Pagar ---------- */
export function OtraM({ d, cerrar }) {
  const [v, sv] = useState(''), n = Math.round(parseFloat(v || '0') * 100), mal = n > 100000;
  return <Hoja t="Otra propina" cerrar={cerrar} pie={<button className="gde" disabled={!(n > 0) || mal} onClick={() => { d.luego(n); cerrar(); }}>{n > 0 && !mal ? `Poner ${$$(n)}` : 'Escribe cuánto'}</button>}><label className="tel"><span>$</span><input autoFocus inputMode="decimal" value={v} onChange={(e) => sv(e.target.value.replace(/[^\d.]/g, '').slice(0, 7))} aria-label="Cuánto" placeholder="5" /></label><div className="dosl mqn"><span>De $1 en $1</span><Cant q={n} f={(x) => $$(x || 0)} menos={() => sv(String(Math.max(0, n - 100) / 100))} mas={() => sv(String((n + 100) / 100))} /></div>{mal && <p className="err">La propina va de $0 a $1,000.</p>}<p className="gris baj">{`Es para ${N0}, entera.`}</p></Hoja>;
}
/* Cuánto toca, como el motor: nunca más de lo que falta, y si quedaran menos de 50 centavos van en este pago. */
const toca = (k, mio, modo, n) => { const x = Math.max(0, Math.min(k.falta, modo === 'todo' ? k.falta : modo === 'mio' ? mio.falta : Math.ceil(k.total / n))); return x > 0 && k.falta - x > 0 && k.falta - x < 50 ? k.falta : x; };
export function PagarP({ a }) {
  const m = a.s.mq, s = a.s, k = suma(m), mio = suma(m, 1), [modo, smo] = useState(m.modo || (mio.falta > 0 ? 'mio' : 'todo')), [n, sn] = useState(m.partes || Math.max(2, m.pers)), [v, sv] = useState({ k: null, c: 0 }), [mal, sm] = useState(m.mal || ''), [va, sva] = useState(false), [cam, sc] = useState(m.mal ? 1 : 0), arr = useRef();
  const c = toca(k, mio, modo, n), sub = Math.round((c * k.sub) / (k.total || 1)), tip = v.k === 'otro' ? v.c : Math.round((sub * (v.k || 0)) / 100), t = s.tars[s.tar], pier = mal && /Stripe|personal/.test(mal);
  useEffect(() => { if (arr.current) sm(''); arr.current = 1; }, [modo, n, s.tar, v.k, v.c]);
  const hecho = () => { const sb = sub, pg = { quien: 'Laura', mio: 1, c, tip, num: 'MQ-1001', sub: sb, tax: c - sb, tar: marca(t) }; pon(a, (x) => ({ pagos: [...x.pagos, pg], ult: pg, sube: 0 })); a.cambia('mqr'); };
  const cobra = () => { if (m.caso === 'sube' && !cam) { sc(1); pon(a, (x) => ({ rondas: [...x.rondas, { n: x.rondas.length + 1, e: 'aceptada', quien: 'Ramón', l: [{ p: neg('sabor').menu.find((p) => p.id === 'leches'), q: 1, u: 500, ex: [], nota: '' }] }] })); const c2 = k.falta + 530; return setTimeout(() => sm(`El precio cambió: ahora el total es ${$$(c2)}. Mira que esté bien y confirma otra vez. No se cobró nada ahora.`), 50); }
    sva(true); setTimeout(() => { sva(false); if (t.n === '0002') return sm('Ese pago no pasó. Prueba con otra tarjeta.'); if (m.caso === 'camino') return sm('Stripe no contestó. El cobro quedó en camino y se termina solo en unos minutos: no lo repitas.'); if (m.caso === 'nocobra') return sm('El negocio no puede cobrar en la app ahora. Paga con el personal; no se cobró nada.'); hecho(); }, 1000); };
  const paga = () => { sm(''); t.m === 'Mastercard' ? a.abre('banco', { m: c + tip, luego: cobra }) : cobra(); };
  const boton = <button className="gde bar" disabled={va || !c || pier || (mal && /tarjeta/.test(mal))} onClick={paga}><span>{va ? 'Cobrando' : 'Pagar'}</span><span>{$$(c + tip)}</span></button>, err = mal && !/otra tarjeta/.test(mal) && <p className="err">{mal}</p>;
  const Op = (x, tt, d, c2, no) => <label className={'opc gdo' + (no ? ' no' : '')} key={x}><input type="radio" name="mqm" disabled={!!no} checked={modo === x} onChange={() => smo(x)} /><span><b>{tt}</b><small>{d}</small></span><b>{$$(c2)}</b></label>;
  return <div className="pag pagr"><Ata a={a} t="Pagar" /><div className="dosc"><div className="izq"><h2 className="pn">{`Mesa ${m.mesa}, ${N0}`}</h2>
    <h2>Qué parte pagas</h2>{Op('mio', 'Solo lo mío', mio.total ? mio.falta > 0 ? 'Lo que pediste tú, con su impuesto' : 'Lo tuyo ya está pagado' : 'No has pedido nada', Math.max(0, mio.falta), mio.falta <= 0)}{Op('todo', k.pagado ? 'Todo lo que falta' : 'Toda la cuenta', k.pagado ? `Ya pagaron ${$$(k.pagado)}` : 'Lo que pidieron todos', k.falta)}{Op('partes', 'Partes iguales', `Entre ${n} personas, pagas una parte`, toca(k, mio, 'partes', n))}
    {modo === 'partes' && <div className="dosl mqn"><span>¿Entre cuántos?</span><Cant q={n} min={2} menos={() => sn(n - 1)} mas={() => sn(Math.min(30, n + 1))} /></div>}
    <h2>Propina<small className="ln"> si quieres</small></h2><p className="gris">{`Es para ${N0}, entera.`}</p><Porciento sub={sub} v={v} pon={sv} otra={() => a.abre('otram', { luego: (x) => sv({ k: 'otro', c: x }) })} />
    <h2>Cómo pagas</h2><div className="gru"><Fp i="tarj" t={marca(t)} d={mal && /otra tarjeta/.test(mal) ? <span className="err">{mal}</span> : 'Se cobra ahora'} der={<span className="b2">Cambiar</span>} al={() => { sm(''); a.abre('tarjetas', { solo: 1 }); }} /></div>
  </div><aside className="lado sal"><h2>Total</h2><Desglose c={c} sub={sub} tip={tip} /><p className="gris leg">Sin cargo de servicio.</p><div className="solo-c mqpie">{err}{boton}</div></aside></div><div className="barra solo">{err}{boton}</div></div>;
}
const Desglose = ({ c, sub, tip }) => <><div className="kv"><span>Comida</span><b>{$$(sub)}</b></div><div className="kv"><span>Impuesto</span><b>{$$(c - sub)}</b></div>{tip > 0 && <div className="kv"><span>Propina</span><b>{$$(tip)}</b></div>}<div className="kv t"><span>Total</span><b>{$$(c + tip)}</b></div></>;

/* ---------- 16. Pagado ---------- */
export function PagadoP({ a }) {
  const m = a.s.mq, p = m.ult, k = suma(m), [e, se] = useState(0), [t, st] = useState(''), ya = a.s.resen[p.num], f = k.falta;
  return <div className="pag vivp"><Ata a={a} t={`Mesa ${m.mesa}`} /><div className="dosc"><div className="izq"><div className="ilu"><Img n="k-recibo" /></div><div className="tit"><h1>{p.irse ? `${N0} te cobró ${$$(p.c)}` : `Pagaste ${$$(p.c + p.tip)}`}</h1><p>{p.irse ? `La mesa ${m.mesa} quedó sin pagar. Es solo lo que pediste tú, con su impuesto y sin propina.` : f > 0 ? `A la mesa le faltan ${$$(f)}.` : 'La cuenta de la mesa quedó pagada. Ya se pueden ir.'}</p></div>
    {p.irse ? m.recl ? <div className="segu"><p><b>Lo estamos viendo</b><br />{`${N0} te contesta en 24 horas. Si no, lo revisa To'Latino.`}</p></div> : <button className="b2 anc" onClick={() => a.abre('mqrec', {})}>Algo no está bien</button> : f > 0 && <button className="b2 anc" onClick={() => a.cambia('mqc')}>Ver la cuenta</button>}
    {!p.irse && <div className="cali">{ya ? <p>{`Gracias. Tu opinión ya se ve en la página de ${N0}.`}</p> : <><h2>¿Cómo estuvo?</h2><div className="ests">{[1, 2, 3, 4, 5].map((q) => <button key={q} className={e >= q ? 'si' : ''} onClick={() => se(q)} aria-label={q + ' de 5'}><Est s={38} /></button>)}</div>{e > 0 && <textarea className="tex" rows="3" value={t} onChange={(x) => st(x.target.value)} placeholder="Cuéntale al barrio" aria-label="Tu reseña" />}<button className="gde" disabled={!e} onClick={() => a.p((x) => ({ resen: { ...x.resen, [p.num]: [e, t.trim()] } }))}>Enviar</button></>}</div>}
  </div><aside className="lado mqrec"><h2>{`Recibo ${p.num}`}</h2><p className="gris">{`${N0}, mesa ${m.mesa}. Hoy, 8:42 PM`}</p><Desglose c={p.c} sub={p.sub} tip={p.tip} /><p className="gris leg">{p.irse ? `Cobrado a tu ${p.tar}.` : `Pagado con tu ${p.tar}.`}</p><button className="b2 anc" onClick={() => a.avisa('Te lo mandamos por correo')}>Mandar a mi correo</button></aside></div></div>;
}

/* Reclamar lo que cobró el negocio: es la misma Ayuda de un pedido, con sus motivos */
export function Reclama({ a, cerrar }) {
  const [k, sk] = useState(-1), [t, st] = useState(''), L = ['Ya había pagado', 'Me cobraron algo que no pedí', 'El monto está mal', 'Otra cosa'];
  return <Hoja t="¿Qué no está bien?" cerrar={cerrar} pie={<button className="gde" disabled={k < 0 || (k === 3 && t.trim().length < 5)} onClick={() => { pon(a, { recl: 1 }); cerrar(); a.avisa('Enviado'); }}>{k < 0 ? 'Escoge una' : 'Enviar'}</button>}>{L.map((x, i) => <label className="opc" key={x}><input type="radio" name="mqrec" checked={k === i} onChange={() => sk(i)} /><span>{x}</span></label>)}<label className="campo"><b>{k === 3 ? 'Cuéntanos' : 'Algo más, si quieres'}</b><textarea className="tex" rows="3" maxLength="300" value={t} onChange={(e) => st(e.target.value)} /></label></Hoja>;
}

/* ---------- 17. No se puede ---------- */
export function NoP({ a }) {
  const m = a.s.mq, vieja = m.est === 'vieja', debe = m.est === 'debe', k = suma(m), X = vieja ? ['k-qr', 'Ese código ya no sirve', 'Pide el nuevo al personal, o que alguien de tu mesa te pase el enlace.'] : debe ? ['k-recibo', 'Tienes una cuenta sin pagar aquí', m.np ? `Mesa ${m.mesa}, ${m.desde}. Tu tarjeta no pasó. Págala con otra o habla con el personal, y después pides.` : `Mesa ${m.mesa}, ${m.desde}. Págala o habla con el personal, y después pides.`] : ['k-menu', 'No reciben pedidos desde la mesa ahora', 'Pide al personal.'];
  return <div className="pag"><Ata a={a} t={vieja ? 'Código de la mesa' : N0} /><div className="nada"><Img n={X[0]} /><h2>{X[1]}</h2><p>{X[2]}</p>{debe && <button className="gde bar" onClick={() => { pon(a, { est: 'sin_pagar' }); a.ve('mqc'); }}><span>Ver y pagar</span><span>{$$(k.falta)}</span></button>}{vieja ? <button className="gde" onClick={() => a.ve('lista', { cat: 'comida' })}>Buscar el negocio</button> : <button className={debe ? 'b2 anc' : 'gde'} onClick={() => { pon(a, { est: 'cerrada', rondas: [] }); a.ve('carta'); }}>Ver la carta</button>}</div></div>;
}

/* ---------- La lista, y el panel del negocio dentro del mismo dibujo ---------- */
export function PanelP({ a }) {
  const f = useRef();
  useEffect(() => { const o = (e) => { if (!f.current || e.source !== f.current.contentWindow) return; if (e.data === 'mesa-lista') { a.atras(); try { history.replaceState(null, '', '#lista'); } catch {} } if (e.data === 'mesa-listo') f.current.contentWindow.postMessage({ mesa: a.r.pan, idi: a.s.idioma }, '*'); if (e.data && e.data.mesaIdi) a.p({ idioma: e.data.mesaIdi }); }; addEventListener('message', o); document.body.style.overflow = 'hidden'; return () => { removeEventListener('message', o); document.body.style.overflow = ''; }; }, []);
  return <iframe ref={f} className="mqpan" src="negocio/index.html" title="Panel del negocio" />;
}
export function Guia({ a }) {
  return <div className="pag pgui"><h1>Comida: pedir en la mesa</h1><p className="gris">Toca una para verla. Dentro todo se puede tocar: prueba, equivócate y vuelve.</p>{a.casos.map((g) => <section key={g.t}>{g.p && <h2 className="mqg">{g.p}</h2>}<h2>{g.t}</h2>{g.l.map((c) => <Fp key={c.id} k="simple" i={g.i} t={c.t} d={c.d} al={() => a.caso(c)} />)}</section>)}</div>;
}
