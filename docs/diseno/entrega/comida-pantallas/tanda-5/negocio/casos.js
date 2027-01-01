/* Cada caso, listo para mirar. Se abre con #id. */
const CASOS = (() => {
  const E = EVN.EV, V = (ev, x = {}) => ({ v: { sec: 'cot', det: null }, ev, ...x }), S = (x, y) => (b) => V({ ...b.ev, ...x }, y), A = (x, y) => S({ tab: 'aj', ...x }, y);
  const L = (o, y, z = {}) => (b) => V({ ...b.ev, sel: 'EP-118', L: [{ ...E.laura(), lin: EVN.LAU(), inc: EVN.INC, ...o }, E.yokasta(), E.carmen(), E.alta()], ...z }, y), PR = (x, o = {}, z = {}) => (b) => V({ ...b.ev, sel: 'EP-118', L: [{ ...E.laura(), ...o }, E.yokasta(), E.carmen(), E.alta()], pr: { id: 'EP-118', tipo: 'quote', f: '2027-01-23', h: '16:00', dur: 240, per: 40, lin: EVN.LAU(), inc: EVN.INC, men: 'Todo va sin maní, hecho aparte.', pct: 25, plazo: 3, ...x }, ...z });
  const H = (k, frm = {}, x = {}) => ({ h: { k, ...x }, frm }), CH = (x, y) => (b, c) => V(EVN.deChef(c, x), y), cena = (o, y) => CH({ sel: 'EP-121', L: [{ ...E.cena(), ...o }] }, y), W = (v, w = {}) => (b, c) => { const e = EVN.deChef(c, { tab: 'sem' }); e.W = e.W.map((x, i) => (i ? x : { ...x, ...w, v })); return e; };
  const LL = (o, y) => (b) => V({ ...b.ev, tope: 1, sel: 'EP-119', L: [E.laura(), { ...E.yokasta(), ...o }, E.rosa(), E.carmen(), E.alta()] }, y);
  const V2 = [['2027-01-02', 0], ['2027-01-09', 0]], VP = [['2027-01-02', 1], ['2027-01-09', 0]];
  return [
    { t: '18. Ajustes', l: [
      { id: 'ajustes', t: 'Catering encendido', s: 'Personas, tiempo, millas, depósito y plazo', pon: A({}) },
      { id: 'ajustes-sin-cobro', t: 'Sin cuenta de cobro', s: 'No se puede encender', pon: (b) => V({ ...b.ev, tab: 'aj', cob: false, aj: { ...b.ev.aj, catering: { ...b.ev.aj.catering, on: false } }, mal: 'Para ofrecerlo, conecta Cobros con tarjeta: el depósito y el resto se cobran en la app.' }) },
      { id: 'ajustes-permiso', t: 'Falta el permiso', s: 'El camión, sin aprobar todavía', pon: A({ cl: 'camion' }) },
      { id: 'ajustes-mal', t: 'Un número que no va', s: 'El máximo, menor que el mínimo', pon: A({}, { ...H('vaj', { a: '50', b: '20' }, { q: 'per' }), xe: 'El máximo de personas no puede ser menor que el mínimo.' }) },
      { id: 'ajustes-deposito', t: 'Cambiar el depósito', s: 'De 10% a 50%', pon: A({}, H('vaj', { a: '25' }, { q: 'pct' })) },
      { id: 'ajustes-chef', t: 'Chef', s: 'Con la visita de cada semana', pon: CH({ tab: 'aj' }) },
      { id: 'ajustes-barra', t: 'Barra sin alcohol', s: '', pon: (b, c) => V(EVN.deBarra(c, { tab: 'aj' })) },
      { id: 'ajustes-camion', t: 'Camión', s: 'Con su permiso aprobado', pon: (b, c) => V(EVN.deCamion(c, { tab: 'aj' })) }] },
    { t: '18. Tus fechas, en Ajustes', l: [
      { id: 'fechas-vacias', t: 'Sin tope y sin fechas', s: 'Como empieza. Baja hasta «Tus fechas»', pon: A({}) },
      { id: 'fechas', t: 'Con tope y fechas puestas', s: 'Un día y un rango. Baja hasta «Tus fechas»', pon: A({ tope: 1, cer: [['2027-01-06', '2027-01-06'], ['2027-01-17', '2027-01-18']] }) },
      { id: 'fechas-tope', t: 'Cambiar el tope', s: 'Un número, o sin tope', pon: A({ tope: 1 }, H('vto', { m: 'si', a: '1' })) },
      { id: 'fechas-tope-mal', t: 'Un tope que no va', s: 'Error', pon: A({}, { ...H('vto', { m: 'si', a: '0' }), xe: 'Pon un número de 1 a 50.' }) },
      { id: 'fechas-agregar', t: 'Agregar una fecha', s: 'Un día o varios', pon: A({}, H('vfe', { m: 'uno', f: '2027-01-06', g: '' })) },
      { id: 'fechas-mal', t: 'Un rango mal puesto', s: 'Error', pon: A({}, { ...H('vfe', { m: 'varios', f: '2027-01-18', g: '2027-01-17' }), xe: 'La última fecha no puede ser antes que la primera.' }) },
      { id: 'fechas-evento', t: 'Ese día ya tienes un evento', s: 'Sigue: no se cancela', pon: A({}, H('vfe', { m: 'uno', f: '2027-01-10', g: '' })) },
      { id: 'fechas-evento-lista', t: 'Ya agregada, con ese evento', s: 'Baja hasta «Tus fechas»', pon: A({ cer: [['2027-01-10', '2027-01-10']] }) },
      { id: 'fechas-chef', t: 'Chef: ese día hay una visita', s: 'Las visitas cuentan igual', pon: CH({ tab: 'aj' }, H('vfe', { m: 'uno', f: '2027-01-09', g: '' })) }] },
    { t: '18. Un día se llena con propuestas mandadas', l: [
      { id: 'lleno-inicio', t: 'El aviso, en Inicio', s: 'Arriba de lo que espera', pon: (b) => ({ v: { sec: 'inicio', det: null }, ev: LL({})(b).ev }) },
      { id: 'lleno-propuesta', t: 'La propuesta mandada', s: 'Sigue valiendo hasta su fecha', pon: LL({}) },
      { id: 'lleno-retirar', t: 'Retirarla', s: 'La persona lee el motivo', pon: LL({}, H('vre', { n: 'Ese día ya lo tengo lleno' }, { id: 'EP-119' })) },
      { id: 'lleno-retirada', t: 'Ya retirada', s: '', pon: LL({ est: 'reti', mot: 'Ese día ya lo tengo lleno' }) },
      { id: 'lleno-pago-antes', t: 'La persona pagó primero', s: 'Gana el pago: queda confirmado', pon: LL({ est: 'conf', gano: 1 }) }] },
    { t: '19. Lo que ofreces', l: [
      { id: 'platos', t: 'Para cuántos alcanza', s: 'Baja hasta «Lo que ofreces»', pon: A({ q: 'bandeja' }) },
      { id: 'platos-alcanza', t: 'Cambiar para cuántos alcanza', s: '', pon: A({}, H('vpl', { a: '12' }, { i: 0 })) },
      { id: 'platos-vacio', t: 'Sin nada escogido', s: 'Te piden igual, pero sin ver precios', pon: (b) => V({ ...b.ev, tab: 'aj', pl: b.ev.pl.map((p) => ({ ...p, of: [] })) }) }] },
    { t: '20. Solicitudes', l: [
      { id: 'inicio', t: 'Así te enteras, en Inicio', s: '', pon: (b) => ({ v: { sec: 'inicio', det: null } }) },
      { id: 'eventos', t: 'Lo que espera y lo que viene', s: 'Con el tiempo que te queda', pon: S({}) },
      { id: 'eventos-vacio', t: 'Sin solicitudes', s: 'Vacío', pon: S({ L: [] }) },
      { id: 'eventos-pasados', t: 'Los que ya pasaron', s: '', pon: (b) => V({ ...b.ev, L: [E.laura(), { ...E.yokasta(), f: '2026-12-20', est: 'fin' }, { ...E.alta(), f: '2026-12-26', est: 'ctar', todo: 1 }, { ...E.carmen(), f: '2026-12-19', est: 'no', mot: 'Queda muy lejos' }] }) }] },
    { t: '21. Una solicitud', l: [
      { id: 'solicitud', t: 'Lo que pide', s: 'Zona, millas, presupuesto y su alergia', pon: S({ sel: 'EP-118' }) },
      { id: 'solicitud-no', t: 'No puedo', s: 'Con su motivo', pon: S({ sel: 'EP-118' }, H('vno', { n: 'Ya tengo otro evento ese día' }, { id: 'EP-118' })) },
      { id: 'solicitud-dijo-no', t: 'Ya dijiste que no', s: '', pon: L({ est: 'no', mot: 'Ya tengo otro evento ese día', lin: [] }) },
      { id: 'solicitud-camion', t: 'Un camión, para el jueves', s: 'Falta poco', pon: (b, c) => V(EVN.deCamion(c, { sel: 'EP-125' })) },
      { id: 'solicitud-semana', t: 'Un chef cada semana', s: 'Se cobra por visita', pon: CH({ sel: 'EP-130', L: [E.sem(), E.cena()] }) }] },
    { t: '22. Hacer la propuesta', l: [
      { id: 'propuesta', t: 'Lista para mandar', s: 'La que más dinero enseña', pon: PR({}) },
      { id: 'propuesta-vacia', t: 'En blanco', s: 'Agregas o copias lo que mandaste antes', pon: PR({ lin: [], inc: '', men: '' }, { pls: [] }) },
      { id: 'propuesta-linea', t: 'Agregar una línea', s: '', pon: (b, c) => ({ ...PR({ lin: EVN.LAU().slice(0, 2) })(b), ...H('vli', { n: 'Moro de guandules', q: '4', u: '45.00', por: 'bandeja', al: '12' }) }) },
      { id: 'propuesta-corta', t: 'Las bandejas no alcanzan', s: 'Avisa; no te para', pon: PR({ lin: [EVN.li('Pollo guisado', 3, 6500, 'bandeja', 12)] }) },
      { id: 'propuesta-fecha', t: 'Otra fecha, y ese día ya tienes uno', s: '', pon: PR({ f: '2027-01-10' }) },
      { id: 'propuesta-tope', t: 'Pasas tu tope de ese día', s: 'Avisa; no te para', pon: PR({ f: '2027-01-10' }, {}, { tope: 1 }) },
      { id: 'propuesta-sin-copias', t: 'En blanco, sin anteriores', s: 'No sale la opción de copiar', pon: PR({ lin: [], inc: '', men: '' }, {}, { L: [E.laura()] }) },
      { id: 'propuesta-copiar', t: 'Escoger cuál copias', s: 'Las de antes, con su cliente y personas', pon: PR({ lin: [], inc: '', men: '' }, {}, { L: [E.laura(), E.mila(), E.carmen()] }) },
      { id: 'propuesta-copiada', t: 'Copiada', s: 'La fecha y las personas no cambian', pon: (b) => PR({ men: '', ...EVN.copiaDe(b.ev, E.carmen(), 40) }, {}, { L: [E.laura(), E.carmen()] })(b) },
      { id: 'propuesta-copiada-precio', t: 'Copiada, y un precio cambió', s: 'Va el de hoy, y lo dice', pon: (b) => PR({ men: '', ...EVN.copiaDe(b.ev, E.mila(), 40) }, {}, { L: [E.laura(), E.mila()] })(b) },
      { id: 'propuesta-falta', t: 'Falta decir qué incluye', s: 'Error', pon: PR({ inc: '' }, {}, { prE: 'Escribe qué incluye: comida, platos, servicio, montaje…' }) },
      { id: 'propuesta-alcohol', t: 'Algo con alcohol', s: 'No se puede', pon: (b) => ({ ...PR({})(b), ...H('vli', { n: 'Ponche con ron', q: '40', u: '6.00', por: 'persona', al: '' }), xe: 'En una propuesta no va nada con alcohol. Quita esa línea o esas palabras.' }) },
      { id: 'propuesta-camion', t: 'Falta poco: se paga todo', s: 'Camión, por horas', pon: (b, c) => V(EVN.deCamion(c, { sel: 'EP-125', pr: { id: 'EP-125', tipo: 'quote', f: '2026-12-31', h: '18:00', dur: 180, per: 60, lin: [EVN.li('El camión en tu evento', 3, 12000, 'hora'), EVN.li('Chimi o yaroa por persona', 60, 1100, 'persona')], inc: 'Cocinar y servir desde el camión, platos y servilletas.', men: 'Necesitamos 30 pies libres para estacionar.', pct: 30, plazo: 3 } })) },
      { id: 'propuesta-semana', t: 'Chef cada semana', s: 'Precio por visita, sin depósito', pon: CH({ sel: 'EP-130', L: [E.sem(), E.cena()], pr: { id: 'EP-130', tipo: 'quote', f: '2027-01-09', h: '10:00', dur: 180, per: 4, lin: [EVN.li('Comida de la semana, en tu cocina', 1, 15000, 'visita')], inc: 'El menú y la lista de compras, cocinar, guardar y etiquetar.', men: '', pct: 25, plazo: 3 } }) },
      { id: 'propuesta-mandada', t: 'Ya la mandaste', s: 'Esperando su respuesta', pon: L({ est: 'env', vence: '2027-01-02' }) },
      { id: 'propuesta-pide', t: 'Pide un cambio antes de aceptar', s: '', pon: L({ est: 'mas', vence: '2027-01-02', cam: { t: 'sin pernil y 45 personas' } }) }] },
    { t: '23. Evento confirmado', l: [
      { id: 'evento', t: 'Con el depósito pagado', s: 'Dirección, lo pagado y lo que falta', pon: L({ est: 'conf' }) },
      { id: 'evento-cambio', t: 'Pide más personas', s: 'De 40 a 55', pon: L({ est: 'cped', cam: { per: 55 } }) },
      { id: 'evento-cambio-hacer', t: 'Mandar el cambio', s: 'El depósito no se mueve', pon: (b) => { const x = PR({ tipo: 'change', per: 55, lin: EVN.LAU(55) }, { est: 'cped', cam: { per: 55 }, lin: EVN.LAU(), inc: EVN.INC })(b); return x; } },
      { id: 'evento-cambio-mandado', t: 'El cambio, esperando', s: '', pon: L({ est: 'cpro', cn: { per: 55, total: Math.round(EVN.LAU(55).reduce((n, y) => n + y.q * y.u, 0) * 1.06) } }) },
      { id: 'evento-tarjeta', t: 'Su tarjeta no pasó', s: '24 horas para pagar con otra', pon: L({ est: 'fall', f: '2026-12-31', h: '13:00' }) },
      { id: 'evento-pagado', t: 'Todo pagado', s: '', pon: S({ sel: 'EP-109' }) },
      { id: 'evento-quien', t: 'Chef: falta decir quién va', s: '', pon: cena({ va: '' }) },
      { id: 'evento-quien-escoger', t: 'Escoger quién va', s: 'Con nombre y foto', pon: cena({ va: '' }, H('vva', { v: 'Kelvin' }, { id: 'EP-121' })) },
      { id: 'evento-hoy', t: 'Es hoy', s: '«Vamos en camino»', pon: cena({ est: 'hoy', f: '2026-12-28' }) },
      { id: 'evento-camino', t: 'Van en camino', s: 'Con «No me siento seguro»', pon: cena({ est: 'cam', f: '2026-12-28' }) },
      { id: 'evento-seguro', t: 'No me siento seguro', s: '', pon: cena({ est: 'cam', f: '2026-12-28' }, H('vse', { r: '', n: '' }, { id: 'EP-121' })) },
      { id: 'evento-terminado', t: 'Terminado', s: 'Con propina', pon: cena({ est: 'fin', f: '2026-12-27', tip: 7920 }) },
      { id: 'evento-cancelar', t: 'Cancelar tú', s: 'Vuelve todo', pon: L({ est: 'conf' }, H('vca', { n: '' }, { id: 'EP-118' })) },
      { id: 'evento-cancelado', t: 'Lo cancelaste', s: '', pon: L({ est: 'cneg', todo: 0 }) },
      { id: 'evento-cancelo-tarde', t: 'Canceló tarde', s: 'Te quedas con el depósito', pon: L({ est: 'ctar', todo: 1, f: '2026-12-30' }) },
      { id: 'evento-equipo', t: 'Lo que ve quien no lleva Cobros', s: 'Lo acordado, sin los pagos', pon: L({ est: 'conf' }, {}, { eq: true }) }] },
    { t: '24. Chef cada semana', l: [
      { id: 'semana', t: 'Tus clientes de cada semana', s: 'Activos, en pausa y terminados', pon: (b, c) => V(W(V2)(b, c)) },
      { id: 'semana-plan', t: 'Las próximas visitas', s: 'Cuándo se cobra cada una', pon: (b, c) => V({ ...W(V2)(b, c), sel: 'w1' }) },
      { id: 'semana-saltar', t: 'Saltar una', s: 'Sin cobrar todavía', pon: (b, c) => V({ ...W(V2)(b, c), sel: 'w1' }, H('vsk', { n: 'Ese día no puedo' }, { id: 'w1', f: '2027-01-09', pg: 0 })) },
      { id: 'semana-saltar-pagada', t: 'Saltar una ya pagada', s: 'Vuelve todo', pon: (b, c) => V({ ...W(VP)(b, c), sel: 'w1' }, H('vsk', { n: 'Estoy de viaje' }, { id: 'w1', f: '2027-01-02', pg: 1 })) },
      { id: 'semana-pausa', t: 'En pausa', s: 'Su tarjeta no pasó dos veces', pon: (b, c) => V({ ...W(V2)(b, c), sel: 'w2' }) },
      { id: 'semana-terminar', t: 'Terminar el plan', s: '', pon: (b, c) => V({ ...W(VP)(b, c), sel: 'w1' }, H('vfi', { n: '' }, { id: 'w1' })) },
      { id: 'semana-vacio', t: 'Nadie todavía', s: 'Vacío', pon: CH({ tab: 'sem', W: [] }) }] }
  ];
})();
