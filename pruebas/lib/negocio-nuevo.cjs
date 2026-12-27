// 9b-1 · Un negocio NUEVO publicado por el flujo real de /publica (vecino → dueño → «PUBLICADA»), para las pruebas que necesitan «un negocio
// recién publicado desde la app» con su dueño (admin1i, rec1j, panel, fich8i). Antes usaban `barberia-7747`, que solo existía en la base vieja
// de una máquina (la hizo una corrida de publica.cjs del 5 nov): en una base nueva no estaba y las cuatro fallaban. Ahora cada corrida hace el
// suyo, con un teléfono 555 libre (el repo es público), y nada depende del orden ni de lo que dejó otra prueba.
const ENT = require('./entorno.cjs');
const { esFijo } = require('./telefonos-fijos.cjs'); // 9b-3 · los números que una prueba usa por su número no salen al azar
const { execSync } = require('child_process');
const B = ENT.B, FP = ENT.rec('fotos') + '/';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
// Las fotos (/medios/…) las sirve Garage en el puerto web de la base de la corrida (base.sh: PRUEBAS_WEB_PUERTO, 3902 por defecto).
const PUERTO_MEDIOS = Number(process.env.PRUEBAS_WEB_PUERTO || 3902);
const delAlmacen = (ruta) => new Promise((ok) => require('http').get({ host: '127.0.0.1', port: PUERTO_MEDIOS, path: ruta, headers: { host: 'medios.web.garage' } }, (res) => { const c = []; res.on('data', (x) => c.push(x)); res.on('end', () => ok({ s: res.statusCode, b: Buffer.concat(c) })); }).on('error', () => ok({ s: 502, b: Buffer.alloc(0) })));
/* Fotos a la medida (decisión AI): la MISMA regla que nginx (infra/pruebas/nginx-pruebas.conf; probada en pruebas/infra/medios-nginx.test.sh), para
   que las pruebas vean lo que ve producción. Una variante /medios/n/<uuid>.w<ancho>.webp: si existe y el navegador acepta WebP, la variante con
   un año; si no existe, la maestra JPEG en esa misma dirección con 60 s; si el navegador no dice image/webp, la maestra, «private», 60 s. Lo demás,
   tal cual (como siempre, sin cabecera de caché: cc null). Devuelve { s, b, tipo, cc }. Guardián fotosConVariantes. */
