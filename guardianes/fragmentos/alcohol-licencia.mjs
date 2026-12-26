// 9al-1 (BQ; plan docs/diseno/plan/alcohol.md §9.1, afirmaciones 2, 7 y 13) · Fragmento del guardián alcoholSoloConLicencia: la parte de la LICENCIA,
// el artículo atado a la tienda y la historia de solo inserción. Lo integra Fable en guardianes/run.mjs (encargo 9al-9) como parte de
// alcoholSoloConLicencia(); mientras tanto corre solo: «node guardianes/fragmentos/alcohol-licencia.mjs» (sale 1 con las líneas «[alcoholSoloConLicencia] …»,
// el mismo formato de run.mjs). Al revés: pruebas/alreves/alrevesAlcoholLicencia.cjs (usa run.mjs --solo alcoholSoloConLicencia si ya está integrado).
// Se engancha solo: guardianes/run.mjs carga cada .mjs de guardianes/fragmentos y registra su única función exportada (14 dic).
//
// Afirma:
// (1) La ÚLTIMA definición de alcohol_licencia_vigente (ultimaFn) tiene la firma (p_business text, p_at timestamptz default now()) y exige, cada una en su
//     línea: la clave de alcohol (k.alcohol), member_id null, status = 'valid' (y ningún otro estado), la verificación de alcohol (al.verified_at not null)
//     y el vencimiento comparado con la fecha de la ciudad en ese momento (al.expires_on >= fecha_en_ciudad(al.city_id, p_at)). No lee derivados
//     (lic_valid, alcohol_ok, business_stats_cache, filter_values) ni interruptores (flag_en_ciudad, platform_config, feature_flags): «se apaga sola».
//     Y su cuerpo es EXACTAMENTE ese (una sola rama: sin union ni or que abra otra puerta).
// (2) La base cuida quién verifica (alcohol_licenses_antes: equipo activo DE LA CIUDAD del negocio, el mismo que la app declaró —acceso_exigir_equipo—,
//     es_su_negocio, rechaza la licencia de una persona del equipo) y la anula cuando licenses deja de estar verificada (licenses_alcohol_estado, con el
//     motivo solo si es de ese cambio y cabe: un «ok» de la cola general no aborta la anulación). Las reglas (alcohol_rules_antes) las pone el equipo de
//     todas las ciudades y las zonas (alcohol_zonas_sin_entrega_antes) el de su ciudad, con su acceso declarado. Ninguna migración posterior quita los disparadores.
// (3) alcohol_license_events y alcohol_rules son de solo inserción (disparador *_inmutable) y nadie los quita.
// (4) items_edad_en_tienda (su última definición) sigue atando a la tienda todo 21+ que no sea alcohol clasificado (tabaco, vape, alcohol sin clase).
// (5) lib/alcohol-licencia.ts pregunta a la base (alcohol_licencia_vigente) y ninguna lib de alcohol lee el derivado alcohol_ok; el barrido de la
//     licencia (lib/licencias.ts › barrerLicenciasAlcohol) tiene su entrada en lib/barrido.ts, deja «vencida» y «aviso», reintenta por dueña (activa y
//     con cuenta) lo que no tiene su marca de entregado, por igualdad sobre la clave de notif_once, y no traga el error de un aviso (Fallos y su fin()).
export const NOMBRE = "alcoholSoloConLicencia";

