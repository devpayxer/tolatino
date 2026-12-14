// 9al-13 (plan docs/diseno/plan/alcohol.md §3.5, §4.4, §4.6, §4.7, §7.1, §7.2, §7.4; migración 0443) · Fragmento del guardián alcoholRamp: las pantallas de la
// constancia RAMP y de la vuelta sin ID no abren una puerta que la base cierra. Lo integra el orquestador en guardianes/run.mjs (parche
// run-mjs-9al13.patch): `alcoholRamp({ readFileSync, existsSync, falla, sinComent })`; mientras tanto corre solo: «node guardianes/fragmentos/alcohol-ramp.mjs».
// Al revés: pruebas/alreves/alrevesAlcoholRamp.cjs. De punta a punta: pruebas/e2e/alc9al13.cjs.
//
// Afirma:
// (1) La subida (app/api/alcohol/ramp): mismo origen, sesión, acceso al panel con la parte Entrega (dlv) y nunca en solo lectura, «alcohol.entrega» encendido en
//     la ciudad del negocio, el repartidor activo de ESE negocio, y el archivo pasa a guardarRamp (que lo abre con la pieza).
// (2) guardarRamp: al almacén PRIVADO (privado/ramp/<uuid>.jpg|pdf), la foto con abrirImagenSubida + su rechazo, el PDF con esPdfDeVerdad y sin contenido
//     activo (pdfActivo); si la fila no entra, el archivo sale (borrarObjeto).
// (3) Ver el archivo: solo el equipo con Repartidores › aprobar en su ciudad, enlace firmado (HMAC, timingSafeEqual) de 5 minutos atado a la PERSONA del equipo
//     que lo pidió (su id); la ruta vuelve a mirar la sesión (staff()) y el permiso; nunca lo suyo (rampEsSuya: su negocio o su persona); la ruta
//     contesta el mismo 404 privado, deja su auditoría y sirve en caja de arena.
// (4) El Super Admin: aprobar, rechazar (motivo de la lista) y revocar piden Repartidores › aprobar y una nota, y la auditoría va en la MISMA transacción.
// (5) Ningún dato del archivo llega al panel ni a la app del repartidor: sin object_key ni la ruta del archivo en lo que leen o pintan; el repartidor solo ve.
// (6) La vuelta: el panel llama volvioALaTienda (parte «ord», con quien está en sesión) y dice el error de la base en palabras (errorDeEntrega); el botón lo
//     decide la MISMA regla (estadoVuelta → volvioALaTienda con soloMirar), no una copia.
// (7) Cobros: «no entregados por la identificación» cuenta los devueltos (done + devuelto) además de los cancelados sin revisión en regla.
// (8) Sin emoji en los archivos nuevos.
// (9) Revisión de seguridad: lo suyo (rampEsSuya, con esSuNegocio y esSuPersona) antes de ver, aprobar, rechazar o revocar; la vuelta solo para el equipo
//     del negocio con «Hoy y pedidos» (estadoVuelta); la fecha de vencimiento con ida y vuelta y tope de 5 años antes del archivo; solo las constancias vivas.
export const NOMBRE = "alcoholRamp";