const VARIANTE = /^\/medios\/n\/([0-9a-f-]+)\.w[0-9]+\.webp$/;
async function servirMedio(pathname, accept) {
  const v = VARIANTE.exec(pathname), anio = 'public, max-age=31536000, immutable';
  if (!v) return { ...(await delAlmacen(pathname.replace(/^\/medios/, ''))), tipo: 'image/jpeg', cc: null };
  const maestra = async (cc) => ({ ...(await delAlmacen(`/n/${v[1]}.jpg`)), tipo: 'image/jpeg', cc });
  if (!/image\/webp/i.test(accept || '')) return maestra('private, max-age=60');
  const r = await delAlmacen(pathname.replace(/^\/medios/, ''));
  return r.s === 404 ? maestra('public, max-age=60') : { ...r, tipo: 'image/webp', cc: anio };
}
const medios = (ctx) => ctx.route('**/medios/**', async (r) => {
  const u = new URL(r.request().url());
  // Solo /medios/… (lo que sirve nginx desde el almacén). Una ruta de la app que lleva «medios» en el camino (p. ej. /api/medios/revision/<id>,
  // la foto privada de la revisión automática) va al servidor de verdad: antes el patrón la tomaba y la pedía al almacén (404; rev9u, CI 44816865838).
  if (!u.pathname.startsWith('/medios/')) return r.continue();
  const accept = (await r.request().allHeaders().catch(() => ({}))).accept;
  const x = await servirMedio(u.pathname, accept);
  return r.fulfill({ status: x.s, body: x.b, contentType: x.tipo, ...(x.cc ? { headers: { 'cache-control': x.cc, vary: 'Accept' } } : {}) });
});
// Un teléfono 570-555-XXXX sin cuenta y sin un negocio «barberia-XXXX» (el nombre del negocio sale de los últimos 4).
const telLibre = (pre = '570555') => {
  const TL = require('./telefono-libre.cjs'); // 29 nov · el aviso al pasar del 90 % ocupado (una vez por proceso) y la orden que recrea la base local
  if (pre === '570555' && !TL.yaRevisado()) TL.avisarSiLlena(Number(sql(`select count(*) from users where phone like '+1570555____'`)));
  for (let i = 0; i < 200; i++) {
    const t = pre + String(Math.floor(Math.random() * 10000)).padStart(4, '0');
    if (!esFijo(t) && !TL.yaEntregado(t) && sql(`select count(*) from users where phone = '+1${t}'`) === '0' && sql(`select count(*) from businesses where id like 'barberia-${t.slice(-4)}%'`) === '0') return TL.entregar(t);
  }
  throw new Error(TL.mensajeSinLibres(Number(sql(`select count(*) from users where phone like '+1570555____'`))));
};
/* Publica una barbería con el flujo de /publica (como publica.cjs) y devuelve { id, tel, nombre, uid }. */
// 9h · promo: un código (HZL30 o el de un promotor) que se aplica en el último paso («¿Tienes un código de promotor?»).
// 21 nov · aplicar: false lo deja ESCRITO sin tocar «Aplicar» (vale igual: lo valida el servidor al publicar); promoAntes: un código que no existe,
// escrito antes: «Publicar» no publica y lo dice.
async function publicarBarberia(browser, { tel = telLibre(), nombre: dueno = 'Mario', apellido = 'Peña', promo = null, aplicar = true, promoAntes = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await medios(ctx);
  const p = await ctx.newPage();
  const nombre = 'Barbería ' + tel.slice(-4);
  await p.goto(B + '/publica'); await p.getByText('Publica tu negocio en 5 minutos').waitFor();
  await p.getByPlaceholder('(570) 555-0134').fill(tel);
  await p.getByText('Enviarme el código').click();
  const cod = await p.locator('[data-modo-pruebas] b').textContent({ timeout: 8000 });
  await p.getByPlaceholder('······').fill(cod.trim());
  await p.getByText('Verificar').click();
  await p.getByText('¿Cómo te llamas?').waitFor();
  await p.getByPlaceholder('Rafael').fill(dueno); await p.getByPlaceholder('Núñez').fill(apellido);
  await p.getByText('Seguir', { exact: true }).last().click();
  await p.getByText('¿Qué tipo de negocio tienes?').waitFor({ timeout: 10000 });
  await p.getByText('Belleza', { exact: true }).first().click(); await p.locator('text=/¿QUÉ HACES/').waitFor({ timeout: 8000 });
  await p.locator('[data-screen-label="ONB-NEG-B1 · tu negocio"] span:has-text("Barbería")').first().click().catch(async () => { await p.locator('[data-screen-label="ONB-NEG-B1 · tu negocio"] div[style*="flex-wrap"] > *').first().click(); });
  await p.getByPlaceholder('Ej.: Barbería Don Fello').fill(nombre); await p.waitForTimeout(600);
  await p.getByText('Seguir', { exact: true }).last().click();
  /* 9b-3 · con la máquina cargada (todas las fases) el paso C1 tardaba más de 900 ms: el bucle no veía «RESPONDE LO QUE FALTA», se saltaba y el
     «Seguir» quedaba apagado en C1 (din9n4, 14 nov). Se espera a que la pantalla cambie de verdad (C1, o D1 si la categoría no tiene preguntas). */
  await p.locator('[data-screen-label^="ONB-NEG-C1"], [data-screen-label^="ONB-NEG-D1"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(300);
  for (let i = 0; i < 6; i++) {
    if (!(await p.locator('text=RESPONDE LO QUE FALTA').count())) break;
    const grupos = p.locator('[data-screen-label^="ONB-NEG-C1"] > div'); const n = await grupos.count();
    for (let g = 0; g < n; g++) { const opc = grupos.nth(g).locator('div[role=button], span[style*="border-radius: 999px"], div[style*="cursor: pointer"]').first(); if (await opc.count()) await opc.click().catch(() => {}); await p.waitForTimeout(120); }
  }
  /* 24 dic · El último bloque de C1 es el del «Seguir»: el bucle de arriba puede tocarlo y pasar a D1. Con la máquina cargada se veía todavía C1 y se tocaba
     el «Seguir» de D1, apagado hasta marcar un servicio (30 s y roja). Se toca solo mientras la pantalla siga siendo C1, y se vuelve a mirar. */
  for (let i = 0; i < 10 && (await p.locator('[data-screen-label^="ONB-NEG-C1"]').count()); i++) {
    await p.locator('[data-screen-label^="ONB-NEG-C1"]').getByText('Seguir', { exact: true }).last().click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(300);
  }
  await p.locator('[data-screen-label^="ONB-NEG-D1"]').first().waitFor({ timeout: 20000 });
  await p.locator('[data-screen-label^="ONB-NEG-D1"] [role=checkbox]').first().click(); // 23 dic · nada viene marcado
  await p.locator('button, span, div').filter({ hasText: /^Seguir · / }).last().click();
  await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(300);
  const dir = p.getByPlaceholder('312 N Wyoming St'); if (await dir.count()) await dir.fill('412 N Wyoming St');
  await p.waitForTimeout(400);
  await p.getByText('Seguir', { exact: true }).last().click(); await p.waitForTimeout(900);
  await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
  await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 });
  await p.waitForTimeout(800);
  if (promo) {
    await p.getByText('¿Tienes un código de promotor?', { exact: true }).click();
    if (promoAntes) {
      await p.getByLabel('Código de promotor').fill(promoAntes); await p.locator('text=/^Publicar · /').last().click();
      await p.getByRole('alert').filter({ hasText: 'Ese código no existe o ya venció.' }).first().waitFor({ timeout: 15000 });
      if (sql(`select count(*) from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`) !== '0') throw new Error('publicarBarberia: con un código que no existe se publicó igual');
    }
    await p.getByLabel('Código de promotor').fill(promo);
    // 21 nov · Se espera a que el código esté APLICADO («Con X tienes N días…»). Antes se esperaba el botón «Publicar · N días de Pro gratis», que ya
    // decía «30 días» sin código: la prueba tocaba «Publicar» antes de que «Aplicar» contestara y el negocio salía sin código (cre9h, CI 44856657972).
    // Con «Aplicar», o con el primer toque de «Publicar»: ese toque revisa el código, cambia el botón a sus días y todavía NO publica.
    await (aplicar ? p.getByText('Aplicar', { exact: true }) : p.locator('text=/^Publicar · /').last()).click();
    await p.getByText(new RegExp(`^Con ${promo} tienes \\d+ días de Pro gratis\\.$`)).waitFor({ timeout: 8000 });
    if (!aplicar) { await p.locator('text=/^Publicar · 60 días de Pro gratis$/').last().waitFor({ timeout: 8000 }); await p.waitForTimeout(1200);
      if (sql(`select count(*) from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`) !== '0') throw new Error('publicarBarberia: el toque que revisa el código ya publicó (con el botón diciendo 30 días)'); }
  }
  await p.locator('text=/^Publicar · /').last().click();
  await p.getByText('PUBLICADA').first().waitFor({ timeout: 15000 });
  await ctx.close();
  const fila = sql(`select b.id || '|' || u.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}' order by b.created_at desc limit 1`);
  if (!fila) throw new Error(`publicarBarberia: no quedó el negocio de ${tel}`);
  const [id, uid] = fila.split('|');
  // La prueba entra después con el mismo teléfono: sin la espera entre códigos (solo los códigos de ESTE teléfono, nunca los de otros).
  sql(`delete from otp_codes where phone = '+1${tel}'`);
  return { id, tel, nombre, uid };
}
/* Un negocio SIN dueño (como los que siembra el sandbox), copia de uno de la semilla con otro id, otro nombre y su propio teléfono 555: para
   reclamarlo («Recuperar tu negocio») sin tocar los de la semilla, que otras pruebas usan con su dueño. Devuelve { id, nombre, tel }. */
