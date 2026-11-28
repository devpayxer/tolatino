#!/usr/bin/env node
/* 9b-3 · Las apps con 1 M de vecinos (planes 8c, 8e, 8g; LAUNCH L1210, L1260, L1305): avisos encolados con 5 M de avisos en la base y la
   posición del repartidor (2 000 repartidores en ruta, cada uno manda cada 10 s: 200 por segundo sostenidas). Copia la entrega en camino de la
   semilla del sandbox 2 000 veces (cada copia con su repartidor y su token) y llama al código real (guardarPosiciones) con la firma de cada
   token. Uso: DATABASE_URL=… node scripts/carga/apps-1m.mjs [--sin-generar] */
import { createHash, randomBytes } from "node:crypto";
import { analizar, anotar, app, candado, fin, generar, guardarMeta, medir, meta, n, porLotes, q, uno } from "./lib/comun.mjs";

await candado();
const AV = n(5_000_000), RUTAS = Math.max(20, n(2_000));
// La huella del token de una ruta es su sha256 (lib/ruta.ts): el teléfono manda el token, la base guarda la huella.
const huella = (t) => createHash("sha256").update(t).digest("hex");

if (!process.argv.includes("--sin-generar")) {
  const nv = (await uno(`select count(*)::int as n from carga_v`).catch(() => null))?.n;
  if (!nv) { console.error("[carga] corre primero comunidad-1m (los vecinos de la carga)"); process.exit(2); }
  // 28 nov · 1 de cada 10 avisos lleva a quien lo provocó (actor_user_id: quien comentó, siguió o votó), como los de la Comunidad: la purga de una
  // cuenta vacía los avisos que esa persona provocó (LAUNCH 9b «La purga y la fusión leen columnas de la persona sin índice»).
  if (!(await meta("avisos"))) await porLotes("avisos", AV, `
    insert into notifications (user_id, actor_user_id, city_id, tpl, title, body, href, created_at, read_at, push_status)
    select u.id, a.id, u.home_city_id, 'com_poll_closed', 'Encuesta cerrada', 'Ganó «La Patria» con 52% de 1,204 votos.', '/comunidad', now() - make_interval(secs => g % 31536000),
           case when g % 3 = 0 then now() end, 'enviado'
      from generate_series($1::int, $2::int) g join users u on u.phone = '+1999' || lpad((1 + g % ${n(1_000_000)})::text, 7, '0')
      left join carga_v a on g % 10 = 0 and a.k = 1 + (g::bigint * 13) % ${nv}`, 500_000);
  await guardarMeta("avisos", AV);
  // ── 2 000 entregas en camino: la de la semilla copiada, cada una con su repartidor (un vecino de la carga), su equipo y su token ──
  const base = await uno(`select o.id, o.business_id as b from operations o join delivery_drivers d on d.id = o.driver_id where o.kind = 'order' and o.mode = 'delivery' order by (o.status = 'confirmed') desc, o.id limit 1`);
  if (!base) { console.error("[carga] la semilla no trae una entrega a domicilio"); process.exit(2); }
  const tokens = Array.from({ length: RUTAS }, () => randomBytes(32).toString("base64url"));
  await generar("repartidores y entregas", [
    `drop table if exists carga_r`,
    `create unlogged table carga_r (k int primary key, user_id uuid, token text, th text)`,
    ...[0].map(() => `insert into carga_r (k, user_id, token, th) select x.i, (select v.id from carga_v v where v.k = 1 + (x.i * 7919) % (select count(*) from carga_v)), x.t, x.h
       from unnest($1::text[], $2::text[]) with ordinality as x(t, h, i)`.replace("$1::text[]", `array[${tokens.map((t) => `'${t}'`).join(",")}]`).replace("$2::text[]", `array[${tokens.map((t) => `'${huella(t)}'`).join(",")}]`)),
    `delete from carga_r where user_id is null`,
    `insert into delivery_drivers (business_id, user_id, display_name, phone, status, accepted_at)
       select '${base.b}', r.user_id, 'Repartidor ' || r.k, '+1570' || lpad((2000000 + r.k)::text, 7, '0'), 'active', now() from carga_r r`,
    `insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, stage, mode, driver_id, details, is_test)
       select 'P-CARGA-' || r.k, 'order', o.city_id, o.business_id, o.user_id, o.pay_mode, gen_random_uuid(), 'confirmed', 'on_the_way', 'delivery',
              (select d.id from delivery_drivers d where d.user_id = r.user_id and d.business_id = o.business_id), o.details, true
         from carga_r r cross join operations o where o.id = ${base.id}`,
    `insert into delivery_tracks (operation_id, city_id, business_id, rider_user_id, driver_id, started_step, token_hash, token_at, sharing_from, is_test)
       select o.id, o.city_id, o.business_id, r.user_id, o.driver_id, 'recogi', r.th, now(), now() - interval '5 minutes', true
         from carga_r r join operations o on o.number = 'P-CARGA-' || r.k`]);
  await guardarMeta("rutas", RUTAS);
  await analizar();
}

