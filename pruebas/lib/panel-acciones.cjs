// 9b (30 nov, LAUNCH «Consultas que ninguna prueba ejecuta», panel del negocio) · Las acciones REALES del panel (apps/web/app/panel/acciones*.ts) cargadas
// desde una prueba de Node, sin servidor, contra la base de pruebas, por su camino de verdad: entrar() → mismoOrigen() → accesoPanel() (lib/panel.ts real)
// → yo() (lib/cuenta.ts real: lee la cookie de sesión y busca su fila en `sessions`). Lo único de mentira es next/headers (la cookie y el origen de la
// petición) y los avisos (lib/avisos.ts REAL; solo el SMS es de mentira). Así «con su sesión y sus permisos» es literal: una persona sin fila en
// business_members, o sin esa parte del panel, recibe SIN_ACCESO por el mismo código que en el servidor.
//   const P = panelAcciones();            // { D, db, q1, acciones, menu, servicios, equipo, sesion(userId), sinSesion() }
//   await P.sesion(userId)                // abre una sesión REAL (fila en sessions, token con huella) y la deja como la cookie de las siguientes llamadas
//   await P.menu.platoGuardar(negocio, 'new', {...})   // la acción tal cual la llama la pantalla
const crypto = require('crypto');
const { cargar, cargarApp } = require('./ts-servidor.cjs');

function panelAcciones() {
  const D = cargar('apps/web/lib/db.ts');
  const db = D.db();
  const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
  const jar = { tl_s: null };
  const cabeceras = new Map([['origin', 'http://pruebas.local'], ['host', 'pruebas.local'], ['user-agent', 'pruebas-sql9b']]);
  const nextHeaders = {
    cookies: async () => ({ get: (n) => (jar[n] ? { value: jar[n] } : undefined), set: (n, v) => { jar[n] = v; }, delete: (n) => { delete jar[n]; } }),
    headers: async () => cabeceras,
  };
  const abiertas = [];
  // Los avisos REALES (lib/avisos.ts: sus consultas también corren), con la base de verdad y solo el SMS de mentira (como din9t4): lo que sale se ve en
  // notifications / phone_messages, no en una lista de mentira.
  const av = cargarApp('apps/web/lib/avisos.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/app-nativa-comun.ts': { leerRotulo: () => null }, 'apps/web/lib/sms.ts': { enviarSms: async () => null }, 'apps/web/lib/entorno.ts': { MODO_SMS: 'pruebas' } }); // 30 nov (2.ª tanda): lib/cifrado.ts REAL (el teléfono de phone_messages va cifrado y la huella de «baja de SMS» es la de verdad)
  // ÚNICOS dobles (el guardián consultasSinComprobar no deja ninguno más, y ninguno de lib/panel.ts ni de lib/cuenta.ts): next/headers (la cookie y el origen de la
  // petición), la base (la misma, para que la medida cuente), los avisos reales de arriba y el rótulo TLApp del user-agent (lib/app-nativa-comun.ts importa
  // mobile/apps.json, que cargarApp no lee): sin rótulo = la web, como un navegador cualquiera.
  const stubs = { 'next/headers': nextHeaders, 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': av, 'apps/web/lib/app-nativa-comun.ts': { leerRotulo: () => null } };
  const acc = (f) => cargarApp(`apps/web/app/panel/${f}.ts`, stubs);
  const P = {
    D, db, q1, jar, cabeceras,
    acciones: acc('acciones'), menu: acc('acciones-menu'), servicios: acc('acciones-servicios'), equipo: acc('acciones-equipo'),
    // 30 nov (2.ª tanda, sqlsq2-…) · CUALQUIER otro archivo de acciones de la app (panel, puerta, repartidor, inscripciones…) por el mismo camino y con los MISMOS
    // dobles de arriba (nunca uno más: el guardián consultasSinComprobar lee esta línea): P.accion('app/panel/acciones-puerta').
    accion: (rel) => cargarApp(`apps/web/${rel}.ts`, stubs),
    // Una sesión REAL para esta persona: la misma fila y la misma huella (sha256 del token) que abre lib/cuenta.ts.
    async sesion(userId) {
      const token = crypto.randomBytes(32).toString('base64url');
      abiertas.push((await q1(`insert into sessions (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 day') returning id::text`, [userId, crypto.createHash('sha256').update(token).digest('hex')])).id);
      jar.tl_s = token;
      return token;
    },
    sinSesion() { jar.tl_s = null; },
    // Al salir, las sesiones que abrió esta corrida se cierran (como «Salir»): la base queda sin sesiones vivas de estas personas de prueba.
    async cerrarSesiones() { jar.tl_s = null; await db.query(`update sessions set signed_out_at = now() where id = any($1::uuid[]) and signed_out_at is null`, [abiertas]); },
    // Una persona nueva (teléfono 570-555 libre) y un negocio suyo con su membresía de dueño, para que cada corrida tenga SU material y corra dos veces seguidas.
    async persona(nombre) {
      const tel = await require('./telefono-libre.cjs').telNuevo(q1);
      return (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Sql9b') returning id::text`, [tel, nombre])).id;
    },
    async negocio(cat, dueno, nombre) {
      const id = `pn9b-${crypto.randomBytes(5).toString('hex')}`;
      await q1(`insert into businesses (id, city_id, category_id, name, status) values ($1, 'hzl', $2, $3, 'active') returning id`, [id, cat, nombre || `Prueba sql9b ${id}`]);
      const m = (await q1(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'owner', 'Dueña sql9b', 'active') returning id::text`, [id, dueno])).id;
      return { id, miembro: m };
    },
    // Alguien del equipo con acceso SOLO a esas partes del panel (panel_access).
    async equipoCon(negocio, usuario, partes, nombre = 'Equipo sql9b') {
      return (await q1(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, 'staff', $3, 'active', $4::text[]) returning id::text`, [negocio, usuario, nombre, partes])).id;
    },
    // Una petición de OTRO sitio (la defensa CSRF de mismoOrigen).
    otroOrigen(on) { cabeceras.set('origin', on ? 'http://otro-sitio.example' : 'http://pruebas.local'); },
  };
  return P;
}
module.exports = { panelAcciones };
