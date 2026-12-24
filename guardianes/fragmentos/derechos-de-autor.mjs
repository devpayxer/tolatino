/* 24 dic (carril Confianza, pieza 2; docs/diseno/plan/carril-confianza.md §2 y sus ajustes) · derechosDeAutor · El aviso de derechos de autor toca datos personales y permisos. Afirma:
   (1) los datos de quien firma: dmca_private con RLS forzada; solo lib/derechos.ts la toca; todo lo que entra va por cifrar(); el correo a quien avisó va «privado» y la base no deja
       guardar uno de tpl «dmca» en claro; la lista de Colas y los avisos no los llevan;
   (2) el formulario: mismo origen, el campo trampa antes que nada, los topes por conexión, por correo y global, y un solo texto para lo que no se reconoce; confirmar es un botón;
   (3) decidir: por abrirDmca (de quién es el caso, también quien avisó), la marca antes de ocultar, se comprueba que ya no se ve antes de cerrar, y solo un Admin cierra por reincidencia;
   (4) la marca de retención: el disparador está en las nueve tablas (y en la purga de una foto y en las apelaciones), y TODA función de la app que vuelve a mostrar algo de esas
       tablas pregunta por ella; solo derechos-vuelta.ts la suelta;
   (5) los plazos los pone la base, entre 10 y 14 días hábiles, y el barrido corre. Al revés: pruebas/alreves/alrevesDerechosAutor.cjs. Lo que pasa: pruebas/e2e/derechos-autor.cjs. */
