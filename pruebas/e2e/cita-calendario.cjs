// 23 dic · «Al calendario»: un calendario se comparte. De un consultorio va solo «Cita», la hora y el enlace; de un profesional, el nombre de su oficina sin el trámite; de las demás, como siempre.
// Uso: node pruebas/e2e/cita-calendario.cjs (base y app arriba). Los negocios y la persona son de esta prueba.
const { chromium } = require('playwright'), fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs'); const { sql, ok, cita, B } = X;

(async () => {
  const br = await chromium.launch(), errores = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'); Ana.p.on('pageerror', (e) => errores.push(e.message));
    const N = { salud: X.negocio('NEG-SALUD', 'csalud', Dora), pro: X.negocio('NEG-PRO', 'cpro', Dora), auto: X.negocio('NEG-AUTO', 'cauto', Dora) };
    const baja = async (num, boton) => {
      await Ana.p.goto(`${B}/cita/${num}`); const [d] = await Promise.all([Ana.p.waitForEvent('download', { timeout: 20000 }), Ana.p.getByRole('button', { name: boton }).first().click()]);
      const t = fs.readFileSync(await d.path(), 'utf8'), campo = (k) => t.match(new RegExp(`^${k}:(.*?)\\r?$`, 'm'))?.[1] ?? null; return { t, campo };
    };
    const num = {}; for (const [k, r] of [['salud', 'salud'], ['pro', 'pro'], ['auto', 'auto']]) num[k] = cita(N[k].id, Ana, r, { d: 3, h: 10 });
    for (const [idioma, boton, titulo] of [['es', /Al calendario/, 'Cita'], ['en', /Add to calendar/, 'Booking']]) {
      await Ana.p.context().addCookies([{ name: 'tl_lang', value: idioma, url: B }]);
      for (const k of ['salud', 'pro']) {
        const { t, campo } = await baja(num[k], boton), espera = k === 'salud' ? titulo : `Negocio cpro CN`;
        ok(campo('SUMMARY') === espera, `${idioma} · ${k}: el título es «${espera}»`);
        ok(/^\d{8}T100000$/.test(campo('DTSTART') ?? '') && (campo('URL') ?? '').endsWith(`/cita/${num[k]}`), `${idioma} · ${k}: lleva la hora y el enlace`);
        ok(!/Servicio CN|Service CN|Wyoming|LOCATION|Dora/.test(t) && (k === 'pro' || !/csalud/.test(t)), `${idioma} · ${k}: sin servicio, dirección ni quien atiende${k === 'salud' ? ', ni el consultorio' : ''}`);
      }
      const { campo } = await baja(num.auto, boton); ok(/Negocio cauto CN/.test(campo('SUMMARY')) && /Wyoming/.test(campo('LOCATION') ?? ''), `${idioma} · auto: sigue con el servicio, el negocio y la dirección`);
    }
    if (errores.length) throw new Error('errores de página: ' + errores.slice(0, 3).join(' · '));
    console.log('  ✓ sin errores de página'); console.log('LISTO');
  } finally { X.limpiar(); await br.close(); }
})().catch((e) => { console.error('✗', e); process.exit(1); });
