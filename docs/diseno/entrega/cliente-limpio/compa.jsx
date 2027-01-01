import { TXP } from './propio.jsx';
import React, { useState, useEffect, useRef } from 'react';
import { Ic, Img, Hoja, neg, Ata, mueve } from './app.jsx';
import { Marco, Pil, Gr, Vac, Sw, citas, PAS0, formCita } from './cuenta.jsx';
import { Fp, buscaP, pasoDe } from './pago.jsx';
import { enOp, corto, viva, cuandoOp, NOM } from './op.jsx';
import { TX, vivaE, formEsp } from './esp.jsx';
import { ev } from './even.js';
import { TEMAS, ECA, HORARIO, TOP, ART } from './compa.js';

const EP = { tarde: 'Va tarde', encargo: 'Aceptado', nueva: 'Nueva hora', listo: 'Entregado', cancel: 'No lo aceptaron', canc: 'Cancelado' };
const EC = { ok: 'Confirmada', espera: 'Esperando respuesta', otra: 'Te proponen otra hora', seguro: 'Decide', hecha: 'Terminada', cancel: 'Cancelada' };
const pri = (a) => (a.s.yo || '').split(' ')[0];

/* Una operación, dicha igual para todas: qué es, de quién, cómo va y a dónde lleva */
export const opDe = (a, num) => {
  const { s } = a, p = buscaP(a, num);
  if (p) { const v = p !== s.pedido; return { num, g: 'pedido', t: `Pedido ${num}`, n: neg(p.neg).n, f: p.c[0].p.f, d: v ? p.f : p.cuando || 'Hoy', e: v ? EP[p.e] : pasoDe(p)[0], viva: v ? ['tarde', 'encargo', 'nueva'].includes(p.e) : p.paso < 4, tarde: p.e === 'tarde', abre: () => a.ve(v ? 'ped' : 'vivo', { num }), form: (w) => a.ve('ayudap', { num, rz: typeof w === 'string' ? w : '' }), can: () => a.abre('cancelar', { o: p, luego: v ? () => a.p((x) => ({ hist: x.hist.map((y) => (y.num === num ? { ...y, e: 'canc' } : y)) })) : null }) }; }
  const c = [...citas(a), ...PAS0].find((x) => x.id === num);
  if (c) { const n = neg(c.neg), fin = ['hecha', 'cancel'].includes(c.e), ir = () => a.ve('citad', { id: num }); return { num, g: 'cita', fem: 1, t: 'Tu cita', n: n.n, f: n.f, d: `${c.s}. ${c.dia[0].toUpperCase() + c.dia.slice(1)}, ${c.hora}`, e: EC[c.e] || 'En el taller', viva: !fin, grat: ['espera', 'otra'].includes(c.e), conf: c.e === 'ok', curso: !fin && !EC[c.e], priv: ['doctores', 'prof', 'ninos'].includes(n.cat), abre: ir, can: ir, form: () => formCita(a), quita: () => a.p((x) => (num[0] === 'n' ? { citas: x.citas.map((y, i) => ('n' + i === num ? { ...y, e: 'cancel' } : y)) } : { citasE: x.citasE.map((y) => (y.id === num ? { ...y, e: 'cancel' } : y)) })) }; }
  const b = s.ords.find((x) => x.num === num);
  if (b) { const e = ev(b.ev), ir = () => a.ve('evo', { num }); return { num, g: 'boleto', t: `Orden ${num}`, n: e.t, f: e.f, d: b.dia, e: b.st === 'fecha' ? 'Cambió la fecha' : 'Tus boletos', viva: b.tk.some((t) => !t.d && !t.u), abre: ir, can: () => { ir(); a.abre('cano', { num }); }, form: () => a.abre('ayo', { num }) }; }
  const o = s.ops.find((x) => x.num === num);
  if (o) { const ir = () => a.ve('op', { num }), vis = o.ty === 'vis'; return { num, pg: !vis, g: vis ? 'cita' : 'pedido', fem: vis || o.ty === 'ren' || o.ty === 'mk', t: `${o.que || NOM[o.ty]} ${num}`, n: neg(o.neg).n, f: o.it[0].f, d: [o.it[0].n, cuandoOp(o)].filter(Boolean).join('. '), e: corto(o), viva: viva(o), grat: vis && ['pend', 'otra'].includes(o.e), conf: o.e === 'conf', abre: ir, can: ir, form: () => a.ve('ayudaop', { num }), quita: () => a.p((x) => ({ ops: x.ops.map((y) => (y.num === num ? { ...y, e: 'vcan', sig: null } : y)) })) }; }
  const y8 = [...s.props, ...s.propv].find((x) => x.num === num);
  if (y8) { const x = TXP(y8), ir = () => a.ve('propd', { num }); return { num, g: 'cita', fem: 1, t: `Reserva ${num}`, n: neg(y8.neg).n, f: x.f, d: [x.n, y8.cu].filter(Boolean).join('. '), e: x.s, viva: !x.fin, grat: ['env', 'otra', 'lesp'].includes(y8.e), conf: y8.e === 'ok', curso: y8.e === 'tram', priv: ['doctores', 'prof', 'ninos', 'iglesias'].includes(neg(y8.neg).cat), abre: ir, can: ir, form: () => formCita(a), quita: () => a.p((w) => ({ props: w.props.map((q) => (q.num === num ? { ...q, e: 'can', nu: 0 } : q)) })) }; }
  const z = s.esps.find((x) => x.num === num);
  if (z) { const ir = () => a.ve('espd', { num }), x = TX(z); return { num, pg: 1, g: 'pedido', t: `Pedido ${num}`, n: neg(z.neg).n, f: z.f, d: z.t, e: x.p, viva: vivaE(z), abre: ir, can: ir, form: () => formEsp(a) }; }
  return null;
};
/* «Ayuda» en cualquier operación: El Compa encima. Lo delicado y lo apagado van al formulario de siempre */
export const ayudame = (a, num) => { const o = opDe(a, num); if (!o) return; if (a.s.ayudas[num] || o.priv || a.s.cmpE === 'apa') return o.form(); a.abre('compa', { num }); };

