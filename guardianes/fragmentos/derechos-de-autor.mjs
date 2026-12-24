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
  orden(DE, trozo(DE, "mandarAviso"), ["p.web.trim()", '"dmca_intentos"', "await revisar(", '"dmca_ip_hora"', '"dmca_ip_dia"', "pg_advisory_xact_lock", "x.mio >= TOPES_DMCA.correoDia || x.todos >= TOPES_DMCA.dia", "guardar(c, l"], "el aviso no pasa por la trampa y los topes antes de guardar");
  if ((de.match(/no lleva a algo que se vea/g) ?? []).length !== 1) falla(G, DE, 0, "lo oculto, lo privado y lo inexistente no contestan lo mismo");
  if (/confirmarAviso|confirmar\(/.test(sinComent("apps/web/app/(app)/dmca/confirmar/page.tsx"))) falla(G, "apps/web/app/(app)/dmca/confirmar/page.tsx", 0, "abrir el enlace confirma el correo: tiene que ser el botón");
  // (3)
  orden(AC, trozo(AC, "abrirDmca"), ["await abrir(c, s, id)", "partesDelCaso(c, s.id, q.id)", "esSuPersona(c, s.id, ...k.cuentas)", "huella(`dmca:${yo}`)"], "un caso de derechos de autor lo decide alguien que es parte");
  orden(AC, trozo(AC, "decidirDmca"), ["set held = true", "pubOcultar(t, true, razon)", "await V.seVe(c, y.kind as CosaD, y.target_id!)", "set status = 'accepted'", "await cerrar(c, x.q, s, \"aceptar\", m)"], "aceptar no va en orden: la marca, ocultar, comprobar que ya no se ve y cerrar");
  if (!trozo(AC, "decidirReincide").includes('if (!s || s.role !== "admin") return')) falla(G, AC, 0, "cerrar por reincidencia no es solo de un Admin");
  if (/aplicarSancion|cambiarEstado/.test(de)) falla(G, DE, 0, "una cuenta se cierra sola por reincidencia");
  // (4)
  const TABLAS = ["com_posts", "com_comments", "post_comments", "reviews", "media", "business_posts", "job_postings", "events", "items"];
  for (const t of TABLAS) if (!new RegExp(`\\('${t}', '[a-z_]+', \\$q\\$new\\.`).test(todo)) falla(G, DM, 0, `${t} no tiene el disparador de la retención`);
  if (!todo.includes("before update on %I for each row when (%s) execute function derechos_retencion(%L, %L)") || !todo.includes("create trigger derechos_no_purgar before update on media") || !todo.includes("create trigger derechos_no_apela before insert on appeals")) falla(G, DM, 0, "la retención no frena mostrar, purgar o apelar");
  if (/drop trigger (if exists )?derechos_\w+ on (?!%I|media; create|appeals; create)/.test(todo) || /disable trigger derechos_/.test(todo)) falla(G, DM, 0, "una migración quita el disparador de la retención");
  // Por clases: cualquier función de la app que devuelve a la vista una fila de esas tablas pregunta por la marca.
  const MUESTRA = [/update (com_posts|com_comments|media|reviews|post_comments|\$\{tabla\}) set status = 'visible'(?!, deleted_at = null)/, /update events set hidden_at = null/, /update (business_posts|job_postings) set hidden_at = null/, /update items set status = 'live'/, /status = \$2, hidden_by = \$3/, /set status = \$2, hidden_reason = \$3/, /update post_comments set status = \$2/, /set hidden_at = \$3, hidden_reason/, /update items set status = \$3, hidden_reason/];
  let vistos = 0;
  for (const f of codigo) {
    if (!/^apps\/web\/(lib|app\/admin)\/.*\.ts$/.test(f) || f === `${L}/derechos-vuelta.ts`) continue;
    const t = sinComent(f), F = t.split(/\n(?=(?:export )?(?:async )?function )/);
    for (const x of F) if (MUESTRA.some((r) => r.test(x))) { vistos++; if (!/noVuelve\(|retenidoPor\(|derechos_retenido\(/.test(x)) falla(G, f, 0, `${/function (\w+)/.exec(x)?.[1] ?? "?"} vuelve a mostrar algo sin preguntar si lo retiene un aviso de derechos de autor`); }
  }
  if (vistos < 14) falla(G, L, 0, `esperaba 14 o más sitios que vuelven a mostrar; vi ${vistos}: ¿se leyó bien?`);
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && f !== `${L}/derechos-vuelta.ts` && /update dmca_items[^`]*held = false/.test(sinComent(f))) falla(G, f, 0, "la marca se suelta fuera de derechos-vuelta.ts");
  if (!trozo(`${L}/datos/purgar.ts`, "purgarVencidas").includes("and not derechos_retiene_cuenta(u.id)")) falla(G, `${L}/datos/purgar.ts`, 0, "la purga borra algo que guarda un aviso con el caso abierto");
  // (5)
  if (!todo.includes("mn := least(14, greatest(10, cfg_int('dmca_volver_min_dias'))); mx := least(14, greatest(mn, cfg_int('dmca_volver_max_dias')));") || !todo.includes("(hoy < old.from_on or old.lawsuit_at is not null)")) falla(G, DM, 0, "la base no cuida los plazos (10 a 14 días hábiles, y nada con demanda)");
  if (!/\["derechos", async \(\) => \(await import\("\.\/derechos"\)\)\.barrerDerechos\(\)\]/.test(sinComent(`${L}/barrido.ts`))) falla(G, `${L}/barrido.ts`, 0, "nadie corre los plazos de los avisos");
}