const VS = (await q(`select id::text from users where phone like '+1999%' order by phone limit 300`)).map((x) => x.id);
const av = await app("lib/avisos.ts");
await medir("avisar", { linea: "L1210", presupuesto: 30, veces: 200, que: "avisar() con el push encolado (5 M de avisos en la base)" },
  (i) => av.avisar(VS[i % VS.length], "com_poll_closed", { texto: "¿Cuál es el mejor mofongo?", resultado: "Ganó «La Patria»." }, { sinSms: true }));
await medir("mis-avisos", { linea: "L1210", presupuesto: 50, que: "la bandeja de avisos de una persona (cursor)" }, (i) => av.misAvisos(VS[i % VS.length], null));
// 28 nov · El archivo de datos (LAUNCH 9b «lee tablas sin índice por la columna de la persona»): la parte «avisos» del archivo de una persona, con la
// consulta REAL de datosDeCuenta y leída como la lee armarZip (cursor, plan del total). Guardián archivoPorPersonaConIndice.
const exp = await app("lib/datos/exportar.ts");
await medir("archivo-avisos", { linea: "9b", presupuesto: 50, que: "el archivo de datos: los avisos de una persona (5 M de avisos en la base)" },
  async (i) => exp.armarZip((await exp.datosDeCuenta(VS[i % VS.length])).filter((x) => x.tabla === "notifications"), false));
// 28 nov · La purga a los 30 días y la fusión de cuentas (LAUNCH 9b «La purga y la fusión leen columnas de la persona sin índice»): el código REAL.
// purgarCuenta lee CADA fila del mapa por su columna (borrar / vaciar por lotes, contar lo seudonimizado, datos_purga_pendiente al final) y fusionar
// mueve cada fila «mover» por la suya; sin un índice que empiece por esa columna, cada cuenta recorre la tabla entera (aquí: los 5 M de avisos por
// actor_user_id y las 500 mil conversaciones por last_from). 0235; guardián purgaYFusionConIndice.
const pur = await app("lib/datos/purgar.ts"), fus = await app("lib/datos/fusionar.ts"), { db } = await app("lib/db.ts");
// Cuentas vencidas, distintas en cada corrida (una cuenta se purga una vez): de las que escribieron el último mensaje de muchas conversaciones
// (comunidad-1m: k ≤ 1000) y fuera de las que miden las otras partes (las primeras de Hazleton y las de esta parte).
const VP = (await q(`select v.id::text from carga_v v join users u on u.id = v.id where v.k between 501 and 1000 and u.status = 'active' and u.delete_at is null
                       and not (v.id = any($1::uuid[])) order by v.k limit 23`, [VS])).map((x) => x.id);
await q(`update users set delete_at = now() - interval '1 minute' where id = any($1::uuid[])`, [VP]);
let jp = 0;
// 28 nov, medido con la carga a escala 0,2 (1 M de avisos, 120 000 con actor; 100 000 conversaciones): sin la 0235, p50 477 / p95 637 ms (otra corrida
// con la máquina ocupada, 681 / 1 157); con ella, p50 147 / p95 211 ms (otra, 131 / 180). 500 ms deja margen y caza un recorrido de los avisos. OJO: fijado a escala 0,2
// en una máquina local, NO a escala 1: la primera corrida de carga.yml a escala 1 lo confirma o lo corrige, con su cifra aquí.
await medir("purga-cuenta", { linea: "9b", presupuesto: 500 /* fijado a escala 0,2, sin medir a escala 1 */, veces: VP.length - 3, que: "purgar una cuenta a los 30 días (todas las filas del mapa y la comprobación; 5 M de avisos)" },
  async () => { if (jp >= VP.length) throw new Error(`no quedan cuentas de la carga para purgar (${VP.length})`); return pur.purgarCuenta(VP[jp++]); });