const razones = (o) => {
  if (o.noat) return [['mal', 'No me atendieron', `Se lo dices a ${o.n}`, 'ale'], ['can', 'Cancelarla', '', 'x'], ['otra', 'Otra cosa', '', 'msj']];
  if (o.g === 'boleto') return [['bol', 'No veo mis boletos', 'Te los mandan otra vez', 'bol'], o.viva && ['can', 'Cancelar mis boletos', 'Hasta 24 horas antes', 'x'], ['pay', 'Un problema con el pago', "Lo revisa To'Latino", 'tarj'], ['otra', 'Otra cosa', '', 'msj']].filter(Boolean);
  if (!o.viva) return [['mal', o.g === 'cita' ? 'Algo no salió bien' : 'Algo no está bien', o.g === 'cita' ? `Le pides ayuda a ${o.n}` : 'Falta algo, llegó mal o tarde', 'ale'], ['mon', 'Me cobraron de más', 'Lo revisa una persona', 'tarj'], ['otra', 'Otra cosa', '', 'msj']];
  if (o.g === 'pedido') return [o.tarde ? ['mal', 'No me llegó', `Se lo dices a ${o.n}`, 'ale'] : ['can', 'Cancelarlo', 'Ves si todavía es gratis', 'x'], ['mon', 'Me cobraron de más', 'Lo revisa una persona', 'tarj'], ['otra', 'Otra cosa', '', 'msj']];
  if (o.curso) return [['mal', 'Algo no salió bien', `Le pides ayuda a ${o.n}`, 'ale'], ['otra', 'Otra cosa', '', 'msj']];
  return [['can', 'Cancelarla', o.grat ? 'Es una solicitud: no pagas nada' : `Según la política de ${o.n}`, 'x'], ['hora', 'Pedir otra hora', '', 'cal'], o.conf && ['tarde', 'Voy tarde', '', 'hora'], ['otra', 'Otra cosa', '', 'msj']].filter(Boolean);
};
const art = (id) => ART.find((x) => x.id === id);
const TAPA = [/\b(?:\d[ -]?){12,18}\d\b/g, /\b\d{3}-\d{2}-\d{4}\b/g, /((?:contraseña|clave|pin|c[oó]digo)(?: es|:)? )\S+/gi];
const tapar = (t) => TAPA.reduce((x, r, i) => x.replace(r, i === 2 ? '$1[tapado]' : '[tapado]'), t);
const CHIP = [['Una cita', 'gcita'], ['Un pedido', 'gpedido'], ['Un pago', 'gpago']];
const GRU = [['gcita', 'Una cita o reservación', 'k-citas'], ['gpedido', 'Un pedido', 'k-pedidos'], ['gboleto', 'Un boleto', 'k-boleto'], ['gpago', 'Un pago o cobro', 'k-recibo'], ['gcuenta', 'Mi cuenta', 'k-gente']];
const LISTA = { gcita: (a) => [...citas(a).filter((c) => !opDe(a, c.id).priv).map((c) => c.id), ...a.s.ops.filter((o) => o.ty === 'vis').map((o) => o.num), 'p1'].slice(0, 5), gpedido: (a) => [a.s.pedido && a.s.pedido.num, ...a.s.hist.slice(0, 3).map((h) => h.num), ...a.s.esps.filter(vivaE).map((h) => h.num), ...a.s.ops.filter((o) => o.ty !== 'vis' && viva(o)).map((o) => o.num)].filter(Boolean).slice(0, 5), gboleto: (a) => a.s.ords.map((o) => o.num) };
export const ultimas = (a) => [...LISTA.gpedido(a).slice(0, 3), ...LISTA.gcita(a).slice(0, 2), ...LISTA.gboleto(a).slice(0, 1)];
const abreCaso = (a, c) => { const num = `TK-${2104 + a.s.casos.length}`; a.p((x) => ({ casos: [{ num: `TK-${2104 + x.casos.length}`, e: 'rec', h: 'Ahora', nu: 1, ...c }, ...x.casos] })); return num; };
const Yo = ({ x, fo }) => <div className="glo mio">{fo && <Img n={fo} />}<p>{x}</p></div>;