export function alcoholRamp({ readFileSync, existsSync, falla, sinComent }) {
  const G = NOMBRE;
  const arch = (f) => { if (!existsSync(f)) { falla(G, f, 0, "(ramp) falta el archivo"); return null; } return sinComent(f); };
  const SUB = "apps/web/app/api/alcohol/ramp/route.ts", VER = "apps/web/app/api/alcohol/ramp/[id]/route.ts", L = "apps/web/lib/alcohol-ramp.ts", E = "apps/web/lib/alcohol-ramp-estado.ts";
  const AR = "apps/web/app/admin/acciones-ramp.ts", PA = "apps/web/lib/panel-alcohol.ts", AP = "apps/web/app/panel/AlcoholPanel.tsx", AC = "apps/web/app/panel/acciones-alcohol.ts";
  const AE = "apps/web/lib/alcohol-entrega.ts", RB = "apps/web/app/repartidor/alcohol-bloques.ts", RP = "apps/web/app/repartidor/page.tsx";

  // (1) La subida.
  const s = arch(SUB);
  if (s) {
    if (!/if \(!\(await mismoOrigen\(\)\)\) return err\(403/.test(s)) falla(G, SUB, 0, "(ramp) la subida exige mismo origen");
    if (!/const a = await accesoPanel\(String\(f\.textos\.negocio \?\? ""\), "dlv"\);\s*if \(!a \|\| a\.soloVer \|\| a\.yo\.id !== me\.id\) return err\(403/.test(s)) falla(G, SUB, 0, "(ramp) la sube solo una persona del negocio con la parte Entrega (dlv), nunca en solo lectura");
    if (!/flag_en_ciudad\('alcohol\.entrega', \$1\)/.test(s) || !/if \(!on\) return err\(403/.test(s)) falla(G, SUB, 0, "(ramp) sin «alcohol.entrega» encendido en la ciudad del negocio no se sube");
    if (!/from delivery_drivers where id = \$1::bigint and business_id = \$2 and kind = 'fixed' and status = 'active'/.test(s)) falla(G, SUB, 0, "(ramp) solo para un repartidor fijo y activo de ESE negocio");
    if (!/guardarRamp\(me\.id, [^\n]*\{ ruta: f\.ruta, bytes: f\.bytes \}/.test(s)) falla(G, SUB, 0, "(ramp) la subida pasa su archivo (f.ruta) a guardarRamp, que lo abre con la pieza");
    if (!/'panel\.alcohol_ramp_subir'/.test(s)) falla(G, SUB, 0, "(ramp) la subida deja su renglón de auditoría en la misma transacción");
  }
  // (2) guardarRamp.
  const l = arch(L);
  if (l) {
    if (!/const id = randomUUID\(\), clave = `privado\/ramp\/\$\{id\}\.\$\{pdf \? "pdf" : "jpg"\}`;/.test(l)) falla(G, L, 0, "(ramp) la constancia va al almacén privado: privado/ramp/<uuid>.jpg|pdf");
    if (!/const ab = await abrirImagenSubida\(a\.ruta\);\s*if \(!ab\.ok\)/.test(l)) falla(G, L, 0, "(ramp) la foto se abre con abrirImagenSubida(a.ruta) y se contesta su rechazo");
    if (!/if \(pdf && pdfActivo\(pdf\)\) return no\(/.test(l) || !/if \(pdf && !esPdfDeVerdad\(pdf\)\) return no\(/.test(l)) falla(G, L, 0, "(ramp) un PDF solo si es un PDF de verdad y sin contenido activo");
    if (!/if \(!r\.ok \|\| !r\.id\) \{[\s\S]{0,200}await borrarObjeto\(clave\)/.test(l)) falla(G, L, 0, "(ramp) si la constancia no entra en la base, el archivo sale del almacén");
    if (!/const puedeVer = \(ciudad: string, equipo: Staff\) => equipo\.puede\("dlv", "aprobar"\) && \(!equipo\.cities\.length \|\| equipo\.cities\.includes\(ciudad\)\);/.test(l))
      falla(G, L, 0, "(ramp) el archivo lo ve solo quien lo revisa: Repartidores › aprobar, en la ciudad de la constancia");
    if (!/export const ENLACE_RAMP_SEG = 300;/.test(l) || !/timingSafeEqual\(a, b\)/.test(l) || !/firma\(certId, equipo\.id, hasta, s\)/.test(l)) falla(G, L, 0, "(ramp) el enlace del archivo es firmado, de 5 minutos y atado a la persona del equipo que lo pidió");
    if (!/!d\.clave\.startsWith\("privado\/ramp\/"\)/.test(l)) falla(G, L, 0, "(ramp) solo se entrega una llave de privado/ramp/");
  }
  // (3) Ver el archivo.
  const v = arch(VER);
  if (v) {
    if (!/const s = await staff\(\);\s*if \(!s\) return no\(\);/.test(v) || !/if \(!p\.ok\) return no\(\);/.test(v)) falla(G, VER, 0, "(ramp) ver el archivo: sin equipo o sin permiso, el mismo 404");
    if (!/"repartidor\.ramp\.ver"/.test(v)) falla(G, VER, 0, "(ramp) cada vez que el equipo ve una constancia queda en la auditoría");
    if (!/"content-security-policy": "sandbox;/.test(v) || !/attachment; filename="constancia-ramp\.pdf"/.test(v)) falla(G, VER, 0, "(ramp) el archivo sale en caja de arena y el PDF como descarga");
  }
  // (4) El Super Admin.
  const ar = arch(AR);
  if (ar) {
    for (const fn of ["rampEnlace", "rampRevisar", "rampRevocar"]) {
      const i = ar.indexOf(`export async function ${fn}(`), b = i < 0 ? "" : ar.slice(i, ar.indexOf("\nexport async function", i + 10) >>> 0 || undefined);
      if (!b) { falla(G, AR, 0, `(ramp) falta ${fn}`); continue; }
      if (!/if \(!s \|\| !s\.puede\("dlv", "aprobar"\)\) return/.test(b)) falla(G, AR, 0, `(ramp) ${fn}: solo Repartidores › aprobar`);
      if (fn !== "rampEnlace" && (!/const n = notaDe\(nota\);\s*if \(!n\) return no\(/.test(b) || !/reason: n \}\)\)/.test(b))) falla(G, AR, 0, `(ramp) ${fn}: con nota, y la auditoría (con la nota) en la MISMA transacción (alGuardar)`);
    }
    if (!/Object\.hasOwn\(RECHAZOS_RAMP, rechazo\)/.test(ar)) falla(G, AR, 0, "(ramp) el motivo del rechazo sale de la lista (RECHAZOS_RAMP)");
  }
  // (5) Nada del archivo llega al panel ni al repartidor.
  for (const f of [E, PA, AP, RB, RP, "apps/web/app/repartidor/Repartidor.tsx"]) {
    const t = arch(f); if (!t) continue;
    if (/object_key|privado\/ramp|\/api\/alcohol\/ramp\/|enlaceRamp|rampEnlace/.test(t)) falla(G, f, 0, "(ramp) el panel y la app del repartidor ven el estado, nunca el archivo ni su llave");
  }
  const ae = arch(AE);
  if (ae) {
    const mr = ae.slice(ae.indexOf("export async function misRamp("), ae.indexOf("const RAMP_LLAVE"));
    if (/object_key/.test(mr)) falla(G, AE, 0, "(ramp) misRamp no lee la llave del archivo");
    if (!/if \(soloMirar\) return \{ ok: true \};\s*const r = await devueltoSinId\(/.test(ae)) falla(G, AE, 0, "(ramp) volvioALaTienda con soloMirar no cierra nada");
    const ev = ae.slice(ae.indexOf("export async function estadoVuelta("));
    if (!/const r = await volvioALaTienda\(negocio, numero, actorId, undefined, true\);/.test(ev) || !/puede: r\.ok/.test(ev)) falla(G, AE, 0, "(ramp) el botón «Volvió a la tienda» lo decide la misma regla (volvioALaTienda con soloMirar)");
  }
  const rb = arch(RB);
  if (rb) {
    const i = rb.indexOf("export function bloquesMiRamp(");
    if (i < 0) falla(G, RB, 0, "(ramp) falta la constancia en la cuenta del repartidor (bloquesMiRamp)");
    else if (/\bacts\b|onClick|type: "acts"/.test(rb.slice(i))) falla(G, RB, 0, "(ramp) el repartidor solo ve su constancia: no la sube ni la retira (0443: la sube el negocio)");
  }
  // (6) La vuelta en el panel.
  const ac = arch(AC);
  if (ac) {
    const i = ac.indexOf("export async function alcVolvio("), b = i < 0 ? "" : ac.slice(i, ac.indexOf("\nexport async function", i + 10) >>> 0 || undefined);
    if (!b) falla(G, AC, 0, "(ramp) falta alcVolvio");
    else {
      if (!/const a = await entrar\(id, "ord"\);/.test(b) || !/if \(a\.soloVer\) return SIN_ACCESO;/.test(b)) falla(G, AC, 0, "(ramp) «Volvió a la tienda» solo con «Hoy y pedidos», nunca en solo lectura");
      if (!/volvioALaTienda\(a\.negocio\.id, numero, a\.yo\.id,/.test(b)) falla(G, AC, 0, "(ramp) «Volvió a la tienda» llama volvioALaTienda con el negocio del panel y quien está en sesión");
      if (!/catch \(e\) \{\s*return \{ ok: false, mensaje: errorDeEntrega\(e\) \?\? \{ es: "/.test(b)) falla(G, AC, 0, "(ramp) el error de la base se dice en palabras (errorDeEntrega), nunca crudo");
    }
    const j = ac.indexOf("export async function alcRampRetirar("), r = j < 0 ? "" : ac.slice(j);
    if (!/const a = await entrar\(id, "dlv"\);/.test(r) || !/rampDeNegocio\(a\.negocio\.id, \{ negocio: a\.negocio\.id \}\)\)\.some\(\(x\) => x\.id === cert && \(x\.estado === "review" \|\| x\.estado === "approved"\)\)/.test(r)) falla(G, AC, 0, "(ramp) retirar: parte Entrega y solo una constancia de ESTE negocio");
  }
  const ap = arch(AP);
  if (ap) {
    if (!/if \(V\.puede\) out\.push\(/.test(ap) || !/alcVolvio\(c\.d\.id, P\.numero\)/.test(ap)) falla(G, AP, 0, "(ramp) el botón «Volvió a la tienda» sale solo cuando el servidor dice que se puede (V.puede)");
    if (!/if \(V && !c\.d\.soloVer\)/.test(ap)) falla(G, AP, 0, "(ramp) en solo lectura no sale «Volvió a la tienda»");
  }
  // (7) Cobros.
  const pa = arch(PA);
  if (pa && !/count\(\*\) filter \(where \(o\.status = 'cancelled' and alcohol_revision_ok\(o\.id, null\) is null\) or \(o\.status = 'done' and o\.status_detail = 'devuelto'\)\)::int as "noEntregados30"/.test(pa))
    falla(G, PA, 0, "(ramp) Cobros: «no entregados por la identificación» cuenta los devueltos (done + devuelto) y los cancelados sin revisión en regla");
  // (9) La revisión de seguridad.
  if (l) {
    const su = l.slice(l.indexOf("export async function rampEsSuya("), l.indexOf("export async function enlaceRamp("));
    if (!/if \(await esSuNegocio\(db\(\), staffId, x\.negocio\)\) return true;/.test(su) || !/if \(await esSuPersona\(db\(\), staffId, x\.usuario\)\) return true;/.test(su)) falla(G, L, 0, "(ramp) rampEsSuya pregunta su negocio (esSuNegocio) y su persona (esSuPersona) de la constancia");
    const en = l.slice(l.indexOf("export async function enlaceRamp("), l.indexOf("export async function rampParaEntregar("));
    if (!/if \(await rampEsSuya\(equipo\.id, certId\)\) return null;/.test(en)) falla(G, L, 0, "(ramp) el enlace del archivo nunca para lo suyo (rampEsSuya)");
    const pe = l.slice(l.indexOf("export async function rampParaEntregar("));
    if (!/if \(await rampEsSuya\(equipo\.id, certId\)\) return NO;/.test(pe)) falla(G, L, 0, "(ramp) la ruta del archivo tampoco entrega lo suyo (rampEsSuya, el mismo 404)");
    if (!/new Date\(t\)\.toISOString\(\)\.slice\(0, 10\) !== vence\) return false;/.test(l) || !/export const RAMP_MAX_ANOS = 5;/.test(l) || !/if \(!venceRampValido\(vence\)\) return no\(/.test(l))
      falla(G, L, 0, "(ramp) la fecha de vencimiento: un día que existe (ida y vuelta) y como mucho a 5 años, antes de abrir el archivo");
  }
  if (s && !/antes: async \(f\) => \{[^]{0,200}if \(!venceRampValido\(f\.textos\.vence\)\) return err\(400/.test(s)) falla(G, SUB, 0, "(ramp) la ruta mira la fecha (venceRampValido) antes de abrir el archivo");
  if (ar) for (const [fn, llama] of [["rampEnlace", "enlaceRamp"], ["rampRevisar", "revisarRamp"], ["rampRevocar", "revocarRamp"]]) {
    const i = ar.indexOf(`export async function ${fn}(`), b = i < 0 ? "" : ar.slice(i, ar.indexOf("\nexport async function", i + 10) >>> 0 || undefined);
    const k = b.search(/if \(await rampEsSuya\(s\.id, String\(id( \?\? "")?\)\)\) return /), j = b.indexOf(`${llama}(`);
    if (k < 0 || j < 0 || k > j) falla(G, AR, 0, `(ramp) ${fn}: pregunta si es lo suyo (rampEsSuya) antes de ${llama}`);
  }
  if (ae) {
    const ev = ae.slice(ae.indexOf("export async function estadoVuelta("));
    if (!/if \(!x \|\| !x\.puede\) return null;/.test(ev) || !/m\.panel_access && array\['all', 'ord'\]::text\[\]\)\) as puede/.test(ev)) falla(G, AE, 0, "(ramp) estadoVuelta solo le dice algo al equipo del negocio con «Hoy y pedidos» (no depende de quién la llama)");
  }
  if (pa && !/rampDeNegocio\(negocio, \{ negocio \}\)\.then\(\(L\) => L\.filter\(\(x\) => RAMP_VIVAS\.has\(x\.estado\)\)\)/.test(pa)) falla(G, PA, 0, "(ramp) el panel solo cuenta las constancias vivas (alcohol_ramp_de también trae las retiradas)");
  // (8) Sin emoji.
  for (const f of [SUB, VER, L, E, AR, "apps/web/app/admin/ColasRamp.tsx", RB]) if (existsSync(f) && /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(readFileSync(f, "utf8"))) falla(G, f, 0, "(ramp) sin emoji");
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const fs = await import("node:fs");
  const fallos = [];
  const falla = (g, f, l, msg) => fallos.push(`[${g}] ${f}${l ? ":" + l : ""} — ${msg}`);
  const sinComent = (f) => fs.readFileSync(f, "utf8").replace(/\/\*(?=["'`])/g, "/_").replace(/\/\*[\s\S]*?\*\//g, (x) => x.replace(/[^\n]/g, " ")).replace(/(^|[^:])\/\/.*$/gm, "$1");
  alcoholRamp({ readFileSync: fs.readFileSync, existsSync: fs.existsSync, falla, sinComent });
  if (fallos.length) { console.error(`\n✗ ${fallos.length} fallo(s) de guardianes:\n` + fallos.map((x) => "  " + x).join("\n") + "\n"); process.exit(1); }
  console.log(`✓ guardianes: ${NOMBRE} (fragmento de la constancia RAMP y la vuelta) — sin fallos`);
}
