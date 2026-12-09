// 9 dic (LAUNCH «Lista blanca de formatos en todas las subidas», revisión 9w-5, clase previa; guardián formatosDeSubida) · Toda imagen que sube una persona
// se abre con abrirImagenSubida (apps/web/lib/formato-imagen.ts): el servidor lee QUÉ ES el archivo (metadata().format) y lo compara con jpeg, png, webp y heif
// antes de re-codificar, sin fiarse de la extensión ni del Content-Type que dice el cliente. Aquí se sube DE VERDAD, por el servidor web y con una sesión:
//   A. Las cuatro rutas de imágenes que cualquiera con cuenta puede usar (fotos de negocios y de vecinos /api/medios, adjuntos de mensajes /api/mensajes/foto,
//      fotos de ayuda /api/ayuda/foto, documento del reclamo /api/reclamo/documento): un svg con script dentro → 415 «formato»; un gif → 415 «formato»;
//      un svg y un texto renombrados a .jpg (diciendo ser image/jpeg) → 415; una imagen de más de 50 megapíxeles → 415; una foto buena (jpeg, y png y webp en
//      una) entra (200; en /api/medios 200 o 202 si queda en revisión) y nada de lo rechazado deja una fila de fotos.
//   A2. /api/mandao/foto (con el Mandao encendido en la ciudad de quien sube) y /api/repartidor/foto?viaje= (el tramo en curso del repartidor, en la recogida): lo mismo
//      (svg con script, gif, svg renombrado, una imagen de 64 MP → 415; la foto buena entra). Lo comprometido en la base (envío, repartidor, interruptores)
//      lo prepara y lo deshace pruebas/lib/envios-prueba.cjs › prepararGuardado.
//   B. El documento del repartidor (guardarDocumento, el código real, con el archivo en el disco como lo deja conFotoSubida): svg con script, gif, renombrado
//      a .jpg, un PDF que no es PDF (solo la cabecera «%PDF-») → rechazados con su mensaje ES/EN; una foto buena y un PDF de verdad → entran.
// Uso (con servidor): node pruebas/correr.mjs --servir sub-formatos
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), os = require('os'), path = require('path');
const { chromium } = require('playwright');
const { entrarComo, telLibre, sql } = require('../lib/negocio-nuevo.cjs');
const { enviar, multipart, LIMITE } = require('../lib/subida-cruda.cjs');
const { preparar } = require('../lib/papeles-prueba.cjs');
const B = ENT.B;
const sharp = require(path.join(ENT.RAIZ, 'apps/web/node_modules/sharp'));
let n = 0, fallas = 0; const t0 = Date.now();
const ok = (x, m) => { n++; if (x) console.log('  ✓', m); else { fallas++; console.log('  ✗', m); } };

const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><script>alert(document.cookie)</script><rect width="64" height="64" fill="red"/></svg>');
const GIF = Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 0xff, 0xff, 0xff, 0x21, 0xf9, 4, 1, 0, 0, 0, 0, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 1, 0x44, 0, 0x3b]); // un GIF de 1×1 de verdad
const TEXTO = Buffer.from('<html><body><script>alert(1)</script>esto no es una foto</body></html>');
const jpeg = (w = 320, h = 240) => sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 120, b: 40 } } }).jpeg().toBuffer();
const CASOS_MALOS = [
  ['svg con script', SVG, 'imagen.svg', 'image/svg+xml', 'formato'],
  ['gif', GIF, 'animacion.gif', 'image/gif', 'formato'],
  ['svg renombrado a .jpg', SVG, 'foto.jpg', 'image/jpeg', 'formato'],
  ['html renombrado a .jpg', TEXTO, 'foto.jpg', 'image/jpeg', 'ilegible'],
];

