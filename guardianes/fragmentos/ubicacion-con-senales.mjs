// Seguridad · S-10 (14 dic) · Guardián ubicacionConSenales: la entrega no depende solo del punto que manda el teléfono. El servidor anota las señales de
// ubicación (salto de lugar, velocidad, precisión, marca de simulada de Android) como hechos sin posición, abre la incidencia «ubicacion» para el equipo y,
// con señales, el cierre de la entrega pide la prueba del repartidor (foto o código del cliente) antes de que salga el pago.
// Lo carga cargarFragmentos (guardianes/run.mjs). Corre solo: «node guardianes/fragmentos/ubicacion-con-senales.mjs».
// Al revés: pruebas/alreves/alrevesUbicacionSenales.cjs.
const G = "ubicacionConSenales";
export const NOMBRE = G;

export function ubicacionConSenales({ readFileSync, existsSync, falla, ultimaFn, sinComent }) {
  const MIG = "packages/db/migrations/0463_senales_de_ubicacion.sql", L = "apps/web/lib/ubicacion-senales.ts", RU = "apps/web/lib/ruta.ts", TU = "apps/web/app/repartidor/turno.ts",
    RE = "apps/web/lib/repartidor.ts", JV = "apps/mobile/plugins/tl-ruta/android/com/tolatino/plugins/TLRutaServicio.java", AC = "apps/web/lib/admin-colas.ts", AR = "apps/web/app/admin/Repartidores.tsx",
    UI = "apps/web/app/repartidor/Repartidor.tsx";
  for (const f of [MIG, L, RU, TU, RE, JV, AC, AR, UI]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de las señales de ubicación (S-10)");
  const m = readFileSync(MIG, "utf8").replace(/--[^\n]*/g, "");
  // (1) La tabla: hechos sin posición y solo inserción.
  const tb = /create table if not exists delivery_location_signals \(([\s\S]*?)\n\);/.exec(m)?.[1] ?? "";
  if (!tb) falla(G, MIG, 0, "falta la tabla delivery_location_signals");
  if (/\b(geom|geo|geography|geometry|lat|lng|latitude|longitude|point)\b/i.test(tb)) falla(G, MIG, 0, "delivery_location_signals guarda una posición: solo la clase, cuántas lecturas y la medida");
  if (!/create trigger delivery_location_signals_inmutable before update or delete on delivery_location_signals for each row execute function envio_solo_insercion\(\)/.test(m))
    falla(G, MIG, 0, "delivery_location_signals no es solo inserción (falta su regla contra editar o borrar)");
  if (!/create index if not exists delivery_location_signals_entrega on delivery_location_signals \(operation_id, rider_user_id\)/.test(m)) falla(G, MIG, 0, "sin el índice por entrega y persona (lo lee cada cierre)");
  // (2) Anotar: con la entrega bloqueada, una vez por minuto por clase, con tope por entrega, y abre UNA incidencia «ubicacion».
  const an = ultimaFn("ubicacion_anotar");
  if (!/from operations where id = p_op for update/.test(an)) falla(G, MIG, 0, "ubicacion_anotar sin bloquear la entrega");
  // Quién la llama y para quién: security definer con su search_path, la persona declarada, y solo quien lleva ESA entrega (tramo de esa entrega o el pedido).
  if (!/create or replace function ubicacion_anotar\(p_op bigint, p_leg bigint, p_rider uuid, p_source text, p_senales jsonb\) returns bigint\s+language plpgsql security definer set search_path = public, pg_temp as \$\$/.test(m))
    falla(G, MIG, 0, "ubicacion_anotar no es security definer con search_path fijo");
  if (!/\nbegin\n\s*perform acceso_exigir_persona\(p_rider, 'ubicacion_anotar'\);/.test(an)) falla(G, MIG, 0, "ubicacion_anotar no exige quién la llama (acceso_exigir_persona) al empezar");
  if (!/if leg_op is distinct from p_op then return null; end if;/.test(an)) falla(G, MIG, 0, "ubicacion_anotar acepta un tramo de otra entrega");
  if (!/if quien is null or not \(quien is not distinct from p_rider\) then return null; end if;/.test(an) || !/dd\.id = o\.driver_id/.test(an))
    falla(G, MIG, 0, "ubicacion_anotar anota a una persona que no lleva esa entrega (falta comprobar la persona)");
  const i1 = an.indexOf("interval '1 minute'"), i2 = an.indexOf("for update");
  if (i1 < 0 || i2 < 0 || i1 > i2) falla(G, MIG, 0, "ubicacion_anotar sin la comprobación barata (tope y una por minuto) antes del candado");
  if (!/revoke execute on function ubicacion_anotar\(bigint, bigint, uuid, text, jsonb\) from public;/.test(m) || !/grant execute on function ubicacion_anotar\(bigint, bigint, uuid, text, jsonb\) to tolatino_app;/.test(m))
    falla(G, MIG, 0, "ubicacion_anotar sin su revoke a public y su grant a tolatino_app");
  if (!/x\.at > now\(\) - interval '1 minute'/.test(an)) falla(G, MIG, 0, "ubicacion_anotar sin el tope de una por minuto por clase");
  if ((an.match(/x\.rider_user_id = p_rider\) >= 100 then return null/g) ?? []).length !== 2) falla(G, MIG, 0, "ubicacion_anotar sin tope total por entrega y persona (sin candado y otra vez con él)");
  if (!/'ubicacion',[\s\S]*on conflict \(operation_id, kind\) where operation_id is not null and status = 'open' do nothing/.test(an)) falla(G, MIG, 0, "ubicacion_anotar no abre la incidencia «ubicacion» (una abierta por entrega)");
  if (!/'accidente', 'codigo', 'reclamo', 'otro', 'ubicacion'/.test(m)) falla(G, MIG, 0, "delivery_incidents no admite el tipo «ubicacion»");
  // (3) El cierre: con señales, la prueba del repartidor que la lleva.
  const pr = ultimaFn("operations_prueba");
  if (!/ubicacion_con_senales\(new\.id, \(select d\.user_id from delivery_drivers d where d\.id = new\.driver_id and \(d\.business_id is not null or d\.kind = 'independent'\)\)\)/.test(pr) || !/hint = 'senales_sin_prueba'/.test(pr)
    || !/p\.kind in \('foto', 'codigo'\) and p\.driver_id = new\.driver_id\) then\s+raise exception 'entrega con señales/.test(pr))
    falla(G, MIG, 0, "operations_prueba no pide la prueba del repartidor cuando la entrega tiene señales de ubicación");
  // (4) Las señales: las cuatro clases.
  const l = sinComent(L);
  for (const [re, que] of [[/x\.sim === true\) sim\+\+/, "la marca de simulada"], [/x\.vel != null && x\.vel > vmax/, "la velocidad declarada"], [/x\.acc === 0\) cero\+\+; else if \(x\.acc > PRECISION_MALA_M\) malas\+\+/, "la precisión en cero o mala"],
    [/maxIgual >= CONSTANTE_N/, "la precisión siempre igual"], [/m >= SALTO_MIN_M && v > vmax\) \{ saltos\+\+/, "el salto de lugar"]])
    if (!re.test(l)) falla(G, L, 0, `senalesDeUbicacion no mira ${que}`);
  if (!/await qAcceso<\{ id: string \| null \}>\(\{ usuario: rider \}, `select ubicacion_anotar\(\$1::bigint, \$2::bigint, \$3::uuid, \$4, \$5::jsonb\)/.test(l) || !/if \(inc\) await \(await import\("\.\/repartidor-admin"\)\)\.incidenciaACola\(inc, true\)/.test(l))
    falla(G, L, 0, "anotarSenales no guarda en la base o no manda la incidencia a la cola del Super Admin");
  // (5) Dónde se miran: el lote de la ruta y el último punto.
  const ru = sinComent(RU);
  if (!/sim: x\?\.sim === true/.test(ru) || !/const senales = senalesDeUbicacion\(/.test(ru) || !/if \(senales\.length\) await anotarSenales\(t\.op, null, t\.rider, fuente, senales\)/.test(ru))
    falla(G, RU, 0, "guardarPosiciones no mira las señales del lote (o no lee la marca de simulada)");
  const tu = sinComent(TU), gp = tu.slice(tu.indexOf("export async function guardarPunto("));
  const ia = gp.indexOf("await ultimoPuntoConHora(userId)"), ib = gp.indexOf("await miPunto(userId");
  if (ia < 0 || ib < 0 || ia > ib || !/await senalDelPunto\(userId,/.test(gp) || !/await anotarSenales\(v\.op, v\.leg, userId, "punto", s\)/.test(tu))
    falla(G, TU, 0, "guardarPunto no lee el punto anterior antes de guardar el nuevo (o no anota el salto en el viaje en curso)");
  // (6) El repartidor: la prueba obligatoria con señales, antes de cerrar.
  const re = sinComent(RE), pa = re.slice(re.indexOf("export async function pasoRepartidor("));
  const ka = pa.indexOf("if (o.senales && !probada) return no("), kb = pa.indexOf("update operations set status = 'done'");
  if (!/ubicacion_con_senales\(o\.id, d\.user_id\) as senales/.test(pa) || ka < 0 || kb < 0 || ka > kb) falla(G, RE, 0, "pasoRepartidor cierra una entrega con señales sin la prueba");
  if (!/pidePrueba: x\.pide_prueba \|\| x\.pide_ubic, pruebaUbicacion: x\.pide_ubic/.test(re) || !/ubicacion_con_senales\(o\.id, d\.user_id\) as pide_ubic/.test(re)) falla(G, RE, 0, "la pantalla del repartidor no sabe que la prueba es obligatoria por las señales");
  if (!/x\.pruebaUbicacion \? E2\("PRUEBA DE ENTREGA · OBLIGATORIA EN ESTA ENTREGA", "PROOF OF DELIVERY · REQUIRED FOR THIS DELIVERY"\)/.test(readFileSync(UI, "utf8"))) falla(G, UI, 0, "la pantalla no dice que la prueba es obligatoria en esta entrega (ES/EN)");
  // (7) El nativo: la marca de Android.
  const jv = readFileSync(JV, "utf8");
  if (!/if \(simulada\(l\)\) p\.put\("sim", true\);/.test(jv) || !/l\.isMock\(\) : l\.isFromMockProvider\(\)/.test(jv)) falla(G, JV, 0, "TLRuta no manda la marca de ubicación simulada de Android");
  // (8) El Super Admin la nombra.
  if (!/ubicacion: "Ubicación que no cuadra"/.test(readFileSync(AC, "utf8"))) falla(G, AC, 0, "Colas no nombra la incidencia «ubicacion»");
  if (!/ubicacion: E2\("UBICACIÓN", "LOCATION"\)/.test(readFileSync(AR, "utf8"))) falla(G, AR, 0, "Repartidores no nombra la incidencia «ubicacion» (ES/EN)");
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const fs = await import("node:fs");
  const fallos = [];
  const falla = (g, f, l, msg) => fallos.push(`[${g}] ${f}${l ? ":" + l : ""} — ${msg}`);
  const sinComent = (f) => fs.readFileSync(f, "utf8").replace(/\/\*(?=["'`])/g, "/_").replace(/\/\*[\s\S]*?\*\//g, (x) => x.replace(/[^\n]/g, " ")).replace(/(^|[^:])\/\/.*$/gm, "$1");
  const ultimaFn = (nombre) => { let b = ""; for (const x of fs.readdirSync("packages/db/migrations").filter((y) => y.endsWith(".sql")).sort()) { const t = fs.readFileSync(`packages/db/migrations/${x}`, "utf8"); const re = new RegExp(`create or replace function ${nombre}\\([\\s\\S]*?\\$\\$([\\s\\S]*?)\\$\\$`, "g"); for (const m of t.matchAll(re)) b = m[1]; } return b; };
  ubicacionConSenales({ readFileSync: fs.readFileSync, existsSync: fs.existsSync, falla, ultimaFn, sinComent });
  if (fallos.length) { console.error(`\n✗ ${fallos.length} fallo(s) de guardianes:\n` + fallos.map((x) => "  " + x).join("\n") + "\n"); process.exit(1); }
  console.log(`✓ guardianes: ${NOMBRE} (fragmento de las señales de ubicación, S-10) — sin fallos`);
}