function negocioSinDueno(base = 'bufete-almonte', prefijo = 'Reclamo') {
  const tel = telLibre(), n = tel.slice(-4), id = `${base.split('-')[0]}-reclamo-${n}`, nombre = `${prefijo} ${n}`;
  sql(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, origin, address, geo, phone, founded_year, about, filter_values, category_attrs, service_radius_mi, works_from_home, is_demo)
       select '${id}', city_id, category_id, subcategory_ids, '${nombre}', 'active', 'self', address, geo, '+1${tel}', founded_year, about, filter_values, category_attrs, service_radius_mi, works_from_home, false
         from businesses where id = '${base}'`);
  if (sql(`select count(*) from businesses where id = '${id}' and owner_user_id is null`) !== '1') throw new Error(`negocioSinDueno: no se creó ${id}`);
  return { id, nombre, tel };
}
/* Entra con un teléfono (código del modo pruebas) y, si la cuenta es nueva, le pone nombre por /api/cuenta/perfil (como el paso «¿Cómo te
   llamas?»). Borra solo los códigos de ESE teléfono (la espera entre códigos), nunca los de los demás. */
async function entrarComo(p, tel, { nombre = 'Vecino', apellido = 'Prueba' } = {}) {
  await p.goto(B + '/entrar');
  sql(`delete from otp_codes where phone = '+1${tel}'`);
  const api = (u, x) => p.evaluate(async ([u, x]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(x) })).json(), [u, x]);
  const a = await api('/api/cuenta/codigo', { telefono: tel }); if (!a.codigoPrueba) throw new Error('sin código ' + JSON.stringify(a));
  const v = await api('/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); if (!v.ok) throw new Error('no entró ' + JSON.stringify(v));
  if (!v.nombre) { const r = await api('/api/cuenta/perfil', { nombre, apellido }); if (!r.ok) throw new Error('sin nombre ' + JSON.stringify(r)); }
  return v;
}
/* La tarjeta guardada (del simulador de pagos: pm_sim_<marca>_<últimos 4>_<8 hex>; 0002 = el banco la rechaza) de alguien, ACTIVA. Si no
   la tiene, se la guarda como lo hace «Guardar tarjeta» (pago/acciones.ts: marca, últimos 4, vence, simulada). Con predeterminada, queda como la
   de siempre. Antes las pruebas apuntaban a ids de tarjetas de una base vieja (pm_sim_visa_4242_d5f820de) que una base nueva no tiene.
   La de 4242 de Marisol es la misma que ya usaban cit3c, silla3d y vi4b. Devuelve el stripe_pm_id. */
const SUFIJO = { '4242': 'c13c3c00', '0002': '7725ac2e' };
function tarjeta(tel, l4 = '4242', { predeterminada = true } = {}) {
  const u = `(select id from users where phone = '+1${tel}')`;
  // C-002 · El id de la tarjeta es único en toda la base: si el de siempre ya es de OTRA persona, esta lleva el suyo (los 8 hex salen de su teléfono).
  let pm = `pm_sim_visa_${l4}_${SUFIJO[l4] ?? '0b9b1000'}`;
  if (sql(`select count(*) from payment_methods where stripe_pm_id = '${pm}' and user_id is distinct from ${u}`) !== '0') pm = `pm_sim_visa_${l4}_${require('crypto').createHash('md5').update(tel + l4).digest('hex').slice(0, 8)}`;
  sql(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) select ${u}, '${pm}', 'visa', '${l4}', '12/30', false, true
       where not exists (select 1 from payment_methods where user_id = ${u} and stripe_pm_id = '${pm}')`);
  sql(`update payment_methods set status = 'active' where user_id = ${u} and stripe_pm_id = '${pm}'`);
  if (predeterminada) sql(`update payment_methods set is_default = (stripe_pm_id = '${pm}') where user_id = ${u}`);
  return pm;
}
/* El tope de «Ayuda con …»: 5 solicitudes por persona en 24 h (lib/ayuda.ts y lib/ayuda-cita.ts). Marisol abre ayudas en ~12 pruebas de la
   regresión (pedidos, citas, inscripciones, fiestas, viajes, boletos, El Compa…): en una sola corrida pasaba el tope y la sexta prueba veía
   «Abriste muchas solicitudes hoy». Antes de abrir la suya, cada prueba corre 1 día hacia atrás las de ESA persona de las últimas 24 h (solo
   created_at, que es lo único que mira el tope; nada se borra ni cambia de estado). El tope en sí todavía no tiene su prueba (LAUNCH, 9b).
   9b-3 · Lo mismo con los mensajes de El Compa (compa_msgs_hora = 20, compa_msgs_dia = 60 por persona; lib/compa/conversacion.ts; el libro es solo inserción: se corre como compa7c, en modo réplica): barajada,
   compa7c le deja a Marisol los suyos y la hoja de ayuda de ayu4g/ayu4z contestaba «llegaste al límite» en vez de abrir el formulario. */