(async () => {
  const b = await chromium.launch();
  let X = null;
  try {
    // ---- A. Las rutas, por el servidor web ----
    const ctx = await b.newContext(); const p = await ctx.newPage();
    const tel = telLibre();
    await entrarComo(p, tel, { nombre: 'Formato', apellido: 'Prueba' });
    const cookie = (await ctx.cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
    const subir = async (ruta, buf, nombre, tipo) => {
      const cuerpo = multipart(buf, nombre, tipo);
      const r = await fetch(B + ruta, { method: 'POST', headers: { cookie, origin: B, 'content-type': `multipart/form-data; boundary=${LIMITE}` }, body: cuerpo });
      return { st: r.status, j: await r.json().catch(() => null) };
    };
    const RUTAS = ['/api/medios', '/api/mensajes/foto', '/api/ayuda/foto', '/api/reclamo/documento'];
    const grande = await sharp({ create: { width: 8000, height: 8000, channels: 3, background: '#445566' } }).png({ compressionLevel: 9 }).toBuffer();
    ok(grande.length < 12 * 1024 * 1024, `la imagen de 64 megapíxeles pesa poco (${(grande.length / 1024).toFixed(0)} KB): pasa el tope de bytes, solo los píxeles la paran`);
    for (const ruta of RUTAS) {
      console.log(`\nA. ${ruta}`);
      for (const [que, buf, nombre, tipo, motivo] of CASOS_MALOS) {
        const r = await subir(ruta, buf, nombre, tipo);
        const m = r.j?.mensaje;
        ok(r.st === 415 && r.j?.ok === false && typeof m?.es === 'string' && typeof m?.en === 'string' && (motivo === 'formato' ? /formato/i.test(m.es) && /format/i.test(m.en) : /no parece una foto/.test(m.es) && /doesn.t look like a photo/.test(m.en)) && !r.j?.url && !r.j?.id,
          `${que} → 415 con su mensaje ES/EN y sin dirección ni id (${r.st}: ${m?.es ?? JSON.stringify(r.j)})`);
      }
      const px = await subir(ruta, grande, 'enorme.png', 'image/png');
      ok(px.st === 415 && /píxeles/.test(px.j?.mensaje?.es ?? '') && /pixels/.test(px.j?.mensaje?.en ?? ''), `más de 50 megapíxeles → 415 «demasiados píxeles» (${px.st}: ${px.j?.mensaje?.es})`);
      const buena = await subir(ruta, await jpeg(), 'foto buena.jpg', 'image/jpeg');
      ok(buena.st === 200 || (ruta === '/api/medios' && buena.st === 202), `foto buena (jpeg) entra (${buena.st})`);
      if (ruta === '/api/ayuda/foto' || ruta === '/api/mensajes/foto') {
        const png = await subir(ruta, await sharp({ create: { width: 200, height: 120, channels: 3, background: '#2a6' } }).png().toBuffer(), 'foto.png', 'image/png');
        const web = await subir(ruta, await sharp({ create: { width: 200, height: 120, channels: 3, background: '#a26' } }).webp().toBuffer(), 'foto.webp', 'image/webp');
        ok(png.st === 200 && web.st === 200, `png y webp buenos entran (${png.st}, ${web.st})`);
      }
      // Una foto buena con el nombre y el tipo cambiados (png diciendo ser .gif): vale lo que ES, no lo que dice.
      const chueca = await subir(ruta, await sharp({ create: { width: 90, height: 90, channels: 3, background: '#468' } }).png().toBuffer(), 'foto.gif', 'image/gif');
      ok(chueca.st === 200 || (ruta === '/api/medios' && chueca.st === 202), `un png con nombre .gif entra: vale lo que es (${chueca.st})`);
    }
    // Nada de lo rechazado dejó una fila: el recuento de fotos de la persona = solo las buenas.
    const nf = Number(sql(`select count(*) from media where uploaded_by = (select id from users where phone = '+1${tel}')`).trim());
    // buenas: 4 jpeg + 2 png/webp en cada una de (ayuda, mensajes) + 4 con nombre .gif = 4 + 4 + 4 = 12 (las de medios que pasan a revisión cuentan igual)
    ok(nf === 12, `en la base solo están las 12 fotos buenas, ninguna de las rechazadas (${nf})`);

    // ---- A2. Mandao y foto del repartidor (con su pedido de reparto comprometido en la base) ----
    const { prepararGuardado } = require('../lib/envios-prueba.cjs');
    let G = null;
    try {
      G = await prepararGuardado();
      const { E, suelta, v1, uFijo, pide, NEG, nuevo, tramos, abrir, asignar, enElLugar, publicar } = G;
      const e1 = await nuevo({ userId: pide, negocio: NEG }, { tipo: 'deliver', paga: 'business' });
      ok(e1.ok, `un envío de reparto para la foto del repartidor (${e1.ok ? e1.id : e1.msg?.es})`);
      const op = e1.id;
      const [t1] = await tramos(op); await abrir(op, t1.id);
      const rep = (await v1(`select id::text as id from delivery_drivers where user_id = $1::uuid`, [uFijo])).id;
      const asig = await asignar(t1.id, rep);
      ok(asig.ok, `el pedido es del repartidor fijo (${asig.ok ? asig.estado : asig.msg?.es})`);
      await enElLugar(uFijo, t1.id, 'pickup');
      const lleg = await E.moverTramo({ userId: uFijo, papel: 'driver' }, t1.id, 'at_pickup');
      ok(lleg.ok, `llegó a recoger: la foto de la recogida es la que sigue (${lleg.ok ? lleg.estado : lleg.msg?.es})`);
      await publicar();
      const telFijo = (await v1(`select right(phone, 10) as t from users where id = $1::uuid`, [uFijo])).t;
      const ctx2 = await b.newContext(); const p2 = await ctx2.newPage();
      await p2.goto(B + '/entrar');
      const api2 = (u, x) => p2.evaluate(async ([u, x]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(x) })).json(), [u, x]);
      sql(`delete from otp_codes where phone = '+1${telFijo}'`);
      const cod = await api2('/api/cuenta/codigo', { telefono: telFijo });
      const ver = await api2('/api/cuenta/verificar', { telefono: telFijo, codigo: cod.codigoPrueba });
      ok(ver.ok, 'el repartidor entra');
      const cookie2 = (await ctx2.cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
      const subir2 = async (ruta, buf, nombre, tipo) => {
        const r = await fetch(B + ruta, { method: 'POST', headers: { cookie: cookie2, origin: B, 'content-type': `multipart/form-data; boundary=${LIMITE}` }, body: multipart(buf, nombre, tipo) });
        return { st: r.status, j: await r.json().catch(() => null) };
      };
      const rutaRep = `/api/repartidor/foto?viaje=${t1.id}`;
      for (const ruta of [rutaRep, '/api/mandao/foto']) {
        console.log(`\nA2. ${ruta.split('?')[0]}`);
        for (const [que, buf, nombre, tipo] of CASOS_MALOS) {
          const r = await subir2(ruta, buf, nombre, tipo);
          ok(r.st === 415 && r.j?.ok === false && typeof r.j?.mensaje?.es === 'string' && typeof r.j?.mensaje?.en === 'string' && !r.j?.id, `${que} → 415 (${r.st}: ${r.j?.mensaje?.es ?? JSON.stringify(r.j)})`);
        }
        const px = await subir2(ruta, grande, 'enorme.png', 'image/png');
        ok(px.st === 415 && /píxeles/.test(px.j?.mensaje?.es ?? ''), `más de 50 megapíxeles → 415 (${px.st}: ${px.j?.mensaje?.es})`);
        const buena = await subir2(ruta, await jpeg(), 'foto buena.jpg', 'image/jpeg');
        ok(buena.st === 200 && buena.j?.ok === true && typeof buena.j?.id === 'string', `foto buena (jpeg) entra (${buena.st})`);
      }
      await require('../lib/almacen-quitar.cjs').quitarFotosDe(sql, [uFijo]); // las fotos buenas que subió salen del almacén antes de cerrar()
    } finally {
      if (G) await G.cerrar().catch((e) => { fallas++; console.log('  ✗ cerrar:', e.message); });
    }

    // ---- B. El documento del repartidor (código real, archivo en el disco) ----
    console.log('\nB. Documento del repartidor (guardarDocumento)');
    X = await preparar();
    const { PAP, ana, fecha, almacen } = X;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-formatos-'));
    const doc = async (buf) => { const ruta = path.join(dir, String(Math.random()).slice(2)); fs.writeFileSync(ruta, buf); return PAP.guardarDocumento(ana, { tipo: 'license', vence: fecha(200), ruta, bytes: buf.length }); };
    for (const [que, buf, , , motivo] of CASOS_MALOS) {
      const r = await doc(buf);
      ok(!r.ok && typeof r.msg?.es === 'string' && typeof r.msg?.en === 'string' && (motivo === 'formato' ? /formato/i.test(r.msg.es) : /no parece una foto ni un PDF/.test(r.msg.es)), `${que} → rechazado (${r.msg?.es ?? 'entró'})`);
    }
    const pdfFalso = await doc(Buffer.from('%PDF-1.4\nesto solo dice ser un PDF, pero no lo es: no tiene objetos ni final de archivo'));
    ok(!pdfFalso.ok && /PDF/.test(pdfFalso.msg?.es ?? '') && /PDF/.test(pdfFalso.msg?.en ?? ''), `un archivo que solo trae «%PDF-» al principio → rechazado (${pdfFalso.msg?.es ?? 'entró'})`);
    const pdfCortado = await doc(Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n'));
    ok(!pdfCortado.ok, `un PDF cortado (sin %%EOF) → rechazado (${pdfCortado.msg?.es ?? 'entró'})`);
    const grandeDoc = await doc(grande);
    ok(!grandeDoc.ok && /píxeles/.test(grandeDoc.msg?.es ?? ''), `64 megapíxeles → rechazado (${grandeDoc.msg?.es ?? 'entró'})`);
    const sinNada = await X.v1(`select count(*)::int as n from driver_documents where user_id = $1::uuid`, [ana]);
    ok(sinNada.n === 0, 'nada de lo rechazado dejó un documento en la base');
    const buenaDoc = await doc(await jpeg());
    ok(buenaDoc.ok, `una foto buena entra (${buenaDoc.ok ? 'id ' + buenaDoc.id : buenaDoc.msg?.es})`);
    const pdfBueno = await doc(Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n'));
    ok(pdfBueno.ok, `un PDF de verdad entra (${pdfBueno.ok ? 'id ' + pdfBueno.id : pdfBueno.msg?.es})`);
    fs.rmSync(dir, { recursive: true, force: true });
  } catch (e) { console.error(e); fallas++; } finally {
    if (X) await X.cerrar().catch(() => undefined);
    await b.close();
  }
  console.log(fallas ? `\nFALLÓ (${fallas} de ${n} comprobaciones, ${Math.round((Date.now() - t0) / 1000)} s)` : `\nOK (${n} comprobaciones, ${Math.round((Date.now() - t0) / 1000)} s)`);
  process.exit(fallas ? 1 : 0);
})();
