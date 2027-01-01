/* Comida, tanda 1d, cliente: lo que faltaba antes de abrir. Se dibuja sobre la 1c, ya aprobada. */
export const BASE = '1c/cliente';
export const TITULO = 'Comida: lo que faltaba para pedir';
export const BUSCA = 'Dibujo para tocar de To\'Latino: pedir otra vez, mis cupones, código del portón, qué hacer si algo se acaba, segundos para arrepentirse, cambiar la dirección o la tarjeta con el pedido enviado, compartir el seguimiento, mensajes traducidos con quien reparte y recuperar la cuenta con el correo. Datos de ejemplo, en español e inglés.';
const P = "import * as Fa from './mas.jsx';";
export const CAMBIOS = {
  'app.jsx': [
    ["import * as Y from './ayuda.jsx';", "import * as Y from './ayuda.jsx';\n" + P],
    ['guia: V.Guia, panel: Y.PanelY,', 'guia: Fa.Guia, segpub: Fa.SegPub, panel: Y.PanelY,'],
    ['chat: C.Chat,', 'chat: (x) => (x.a.r.q ? <Fa.ChatR {...x} /> : <C.Chat {...x} />),'],
    ['cupon: G.Cupon,', 'cupon: Fa.CuponH, platoj: Fa.PlatoJ, demenu: Fa.DeMenu, acaba: Fa.AcabaH, contacto: Fa.ContactoH, enviando: Fa.EnviandoH, cambiad: Fa.CambiaD, segui: Fa.SeguiH, tarped: Fa.TarPed, recup: Fa.RecupH,'],
    ['const INI = () => ({ ', 'const INI = () => ({ ...Fa.INI1, canje: [], locN: 0, sinJ: 0, '],
    ["({ h, d: h === 'recibo'", "({ h, d: c.hd ? c.hd : h === 'recibo'"],
    ["pasoA < 4 && r.v !== 'vivo'", "pasoA < 4 && r.v !== 'vivo' && !s.pedido.fijo"],
    ['const re = c.re &&', "if (c.sc) setTimeout(() => { const e = document.querySelector(c.sc); if (e) scrollTo({ top: e.getBoundingClientRect().top + scrollY - 190, behavior: 'instant' }); }, 120); const re = c.re &&"],
    ['LISTA = CASOS();', "LISTA = CASOS(); globalThis.CASOSID = LISTA.flatMap((g) => g.l.map((c) => c.id));"],
    ["idioma: 'es', rec:", "idioma: globalThis.IDIFIJO || (location.search === '?en' ? 'en' : 'es'), rec:"],
    ["v: c.v, pan: c.pan,", "v: c.v, cat: c.cat, id: c.nid, q: c.q, pan: c.pan,"],
    ['disabled={num.length < 10}>Enviarme el código</button>', "disabled={num.length < 10}>Enviarme el código</button><button type=\"button\" className=\"lnk\" onClick={() => { cerrar(); a.abre('recup', {}); }}>Ya no tengo ese teléfono</button>"]],
  'ficha.jsx': [
    ["import { Ic, Est, Img, Ver, Hoja, Plato,", P + "\nimport { Ic, Est, Img, Ver, Hoja, Plato,"],
    [': <Plato n={n} p={abre}', ': <Fa.PlatoD n={n} p={abre}'],
    ["'Agotado hoy' : $$(p.p)}", "'Agotado hoy' : p.pl ? `${$$(p.pl)} la libra` : $$(p.p)}"]],
  'lista.jsx': [
    ["import { Accesos } from './cot.jsx';", "import { Accesos } from './cot.jsx';\n" + P],
    ['{limpio && !map && cam.length > 0 && <Sec t="Camiones hoy"', '{limpio && !map && c === \'comida\' && <><Fa.OtraVez a={a} /><Fa.CupF a={a} /></>}{limpio && !map && cam.length > 0 && <Sec t="Camiones hoy"']],
  'cuenta.jsx': [
    ["const PANEL = ", P + '\nconst PANEL = '],
    ["['pagos', 'Pagos', 'tarj'],", "['cupones', 'Mis cupones', 'cup'], ['pagos', 'Pagos', 'tarj'],"],
    ['const CUP = { pedidos: Pedidos,', 'const CUP = { cupones: (x) => <Fa.Cupones {...x} />, pedidos: Pedidos,'],
    ['placeholder="Para tus recibos" /></label>', 'placeholder="Para tus recibos" /><small className="gris">También sirve para recuperar tu cuenta si pierdes tu número.</small></label>'],
    ['<Fp i="pin" t="Hazleton" d="Mi ciudad en Comunidad"', '<Fa.FilaCont a={a} /><Fp i="pin" t="Hazleton" d="Mi ciudad en Comunidad"']],
  'pago.jsx': [
    ["import { LineasY, DevueltoY } from './ayuda.jsx';", "import { LineasY, DevueltoY } from './ayuda.jsx';\n" + P],
    ['tj, s.cupon ? Math.min(500, subt(s.carro)) : 0); };', "tj, Fa.rebaja(s), s.cupon); };"],
    ["const suma = (c, env, prop, tarj, cup) => {", "const suma = (c, env, prop, tarj, cup, cupn) => {"],
    ["return { chico, sub,", "return { cupn, chico, sub,"],
    ["['Cupón BARRIO5', -k.cup]", "[`Cupón ${k.cupn || 'BARRIO5'}`, -k.cup]"],
    ["<Fp i=\"cup\" t={s.cupon ? 'BARRIO5, $5 menos' : 'Agregar un cupón'} d={s.cupon ? 'Aplicado' : ''} der={s.cupon ? <span className=\"b2\">Quitar</span> : undefined} al={() => (s.cupon ? a.p({ cupon: 0 }) : a.abre('cupon', {}))} />", '<Fa.FilaCupon a={a} />'],
    ["al={() => a.abre('entregar', {})} /></>", "al={() => a.abre('entregar', {})} /><Fa.AvisoAp a={a} dir={dir} /><Fa.FilaCont a={a} pagar /></>"],
    ["if (N.otraNo(s)) return", "if (casa && Fa.faltaAp(dir)) return falla('q-dir', '');\n    if (N.otraNo(s)) return"],
    ["sigue(() => { const fin = ", "sigue(() => { const ya = () => { const fin = "],
    ["      fin(); }); };\n  const boton", "      fin(); }; s.cartera ? ya() : a.abre('enviando', { c, luego: ya }); }); };\n  const boton"],
    ["<Ic n=\"mas\" s={18} />Agregar algo más</button>", "<Ic n=\"mas\" s={18} />Agregar algo más</button><Fa.Juntos a={a} n={n} />"],
    ["al={() => a.abre('alergia', {})} /></div>", "al={() => a.abre('alergia', {})} /><Fa.FilaAcaba a={a} /></div>"],
    ["[bo, sb] = useState(false), ok = ", "[bo, sb] = useState(false), [ve, sve] = useState(d.ve || 0), ok = "],
    ["disabled={!ok} onClick={guarda}>Guardar dirección", "disabled={!ok} onClick={() => (Fa.faltaAp(f) ? sve(1) : guarda())}>Guardar dirección"],
    ["La puedes guardar y venir a recoger.</p>}", "La puedes guardar y venir a recoger.</p>}<Fa.Lugar f={f} sf={sf} ve={ve} />"],
    ['placeholder="El timbre no sirve" /></label></Hoja>', "placeholder=\"El timbre no sirve\" /></label><div className=\"gru\"><Fa.FilaCont a={a} /></div></Hoja>"]],
  'camino.jsx': [
    ["import { Pasado } from './ayuda.jsx';", "import { Pasado, LineasY, DevueltoY } from './ayuda.jsx';\n" + P],
    ['function Linea({ o }) {', 'export function Linea({ o }) {'],
    ["<button className=\"gde pvj\" onClick={() => a.ve('lista', { cat: 'comida' })}>Pedir en otro lugar</button></>;", "{o.cae === 'yo' ? <button className=\"gde pvj\" onClick={() => a.ve('lista', { cat: 'comida' })}>Pedir en otro lugar</button> : <Fa.Otros a={a} o={o} />}</>;"],
    ["if (o.ddf) { t = 'DoorDash no", "if (Fa.cab(o)) { [t, d] = Fa.cab(o); }\n  else if (o.ddf) { t = 'DoorDash no"],
    ['[pu, sp] = useState(!!o.puerta), noP', "[pu, sp] = useState(!!o.puerta), [cod, sco] = useState(d.cod || ''), noP"],
    ["dir: { ...d, ap: ap.trim()", "dir: { ...d, cod: cod.trim(), ap: ap.trim()"],
    ['<p className="pcam"><b>{d.c}</b></p>', '<div className="ayn"><b>{d.c}</b><button className="lnk" onClick={() => { cerrar(); a.abre(\'cambiad\', {}); }}>Cambiar la dirección</button></div>'],
    ['placeholder="Apt 2" /></label>\n', 'placeholder="Apt 2" /></label><Fa.Codigo v={cod} al={sco} />\n'],
    ["estas indicaciones y lo que pediste.", "estas indicaciones, el código y lo que pediste."],
    ["est = o.cae ? (", "est = o.sinPago ? 'Todavía no se cobró nada.' : o.cae ? ("],
    ["al={() => a.abre('indica', {})} />}{casa && !fin && o.dd &&", "al={() => a.abre('indica', {})} />}<Fa.FilaSeg a={a} o={o} /><Fa.FilaTar a={a} o={o} />{casa && !fin && o.dd &&"],
    ["<N.Lineas c={o.c} largo />{o.alergia", "{o.dv ? <LineasY o={o} /> : <N.Lineas c={o.c} largo />}{o.alergia"],
    ["<Totales k={o.k} casa={casa} />{o.sumo", "<Totales k={o.k} casa={casa} />{o.dv && <DevueltoY o={o} />}{o.sumo"],
    ["{!!o.cae && <Cayo o={o} a={a} />}{!!o.paso_", "<Fa.Mudo o={o} /><Fa.SinPago o={o} a={a} /><Fa.Falto o={o} a={a} />{!!o.cae && <Cayo o={o} a={a} />}{!!o.paso_"]]
};