export const NOMBRE = "derechosDeAutor";
export function derechosDeAutor({ readFileSync, readdirSync, falla, sinComent, codigo }) {
  const G = NOMBRE, L = "apps/web/lib", DE = `${L}/derechos.ts`, AC = "apps/web/app/admin/acciones-colas.ts", DM = "packages/db/migrations";
  const u = (t) => t.replace(/\s+/g, " "), trozo = (f, n) => { const t = sinComent(f), i = t.search(new RegExp(`(async )?function ${n}\\(`)); if (i < 0) { falla(G, f, 0, `no encontré ${n}`); return ""; } const j = t.slice(i + 10).search(/\n(export )?(async )?function |\nexport const /); return u(t.slice(i, j < 0 ? undefined : i + 10 + j)); };
  const orden = (f, t, P, m) => { let k = -1; for (const p of P) { const i = t.indexOf(p, k + 1); if (i < 0) return falla(G, f, 0, `${m} (falta o está antes: «${p.slice(0, 60)}»)`); k = i; } };
  const migs = readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort().map((x) => [x, u(readFileSync(`${DM}/${x}`, "utf8").replace(/--.*$/gm, ""))]), todo = migs.map((x) => x[1]).join(" ");
  // (1)
  for (const s of ["alter table dmca_private enable row level security;", "alter table dmca_private force row level security;", "create policy acceso on dmca_private to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));"]) if (!todo.includes(s)) falla(G, DM, 0, "dmca_private no tiene su RLS (solo el equipo y el sistema)");
  if (!todo.includes("check (tpl <> 'dmca' or (to_email = 'privado@tolatino.invalid' and html = '' and text_body = ''")) falla(G, DM, 0, "la base deja guardar en claro un correo de derechos de autor");
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && f !== DE && /\bdmca_private\b/.test(sinComent(f))) falla(G, f, 0, "los datos de quien firma se tocan fuera de lib/derechos.ts");
  const de = u(sinComent(DE)), ins = [...de.matchAll(/insert into dmca_private [^;]*;/g)].map((x) => x[0]);
  if (ins.length !== 2 || ins.some((x) => (x.match(/cifrar\(/g) ?? []).length !== 2)) falla(G, DE, 0, "los datos de quien firma entran sin cifrar");
  if (!/tpl: "dmca"[^;]*privado: true/.test(trozo(DE, "escribirA"))) falla(G, DE, 0, "un correo con datos de quien firma no va privado");
  if (/datosDe\(|name_enc|dmca_private/.test(trozo(DE, "avisarDuenos")) || /dmca_private|name_enc|email_hash/.test(u(sinComent(`${L}/admin-colas.ts`)))) falla(G, DE, 0, "la lista de Colas o un aviso lleva datos de quien firma");
  // (2)
  const ac = u(sinComent("apps/web/app/(app)/dmca/acciones.ts"));
  if ((ac.match(/if \(!\(await mismoOrigen\(\)\)\) return FUERA;/g) ?? []).length !== 2 || !ac.includes("conexion: await conexionLink()")) falla(G, "apps/web/app/(app)/dmca/acciones.ts", 0, "el formulario no exige el mismo origen o no pasa la conexión a los topes");
  orden(DE, trozo(DE, "mandarAviso"), ["p.web.trim()", '"dmca_intentos"', "await revisar(", '"dmca_ip_hora"', '"dmca_ip_dia"', "pg_advisory_xact_lock", "x.mio >= TOPES_DMCA.correoDia", "guardar(c, l", "n.n >= TOPES_DMCA.dia", "alEquipo(", "sinAcuse: true", "escribirA("], "el aviso no pasa por la trampa y los topes antes de guardar");
  if ((de.match(/no lleva a algo que se vea/g) ?? []).length !== 1) falla(G, DE, 0, "lo oculto, lo privado y lo inexistente no contestan lo mismo");
  if (/confirmarAviso|confirmar\(/.test(sinComent("apps/web/app/(app)/dmca/confirmar/page.tsx"))) falla(G, "apps/web/app/(app)/dmca/confirmar/page.tsx", 0, "abrir el enlace confirma el correo: tiene que ser el botón");
  // (3)
  orden(AC, trozo(AC, "abrirDmca"), ["await abrir(c, s, id)", "partesDelCaso(c, s.id, q.id)", "esSuPersona(c, s.id, ...k.cuentas)", "D.esQuienAviso(c, s.id, av)", "D.deSusCiudades(c, s.cities, av)"], "un caso de derechos de autor lo decide alguien que es parte");
  orden(AC, trozo(AC, "decidirDmca"), ["set held = true", "pubOcultar(t, true, razon)", "await V.seVe(c, y.kind as CosaD, y.target_id!)", "set status = 'accepted'", "await cerrar(c, x.q, s, \"aceptar\", m)"], "aceptar no va en orden: la marca, ocultar, comprobar que ya no se ve y cerrar");
  if (!trozo(AC, "decidirReincide").includes('if (!s || s.role !== "admin") return')) falla(G, AC, 0, "cerrar por reincidencia no es solo de un Admin");
  if (/aplicarSancion|cambiarEstado/.test(de)) falla(G, DE, 0, "una cuenta se cierra sola por reincidencia");
  // Las dos revisiones de esta pieza (24 dic): quién ve los datos, a qué correo salen, y qué se comprueba en cada camino.
  const CO = `${L}/admin-colas.ts`, AR = "apps/web/app/admin/acciones-derechos.ts", co = u(sinComent(CO));
  if (!co.includes("const ajeno = !suyoP && !suyoN && !pk.desconocido && !parte && !otraCiudad;") || !co.includes('q.status === "open" && ajeno ? await Dc.datosDmca(s.id, q.subject_kind, q.subject_id, base.puedeDecidir) : null') || !trozo(DE, "avisosAceptados").includes("esParte(db(), s.id, x.id)")) falla(G, CO, 0, "quien es parte de un aviso, o de otra ciudad, recibe los datos de la otra parte");
  if (!trozo(DE, "esParte").includes("esQuienAviso(c, staff, aviso)") || !trozo(DE, "esQuienAviso").includes("sus_cuentas(cuenta_que_queda($1::uuid))")) falla(G, DE, 0, "quien mandó el aviso no cuenta como parte");
  if (!/datos: datos \? await datosDe\(/.test(de) || !/datosContra: k && datos \? await datosDe\(/.test(de)) falla(G, DE, 0, "con solo ver la cola se reciben los datos de quien firma");
  orden(AC, trozo(AC, "decidirContra"), ["from dmca_counters where id = (select entero_o_nulo(subject_id)", 'abrirDmca(c, s, id, "dmca_counter", E2); if', "await D.correoSirve(c, k.aviso)", "update dmca_counters set status", "escribirAlAviso("], "los datos de quien contesta salen a un correo sin confirmar, o los candados no van en orden");
  if (!trozo(DE, "correoSirve").includes("email_confirmed_at is not null or source <> 'formulario'")) falla(G, DE, 0, "los datos de quien contesta salen a un correo sin confirmar, o los candados no van en orden");
  orden(AR, trozo(AR, "levantarDerechos"), ["from dmca_counters k join", "from dmca_notices where number", "D.deSusCiudades(c, s.cities, n.id)", "D.esQuienAviso(c, s.id, n.id)", "esSuPersona(c, s.id, ...P.map(", "esSuNegocio(c, s.id, ...P.map(", "update dmca_counters set status = 'closed'"], "levantar o cerrar un aviso no comprueba lo mismo que decidirlo");
  for (const [f, n] of [[AC, "senalarDmca"], [AC, "decidirDmca"], [AC, "decidirContra"]]) if (!trozo(f, n).includes("abrirDmca(c, s, id,")) falla(G, f, 0, `${n} no pasa por abrirDmca (de quién es y de qué ciudad)`);
  if (!/c\.business_id as negocio from com_comments c/.test(de) || !de.includes('lado: x.negocio ? "negocio" : "persona", quien: x.quien, negocio: x.negocio')) falla(G, DE, 0, "un comentario hecho como negocio no cuenta como del negocio");
  if (!trozo(DE, "buzon").includes('split("+")[0]') || !de.includes("huella(`dmca:${buzon(c)}`)")) falla(G, DE, 0, "el tope por correo se salta con +etiqueta");
  for (const f of [DE, `${L}/correo/index.ts`]) if (/note_enc|op_private/.test(sinComent(f))) falla(G, f, 0, "los avisos o el correo tocan datos cifrados de otra pieza");
  if (!sinComent(`${L}/correo/index.ts`).includes('[id, pv ? /^(\\d{3}|sin_llave)\\b/.exec(r.error)?.[1] ?? "red" : r.error]')) falla(G, `${L}/correo/index.ts`, 0, "de un correo privado que falla se guarda el texto del proveedor");
  // Oculto por un aviso, o por otra causa.
  const VU = `${L}/derechos-vuelta.ts`, rep = trozo(VU, "reponer");
  if (!/if \(await retenidoPor\(c, x\.kind, x\.target_id\)\) return false;/.test(rep) || (rep.match(/(hidden_reason|removed_note) ~ \$2/g) ?? []).length !== 9 || /(hidden_reason|removed_note) = \$2/.test(rep)) falla(G, VU, 0, "al soltar un aviso vuelve algo oculto por otra causa, o no vuelve lo que ocultaba otro aviso ya levantado");
  if (!trozo(VU, "volverAMostrar").includes("if (await reponer(c, x)) vuelven.push(x.id);") || !trozo(DE, "avisarVuelta").includes('avisarDuenos(aviso, "visible", n.vuelven)')) falla(G, VU, 0, "se dice «se ve otra vez» de algo que sigue oculto");
  let ocultan = 0;
  for (const f of codigo) if (/^apps\/web\/(lib|app\/admin)\/.*\.ts$/.test(f)) for (const x of sinComent(f).split(/\n(?=(?:export )?(?:async )?function )/)) if (/Ya está ocult[ao]\./.test(x) && /=== !{0,2}\w*(ocultar|e\.hidden_at)/.test(x)) { ocultan++; if (!/ocultar && \(await soloPorAviso\(c, "/.test(x)) falla(G, f, 0, `${/function (\w+)/.exec(x)?.[1] ?? "?"} no deja ocultar por otra causa algo que ya oculta un aviso`); }
  if (ocultan < 10) falla(G, L, 0, `esperaba 10 o más acciones que ocultan; vi ${ocultan}: ¿se leyó bien?`);
  if (!trozo(`${L}/derechos-retencion.ts`, "noVuelve").includes("derechos_queda_por_aviso($1, $2)")) falla(G, `${L}/derechos-retencion.ts`, 0, "la otra causa resuelta a favor no se anota: al soltar el aviso seguiría oculto");
  // La reincidencia cuenta cosas, y cerrar un negocio va entero en una transacción y sin nada en curso.
  if (!todo.includes("select count(distinct (i.kind, i.target_id))::int from dmca_items i") || !todo.includes("k.id = i.counter_id and k.status in ('received', 'sent'))")) falla(G, DM, 0, "la reincidencia cuenta avisos en vez de cosas, o cuenta lo que tiene una respuesta pendiente");
  orden(AC, trozo(AC, "decidirReincide"), ["const r = await tx(", "esSuNegocio(c, s.id, q.subject_id)", "enCurso(c, q.subject_id)", "if (curso.length) return", "set status = 'closed'", "await cerrar(c, q, s, accion, m)"], "cerrar un negocio por reincidencia no va en orden (lo que tiene en curso, cerrarlo y decidir el caso, en una transacción)");
  if (!trozo(AC, "decidirDmca").includes("V.soltarNoAceptado(c, x.n.id)")) falla(G, AC, 0, "un aviso que no procede deja oculto lo que se alcanzó a ocultar");
  // (4)
  const TABLAS = ["com_posts", "com_comments", "post_comments", "reviews", "media", "business_posts", "job_postings", "events", "items"];
  for (const t of TABLAS) if (!new RegExp(`\\('${t}', '[a-z_]+', \\$q\\$new\\.`).test(todo)) falla(G, DM, 0, `${t} no tiene el disparador de la retención`);
  if (!todo.includes("before update on %I for each row when (%s) execute function derechos_retencion(%L, %L)") || !todo.includes("create trigger derechos_no_purgar before update on media") || !todo.includes("create trigger derechos_no_apela before insert on appeals")) falla(G, DM, 0, "la retención no frena mostrar, purgar o apelar");
  if (/drop trigger (if exists )?derechos_\w+ on (?!%I|media; create|appeals; create)/.test(todo) || /disable trigger derechos_/.test(todo)) falla(G, DM, 0, "una migración quita el disparador de la retención");
  // Por clases: cualquier función de la app que devuelve a la vista una fila de esas tablas pregunta por la marca.
  const MUESTRA = [/update (com_posts|com_comments|media|reviews|post_comments|\$\{tabla\}) set status = 'visible'(?!, deleted_at = null)/, /update events set hidden_at = null/, /update (business_posts|job_postings) set hidden_at = null/, /update items set status = 'live'/, /status = \$2, hidden_by = \$3/, /set status = \$2, hidden_reason = \$3/, /update post_comments set status = \$2/, /set hidden_at = \$3, hidden_reason/, /update items set status = \$3, hidden_reason/];
  // Pregunta ANTES de mostrar (noVuelve, retenidoPor) o cada consulta que muestra lleva la marca en su propio «where».
  const pregunta = (x) => { const Q = [...x.matchAll(/`[^`]*`/g)].filter((q) => MUESTRA.some((r) => r.test(q[0]))), k = x.search(/noVuelve\(|retenidoPor\(/); return Q.length ? Q.every((q) => q[0].includes("derechos_retenido(") || (k >= 0 && k < q.index)) : k >= 0; };
  let vistos = 0;
  for (const f of codigo) {
    if (!/^apps\/web\/(lib|app\/admin)\/.*\.ts$/.test(f) || f === `${L}/derechos-vuelta.ts`) continue;
    const t = sinComent(f), F = t.split(/\n(?=(?:export )?(?:async )?function )/);
    for (const x of F) if (MUESTRA.some((r) => r.test(x))) { vistos++; if (!pregunta(x)) falla(G, f, 0, `${/function (\w+)/.exec(x)?.[1] ?? "?"} vuelve a mostrar algo sin preguntar si lo retiene un aviso de derechos de autor`); }
  }
  if (vistos < 14) falla(G, L, 0, `esperaba 14 o más sitios que vuelven a mostrar; vi ${vistos}: ¿se leyó bien?`);
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && f !== `${L}/derechos-vuelta.ts` && /update dmca_items[^`]*held = false/.test(sinComent(f))) falla(G, f, 0, "la marca se suelta fuera de derechos-vuelta.ts");
  if (!trozo(`${L}/datos/purgar.ts`, "purgarVencidas").includes("and not derechos_retiene_cuenta(u.id)")) falla(G, `${L}/datos/purgar.ts`, 0, "la purga borra algo que guarda un aviso con el caso abierto");
  // (5)
  if (!todo.includes("mn := least(14, greatest(10, cfg_int('dmca_volver_min_dias'))); mx := least(14, greatest(mn, cfg_int('dmca_volver_max_dias')));") || !todo.includes("new.until_on := derechos_mas_habiles(hoy, mx);") || !todo.includes("(hoy < old.from_on or old.lawsuit_at is not null)")) falla(G, DM, 0, "la base no cuida los plazos (10 a 14 días hábiles, y nada con demanda)");
  if (!/\["derechos", async \(\) => \(await import\("\.\/derechos"\)\)\.barrerDerechos\(\)\]/.test(sinComent(`${L}/barrido.ts`))) falla(G, `${L}/barrido.ts`, 0, "nadie corre los plazos de los avisos");
}