export function alcoholSoloConLicencia({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent }) {
  const G = NOMBRE, DIR = "packages/db/migrations";
  let nVig = 0; const fallaV = (...a) => { nVig++; falla(...a); }; const fallosDe = () => nVig > 0;
  const migs = readdirSync(DIR).filter((x) => x.endsWith(".sql")).sort();
  const M438 = `${DIR}/0438_alcohol_licencias.sql`;
  if (!existsSync(M438)) return falla(G, M438, 0, "(licencia) falta la migración de la licencia de licor (0438)");
  // ── (1) LA respuesta ──
  const firma = migs.flatMap((x) => [...readFileSync(`${DIR}/${x}`, "utf8").matchAll(/create or replace function alcohol_licencia_vigente\(([^\n]*?)\) returns /g)].map((m) => m[1])).pop() ?? "";
  if (firma.replace(/\s+/g, " ").trim() !== "p_business text, p_at timestamptz default now()")
    falla(G, M438, 0, "(licencia) alcohol_licencia_vigente(p_business text, p_at timestamptz default now()): sin parámetros ni interruptores que salten una condición");
  const v = ultimaFn("alcohol_licencia_vigente");
  if (!v) return falla(G, M438, 0, "(licencia) no encuentro alcohol_licencia_vigente en las migraciones");
  const linea = (re) => v.split("\n").some((l) => re.test(l.trim()));
  if (!/join license_kinds k on k\.key = l\.kind and k\.alcohol\b/.test(v)) fallaV(G, M438, 0, "(licencia) alcohol_licencia_vigente: solo una licencia de una clave de alcohol (license_kinds.alcohol)");
  if (!linea(/^and l\.member_id is null$/)) fallaV(G, M438, 0, "(licencia) alcohol_licencia_vigente: solo la licencia del NEGOCIO (member_id is null), nunca la de una persona del equipo");
  if (!linea(/^and l\.status = 'valid'$/) || /'(review|expired|not_found|revoked|withdrawn)'/.test(v)) fallaV(G, M438, 0, "(licencia) alcohol_licencia_vigente: solo status = 'valid' (en revisión, vencida, no aparece, revocada o retirada no venden)");
  if (!linea(/^and al\.verified_at is not null$/)) fallaV(G, M438, 0, "(licencia) alcohol_licencia_vigente: solo la verificada por el equipo contra el registro del PLCB (al.verified_at is not null)");
  if (!linea(/^and al\.expires_on >= fecha_en_ciudad\(al\.city_id, p_at\)$/)) fallaV(G, M438, 0, "(licencia) alcohol_licencia_vigente: el vencimiento se compara con la fecha de la ciudad en cada consulta (al.expires_on >= fecha_en_ciudad(al.city_id, p_at))");
  if (/\b(lic_valid|alcohol_ok|business_stats_cache|filter_values)\b/.test(v)) fallaV(G, M438, 0, "(licencia) alcohol_licencia_vigente no lee un derivado: decide con la licencia y su fecha");
  if (/\b(flag_en_ciudad|platform_config|feature_flags|cfg_int)\b/.test(v)) fallaV(G, M438, 0, "(licencia) alcohol_licencia_vigente no depende de un interruptor ni de Configuración");
  const ramas = /\b(union|intersect|except)\b|\bor\b/i.test(v);
  if (ramas) falla(G, M438, 0, "(licencia) alcohol_licencia_vigente: una sola rama (sin union ni or): ninguna otra puerta para vender");
  const CUERPO = "select l.id from licenses l join license_kinds k on k.key = l.kind and k.alcohol join alcohol_licenses al on al.license_id = l.id and al.business_id = l.business_id " +
    "where l.business_id = p_business and l.member_id is null and l.status = 'valid' and al.verified_at is not null and al.expires_on >= fecha_en_ciudad(al.city_id, p_at) " +
    "order by al.expires_on desc, l.id limit 1";
  // Fijo entero: lo que ninguna afirmación de arriba nombra (otra tabla, otro join) también cae. Solo si las de arriba pasaron (cada defecto, su mensaje).
  if (!fallosDe(v) && !ramas && v.replace(/--[^\n]*/g, "").replace(/\s+/g, " ").trim() !== CUERPO)
    falla(G, M438, 0, "(licencia) alcohol_licencia_vigente cambió fuera de lo afirmado: su cuerpo es fijo (cámbialo aquí a la vez, con su motivo)");
  const fe = ultimaFn("fecha_en_ciudad");
  if (!/\(p_at at time zone coalesce\(\(select c\.timezone from cities c where c\.id = p_city\), 'America\/New_York'\)\)::date/.test(fe)) falla(G, M438, 0, "(licencia) fecha_en_ciudad: la fecha en la zona horaria de la ciudad, no en UTC");
  // ── (2) Quién verifica y la anulación ──
  const ant = ultimaFn("alcohol_licenses_antes");
  if (!/from staff_members s where s\.user_id = new\.verified_by and s\.status = 'active'/.test(ant)) falla(G, M438, 0, "(licencia) alcohol_licenses_antes: verifica una persona del equipo activa");
  if (!/s\.user_id = new\.verified_by and s\.status = 'active' and \(cardinality\(s\.cities\) = 0 or new\.city_id = any\(s\.cities\)\)/.test(ant)) falla(G, M438, 0, "(licencia) alcohol_licenses_antes: verifica el equipo de la ciudad del negocio (o de todas)");
  if (!/perform acceso_exigir_equipo\(new\.verified_by, 'alcohol_licenses\.verificar'\);/.test(ant)) falla(G, M438, 0, "(licencia) alcohol_licenses_antes: quien verifica es quien la app declaró (acceso_exigir_equipo)");
  if (!/if es_su_negocio\(new\.verified_by, array\[new\.business_id\]\) then/.test(ant)) falla(G, M438, 0, "(licencia) alcohol_licenses_antes: quien verifica no es dueño ni equipo del negocio (es_su_negocio)");
  if (!/if l\.member_id is not null then raise exception/.test(ant)) falla(G, M438, 0, "(licencia) alcohol_licenses_antes: la licencia de una persona del equipo no es licencia de licor del negocio");
  if (!/lo verificado no cambia sin verificarlo otra vez/.test(ant)) falla(G, M438, 0, "(licencia) alcohol_licenses_antes: lo verificado (vencimiento, tipo, permisos) no cambia sin verificar otra vez");
  const est = ultimaFn("licenses_alcohol_estado");
  if (!/update alcohol_licenses set verified_at = null, verified_by = null, verified_how = null where license_id = new\.id;/.test(est)) falla(G, M438, 0, "(licencia) licenses_alcohol_estado: si la licencia deja de estar verificada, la de alcohol se anula");
  if (!/case when new\.checked_at is distinct from old\.checked_at and char_length\(btrim\(coalesce\(new\.status_reason, ''\)\)\) >= 3\s+then left\(btrim\(new\.status_reason\), 300\) end,/.test(est)
      || /left\(nullif\(btrim\(coalesce\(new\.status_reason/.test(est))
    falla(G, M438, 0, "(licencia) licenses_alcohol_estado: el motivo del evento solo si es de ESTE cambio y mide 3 o más (si no, null): un «ok» no puede abortar la anulación");
  const M439 = `${DIR}/0439_alcohol_articulos_reglas.sql`;
  const reg = ultimaFn("alcohol_rules_antes"), zon = ultimaFn("alcohol_zonas_sin_entrega_antes");
  if (!/s\.user_id = new\.created_by and s\.status = 'active' and cardinality\(s\.cities\) = 0\)/.test(reg) || !/perform acceso_exigir_equipo\(new\.created_by, 'alcohol_rules\.version'\);/.test(reg))
    falla(G, M439, 0, "(licencia) alcohol_rules_antes: una versión la pone el equipo de todas las ciudades, el mismo que la app declaró (acceso_exigir_equipo)");
  if (!/perform acceso_exigir_equipo\(new\.created_by, 'alcohol_zonas\.agregar'\);/.test(zon) || !/perform acceso_exigir_equipo\(new\.retired_by, 'alcohol_zonas\.retirar'\);/.test(zon)
      || (zon.match(/\(cardinality\(s\.cities\) = 0 or new\.city_id = any\(s\.cities\)\)/g) ?? []).length !== 2)
    falla(G, M439, 0, "(licencia) alcohol_zonas_sin_entrega_antes: una zona la pone y la retira el equipo de su ciudad, el mismo que la app declaró (acceso_exigir_equipo)");
  // ── (3) Solo inserción y disparadores que nadie quita ──
  const todo = migs.map((x) => readFileSync(`${DIR}/${x}`, "utf8")).join("\n");
  const DISP = [
    ["alcohol_licenses_antes", "alcohol_licenses", /create trigger alcohol_licenses_antes before insert or update on alcohol_licenses for each row execute function alcohol_licenses_antes\(\);/],
    ["licenses_alcohol_estado", "licenses", /create trigger licenses_alcohol_estado after update of status, number on licenses for each row execute function licenses_alcohol_estado\(\);/],
    ["alcohol_license_events_inmutable", "alcohol_license_events", /create trigger alcohol_license_events_inmutable before update or delete on alcohol_license_events for each row execute function reparto_solo_insercion\(\);/],
    ["alcohol_rules_inmutable", "alcohol_rules", /create trigger alcohol_rules_inmutable before update or delete on alcohol_rules for each row execute function reparto_solo_insercion\(\);/],
  ];
  for (const [n, t, re] of DISP) {
    if (!re.test(todo)) { falla(G, M438, 0, `(licencia) falta el disparador ${n} en ${t}`); continue; }
    // Después de su última creación, nadie lo quita.
    const ult = todo.lastIndexOf(`create trigger ${n} `), resto = todo.slice(ult);
    if (new RegExp(`drop trigger (if exists )?${n} on ${t};(?![\\s\\S]*create trigger ${n} )`).test(resto)) falla(G, M438, 0, `(licencia) una migración quita el disparador ${n}`);
    if (new RegExp(`alter table ${t} disable trigger (${n}|all)\\b`).test(todo)) falla(G, M438, 0, `(licencia) una migración apaga el disparador ${n}`);
  }
  // ── (4) Tabaco, vape y alcohol sin clasificar: solo en la tienda ──
  const edad = [...todo.matchAll(/add constraint items_edad_en_tienda check \(([^\n]*)\)( not valid)?;/g)].pop()?.[1] ?? "";
  if (edad !== "age_min = 0 or in_store_only or alcohol_class is not null") falla(G, `${DIR}/0439_alcohol_articulos_reglas.sql`, 0, "(licencia) items_edad_en_tienda: todo 21+ sin alcohol clasificado (tabaco, vape, alcohol sin clase) sigue solo en la tienda");
  if (!/\(alcohol_class is null or \(restricted = 'alcohol' and age_min = 21\)\)/.test(todo)) falla(G, `${DIR}/0439_alcohol_articulos_reglas.sql`, 0, "(licencia) items_alcohol_forma: un artículo clasificado es restricted = 'alcohol' y de 21+");
  // ── (5) El servidor pregunta a la base; el derivado solo pinta; el barrido avisa ──
  const AL = "apps/web/lib/alcohol-licencia.ts", LI = "apps/web/lib/licencias.ts";
  if (!existsSync(AL) || !/select alcohol_licencia_vigente\(\$1, coalesce\(\$2::timestamptz, now\(\)\)\)/.test(sinComent(AL))) falla(G, AL, 0, "(licencia) licenciaAlcoholVigente pregunta a la base (alcohol_licencia_vigente)");
  for (const f of ["apps/web/lib/alcohol-licencia.ts", "apps/web/lib/alcohol-reglas.ts", "apps/web/lib/alcohol-comun.ts"]) {
    if (existsSync(f) && /\balcohol_ok\b/.test(sinComent(f))) falla(G, f, 0, "(licencia) una lib de alcohol lee el derivado alcohol_ok: solo pinta, no decide");
  }
  const li = existsSync(LI) ? sinComent(LI) : "";
  const BA = "apps/web/lib/barrido.ts";
  if (!existsSync(BA) || !/\["licenciasAlcohol", \(\) => lic\.barrerLicenciasAlcohol\(\)\]/.test(sinComent(BA))) falla(G, BA, 0, "(licencia) el barrido central corre el de la licencia de licor (lic.barrerLicenciasAlcohol)");
  const cuerpoB = li.slice(li.indexOf("export async function barrerLicenciasAlcohol("));
  if (!/new \(await import\("\.\/barrido-uno"\)\)\.Fallos\("licenciasAlcohol"\)/.test(cuerpoB) || !/\n  B\.fin\(\);\n/.test(cuerpoB)
      || !/if \(quedo === false\) throw new Error\(/.test(cuerpoB) || /\.catch\(\(\) => (false|null|undefined)\)/.test(cuerpoB))
    falla(G, LI, 0, "(licencia) barrerLicenciasAlcohol no traga el error de un aviso: cada uno con Fallos, el que no quedó lanza y la tarea sale fallida (B.fin())");
  // Pendiente POR DUEÑA (activa y con cuenta) y por IGUALDAD sobre la clave de notif_once (su llave primaria): nunca un «like» que recorre la tabla.
  if (!/join business_members m on m\.business_id = e\.business_id and m\.status = 'active' and m\.kind = 'owner' and m\.user_id is not null/.test(cuerpoB)
      || !/where not exists \(select 1 from notif_once n where n\.key = 'alc_lic:' \|\| e\.license_id \|\| ':' \|\| e\.expires_on \|\| ':' \|\| e\.marca \|\| ':' \|\| m\.user_id\)/.test(cuerpoB)
      || /notif_once n where n\.key like/.test(cuerpoB))
    falla(G, LI, 0, "(licencia) barrerLicenciasAlcohol reintenta por dueña (activa, con cuenta) lo que no tiene su marca de entregado, por igualdad sobre la clave de notif_once (sin like)");
  // El de las demás licencias (22 dic, permisos por estado): la misma regla.
  const desdeF = li.indexOf("export async function barrerLicenciasFecha("), cuerpoF = desdeF < 0 ? "" : li.slice(desdeF, li.indexOf("\n}\n", desdeF)); // solo ella: la de al lado tiene la misma forma y la tapaba
  if (!/join business_members m on m\.business_id = e\.business_id and m\.status = 'active' and m\.kind = 'owner' and m\.user_id is not null/.test(cuerpoF)
      || !/where not exists \(select 1 from notif_once n where n\.key = 'lic:' \|\| e\.id \|\| ':' \|\| e\.expires_on \|\| ':' \|\| e\.marca \|\| ':' \|\| m\.user_id\)/.test(cuerpoF))
    falla(G, LI, 0, "(licencia) barrerLicenciasFecha avisa por dueña (activa, con cuenta) lo que no tiene su marca de entregado, por igualdad sobre la clave de notif_once");
  // La de al lado (1235, el plazo de la que no tiene fecha) se mira también, sola.
  const desdeP = li.indexOf("async function avisarPlazos("), cuerpoP = desdeP < 0 ? "" : li.slice(desdeP, li.indexOf("\n}\n", desdeP));
  if (!/join business_members m on m\.business_id = e\.business_id and m\.status = 'active' and m\.kind = 'owner' and m\.user_id is not null/.test(cuerpoP)
      || !/where not exists \(select 1 from notif_once n where n\.key = 'lic_fecha:' \|\| e\.id \|\| ':' \|\| e\.plazo \|\| ':' \|\| e\.marca \|\| ':' \|\| m\.user_id\)/.test(cuerpoP))
    falla(G, LI, 0, "(licencia) avisarPlazos avisa por dueña (activa, con cuenta) lo que no tiene su marca de entregado, por igualdad sobre la clave de notif_once");
  if (!/select id, business_id, city_id, 'aviso', 'sistema', expires_on,/.test(li) || !/select l\.id, l\.business_id, l\.city_id, 'vencida', 'sistema', al\.expires_on,/.test(li)) falla(G, LI, 0, "(licencia) barrerLicenciasAlcohol deja los avisos de vencimiento y el evento «vencida»");
}

// Solo: «node guardianes/fragmentos/alcohol-licencia.mjs» desde la raíz del repo (mismo formato de salida que run.mjs).
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const fs = await import("node:fs");
  const fallos = [];
  const falla = (g, f, l, msg) => fallos.push(`[${g}] ${f}${l ? ":" + l : ""} — ${msg}`);
  const sinComent = (f) => fs.readFileSync(f, "utf8").replace(/\/\*(?=["'`])/g, "/_").replace(/\/\*[\s\S]*?\*\//g, (x) => x.replace(/[^\n]/g, " ")).replace(/(^|[^:])\/\/.*$/gm, "$1");
  const ultimaFn = (nombre) => { let b = ""; for (const x of fs.readdirSync("packages/db/migrations").filter((y) => y.endsWith(".sql")).sort()) { const t = fs.readFileSync(`packages/db/migrations/${x}`, "utf8"); const re = new RegExp(`create or replace function ${nombre}\\([\\s\\S]*?\\$\\$([\\s\\S]*?)\\$\\$`, "g"); for (const m of t.matchAll(re)) b = m[1]; } return b; };
  alcoholSoloConLicencia({ readFileSync: fs.readFileSync, readdirSync: fs.readdirSync, existsSync: fs.existsSync, falla, ultimaFn, sinComent });
  if (fallos.length) { console.error(`\n✗ ${fallos.length} fallo(s) de guardianes:\n` + fallos.map((x) => "  " + x).join("\n") + "\n"); process.exit(1); }
  console.log(`✓ guardianes: ${NOMBRE} (fragmento de la licencia) — sin fallos`);
}