function sinTopeDeAyuda(tel) {
  sql(`update help_requests set created_at = created_at - interval '1 day' where user_id = (select id from users where phone = '+1${tel}') and created_at > now() - interval '1 day'`);
  sql(`set session_replication_role = replica; update compa_messages set at = at - interval '2 days' where user_id = (select id from users where phone = '+1${tel}') and sender = 'user' and at > now() - interval '1 day'`);
}
/* 24 dic · El tope de solicitudes de cita por persona (0720: 8 al día al mismo negocio y 15 en total, tope_persona). Marisol pide citas en cit3b, cit3c, cit3e, vi4b, pro4l, sal4j…:
   seguidas en la misma base pasaban de 8 a Barbería El Primo y la siguiente veía «Puedes enviar hasta 8 solicitudes». Como sinTopeDeAyuda: antes de pedir la suya, cada prueba corre
   1 día hacia atrás lo que ESA persona envió en las últimas 24 h (solo sent_at, que es lo que mira el tope). El tope en sí lo prueba tope-persona. */
function sinTopeDeCitas(tel) {
  sql(`update operations set sent_at = sent_at - interval '1 day' where kind = 'appointment' and user_id = (select id from users where phone = '+1${tel}') and sent_at > now() - interval '1 day'`);
}
/* Los que otra prueba (o esta) dejó aceptados tampoco cuentan como «por delante»: su hora de estar listos ya llegó. */
function yaListos(tel) {
  sql(`update operations set ready_at = now() where kind = 'order' and status = 'confirmed' and scheduled_at is null and ready_at > now() and user_id = (select id from users where phone = '+1${tel}')`);
}
/* 24 dic (C-4a, K1b) · Lo mismo con los pedidos de Comida: Marisol pide en Sabor Dominicano en una veintena de pruebas. El tope en sí lo prueba c4a-plazo. */
function sinTopeDePedidos(tel) {
  sql(`update operations set sent_at = sent_at - interval '1 day' where kind = 'order' and user_id = (select id from users where phone = '+1${tel}') and sent_at > now() - interval '1 day'`);
  yaListos(tel);
}
/* Lo mismo para mesas y eventos privados (reservas.ts y evento-privado.ts pasan por el tope desde el 24 dic). */
function sinTopeDe(kind, ...tels) {
  for (const tel of tels) sql(`update operations set sent_at = sent_at - interval '1 day' where kind = '${kind}' and user_id = (select id from users where phone = '+1${tel}') and sent_at > now() - interval '1 day'`);
}
/* El estado del SMS que la app le pone AHORA a un aviso de esa plantilla en modo pruebas, con la regla del servidor (lib/avisos.ts): lo
   crítico (y biz_req) siempre sale («pruebas»); lo demás, entre las 10 PM y las 7 AM de Hazleton, espera («silencio»). Antes las pruebas
   esperaban «pruebas» siempre y fallaban de noche. `quien` (una expresión SQL con el id: '${U}' o (select …)): si esa persona apagó las
   horas de silencio en sus preferencias (notif_prefs.quiet = false), le sale igual. */
