/* viene: {nombre: {m: minutos | 0 si ya llegó, d: lo que escribió}}. El negocio nunca ve el mapa ni dónde está la persona: solo los minutos. */
const VIENE = (() => {
  const ya = (x) => { EN[x] = x; return x; }, B = (es, en) => (globalThis.IDI === 'en' ? ya(en) : es), pila = (n) => n.split(' ')[0];
  const ini = () => ({ viene: {}, cali: {}, nuevoR: false, pkN: 'Entra por la puerta de la Wyoming y pregunta en la caja.', pkM: false });
  const dice = (n, v) => (v.m ? B(`${pila(n)} llega en unos ${v.m} min`, `${pila(n)} arrives in about ${v.m} min`) : B(`${pila(n)} ya llegó`, `${pila(n)} is here`));
  function vista(c, o, dev) {
    const s = c.state, S = (x) => c.setState(x), sec = s[dev].sec;
    if (sec === 'pedidos' && o.grupos) {
      o.grupos = o.grupos.map((g) => ({ ...g, lista: g.lista.map((z) => { const v = s.viene[z.n]; return v ? { ...z, al: true, alT: dice(z.n, v) + (v.d ? `. ${v.d}` : ''), c: z.c + (v.m ? ' vie' : ' aqi') } : z; }) }));
      const esta = (z) => s.viene[z.n] && !s.viene[z.n].m, aqui = o.grupos.flatMap((g) => g.lista.filter(esta)); if (aqui.length) o.grupos = [{ l: B('Ya están aquí', 'Already here'), lista: aqui, n: aqui.length, hay: true }, ...o.grupos.map((g) => { const l = g.lista.filter((z) => !esta(z)); return { ...g, lista: l, n: l.length, hay: !!l.length }; })];
      if (o.x) { const x = s.F.pedidos.find((z) => z.n === o.x.n), v = x && s.viene[x.n], k = x && s.cali[x.n];
        if (v && x.e < 3) Object.assign(o.x, { hayQ: true, qT: dice(x.n, v), qS: v.d ? `«${v.d}»` : v.m ? 'Comparte su llegada mientras viene. Se corta al recoger.' : x.e === 2 ? 'Tenle el pedido a mano.' : 'Todavía no está listo.', qC: '', qB: false, hayQo: false, camb: false });
        if (k) Object.assign(o.x, { hayQ: true, qT: B(`${pila(x.n)} le puso ${k.n} de 5 a Juan`, `${pila(x.n)} gave Juan ${k.n} of 5`), qS: (globalThis.IDI === 'en' ? EN[k.t] : k.t) + ' ' + B('Juan solo ve su promedio.', 'Juan only sees the average.'), qC: '', qB: false, hayQo: false, camb: false }); } }
    if (sec === 'equipo' && o.gente) o.gente = o.gente.map((p) => (p.r === 'Repartidor' ? { ...p, r: s.nuevoR ? B('Repartidor. 2 entregas, sin promedio hasta tener 5 calificaciones', 'Driver. 2 deliveries, no average until 5 ratings') : B('Repartidor. 4.9 de 5, 312 entregas', 'Driver. 4.9 of 5, 312 deliveries') } : p));
    Object.assign(o, { pkN: s.pkN, pkP: (e) => S({ pkN: e.target.value, pkM: false }), pkM: s.pkM, pkG: () => (/\d{3}\D?\d{3}\D?\d{4}|https?:|www|@/i.test(s.pkN) ? S({ pkM: true }) : c.aviso('Guardado')) });
  }
  return { ini, vista };
})();
const caso0 = NUEVO.caso; NUEVO.caso = (id) => { caso0(id); if (String(id).startsWith('instr')) setTimeout(() => [...document.querySelectorAll('input[maxlength="200"]')].forEach((e) => e.offsetWidth && e.scrollIntoView({ block: 'center' })), 250); };
/* dentro del dibujo del cliente: la lista y el idioma son los de allá */
if (parent !== self) { addEventListener('message', (e) => { if (e.source !== parent || !e.data || !e.data.caso) return; globalThis.IDI = e.data.idi; document.documentElement.lang = e.data.idi; PANEL.ya1 = true; NUEVO.caso(e.data.caso); }); const t = setInterval(() => { if (!globalThis.PANEL) return; clearInterval(t); parent.postMessage('panel-listo', '*'); }, 30);
  const m0 = NUEVO.marco; NUEVO.marco = (c) => { const o = m0(c); return { ...o, enGuia: false, lista: () => parent.postMessage('panel-lista', '*'), idis: o.idis.map((z, i) => ({ ...z, usar: () => { z.usar(); parent.postMessage({ panelIdi: i ? 'en' : 'es' }, '*'); } })) }; }; }