// La fusión dentro de una transacción que se deshace: mide lo mismo cada vez sin gastar cuentas. OJO: dos cuentas NUEVAS (+1998…), no vecinos de la
// carga: todos comentaron en la Comunidad y la base no deja cambiar el autor de un comentario (com_comments_forma): la fusión de quien comentó falla
// entera (LAUNCH 9b «La fusión de cuentas falla si la cuenta comentó en la Comunidad», 28 nov). Cuando se arregle, dos vecinos de la carga.
await q(`insert into users (phone, first_name, last_name, home_city_id, lang, is_test) values ('+19980000001', 'Fusión', 'Desde', 'hzl', 'es', true), ('+19980000002', 'Fusión', 'Hacia', 'hzl', 'es', true) on conflict (phone) do nothing`);
const VF = (await q(`select id::text from users where phone in ('+19980000001', '+19980000002') and status = 'active' order by phone`)).map((x) => x.id);
const EQ = (await q(`select user_id::text as id from staff_members where status = 'active' order by user_id limit 2`)).map((x) => x.id);
// Escala 0,2: p50 26 / p95 43 ms sin la 0235 y p50 22 / p95 43 con ella (otra, 20 / 27; su única tabla sin índice, sponsorship_waits, es chica en la carga). 100 ms, fijado
// igual que el de arriba.
await medir("fusion-cuenta", { linea: "9b", presupuesto: 100 /* fijado a escala 0,2, sin medir a escala 1 */, que: "fusionar dos cuentas (cada fila «mover» del mapa; 5 M de avisos)" }, async () => {
  if (VF.length < 2 || EQ.length < 2) throw new Error("faltan dos cuentas de la carga o dos personas del equipo");
  const c = await db().connect();
  try { await c.query("begin"); return await fus.fusionar(c, { desde: VF[0], hacia: VF[1], pidio: EQ[0], aprobo: EQ[1], motivo: "Carga: medir la fusión", cambio: null }); }
  finally { await c.query("rollback").catch(() => undefined); c.release(); }
});

// ── La ruta: 200 posiciones por segundo durante 30 s, repartidas entre los repartidores (cada uno cada 10 s) ──
const ruta = await app("lib/ruta.ts");
const R = await q(`select r.token, st_y(c.center::geometry) as lat, st_x(c.center::geometry) as lng from carga_r r join delivery_tracks t on t.token_hash = r.th join cities c on c.id = t.city_id order by r.k`);
if (!R.length) anotar("ruta", { linea: "L1260", que: "no hay entregas de la carga en camino", valor: 1, tope: 0, unidad: "error" });
else {
  const pos = new Map(R.map((r) => [r.token, { lat: r.lat, lng: r.lng }]));
  let j = 0;
  const una = (r) => { const p = pos.get(r.token); p.lat += 0.0003; p.lng += 0.0002; return ruta.guardarPosiciones(r.token, { p: [{ t: Date.now(), lat: p.lat, lng: p.lng, acc: 8, vel: 6, rumbo: 90 }] }, "app"); };
  await medir("posicion", { linea: "L1260", presupuesto: 30, veces: 100, que: "guardar una posición del repartidor" }, async () => {
    const r = await una(R[j++ % R.length]);
    if (!r?.activa || r.aceptadas !== 1) throw new Error(`la posición no entró: ${JSON.stringify(r)}`);
  });
  // Ritmo: 200 por segundo durante 30 s (con 4 conexiones, como un proceso de la app). Cuenta lo que entró y lo que se atrasó.
  // Cada repartidor manda cada 10 s (ubic_cada_s): con 2 000 son 200 por segundo; la base rechaza las que llegan antes de tiempo.
  const S = 30, porSeg = Math.max(1, Math.round(R.length / 10)), t0 = Date.now();
  let hechas = 0, malas = 0;
  const lat = [];
  // Cada envío sale a SU hora (t0 + i × 1000/porSeg ms), sin esperar a que terminen los anteriores (como teléfonos de verdad); al final se esperan todos.
  const todos = [];
  for (let i = 0; i < S * porSeg; i++) {
    const cuando = t0 + Math.floor((i * 1000) / porSeg) - Date.now();
    if (cuando > 0) await new Promise((ok) => setTimeout(ok, cuando));
    const r = R[j++ % R.length], a = performance.now();
    todos.push(una(r).catch(() => null).then((x) => { lat.push(performance.now() - a); if (x?.aceptadas === 1) hechas++; else malas++; }));
  }
  await Promise.all(todos);
  const seg = (Date.now() - t0) / 1000;
  anotar("posiciones-por-segundo", { linea: "L1260", que: `posiciones sostenidas (${S} s, ${R.length} repartidores cada 10 s; ${malas} no entraron)`, valor: Math.round(hechas / seg), tope: null, unidad: "por segundo" });
  const ord = lat.sort((a, b) => a - b);
  anotar("posiciones-p95-en-ritmo", { linea: "L1260", que: `p95 de guardar una posición mientras entran ${porSeg} por segundo (un proceso, 10 conexiones)`, valor: +ord[Math.floor(ord.length * 0.95)].toFixed(1), tope: 30, unidad: "ms" });
  anotar("posiciones-que-faltaron", { linea: "L1260", que: `de las ${porSeg} por segundo, cuántas no se sostuvieron (tope: 5 %)`, valor: Math.max(0, porSeg - Math.round(hechas / seg)), tope: Math.max(1, porSeg * 0.05), unidad: "por segundo de menos" });
}
process.exit(await fin() ? 1 : 0);