function smsEsperado(tpl, quien = null) {
  const sinSilencio = quien ? `or coalesce((select notif_prefs->>'quiet' from users where id = ${quien}), '') = 'false'` : '';
  return sql(`select case when grp = 'crit' or key = 'biz_req' or extract(hour from now() at time zone 'America/New_York') between 7 and 21 ${sinSilencio} then 'pruebas' else 'silencio' end from notif_templates where key = '${tpl}'`);
}
/* Alguien del equipo (Super Admin) que la prueba necesita y que no es de la semilla: Beto (segundo Admin, 0188), Lucía (Solo lectura, 0693),
   Sofía (Soporte de Allentown, 0694). Antes los creaban usr1l y compa7g, y evt6a, com5d, com5f, adm7i… los daban por hechos (en una base
   nueva o en otro orden no estaban). Se crean como lo hacía compa7g: la persona si falta y su rol, activo, agregado por Ana. */
const EQUIPO = { '5705550188': ['Beto', 'admin', '{}'], '5705550693': ['Lucía', 'lectura', '{}'], '5705550694': ['Sofía', 'soporte', '{alw}'],
  // 9i · Raúl, Ciudad manager de Reading (su paso por los dos pasos lo pone la semilla 0059, como 0057 con los demás).
  '5705559702': ['Raúl', 'ciudad', '{rdg}'] };