/* La conversación: la usan la hoja y la página */
function useCharla(a, ini, cerrar) {
  const [o, so] = useState(ini), [m, sm] = useState([]), [es, ses] = useState(0), [prep, sp] = useState(0), vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  const mas = (...z) => sm((l) => [...l, ...z]), sale = (f) => () => { cerrar && cerrar(); f(); };
  const dice = (yo, f) => { yo && mas({ q: 'yo', x: yo }); ses(1); setTimeout(() => { if (!vivo.current) return; ses(0); f(); }, 850); };
  const persona = (x, tema, ult) => { const l = [...m.filter((z) => z.q === 'yo').map((z) => z.x), ult].filter(Boolean).slice(-4), num = abreCaso(a, { tema, op: o ? o.num : '', m: [...l.map((z) => ['yo', z, 'Ahora']), ['sis', 'Recibimos tu caso, con tu conversación con El Compa']] }); mas({ q: 'e', x, caso: num, l }); };
  const abrir = (x, t, al, mas2) => mas({ q: 'e', x, ab: [t, sale(al)], ...mas2 });
  const paso = (k, yo, q = o) => dice(yo, () => {
    const N = q ? q.n : '', la = q && q.fem ? 'la' : 'lo';
    if (k === 'mon') return persona('Eso lo revisa una persona del equipo: yo no muevo dinero ni cambio tu cuenta. Ya le pasé tu caso con el resumen.', 'pago', yo);
    if (k === 'rob') return persona('Eso lo ve una persona del equipo ahora mismo. Ya le pasé tu caso con el resumen. Si estás en peligro, llama al 911.', 'riesgo', yo);
    if (k === 'per') return persona('Te paso con una persona del equipo. Ya le dejé el resumen para que no tengas que repetirlo.', q ? (q.g === 'cita' ? 'cita' : 'pedido') : 'cuenta', '');
    if (k === 'otra') return mas({ q: 'e', x: 'Cuéntame qué pasó, con tus palabras.' });
    if (k === 'mal') return abrir(`Te abro la ayuda de ${N} para eso.`, `Ayuda con ${q.t[0].toLowerCase() + q.t.slice(1)}`, () => q.form(/no me lleg/i.test(yo || '') ? 'No me llegó' : ''));
    if (k === 'pay') return abrir("Te abro la ayuda con el pago: la revisa To'Latino.", 'Ayuda con el pago', q.form);
    if (k === 'bol') return abrir('Te abro la ayuda de tu orden: ahí te los mandan otra vez.', 'Ayuda con tus boletos', q.form);
    if (k === 'hora') return abrir(`Te abro tu cita para pedirle otra hora a ${N}.`, q.t, q.abre);
    if (k === 'tarde') return abrir(`Te abro tu cita: ahí le avisas a ${N} que vas tarde.`, q.t, q.abre);
    if (k === 'can') {
      if (q.pg) return abrir(`Te abro ${q.t[0].toLowerCase() + q.t.slice(1)}: ahí ${la} cancelas y ves si tiene algún costo.`, q.t, q.can);
      if (q.g === 'pedido') return abrir('Te abro la cancelación: ahí ves si todavía es gratis antes de confirmar.', `Cancelar ${q.t[0].toLowerCase() + q.t.slice(1)}`, q.can);
      if (q.g === 'boleto') return abrir('Te abro la cancelación: ahí ves cuánto te devuelven antes de confirmar.', 'Cancelar mis boletos', q.can);
      if (!q.grat) return abrir(`${N} ya ${la} confirmó, así que se aplica su política. Te ${la === 'la' ? 'la' : 'lo'} abro para que veas qué pasa si cancelas.`, q.t, q.can, { src: `Según la política de ${N}` });
      mas({ q: 'e', x: `Todavía es una solicitud: ${N} no ${la} ha confirmado. Si ${la} cancelas no pagas nada.`, art: 'cancelar-una-cita', asi: 1 }); return sp(1);
    }
    if (k === 'tel') return abrir('Te abro Mi cuenta para eso. Tú confirmas cada cambio.', 'Mi perfil', () => a.ve('cu', { p: 'perfil' }));
    if (k === 'ciu') return abrir('Te abro Mi cuenta para eso. Tú confirmas cada cambio.', 'Mis ajustes', () => a.ve('cu', { p: 'ajustes' }));
    if (k === 'priv') return abrir('Te abro Mi cuenta para eso. Tú confirmas cada cambio.', 'Privacidad', () => a.ve('cu', { p: 'priv' }));
    if (k === 'gpago') return mas({ q: 'e', x: '¿Qué pasó con el pago?', op: [['mon', 'Me cobraron dos veces'], ['mon', 'No me llegó una devolución'], ['mon', 'Un cobro que no reconozco']], d: 'Lo revisa una persona' });
    if (k === 'gcuenta') return mas({ q: 'e', x: '¿Qué necesitas de tu cuenta?', op: [['tel', 'Cambiar mi teléfono', 'Te abro la pantalla'], ['ciu', 'Cambiar de ciudad', 'Te abro la pantalla'], ['priv', 'Privacidad o borrar mi cuenta', 'Te abro la pantalla'], ['rob', 'Alguien entró a mi cuenta', 'Te atiende una persona']] });
    if (LISTA[k]) { const l = LISTA[k](a); return mas(l.length ? { q: 'e', x: '¿Cuál?', cual: l } : { q: 'e', x: 'No veo ninguno reciente.', chips: [['Con una persona', 'per']] }); }
    mas({ q: 'e', x: 'No tengo ese dato. Si quieres, te paso con una persona.', chips: [['Con una persona', 'per']] });
  });
  const escoge = (num) => { const q = opDe(a, num); so(q); dice(`${q.t}, ${q.n}`, () => mas({ q: 'e', x: `¿Qué necesitas con ${q.g === 'cita' ? 'esta cita' : q.g === 'boleto' ? 'estos boletos' : 'este pedido'}?`, raz: q })); };
  const mil = m.filter((z) => z.q === 'yo').length;
  const libre = (t) => {
    const y = tapar(t.trim()), b = t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), di = (z) => dice(y, () => mas({ q: 'e', ...z })), es2 = (r) => r.test(b);
    if (a.s.cmpE === 'lim' || mil >= 14) return di({ x: 'Escribiste muchos mensajes seguidos. Si lo necesitas, te paso con una persona.', chips: [['Con una persona', 'per']] });
    if (a.s.cmpE === 'lar') return di({ x: 'Esta conversación ya es larga. Empieza otra o habla con una persona.', chips: [['Empezar otra', 'nueva'], ['Con una persona', 'per']] });
    if (es2(/suicid|quitarme la vida|no quiero vivir|matarme|hacerme dano/)) return di({ x: 'Si piensas hacerte daño, no estás sola ni solo: llama o escribe al 988, en español también. Si es una emergencia, llama al 911.', tels: [['988', 'Llama o escribe al 988', 'Te atienden en español'], ['911', 'Llama al 911', 'Si hay peligro ahora']] });
    if (es2(/huele a gas|gas leak|humo|cable|chispa|incendio/)) return di({ x: 'Aléjate de ahí y llama al 911 ahora, desde un lugar seguro.', tels: [['911', 'Llama al 911', 'Desde un lugar seguro']] });
    if (es2(/emergencia|no respira|sangr|desmay|accidente/)) return di({ x: 'Si es una emergencia, llama al 911 ahora.', tels: [['911', 'Llama al 911', '']] });
    if (y !== t.trim()) return di({ x: 'No compartas eso aquí. Nunca te lo pedimos.', av: 1 });
    if (es2(/persona|agente|humano|alguien del equipo/)) return paso('per', y);
    if (es2(/amenaz|acos|entro a mi cuenta|entraron a mi cuenta|me robaron/)) return paso('rob', y);
    if (es2(/de mi (hermana|hermano|esposo|esposa|mama|papa|vecin|prim|suegr)|de otra persona/)) return paso('nose', y);
    if (es2(/(cuanto|cuando).*(devol|reembols)|tarda.*devol/)) return di({ x: 'De 3 a 5 días hábiles, a la misma tarjeta.', art: 'devoluciones' });
    if (es2(/cuando.*(cobr|cobran)/)) return di({ x: 'Cuando el negocio acepta tu pedido. Si no contesta en 10 minutos, no se cobra nada.', art: 'cuando-se-cobra' });
    if (es2(/cobr|devol|reembols|dinero|cargo/)) return paso('mon', y);
    if (es2(/cambiar.*(telefono|numero)/)) return paso('tel', y);
    if (es2(/cambiar.*ciudad|me mude/)) return paso('ciu', y);
    if (es2(/borrar.*cuenta|privacidad/)) return paso('priv', y);
    if (es2(/cancel/)) { if (o) return paso('can', y); const l = [...LISTA.gpedido(a).slice(0, 2), ...LISTA.gcita(a).filter((x) => opDe(a, x).grat).slice(0, 2)]; return di({ x: '¿Cuál?', cual: l }); }
    if (es2(/donde.*(pedido|esta)|como va|cuando llega|mi pedido/)) { const q = o && o.g === 'pedido' ? o : opDe(a, LISTA.gpedido(a)[0]); return di({ x: `${q.t}, de ${q.n}: ${q.e[0].toLowerCase() + q.e.slice(1)}.`, src: 'Según tu cuenta', ab: [`Abrir ${q.t[0].toLowerCase() + q.t.slice(1)}`, sale(q.abre)] }); }
    if (es2(/boleto|ticket/)) return di({ x: 'Están en Boletos. Sirven sin señal y se escanean en la puerta.', art: 'mis-boletos' });
    if (es2(/tarde|hora/) && o && o.g === 'cita') return paso(es2(/tarde/) ? 'tarde' : 'hora', y);
    if (o && mil > 0) return di({ x: 'No tengo ese dato. Si quieres, te paso con una persona.', chips: [['Con una persona', 'per'], [`Escribirle a ${o.n}`, 'neg']] });
    di({ x: 'No estoy seguro de entenderte. ¿Es sobre una cita, un pedido o un pago?', chips: CHIP });
  };
  const cancela = (si) => { sp(0); if (!si) return dice('No, dejarla', () => mas({ q: 'e', x: 'Perfecto, la dejamos como está.' })); o.quita(); dice('Sí, cancelar la solicitud', () => mas({ q: 'e', ok: 1, x: `Cancelaste la solicitud en ${o.n}. No se cobró nada.` }, { q: 'e', x: 'Listo. ¿Te ayudo con algo más?' })); };
  const chip = (k, t) => { if (k === 'nueva') { a.p({ cmpE: '' }); sm([]); so(ini); return sp(0); } if (k === 'neg') return sale(o.form)(); paso(k, t); };
  return { o, so, m, es, prep, paso, escoge, libre, cancela, chip, sale };
}
const Asi = ({ o }) => <div className="k7a"><h3>Así queda</h3><div className="kv"><span>Cobro</span><b>$0</b></div><div className="kv"><span>Lo retenido</span><b>No hay nada retenido</b></div><div className="kv"><span>{o.n}</span><b>Lo ve al instante</b></div></div>;
const Raz = ({ o, al }) => <div className="k7r">{razones(o).map(([k, t, d, i]) => <Fp key={k} i={i} t={t} d={d} al={() => al(k, t)} />)}</div>;
const Mini = ({ o, al, t }) => <button className="k7o" onClick={al}><Img n={o.f} /><span><Pil c={o.viva ? 'vi' : ''}>{o.e}</Pil><b>{t ? `${t} ${o.t[0].toLowerCase() + o.t.slice(1)}` : o.t}</b><small>{o.n}</small><small>{o.d}</small></span></button>;
/* Los mensajes */
function Mens({ a, c }) {
  const fin = useRef();
  useEffect(() => { (c.m.length || c.es) && fin.current && fin.current.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, [c.m.length, c.es, c.prep]);
  return <div className="k7m" role="log" aria-live="polite">{c.m.map((x, i) => { const u = i === c.m.length - 1; return x.q === 'yo' ? <Yo key={i} x={x.x} /> : <div key={i} className="k7e"><div className={'glo' + (x.av ? ' avi7' : '') + (x.ok ? ' ok7' : '')}>{x.ok && <Ic n="ok" s={20} />}<p>{x.x}</p></div>
    {x.art && <button className="k7s" onClick={c.sale(() => a.ve('arti', { id: x.art }))}>Según el Centro de ayuda: <u>{art(x.art).es.t}</u></button>}{x.src && <p className="k7s">{x.src}</p>}
    {x.asi && <Asi o={c.o} />}
    {x.ab && <button className="k7b" onClick={x.ab[1]}><span><b>{x.ab[0]}</b><small>El Compa lo preparó. Toca para abrirlo</small></span><Ic n="sig" s={20} /></button>}
    {x.tels && x.tels.map(([n, t, d]) => <button key={n} className="k7b tel7" onClick={() => a.avisa(`Llamando al ${n}`)}><Ic n="tel" s={21} /><span><b>{t}</b>{d && <small>{d}</small>}</span></button>)}
    {x.caso && <div className="k7a"><h3>Tu caso pasó a Soporte</h3><div className="kv"><span>Número</span><b>{x.caso}</b></div><p>Una persona te escribe hoy antes de las 4 PM. {HORARIO}</p><details><summary>Lo que recibió el equipo</summary><ul>{c.o && <li>{c.o.t}, {c.o.n}</li>}{x.l.map((z, j) => <li key={j}>«{z}»</li>)}<li>Tu conversación con El Compa</li></ul></details><button className="b2 anc" onClick={c.sale(() => a.ve('caso', { num: x.caso }))}>Ver mi caso</button></div>}
    {x.op && <div className="k7r">{x.op.map(([k, t, d]) => <Fp key={t} i={k === 'mon' ? 'tarj' : k === 'rob' ? 'escu' : 'yo'} t={t} d={d || x.d} al={() => u && c.paso(k, t)} />)}</div>}
    {x.cual && <div className="k7r">{x.cual.map((n) => { const q = opDe(a, n); return <Fp key={n} img={q.f} t={`${q.t}${q.t === 'Tu cita' ? ', ' + q.d.split('.')[0].toLowerCase() : ''}`} d={`${q.n}. ${q.e}`} al={() => u && c.escoge(n)} />; })}</div>}
    {x.raz && <Raz o={x.raz} al={(k, t) => u && c.paso(k, t, x.raz)} />}
    {x.chips && u && <div className="opps">{x.chips.map(([t, k]) => <button key={t} className="opp" onClick={() => c.chip(k, t)}>{t}</button>)}</div>}</div>; })}
    {!!c.es && <div className="glo k7t" aria-label="El Compa está escribiendo"><i /><i /><i /></div>}<i ref={fin} className="k7f" /></div>;
}
/* Abajo: escribir, o confirmar lo que preparó */
function Pie7({ a, c }) {
  const [t, st] = useState('');
  if (c.prep) return <div className="k7p"><p><b>El Compa lo preparó, confírmalo tú</b></p><div className="dosi"><button className="b2" onClick={() => c.cancela(0)}>No, dejarla</button><button className="gde" onClick={() => c.cancela(1)}>Sí, cancelar</button></div></div>;
  return <form className="k7p" onSubmit={(e) => { e.preventDefault(); if (t.trim()) { c.libre(t); st(''); } }}><div className="fcom"><input value={t} maxLength="800" onChange={(e) => st(e.target.value)} placeholder="O escríbelo con tus palabras" aria-label="Escríbele a El Compa" /><button className="red ngr" aria-label="Enviar" disabled={!t.trim() || !!c.es}><Ic n="env" s={21} /></button></div><p className="k7l">El Compa es una IA y puede equivocarse. Lo que mueve dinero o cambia tu cuenta lo revisa una persona. <button type="button" onClick={c.sale(() => a.ve('arti', { id: 'que-ve-el-compa' }))}>Qué ve y quién lo lee</button></p></form>;
}
const Cab7 = () => <span className="k7n"><Img n="k-compa" /><span><b>El Compa</b><small>Asistente de IA</small></span></span>;

/* La hoja, encima de la operación */
export function CompaH({ a, d, cerrar }) {
  const [no, sn] = useState(0), base = opDe(a, d.num), o = no ? { ...base, noat: 1 } : base, c = useCharla(a, base, cerrar), r = useRef();
  useEffect(() => { mueve(r.current, innerWidth >= 960 ? [{ transform: 'translateX(100%)' }, { transform: 'none' }] : [{ transform: 'translateY(100%)' }, { transform: 'none' }]); const k = (e) => e.key === 'Escape' && cerrar(); addEventListener('keydown', k); document.body.style.overflow = 'hidden'; r.current.focus({ preventScroll: true }); return () => { removeEventListener('keydown', k); document.body.style.overflow = ''; }; }, []);
  return <div className="velo k7v" onClick={(e) => e.target === e.currentTarget && cerrar()}><section className="hoja k7h" ref={r} role="dialog" aria-modal="true" aria-label="El Compa" tabIndex="-1"><header><Cab7 /><button className="b2" onClick={() => c.paso('per', 'Con una persona')} disabled={!!c.es || !!c.prep}>Con una persona</button><button className="red" aria-label="Cerrar" onClick={cerrar}><Ic n="x" /></button></header>
    <div className="hc"><Mini o={o} al={() => { cerrar(); }} /><h2 className="k7q">Hola, {pri(a)}. ¿Qué necesitas{o.g === 'cita' ? ' con esta cita' : o.g === 'boleto' ? ' con estos boletos' : ' con este pedido'}?</h2>{!c.m.length && !c.es && <Raz o={o} al={(k, t) => c.paso(k, t)} />}<Mens a={a} c={c} />{o.g === 'cita' && o.viva && !c.m.length && <label className="dibu"><span>Solo en este dibujo: ver otro momento</span><select value={no} onChange={(e) => sn(+e.target.value)}><option value="0">La cita como está</option><option value="1">Ya pasó la hora y no llegaron</option></select></label>}</div>
    <Pie7 a={a} c={c} /></section></div>;
}

/* La página: «Pregúntale al Compa» */
export function CompaP({ a }) {
  const c = useCharla(a, null), { s } = a, apa = s.cmpE === 'apa';
  if (!s.yo) return <div className="pag"><Ata a={a} t="El Compa" /><div className="nada"><Img n="k-compa" /><h2>Pregúntale a El Compa</h2><p>Entra para que El Compa vea tus pedidos y citas.</p><button className="gde" onClick={() => a.abre('entrar', {})}>Entrar</button><button className="b2" onClick={() => a.ve('centro')}>Ver el Centro de ayuda</button></div></div>;
  return <Marco a={a} p="ayuda" t="El Compa" der={!apa && <button className="b2" onClick={() => c.paso('per', 'Con una persona')} disabled={!!c.es || !!c.prep}>Con una persona</button>}><div className="k7g">
    {apa ? <div className="nada"><Img n="k-compa" /><h2>El Compa no está disponible ahora</h2><p>Escríbele a Soporte: te contesta una persona.</p><button className="gde" onClick={() => a.ve('casonv')}>Escríbenos</button><button className="b2" onClick={() => a.ve('centro')}>Ver el Centro de ayuda</button></div> : <>
      <div className="k7i"><Img n="k-compa" /><div><h1>Hola, {pri(a)}. Soy El Compa</h1><p>El asistente de IA de To'Latino. ¿Con qué te ayudo?</p></div></div>
      {!c.m.length && !c.es && <div className="k7r">{GRU.map(([k, t, i]) => { const l = LISTA[k] ? LISTA[k](a)[0] : '', q = l && opDe(a, l); return <Fp key={k} img={i} t={t} d={q ? `${q.n}, ${q.e.toLowerCase()}` : LISTA[k] ? 'No hay recientes' : k === 'gpago' ? 'Un cobro o una devolución' : 'Teléfono, ciudad o privacidad'} al={() => c.paso(k, t)} />; })}</div>}
      <Mens a={a} c={c} /></>}
    <label className="dibu"><span>Solo en este dibujo: ver otro momento</span><select value={s.cmpE} onChange={(e) => a.p({ cmpE: e.target.value })}><option value="">El Compa funciona normal</option><option value="apa">Está apagado</option><option value="lim">Muchos mensajes seguidos</option><option value="lar">Conversación larga</option></select></label>
  </div>{!apa && <Pie7 a={a} c={c} />}</Marco>;
}

/* El enlace que llega por WhatsApp o SMS */
export function CompaE({ a }) {
  const [e, se] = useState('vale'), [fin, sf] = useState(''), id = a.r.id || 'c4', o = opDe(a, id), X = { usado: ['Este enlace ya se usó', 'Cada enlace sirve una sola vez. Mira tu cita o pídele otro a El Compa.'], vence: ['Este enlace venció', 'Duran 30 minutos. Pídele otro a El Compa. No cambió nada.'], otra: ['Este enlace es de otra cuenta', 'Entra con el teléfono que lo recibió.'], cambio: ['Ya cambió', `${o.n} ya respondió. Abre tu cita para ver cómo quedó.`], no: ['Este enlace no existe', 'Revisa que esté completo o pídele otro a El Compa.'] }[e];
  const pone = (v) => { se(v); sf(''); };
  return <div className="pag k7w"><Ata a={a} t="El Compa" />{X ? <div className="nada"><Img n="k-compa" /><h2>{X[0]}</h2><p>{X[1]}</p>{e === 'cambio' ? <button className="gde" onClick={o.abre}>Ver mi cita</button> : <button className="gde" onClick={() => a.ve('compa')}>Pregúntale a El Compa</button>}<button className="b2" onClick={() => a.tab('inicio')}>Ir al inicio</button></div> : fin ? <div className="nada"><Img n={fin === 'si' ? 'k-citas' : 'k-compa'} /><h2>{fin === 'si' ? 'Solicitud cancelada' : 'La dejamos como está'}</h2><p>{fin === 'si' ? `${o.n} ya lo sabe. No se cobró nada.` : 'No cambió nada.'}</p><button className="gde" onClick={o.abre}>Ver mi cita</button><button className="b2" onClick={() => a.tab('inicio')}>Ir al inicio</button></div> : <>
    <div className="k7i"><Img n="k-compa" /><div><h1>Esto es lo que te preparé por WhatsApp</h1><p>Hasta que lo confirmes, no cambia nada.</p></div></div><Mini o={o} al={o.abre} /><Asi o={o} /><p className="gris">Este enlace sirve una vez y vence a las 1:04 PM.</p><button className="gde mt" onClick={() => { o.quita(); sf('si'); }}>Sí, cancelar la solicitud</button><button className="b2 anc" onClick={() => sf('no')}>No, dejarla</button></>}
    <label className="dibu"><span>Solo en este dibujo: ver otro momento</span><select value={e} onChange={(v) => pone(v.target.value)}>{[['vale', 'El enlace sirve'], ['usado', 'Ya se usó'], ['vence', 'Venció'], ['cambio', 'El negocio ya respondió'], ['otra', 'Es de otra cuenta'], ['no', 'No existe']].map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label></div>;
}
/* Cómo se ve en WhatsApp */
export const CompaW = ({ a, cerrar }) => <Hoja t="El Compa por WhatsApp" cerrar={cerrar} pie={<button className="gde" onClick={() => { cerrar(); a.ve('compae'); }}>Abrir el enlace</button>}><div className="k7m k7x">{[['yo', 'Quiero cancelar lo del plomero'], ['e', 'Todavía es una solicitud: Plomería Rodríguez 24/7 no la ha confirmado. Si la cancelas no pagas nada.'], ['e', 'Confírmalo aquí. Sirve una vez, por 30 minutos: tolatino.com/compa/e/7KQ2']].map(([q, x], i) => <div key={i} className={'glo' + (q === 'yo' ? ' mio' : '')}><p>{x}</p></div>)}</div><p className="gris baj">Si hay varias que se pueden cancelar, te pregunta cuál con un número. Escribe STOP para que no te escriba más, START para volver o HELP para pedir ayuda.</p></Hoja>;

/* ---------- Ayuda ---------- */
const filaC = (a, c) => { const o = c.op && opDe(a, c.op), t = TEMAS.find((x) => x[0] === c.tema)[1]; return { t: `${t}`, d: `${c.num}${o ? `. ${o.t}, ${o.n}` : ''}`, u: (c.m.filter((x) => x[0] !== 'sis').slice(-1)[0] || ['', ''])[1] }; };
const Casos = ({ a, si }) => <div className="k7c">{a.s.casos.map((c) => { const f = filaC(a, c), [e, k] = ECA[c.e]; return <button key={c.num} className={'k7k' + (si === c.num ? ' si' : '')} onClick={() => (si ? a.cambia('caso', { num: c.num }) : a.ve('caso', { num: c.num }))}><span><b>{f.t}</b><small>{f.u}</small><small>{c.num}, {c.h.toLowerCase()}</small></span><Pil c={k}>{e}</Pil></button>; })}</div>;
export function Ayuda({ a }) {
  const { s } = a, rev = Object.entries(s.ayudas), M = s.yo ? Marco : ({ children, t }) => <div className="pag cup"><Ata a={a} t={t} />{children}</div>;
  return <M a={a} p="ayuda" t="Ayuda"><div className="k7y"><Img n="k-compa" /><div><h2>El Compa te ayuda al instante</h2><p>Pregúntale por un pedido, una cita o un pago.</p><div><button className="b1" onClick={() => a.ve('compa')}>Pregúntale a El Compa</button><button className="b2" onClick={() => a.ve('casonv')}>Escríbenos</button></div></div></div>
    {s.yo ? <Gr t="¿Sobre algo de estos días?" ver="Ver todo" al={() => a.ve('cu', { p: 'pedidos' })}><div className="k7z">{ultimas(a).slice(0, 4).map((n) => { const o = opDe(a, n); return <button key={n} onClick={() => ayudame(a, n)}><Img n={o.f} /><b>{o.n}</b><small>{o.e}</small></button>; })}</div></Gr> : null}
    {rev.length > 0 && <Gr t="Pediste ayuda con esto">{rev.map(([n, c]) => <Fp key={n} i="ayu" t={c.r} d={`Pedido ${n}. ${c.rev ? "To'Latino lo está revisando" : 'Esperando al negocio'}`} al={() => a.ve('ayudap', { num: n })} />)}</Gr>}
    <Gr t="Tus casos">{!s.yo ? <div className="k7n2"><p>Entra para ver tus casos.</p><button className="b2" onClick={() => a.abre('entrar', {})}>Entrar</button></div> : s.casos.length ? <Casos a={a} /> : <p className="gris">Todavía no tienes casos.</p>}</Gr>
    <Gr t="Centro de ayuda" ver="Ver todo" al={() => a.ve('centro')}><button className="bmen k7u" onClick={() => a.ve('centro', { fo: 1 })}><Ic n="lupa" s={20} />Busca: devolución, cancelar, boletos</button>{['cuando-se-cobra', 'cancelar-un-pedido', 'devoluciones', 'cancelar-una-cita'].map((i) => <Fp key={i} k="simple" i="reci" t={art(i).es.t} al={() => a.ve('arti', { id: i })} />)}</Gr>
    <Gr t="Lo demás"><Fp i="tel" t="Reportar un problema de la app" d="Con una captura, si quieres" al={() => a.ve('reporta')} /><Fp i="escu" t="Me siento en riesgo" d="Lo ve una persona. Si hay peligro, llama al 911" al={() => a.ve('casonv', { tema: 'riesgo' })} /></Gr>
    <label className="dibu"><span>Solo en este dibujo: ver otro momento</span><select value={s.casos.length ? '' : 'sin'} onChange={(e) => a.p({ casos: e.target.value ? [] : s.casosG })}><option value="">Con casos</option><option value="sin">Sin casos</option></select></label></M>;
}

/* ---------- Escríbenos ---------- */
const AVISO7 = 'No escribas números de tarjeta ni contraseñas. Nunca te los pedimos.';
const Foto7 = ({ f, sf, t = 'Agregar una foto' }) => (f ? <div className="fotp"><Img n="chicharron" /><button className="b2" onClick={() => sf(0)}>Quitar</button></div> : <button className="b2 fot" onClick={() => sf(1)}><Ic n="img" s={19} />{t}</button>);
export function CasoNv({ a }) {
  const { r, s } = a, [tema, st] = useState(r.tema || ''), [op, sop] = useState(null), [x, sx] = useState(''), [f, sf] = useState(0), con = ['pedido', 'cita', 'pago'].includes(tema) && !!s.yo, falta = !tema ? 'Escoge de qué se trata' : con && op === null ? 'Escoge cuál' : x.trim().length < 10 ? 'Cuéntanos qué pasó' : '';
  const l = tema === 'pedido' ? LISTA.gpedido(a) : tema === 'cita' ? LISTA.gcita(a) : ultimas(a);
  const manda = () => a.conCuenta(() => { const num = abreCaso(a, { tema, op: op || '', en: r.en, m: [['yo', tapar(x.trim()), 'Ahora', f && 'chicharron'], ['sis', 'Recibimos tu caso'], r.en && ['sis', `Enlazado a ${r.en}`]].filter(Boolean) }); a.cambia('caso', { num }); }, 'Entra para que te podamos contestar.');
  return <div className="pag ayp"><Ata a={a} t="Escríbenos" /><h1 className="hola">¿En qué te ayudamos?</h1><p className="gris">Te contesta una persona. {HORARIO}</p><h3>¿Sobre qué es?</h3><div className="k7r">{TEMAS.map(([k, t, i]) => <label key={k} className={'k7j' + (tema === k ? ' si' : '')}><input type="radio" name="te" checked={tema === k} onChange={() => { st(k); sop(null); }} /><Ic n={i} />{t}</label>)}</div>
    {tema === 'riesgo' && <p className="err">Si estás en peligro ahora, llama al 911.</p>}
    {con && <><h3>¿Cuál?</h3>{l.map((n) => { const o = opDe(a, n); return <label key={n} className="opc gdo"><input type="radio" name="cu" checked={op === n} onChange={() => sop(n)} /><Img n={o.f} className="mini" /><span><b>{o.n}</b><small>{o.t}, {o.e.toLowerCase()}</small></span></label>; })}<label className="opc gdo"><input type="radio" name="cu" checked={op === ''} onChange={() => sop('')} /><span><b>Ninguno en especial</b></span></label></>}
    <label className="campo"><b>Cuéntanos qué pasó</b><textarea className="tex" rows="4" maxLength="800" value={x} onChange={(e) => sx(e.target.value)} placeholder="Con tus palabras" /></label><Foto7 f={f} sf={sf} /><p className="gris baj">{AVISO7}</p>
    <div className="barra b1u"><button className="gde" disabled={!!falta} onClick={manda}>{falta || (s.yo ? 'Enviar' : 'Entrar y enviar')}</button></div></div>;
}
/* ---------- Un caso ---------- */
export function Caso({ a }) {
  const { s } = a, c = s.casos.find((x) => x.num === a.r.num), [t, st] = useState(''), [f, sf] = useState(0), [si, ssi] = useState(0), fin = useRef(), pon = (z) => a.p((x) => ({ casos: x.casos.map((y) => (y.num === a.r.num ? { ...y, h: 'Ahora', ...z(y) } : y)) })), sale = (...m) => (y) => ({ m: [...y.m, ...m] });
  useEffect(() => { if (!c || !c.nu) return; const k = c.nu, h = setTimeout(() => (k === 1 ? pon((y) => ({ nu: 2, e: 'viendo', q: 'Daniela', m: [...y.m, ['sis', 'Daniela está viendo tu caso']] })) : pon((y) => ({ nu: 0, e: 'resp', m: [...y.m, ['eq', `Hola, ${pri(a)}. Ya lo estoy viendo. Te escribo aquí en cuanto lo tenga.`, 'Ahora']] }))), k === 1 ? 5000 : 6000); return () => clearTimeout(h); }, [c && c.num + c.nu]);
  useEffect(() => { c && c.m.length > 3 && fin.current && fin.current.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, [c && c.m.length]);
  if (!c) return <Marco a={a} p="ayuda" t="Tu caso"><Vac i="k-persona" t="Este caso no existe" b="Ver mis casos" al={() => a.ve('cu', { p: 'ayuda' })} /></Marco>;
  const o = c.op && opDe(a, c.op), [e, k] = ECA[c.e], ya = c.e === 'res', D = { rec: 'Una persona del equipo te responde hoy antes de las 4 PM.', viendo: `${c.q} está viendo tu caso. Te escribe aquí.`, resp: 'El equipo te respondió. Contesta aquí si hace falta.', uni: `Es lo mismo que ${c.a}. Sigue la conversación allá.`, res: c.cer === 'yo' ? 'Lo cerraste tú.' : 'Lo cerró el equipo.' }[c.e];
  const manda = (ev2) => { ev2.preventDefault(); if (!t.trim() && !f) return; pon((y) => ({ e: 'rec' === y.e ? 'rec' : 'viendo', m: [...y.m, ['yo', tapar(t.trim()), 'Ahora', f && 'chicharron']], nu: y.nu || 2 })); st(''); sf(0); };
  return <Marco a={a} p="ayuda" t={c.num}><div className="k7l2"><aside className="solo-c"><h2>Tus casos</h2><Casos a={a} si={c.num} /><button className="b2 anc" onClick={() => a.ve('casonv')}>Escríbenos</button></aside><div><div className="k7q2"><Pil c={k}>{e}</Pil><h1>{filaC(a, c).t}</h1><p>{D}</p>{c.e === 'uni' ? <button className="b2" onClick={() => a.cambia('caso', { num: c.a })}>Abrir {c.a}</button> : !ya && <button className="b2" onClick={() => { pon((y) => ({ e: 'res', cer: 'yo', nu: 0, m: [...y.m, ['sis', 'Dijiste que ya se resolvió']] })); a.avisa('Caso cerrado'); }}>Ya se resolvió</button>}</div>
    {o && <Mini o={o} t="Es sobre" al={o.abre} />}
    <div className="cht">{c.m.map(([q, x, h, fo], i) => (q === 'sis' ? <p key={i} className="gris chh">{x}</p> : <div key={i} className={'glo ' + (q === 'yo' ? 'mio' : '')}>{q === 'eq' && <small><b>{c.q}, To'Latino</b></small>}{fo && <Img n={fo} />}{x && <p>{x}</p>}<small>{h}</small></div>))}<i ref={fin} className="k7f" /></div>
    {ya ? <div className="caja k7d">{si ? <p>Gracias por decirnos.</p> : <><h3>¿Se resolvió?</h3><div className="dosi"><button className="b2" onClick={() => { pon((y) => ({ e: 'viendo', nu: 2, m: [...y.m, ['sis', 'Lo reabriste']] })); a.avisa('Lo abrimos otra vez'); }}>No, todavía no</button><button className="gde" onClick={() => ssi(1)}>Sí, gracias</button></div><p className="gris baj">Puedes reabrirlo por 7 días.</p></>}<button className="lnk" onClick={() => a.ve('casonv', { en: c.num, tema: c.tema })}>Abrir otro caso</button></div> : c.e !== 'uni' && <form className="k7p k7pc" onSubmit={manda}>{!!f && <div className="fotp"><Img n="chicharron" /><button type="button" className="b2" onClick={() => sf(0)}>Quitar</button></div>}<div className="fcom"><button type="button" className="red gr" aria-label="Agregar una foto" onClick={() => sf(1)}><Ic n="img" s={21} /></button><input value={t} maxLength="800" onChange={(z) => st(z.target.value)} placeholder="Escribe aquí" aria-label="Tu mensaje" /><button className="red ngr" aria-label="Enviar" disabled={!t.trim() && !f}><Ic n="env" s={21} /></button></div><p className="k7l">{HORARIO}</p></form>}</div></div></Marco>;
}
/* ---------- Reportar un problema ---------- */
const Capt = () => <span className="k7cap" aria-label="Captura de la pantalla"><i /><i /><i /><b /></span>;
export function Reporta({ a }) {
  const [esta, se] = useState(0), [f, sf] = useState(0), [x, sx] = useState(''), [v, sv] = useState(0), [num, sn] = useState(''), ok = x.trim().length >= 10;
  const L = [['Teléfono', 'iPhone 15'], ['Versión de la app', '2.0.0'], ['Últimas pantallas', 'Inicio, Ayuda, Reportar']];
  if (num) return <div className="pag ayp"><Ata a={a} t="Reportar un problema" /><div className="nada"><Img n="k-persona" /><h2>Recibimos tu reporte</h2><p>Es el {num}. Una persona lo revisa y te contesta en Ayuda. {HORARIO}</p><button className="gde" onClick={() => a.cambia('caso', { num })}>Ver el caso</button><button className="b2" onClick={a.atras}>Listo</button></div></div>;
  return <div className="pag ayp"><Ata a={a} t="Reportar un problema" /><h1 className="hola">¿Qué no funcionó?</h1><p className="gris">Te contesta una persona del equipo.</p>
    <h3>Captura <small className="ln">si quieres</small></h3>{f ? <div className="k7cx"><button onClick={() => a.abre('dice', { t: 'La captura', y: 'Se envía con tu reporte.', cap: 1 })} aria-label="Ver grande"><Capt /></button><div>{esta ? <Pil c="vi">Esta pantalla</Pil> : null}<button className="b2" onClick={() => { sf(0); se(0); }}>Quitar</button></div></div> : <button className="subf" onClick={() => sf(1)}><Ic n="img" s={26} /><b>Agregar una captura</b><small>La foto de la pantalla que falló</small></button>}
    <label className="campo"><b>Cuéntanos qué pasó</b><textarea className="tex" rows="4" maxLength="800" value={x} onChange={(e) => sx(e.target.value)} placeholder="Qué estabas haciendo y qué pasó" /></label><p className="gris baj">{AVISO7}</p>
    <button className="lnk" onClick={() => sv(!v)}>{v ? 'Ocultar' : 'Ver qué más se envía'}</button>{!!v && <div className="caja">{L.map(([k, y]) => <div className="kv" key={k}><span>{k}</span><b>{y}</b></div>)}<p className="gris">Sin nada de lo que escribiste. Nada sale de tu teléfono hasta que toques «Enviar».</p></div>}
    <label className="dibu"><span>Solo en este dibujo: ver otro momento</span><select value={esta} onChange={(e) => { se(+e.target.value); sf(+e.target.value); }}><option value="0">Lo abres desde Ayuda</option><option value="1">Agitaste el teléfono (app de prueba)</option></select></label>
    <div className="barra b1u"><button className="gde" disabled={!ok} onClick={() => a.conCuenta(() => { sn(abreCaso(a, { tema: 'app', op: '', m: [['yo', tapar(x.trim()), 'Ahora'], ['sis', 'Recibimos tu caso']] })); scrollTo(0, 0); }, 'Entra para que te podamos contestar.')}>{ok ? (a.s.yo ? 'Enviar' : 'Entrar y enviar') : 'Cuéntanos qué pasó'}</button></div></div>;
}
/* ---------- Creo que me discriminaron ---------- */
export function Discri({ a }) {
  const { r } = a, [x, sx] = useState(''), [num, sn] = useState(''), ok = x.trim().length >= 10;
  const Hud = <Gr t="Quejarte ante el gobierno es gratis"><Fp i="tel" t="Llama a HUD: 1-800-669-9777" d="Pide a alguien que hable español" al={() => a.avisa('Llamando a HUD')} /><Fp i="comp" t="Pon tu queja en hud.gov" d="Tienes un año desde que pasó" al={() => a.avisa('Se abre hud.gov')} /></Gr>;
  if (num) return <div className="pag ayp"><Ata a={a} t="Vivienda justa" /><div className="nada"><Img n="k-persona" /><h2>Recibimos tu reporte</h2><p>Es el {num}. Una persona lo lee y te contesta en Ayuda. El negocio no sabe que lo mandaste.</p><button className="gde" onClick={() => a.cambia('caso', { num })}>Ver el caso</button><button className="b2" onClick={a.atras}>Listo</button></div>{Hud}</div>;
  return <div className="pag ayp"><Ata a={a} t="Vivienda justa" /><h1 className="hola">Creo que me discriminaron</h1><p>Nadie puede negarte una casa, ponerte otras condiciones ni mentirte sobre si está disponible por tu raza, color, religión, sexo, país de origen, una discapacidad o porque tienes niños.</p><p className="mt"><b>Es la ley federal, tengas o no papeles.</b></p>{Hud}
    <Gr t="Cuéntaselo a To'Latino">{r.p && <p className="gris">Sobre {r.p}, de {neg(r.id).n}</p>}<label className="campo"><b>Qué te dijeron, quién y qué día</b><textarea className="tex" rows="4" maxLength="800" value={x} onChange={(e) => sx(e.target.value)} placeholder="Con tus palabras" /></label><p className="gris baj">El negocio no se entera de tu reporte ni de quién lo mandó. Guarda los mensajes y las fechas: sirven para tu queja.</p></Gr>
    <div className="barra b1u"><button className="gde" disabled={!ok} onClick={() => a.conCuenta(() => { sn(abreCaso(a, { tema: 'negocio', op: '', m: [['yo', tapar(x.trim()), 'Ahora'], ['sis', 'Recibimos tu caso']] })); scrollTo(0, 0); }, 'Entra para que te podamos contestar.')}>{ok ? (a.s.yo ? 'Enviar' : 'Entrar y enviar') : 'Cuéntanos qué pasó'}</button></div></div>;
}
/* ---------- Centro de ayuda ---------- */
const norm = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), todo = (z) => [z.t, z.h, ...z.p, ...z.c.flat(), ...z.f.flat()];
const halla = (l, q) => { const w = norm(q).split(/\s+/).filter((x) => x.length > 2).map((x) => (x.length > 6 ? x.slice(0, x.length - 2) : x)); if (!w.length) return l.map((z) => [z, 'es', z.es.h]); const va = (lg, f) => l.map((z) => { const p = todo(z[lg]), j = norm(p.join(' ')); if (!w[f]((y) => j.includes(y))) return 0; const k = w.filter((y) => norm(z[lg].t).includes(y)).length; return [z, lg, p.slice(1).filter((y) => y[0] !== '¿').find((y) => w.some((v) => norm(y).includes(v))) || z[lg].h, k]; }).filter(Boolean).sort((x, y) => y[3] - x[3]); for (const lg of ['es', 'en']) for (const f of ['every', 'some']) { const r = va(lg, f); if (r.length) return r; } return []; };
const Pie8 = ({ a }) => <div className="k7y k7y2"><Img n="k-persona" /><div><h2>¿No encontraste lo que buscas?</h2><p>Si es sobre un pedido, una cita o un boleto, ábrelo y toca Ayuda. Para lo demás, te contesta una persona.</p><div><button className="b1" onClick={() => a.ve('casonv')}>Escríbenos</button></div></div></div>;
export function Centro({ a }) {
  const [q, sq] = useState(''), [t, st] = useState(a.r.tema || ''), ref = useRef(), l = ART.filter((x) => !x.rev && (a.s.yo || x.t !== 'panel')), r = halla(l.filter((x) => !t || x.t === t), q), ver = q.trim().length > 2 || t;
  useEffect(() => { if (a.r.fo) ref.current.focus({ preventScroll: true }); }, []);
  const Fi = ([z, lg, d]) => <button key={z.id} className="k7ar" onClick={() => a.ve('arti', { id: z.id, en: lg === 'en' })}><b>{z[lg].t}</b><small>{d}</small></button>;
  return <div className="pag ayp k7ce"><Ata a={a} t="Centro de ayuda" /><h1 className="hola">¿Qué quieres saber?</h1><label className="bmen"><Ic n="lupa" s={20} /><input ref={ref} type="search" value={q} onChange={(e) => sq(e.target.value)} placeholder="Busca: devolución, cancelar, boletos" aria-label="Buscar en la ayuda" /></label>
    {ver ? <>{t && <div className="opps mt"><button className="opp si" onClick={() => st('')}>{TOP.find((x) => x[0] === t)[1]}<Ic n="x" s={16} /></button></div>}{r.length ? <><p className="gris mt">{r.length === 1 ? '1 resultado' : `${r.length} resultados`}</p>{r.map(Fi)}</> : <div className="nada"><Img n="z-hora" /><h2>No encontramos nada con eso</h2><p>Prueba con otra palabra, como «cancelar» o «tarjeta».</p><button className="b2" onClick={() => { sq(''); st(''); }}>Ver los temas</button></div>}</> : <><Gr t="Temas"><div className="k7te">{TOP.filter((x) => !x[4] || a.s.yo).map(([k, n, , i]) => <button key={k} onClick={() => { st(k); scrollTo(0, 0); }}><Ic n={i} />{n}</button>)}</div></Gr><Gr t="Lo que más nos preguntan">{['cuando-se-cobra', 'cancelar-un-pedido', 'devoluciones', 'cancelar-una-cita', 'mis-boletos', 'que-ve-el-compa'].map((i) => Fi([art(i), 'es', art(i).es.h]))}</Gr></>}
    <Pie8 a={a} /></div>;
}
export function Arti({ a }) {
  const z = art(a.r.id), [en, sen] = useState(!!a.r.en), x = z[en ? 'en' : 'es'], tm = TOP.find((y) => y[0] === z.t), L = en ? ['How to do it', 'What happens in each case', 'Questions', 'Updated Dec 20', 'Ver en español', 'More on '] : ['Cómo se hace', 'Qué pasa en cada caso', 'Preguntas', 'Actualizado el 20 de diciembre', 'Ver en inglés', 'Más de '], otros = ART.filter((y) => y.t === z.t && y.id !== z.id && !y.rev);
  return <div className="pag ayp k7at"><Ata a={a} t={en ? 'Help center' : 'Centro de ayuda'} />{z.rev ? <div className="nada"><Img n="k-persona" /><h2>Este artículo se está revisando</h2><p>El equipo lo está poniendo al día. Mientras, mira los otros de este tema.</p></div> : <><button className="lnk" onClick={() => a.ve('centro', { tema: z.t })}>{tm[en ? 2 : 1]}</button><h1>{x.t}</h1><p className="k7le">{x.h}</p><div className="k7ac"><span>{L[3]}</span><button className="b2" onClick={() => sen(!en)}>{L[4]}</button></div>
    <h2>{L[0]}</h2><ol>{x.p.map((y) => <li key={y}>{y}</li>)}</ol><h2>{L[1]}</h2><div className="caja">{x.c.map(([k, v]) => <div key={k} className="k7ca"><b>{k}</b><p>{v}</p></div>)}</div><h2>{L[2]}</h2>{x.f.map(([k, v]) => <div key={k} className="k7ca"><b>{k}</b><p>{v}</p></div>)}</>}
    {otros.length > 0 && <Gr t={L[5] + tm[en ? 2 : 1].toLowerCase()}>{otros.map((y) => <Fp key={y.id} k="simple" i="reci" t={y[en ? 'en' : 'es'].t} al={() => a.ve('arti', { id: y.id, en })} />)}</Gr>}<Pie8 a={a} />
    <label className="dibu"><span>Solo en este dibujo: ver otro momento</span><select value={z.rev ? 'rev' : ''} onChange={(e) => a.cambia('arti', { id: e.target.value ? 'mercado-de-agricultores' : 'buscar-cerca' })}><option value="">El artículo normal</option><option value="rev">El equipo lo está revisando</option></select></label></div>;
}
