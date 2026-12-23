// E-4 · Familia «domicilio» (Mecánico a domicilio 02 y lavado a domicilio 24): un taller NUEVO por el alta (servidor, lib/onb/alta-auto.ts) → precio de cada servicio → el botón de la familia en la
// ficha → «Dónde está tu carro» (lugar guardado, dentro de la zona) → franja de 2 h → cita → lo ve el dueño en su panel y el cliente en Mi cuenta. Comparación (regla 4): YourMechanic (el mecánico va al carro, precio antes) y Wash Ride/Spiffy (lavado a domicilio con franja). Ayudante y aislamiento: pruebas/lib/auto-familia.cjs
// (ciudad scr, su dueño y su cliente, el taller queda fuera de «active» al terminar; nada se borra por patrón de nombre).
const H = require('../lib/auto-familia.cjs');
const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch(), fin = { negocios: [], clientes: [], duenos: [] };
  try {
    await H.cicloReservar(br, fin, { nombre: 'Domicilio Fam', subs: ['Mecánico a domicilio', 'Lavado a domicilio'], op: 'casa', ciudad: 'scr', picks: [{ sub: 'NEG-AUTO-02', k: ['fijo', 'diag'], cents: 8000 }, { sub: 'NEG-AUTO-24', k: ['lav'], cents: 3000 }] });
    console.log('  ✓ auto-fam-domicilio: OK');
  } finally { H.cerrar(fin); await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