function equipo(...tels) {
  for (const t of tels) {
    const [nom, rol, ci] = EQUIPO[t] ?? (() => { throw new Error(`equipo: ${t} no es del equipo de prueba`); })();
    sql(`insert into users (phone, first_name, last_name, home_city_id, lang, is_test) values ('+1${t}', '${nom}', 'Prueba', 'hzl', 'es', true) on conflict (phone) do update set first_name = coalesce(users.first_name, excluded.first_name), last_name = coalesce(users.last_name, excluded.last_name)`);
    sql(`insert into staff_members (user_id, role, cities, status, added_by) select u.id, '${rol}', '${ci}', 'active', (select id from users where phone = '+15705550199') from users u where u.phone = '+1${t}'
         on conflict (user_id) do update set role = excluded.role, cities = excluded.cities, status = 'active'`);
  }
}
/* Una dirección guardada y PREDETERMINADA (como «Mis direcciones»: la de casa) para quien la prueba usa: lo que la reserva o el pedido
   proponen solos («¿Dónde te recogen?»). Antes se daba por hecho la que otra prueba le había guardado a Marisol. Si ya tiene una activa
   predeterminada, no se toca; si tiene activas sin predeterminada, la más vieja pasa a serlo; si no tiene ninguna, se guarda «casa». */
function direccion(tel) {
  const u = `(select id from users where phone = '+1${tel}')`;
  if (sql(`select count(*) from user_addresses where user_id = ${u} and removed_at is null and is_default`) !== '0') return;
  const vieja = sql(`select id from user_addresses where user_id = ${u} and removed_at is null order by created_at, id limit 1`);
  if (vieja) { sql(`update user_addresses set is_default = true, updated_at = now() where id = '${vieja}'`); return; }
  sql(`insert into user_addresses (user_id, label, street, apt, zip, city_id, is_default, geo, geo_quality) values (${u}, 'casa', '420 N Wyoming St', 'Apt 2', '18201', 'hzl', true, st_geogfromtext('POINT(-75.97818 40.95560)'), 'numero')`);
}
/* Los topes del día de la Comunidad (publicaciones, comentarios, votos, conversaciones, reportes por persona: lib/moderacion.ts, limiteDia, desde
   la medianoche de su ciudad). Las mismas cuentas (Yaritza, Héctor, Marisol…) escriben en com5a…com5h, evt6… y El Compa: en una corrida entera
   llegaban al tope y la última prueba veía «Llegaste a 10 publicaciones hoy». Antes de escribir, lo que ESA persona escribió hoy pasa a ayer
   (solo created_at, que es lo único que cuenta el tope; sin disparar los triggers de lo publicado, como compa7d). El tope en sí lo prueba com5d. */
