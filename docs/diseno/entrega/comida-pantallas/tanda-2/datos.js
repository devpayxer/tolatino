/* Datos inventados del restaurante de ejemplo: los mismos pedidos alimentan el cierre y los informes, con las reglas del motor (lib/cierre-dia.ts). Todo en centavos. */
const DATOS = (() => {
  const HOY = '2026-12-28', mas = (d, n) => { const y = new Date(d + 'T12:00:00Z'); y.setUTCDate(y.getUTCDate() + n); return y.toISOString().slice(0, 10); }, sem = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
  let z = 77; const az = () => ((z = (z * 1103515245 + 12345) % 2147483648) / 2147483648), uno = (l) => l[Math.floor(az() * l.length)];
  const precio = [1200, 1200, 1600, 1200, 1800, 500, 500, 500, 500, 450], horas = [11, 12, 12, 12, 13, 13, 14, 15, 17, 18, 18, 18, 19, 19, 19, 20], N = [0, 6, 4, 5, 6, 9, 11];
  const ped = (sub, canal, hora, x = {}) => { const des = x.des || 0, b = sub - des, env = canal === 'domicilio' ? 499 : 0, cash = !!x.cash; return { sub, des, imp: Math.round(b * .06), env, pro: cash ? 0 : x.pro || 0, com: cash ? 0 : Math.round(b * .1), canal, hora, cash, rep: cash && env ? x.rep || 'Juan Peña' : '', nr: !!x.nr }; };
  const vale = (p) => p.sub - p.des + p.imp + p.env + p.pro, D = {};
  for (let i = 190; i > 0; i--) { const d = mas(HOY, -i), w = sem(d); if (!w || d === '2026-11-26') { D[d] = { P: [], x: {} }; continue; }
    D[d] = { P: Array.from({ length: N[w] + Math.floor(az() * 3) }, () => { let s = 0; for (let k = 1 + Math.floor(az() * 3); k >= 0; k--) s += uno(precio); const q = az(), canal = q < .42 ? 'domicilio' : q < .93 ? 'recoger' : 'encargo', cash = canal !== 'encargo' && az() < .25; return ped(s, canal, uno(horas), { cash, pro: canal === 'domicilio' && az() < .7 ? Math.round(s * .18) : 0, rep: az() < .4 ? 'Yoel Abreu' : 'Juan Peña' }); }), x: {} }; }
  /* la semana pasada, a mano: lo que queda con tarjeta suma los $972.20 que dice Cobros */
  const S = (d, l, x) => { D[d] = { P: l.map((q) => ped(...q)), x: x || {} }; };
  S('2026-12-21', [[2900, 'recoger', 12], [3400, 'domicilio', 12, { pro: 612 }], [2400, 'recoger', 13], [5200, 'domicilio', 18, { pro: 936 }], [1700, 'recoger', 18, { cash: 1 }], [4100, 'recoger', 19]]);
  S('2026-12-22', [[2400, 'recoger', 12], [3600, 'domicilio', 13, { pro: 648 }], [1700, 'recoger', 18], [2900, 'domicilio', 19, { cash: 1 }]]);
  S('2026-12-23', [[3400, 'recoger', 12], [2900, 'domicilio', 12, { pro: 522 }], [1200, 'recoger', 14, { cash: 1 }], [4600, 'recoger', 18]]);
  S('2026-12-24', [[7200, 'encargo', 11], [4800, 'encargo', 12], [3400, 'recoger', 13, { cash: 1 }], [5300, 'domicilio', 14, { pro: 954 }]]);
  S('2026-12-25', [[4600, 'recoger', 13], [5200, 'domicilio', 18, { pro: 923 }], [1200, 'recoger', 19]]);
  S('2026-12-26', [[2900, 'recoger', 12], [3400, 'domicilio', 12, { pro: 612 }], [2400, 'recoger', 12, { cash: 1 }], [1700, 'recoger', 13], [4600, 'domicilio', 13, { cash: 1 }], [5200, 'domicilio', 18, { pro: 936, des: 500 }], [3600, 'recoger', 18], [2200, 'recoger', 18, { cash: 1 }], [3100, 'domicilio', 18, { cash: 1, rep: 'Yoel Abreu' }], [4100, 'domicilio', 19, { pro: 738 }], [2900, 'recoger', 19], [3400, 'domicilio', 19, { cash: 1 }], [1800, 'recoger', 20, { nr: 1 }]], { tarde: 600, dev: 1272, vuelve: 120, can: 1, rec: 1 });
  S(HOY, [[5800, 'recoger', 11], [4100, 'domicilio', 12], [2900, 'recoger', 12], [4800, 'recoger', 13], [6550, 'domicilio', 14]]);
  const tarjeta = (Q) => { const P = Q.P.filter((p) => !p.cash), x = Q.x, cob = P.reduce((a, p) => a + vale(p), 0) + (x.tarde || 0), com = P.reduce((a, p) => a + p.com, 0); return { cob, com, dev: x.dev || 0, vuelve: x.vuelve || 0, tuyo: cob - com - (x.dev || 0) + (x.vuelve || 0) }; };
  const cierre = (Q) => { const P = Q.P.filter((p) => !p.nr), R = Q.P.filter((p) => p.nr), s = (k) => P.reduce((a, p) => a + p[k], 0), rep = {}; P.filter((p) => p.rep).forEach((p) => { rep[p.rep] = (rep[p.rep] || 0) + vale(p); }); return { n: P.length, sub: s('sub'), des: s('des'), imp: s('imp'), env: s('env'), pro: s('pro'), v: P.reduce((a, p) => a + vale(p), 0), t: tarjeta(Q), local: P.filter((p) => p.cash && !p.env).reduce((a, p) => a + vale(p), 0), rep: Object.entries(rep).sort(), nr: R.length, nrC: R.reduce((a, p) => a + vale(p), 0), ...Q.x }; };
  return { HOY, mas, sem, D, vale, cierre, ped };
})();