function sinTopesComunidad(...tels) {
  for (const tel of tels) {
    const u = `(select id from users where phone = '+1${tel}')`;
    sql(`set session_replication_role = replica;
      update com_posts set created_at = created_at - interval '1 day' where author_user_id = ${u} and created_at > now() - interval '1 day';
      update com_comments set created_at = created_at - interval '1 day' where author_user_id = ${u} and created_at > now() - interval '1 day';
      update com_votes set created_at = created_at - interval '1 day' where user_id = ${u} and created_at > now() - interval '1 day';
      update dm_threads set created_at = created_at - interval '1 day' where started_by = ${u} and created_at > now() - interval '1 day';
      update content_reports set created_at = created_at - interval '1 day' where reporter_user_id = ${u} and created_at > now() - interval '1 day'`);
  }
}
/* 9b-1 · «La noche» de Noche y de la Puerta cambia a las 6 AM de Hazleton (lib/noche.ts, NOCHE_SQL). Una prueba que pone una reserva en «esta
   noche» y la marca segundos después fallaba si entre las dos daban las 6 («Esto se marca la noche de la reserva»: evt6g a las 5:59 AM). Si
   faltan menos de `margen` segundos para las 6 AM, espera a que pasen. */
async function lejosDelCambioDeNoche(margen = 240) {
  const s = Number(sql(`select extract(epoch from (date_trunc('day', (now() at time zone 'America/New_York') - interval '6 hours') + interval '30 hours') - (now() at time zone 'America/New_York'))::int`));
  if (s < margen) { console.log(`  (faltan ${s} s para las 6 AM, cuando cambia la noche: se espera)`); await new Promise((r) => setTimeout(r, (s + 5) * 1000)); }
}
/* 9b-3 · Lejos de la medianoche de Hazleton: evt6b-6c creó «lo de hoy» a las 11:59 PM y a las 12:00 la página ya mostraba el día siguiente
   («Hoy: solo lo de hoy» falló en «dos veces seguidas»). Con menos de `margen` segundos para la medianoche, se espera a que pase. */
async function lejosDeMedianoche(margen = 900) {
  const s = Number(sql(`select extract(epoch from (date_trunc('day', now() at time zone 'America/New_York') + interval '1 day') - (now() at time zone 'America/New_York'))::int`));
  if (s < margen) { console.log(`  (faltan ${s} s para la medianoche de Hazleton: se espera)`); await new Promise((r) => setTimeout(r, (s + 10) * 1000)); }
}
/* 9b-3 · El negocio abierto las 24 horas mientras corre la prueba (un día entero es 00:00–00:00: lib/pedir.ts no le pone «último pedido»):
   barajada de noche, merc4p pedía al mercado a las 12:07 AM, cerrado. Devuelve con qué volver su horario de siempre (llamarlo al terminar). */
function abiertoTodoElDia(biz) {
  const antes = sql(`select coalesce(json_agg(json_build_array(weekday, open, ranges) order by weekday)::text, '[]') from business_hours where business_id = '${biz}' and module = ''`);
  sql(`update business_hours set open = true, ranges = '[["00:00","00:00"]]'::jsonb where business_id = '${biz}' and module = ''`);
  return () => { for (const [d, o, r] of JSON.parse(antes)) sql(`update business_hours set open = ${o}, ranges = '${JSON.stringify(r)}'::jsonb where business_id = '${biz}' and module = '' and weekday = ${d}`); };
}
module.exports = { abiertoTodoElDia, lejosDeMedianoche, lejosDelCambioDeNoche, publicarBarberia, negocioSinDueno, entrarComo, telLibre, tarjeta, sinTopeDeAyuda, sinTopeDeCitas, sinTopeDePedidos, yaListos, sinTopeDe, sinTopesComunidad, smsEsperado, equipo, direccion, medios, servirMedio, delAlmacen, PUERTO_MEDIOS, sql };
