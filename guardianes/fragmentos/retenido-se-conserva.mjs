// Seguridad · S-47 · Guardián retenidoSeConserva: lo retenido por protección de menores se conserva aparte y nadie más que un Admin lo ve (permisos y datos
// personales: CE, nace con su «al revés»). Reglas:
//   - La fila entra sola con el veredicto (disparador de photo_reviews); la tabla es del sistema y de un Admin; nada se borra; levantar vacía los datos.
//   - Su copia aparte tiene un solo prefijo, que borrarObjeto y guardarObjeto rechazan por el nombre, y una sola salida: la levantó un Admin.
//   - Nada la publica: los caminos de vuelta la miran bajo el candado, y un disparador de media lo respalda. Ni se vacía sin su copia aparte.
//   - Las rutas de fotos contestan su 404 de siempre; la suya es solo del Admin, con el renglón de auditoría antes de entregar.
//   - Una foto rechazada no se sirve ni se pinta a quien la subió, en ningún lado: ve cuándo y dónde la subió (lib/foto-propia.ts).
//   - Quien la subió lee el mismo texto que en cualquier foto rechazada; su apelación se recibe como las demás y espera el caso del Admin.
//   - Toda subida de una foto pasa por su huella; quien publica o aprueba contesta un rechazo, nunca un error.
//   - Retener lee los bytes antes de esperar a la purga de la cuenta. La copia y los datos van cifrados con su propia llave y versión.
//   - Un video de presentación, igual (lib/retencion-video.ts, 1129): se retienen todas las filas con cualquiera de sus huellas y lo guardado al lado, con su copia
//     antes de confirmar y siempre por partes; la base no lo deja volver; al levantarlo vuelve a revisión; resubirlo contesta lo de un archivo cualquiera.
//   - El respaldo la guarda tal cual (ya cifrada), sin caducidad, comparada por tamaño y huella; cada día se abre una.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesRetenido.cjs. Pruebas: retenido-se-conserva y video-retenido.
const G = "retenidoSeConserva";
export const NOMBRE = G;

export function retenidoSeConserva({ readFileSync, existsSync, falla, sinComent, ultimaFn, archivos }) {
  const W = "apps/web", L = `${W}/lib`, M = "packages/db/migrations/1123_retencion_legal.sql", RL = `${L}/retencion-legal.ts`, RD = `${L}/retencion-decidir.ts`, RUTA = `${W}/app/api/medios/legal/[id]/route.ts`,
    RESP = "infra/comun/respaldos/respaldar.sh", REST = "infra/comun/respaldos/restaurar-prueba.sh", ABRE = "infra/comun/respaldos/abrir-conservado.mjs", RS = `${L}/retencion-subida.ts`, AP = `${L}/apelaciones.ts`, ACC = `${W}/app/admin/acciones-colas.ts`;
  for (const f of [M, RL, RD, RS, RUTA, RESP, REST, ABRE, ACC]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la regla de lo retenido");
  const no = (f, t) => falla(G, f, 0, t), sql = readFileSync(M, "utf8").replace(/--.*$/gm, "");
  const fn = (f, n) => { const t = sinComent(f), i = t.search(new RegExp(`(?:async )?function ${n}(?:<\\w+>)?\\(`)); if (i < 0) { no(f, `${n}: esa función no existe (el guardián nombra la de verdad)`); return ""; } return t.slice(i, t.indexOf("\n}", i)); };
  const antes = (t, a, b) => t.includes(a) && t.includes(b) && t.indexOf(a) < t.indexOf(b);

  // (1) La base.
  if (!/create trigger retencion_al_rechazar after insert on photo_reviews for each row\s+when \(new\.decision = 'rechazar' and new\.motivo = 'menores'\)/.test(sql) || !/insert into retencion_legal/.test(ultimaFn("retencion_al_rechazar"))) no(M, "todo veredicto «rechazar · menores» abre su retención (disparador de photo_reviews)");
  if (!/perform retencion_candado\(/.test(ultimaFn("retencion_al_rechazar"))) no(M, "retencion_al_rechazar: toma el candado de su contenido");
  if (!/tg_op = 'DELETE' then raise exception/.test(ultimaFn("retencion_legal_guardia")) || !/before update or delete on retencion_legal/.test(sql)) no(M, "retencion_legal: nada se borra");
  for (const n of ["retencion_confirmar", "retencion_levantar"]) if (!ultimaFn(n).includes(`perform retencion_exigir_admin(p_staff, '${n}')`)) no(M, `${n}: solo un Admin`);
  if (!/s\.role = 'admin' and s\.status = 'active'/.test(ultimaFn("retencion_exigir_admin")) || !/s\.role = 'admin' and s\.status = 'active'/.test(ultimaFn("acceso_es_admin"))) no(M, "un Admin es uno activo de staff_members");
  if (!/datos_cifrados = null/.test(ultimaFn("retencion_levantar"))) no(M, "levantar vacía los datos guardados");
  if (!/create trigger media_retenida_no_vuelve_u before update on media for each row\s+when \(new\.status = 'visible' and old\.status is distinct from 'visible'\)/.test(sql) || !/create trigger media_retenida_no_vuelve_i before insert on media/.test(sql) || !/raise exception/.test(ultimaFn("media_retenida_no_vuelve"))) no(M, "una foto retenida no pasa a visible (disparador de media)");
  if (!/if retencion_espera\(old\.id\) then return null/.test(ultimaFn("media_retenida_purga"))) no(M, "una foto retenida no se vacía sin su copia aparte");
  if (!fn(`${L}/datos/purgar.ts`, "fotosDe").includes("not retencion_espera(x.id)") || !sinComent(`${L}/datos/purgar.ts`).includes("datosAntesDePurgar(c, cuenta)")) no(`${L}/datos/purgar.ts`, "la purga salta lo que espera su copia (fotosDe) y guarda antes los datos");

  // (2) El almacén: un prefijo, una entrada y una salida.
  const med = `${L}/medios.ts`, bo = fn(med, "borrarObjeto");
  if (!antes(bo, "if (esCopiaAparte(clave))", 'pedir("DELETE"') || !/return "retenida"/.test(bo) || /throw/.test(bo)) no(med, "borrarObjeto rechaza lo conservado aparte por el nombre, antes de pedir nada y sin lanzar");
  if (!antes(fn(med, "guardarObjeto"), "if (esCopiaAparte(clave)) throw", "pedir(")) no(med, "guardarObjeto no escribe sobre lo conservado aparte");
  if (!/filter\(\(p\) => !esCopiaAparte\(p\)\)/.test(sinComent(`${L}/almacen-huerfanas.ts`))) no(`${L}/almacen-huerfanas.ts`, "el barrido de huérfanas no recorre lo conservado aparte");
  for (const f of archivos) {
    if (!/^apps\/web\/.*\.tsx?$/.test(f)) continue;
    const crudo = readFileSync(f, "utf8");
    if (!/CopiaAparte|copiaAparte|privado\/legal/.test(crudo)) continue;
    const t = sinComent(f);
    if (/\b(?:guardarCopiaAparte\w*|borrarCopiaAparte)\b/.test(t) && f !== med && f !== RL) no(f, "la copia aparte la escribe y la saca solo lib/retencion-legal.ts");
    if (/\bcopiaAparte\(/.test(t) && ![med, RD, RL, RUTA].includes(f)) no(f, "la llave de la copia aparte la usan solo su ruta, su barrido y quien decide el caso");
    if (/privado\/legal/.test(t) && f !== med) no(f, "el prefijo de lo conservado aparte vive solo en lib/medios.ts");
  }
  if ((sinComent(RL).match(/borrarCopiaAparte\(/g) ?? []).length !== 1 || !antes(fn(RL, "sacarCopiaLevantada"), "estado = 'levantada' and copia_fuera_at is null for update", "borrarCopiaAparte(")) no(RL, "la copia aparte sale solo si un Admin levantó su retención, con su fila tomada");
  if (!antes(fn(RL, "conservar"), "await guardarCopiaAparte(r.id, cifrarAparte(datos, r.id))", "retencion_anotar_copia(")) no(RL, "conservar: primero la copia, cifrada, y después se anota");
  if (!fn(RL, "datosDe").includes("cifrarAparte(") || !fn(RL, "abrirCopia").includes("huella(d) === sha ? d : null")) no(RL, "los datos de la cuenta van cifrados y una copia solo vale si es la de su huella");
  const CI = `${L}/cifrado.ts`, ci = sinComent(CI), MISMA = /Buffer\.from\("tl:conservado:v1"\), Buffer\.from\("S-47"\), 32\)/;
  if (!MISMA.test(ci) || !MISMA.test(sinComent(ABRE)) || !/const v = Buffer\.from\(\[APARTE_VERSION\]\)/.test(fn(CI, "cifrarAparte")) || !fn(CI, "descifrarAparte").includes("llaveAparte(b[0]!)")) no(CI, "lo conservado se cifra con su propia llave derivada y lleva su versión al principio (y abrir-conservado.mjs lo abre igual)");
  const ba = fn(RL, "barrerRetenciones");
  if (!/\["retencion_legal", async \(\) => \(await import\("\.\/retencion-legal"\)\)\.barrerRetenciones\(\)\]/.test(sinComent(`${L}/barrido.ts`))) no(`${L}/barrido.ts`, "barrerRetenciones no corre en el barrido");
  if (!antes(ba, "abrirCopia(await leerObjeto(copiaAparte(x.id))", "retencion_anotar_vista(") || !/if \(F\) await B\.uno\("copias", async \(\) => \{ throw/.test(ba) || !/B\.fin\(\)/.test(ba)) no(RL, "barrerRetenciones abre cada copia y deja la tarea fallida si una falta o no es la misma");
  if (/B\.uno\(`[^`]*\$\{x\./.test(ba)) no(RL, "el registro no nombra ninguna foto ni retención");

  // (3) Las vías que retienen la conservan antes de confirmar, y nada la publica.
  const FR = `${L}/fotos-revision.ts`, FC = `${L}/fotos-revision-copia.ts`;
  if (!/if \(rechazada && r\.d\.motivo === "menores"\) await conservar\(c, r\.id, \{ datos: x\.datos \}\);\s*\}\);/.test(fn(FR, "guardarNoPublicada"))) no(FR, "guardarNoPublicada: la copia aparte, dentro de la transacción");
  if (!/if \(v\.motivo === "menores"\)[\s\S]*await conservar\(c as PoolClient, x\.id, \{ datos \}\)/.test(fn(FR, "aRechazada")) || !/if \(motivo === "menores" && [^\n]*purged_at is not null[\s\S]*await conservar\(c, f\.id, \{ datos \}\)/.test(fn(FR, "revisarRetenida"))) no(FR, "aRechazada: la copia aparte, dentro de la transacción");
  if (!antes(fn(FR, "memoria"), 'if (await contenidoRetenido(sha, c)) return { estado: "rechazada", motivo: "menores" }', "photo_reviews")) no(FR, "memoria: un contenido retenido se rechaza siempre");
  if (!antes(fn(FR, "filaRev"), "if (bloquear) await candadoRetencion(c, id)", "from media") || !fn(FR, "filaRev").includes("not retencion_de_foto(id)")) no(FR, "filaRev: toma el candado y no devuelve lo retenido");
  if (!antes(fn(FR, "aVisible"), "if (await fotoRetenida(f.id, c)) throw", "guardarObjeto(")) no(FR, "aVisible: lo retenido no se escribe en lo público");
  if (!antes(fn(FC, "prepararVuelta"), 'if (await fotoRetenida(f.id, c)) return "rechazada"', "guardarObjeto(") || !antes(fn(FC, "devolverQuitada"), "await candadoRetencion(c, x.id)", "for update")) no(FC, "lo retenido no vuelve (bajo su candado, antes de escribir)");

  if (!antes(fn(FR, "copiaDeRetenida"), "await candadoCopia(c, uuid)", "guardarObjeto(llave, datos")) no(FR, "copiaDeRetenida escribe bajo el candado de la copia");
  const rf = fn(RD, "retenerFoto");
  if (!antes(rf, "await bytesDe([m.rev, llaveDeUrl(m.url)])", "`purga:${u}`") || !antes(rf, "`purga:${u}`", "for update") || !rf.includes("await conservar(c, f.id, { datos: datos ?? undefined, exigir: !retencion })") || !rf.includes("s.sha256 = $2::text")) no(RD, "retenerFoto lee los bytes, espera a la purga de cada cuenta y conserva (exigir) cada foto con esa huella");

  // (4) Lo que lee quien la subió.
  if (!/(?:export )?const GRAVES: readonly string\[\] = \["desnudez", "violencia", "menores"\];\s*export const motivoVisible = [^;]*\(m !== null && GRAVES\.includes\(m\) \? "reglas" : m\)/.test(sinComent(`${L}/fotos-decision.ts`)) || !/MOTIVO_TEXTO\[motivoVisible\(/.test(fn(`${L}/fotos-decision.ts`, "mensajeSubida"))) no(`${L}/fotos-decision.ts`, "la respuesta de la subida lleva el texto de cualquier foto rechazada");
  if (/MOTIVO_TEXTO\[(?!motivoVisible\()/.test(sinComent(FR))) no(FR, "un texto para quien la subió pasa por motivoVisible");
  if (/MOTIVO_TEXTO\[(?!motivoVisible\(|real as MotivoRechazo\] : null;)/.test(sinComent(AP))) no(AP, "un texto para quien la subió pasa por motivoVisible");
  if (!/if \(tabla === "media" && typeof o\.rev_motivo === "string"\) \{\s*o\.rev_motivo = motivoVisible\(o\.rev_motivo\);\s*if \(o\.status === "removed" && [^\n]*o\.removed_note = `No se publicó: \$\{MOTIVO_TEXTO\[o\.rev_motivo as MotivoRechazo\]\.es\}\.`;/.test(sinComent(`${L}/datos/exportar.ts`))) no(`${L}/datos/exportar.ts`, "Mis datos dice el motivo que ve en la pantalla");
  const ap = sinComent(AP), fi = ap.slice(ap.indexOf("const FILAS"), ap.indexOf("const QUE_FOTO")).replace(/^\s*--.*$/gm, "");
  if (!/puedeApelar: !ap && Date\.now\(\) </.test(ap) || !/vence, *fotoRev|vence,\s/.test(ap) || /retencion_\w+/.test(fi)) no(AP, "su aviso y su plazo son los de cualquier foto rechazada");
  // (4b) Una rechazada no se sirve ni se pinta a quien la subió.
  const FP = `${L}/foto-propia.ts`, REV = `${W}/app/api/medios/revision/[id]/route.ts`, MOD = `${W}/app/(app)/cuenta/moderacion/Moderacion.tsx`, AV = `${W}/app/AvisoFoto.tsx`, VISOR = "/api/medios/revision/";
  for (const f of [FP, REV, MOD, AV]) if (!existsSync(f)) return no(f, "falta un archivo de lo que ve quien subió una foto rechazada");
  if (!sinComent(FP).includes("`(${m}.status = 'review' and not retencion_viva(${m}.id) and (${ultimaDecision(`${m}.sha256`, \"decision\")}) is distinct from 'rechazar')`")) no(FP, "seVe: quien la subió la ve solo mientras sigue en revisión y su contenido no se rechazó");
  if (/m\.url\b/.test(fi) || fi.split(VISOR).length !== 2 || !fi.includes(`case when m.rev_llave is not null and \${seVe("m")} then '${VISOR}' || m.id end`)) no(AP, "FILAS: la única foto que lleva un aviso es la que sigue en revisión (seVe)");
  const rv = sinComent(REV);
  if (!rv.includes('${seVe("media")} as propia from media') || !/let ok = me\.id === m\.subio;\s*if \(ok && !m\.propia\) return no\(\);\s*if \(!ok\) \{/.test(rv) || (rv.match(/me\.id === m\.subio/g) ?? []).length !== 1) no(REV, "una rechazada contesta a quien la subió el mismo 404 (no), antes de mirar nada más");
  if (!antes(rv, "if (await esSuPersona(db(), s.id, m.subio)) return no();", "colasVisibles(s)")) no(REV, "el equipo no abre la de su persona");
  const mo = sinComent(MOD);
  if ((mo.match(/\ba\.foto\b/g) ?? []).length !== 2 || !/if \(fr && fr\.estado !== "rechazada"\) B\.push\([^\n]*ph: a\.foto\b/.test(mo) || !/a\.fotoRev\?\.estado === "rechazada" \? \{ ic: "image" \} : \{ ph: a\.foto,/.test(mo)) no(MOD, "una rechazada se pinta sin su imagen (el ícono, cuándo y dónde)");
  if (!/\{a\.id && rev \? <span aria-hidden/.test(sinComent(AV))) no(AV, "la hoja de una rechazada no lleva su imagen");
  // El visor y la llave de revisión, en lista cerrada: quien los nombre de nuevo se mira aquí (los de admin son del equipo).
  const NOMBRAN = [REV, AP, AV, `${L}/admin-colas.ts`], LLAVE = [REV, `${W}/app/admin/acciones-colas.ts`, `${W}/app/admin/acciones-confianza.ts`];
  for (const f of archivos) {
    if (!/^apps\/web\/(?:app|lib)\/.*\.tsx?$/.test(f) || !/medios\/revision|rev_llave/.test(readFileSync(f, "utf8"))) continue;
    const t = sinComent(f);
    if (/medios\/revision/.test(t) && !NOMBRAN.includes(f)) no(f, "la dirección de una foto en revisión sale solo de donde se sabe quién la ve");
    if (f.startsWith(`${W}/app/`) && /\brev_llave\b/.test(t) && !LLAVE.includes(f)) no(f, "la llave de revisión no se lee desde otra ruta ni pantalla");
  }
  if (!/fotoRetenida\(a\.tid, c\)/.test(fn(AP, "decidirApelacion"))) no(AP, "la apelación de lo retenido la decide el Admin en su caso");
  if (!/create trigger retencion_su_cola before insert on queue_items/.test(sql) || !/retencion_de_foto\([^\n]*then return null/.test(ultimaFn("retencion_su_cola")) || !/create trigger retencion_al_apelar after insert on appeals/.test(sql) || !/insert into queue_items/.test(ultimaFn("retencion_al_apelar"))) no(M, "la apelación de lo retenido no sale en la cola general: abre el caso del Admin");
  if (!antes(fn(ACC, "decidirRetencion"), "await cerrar(", "await L.seguirApelaciones(")) no(ACC, "al decidir el caso, las apelaciones que quedan siguen su curso");

  // (5) Las rutas de fotos.
  // La lista es la de almacenPrivadoSinQuinientos (run.mjs, RUTAS): una ruta nueva que sirva del almacén queda obligada aquí también.
  const SIN = {
    [RUTA]: "la suya: sus reglas, abajo",
    [`${W}/app/api/datos/archivo/[id]/route.ts`]: "la exportación de datos: no es una foto",
    [`${W}/app/api/repartidor/documento/[id]/route.ts`]: "un papel del repartidor: sin fila en media; su subida pasa por la huella (8)",
    [`${W}/app/api/alcohol/ramp/[id]/route.ts`]: "una constancia: sin fila en media; su subida pasa por la huella (8)",
  };
  const run = readFileSync("guardianes/run.mjs", "utf8"), ir = run.indexOf("almacenPrivadoSinQuinientos() {"), bl = run.slice(run.indexOf("const RUTAS = {", ir), run.indexOf("};", run.indexOf("const RUTAS = {", ir)));
  const rutas = [...bl.matchAll(/"(apps\/web\/app\/[^"]+route\.ts)": "\w+"/g)].map((x) => x[1]);
  if (ir < 0 || rutas.length < 12) no("guardianes/run.mjs", "no se pudo leer RUTAS de almacenPrivadoSinQuinientos");
  for (const f of Object.keys(SIN)) if (!rutas.includes(f)) no(f, "la excepción nombra una ruta que ya no está en RUTAS");
  for (const f of rutas) {
    if (SIN[f] || !existsSync(f)) continue;
    const x = sinComent(f), sale = x.indexOf("return entregarPrivado("), mira = x.search(/if \(await fotoRetenida\([\w.]+\)\) return no\(\);/), cons = x.search(/and not retencion_viva\(id\)`, \[id\]\)\)\.rows\[0\];\s*if \(!m\) return no\(\);/);
    if (sale < 0 || !((mira >= 0 && mira < sale) || (cons >= 0 && cons < sale))) no(f, "lo retenido no se entrega por aquí: la comprobación va antes de entregar y contesta el 404 de siempre");
  }
  if (!sinComent(`${L}/disputas.ts`).includes("not retencion_viva(m.id)")) no(`${L}/disputas.ts`, "lo retenido no va como prueba");
  const ru = sinComent(RUTA);
  if (!/if \(!s \|\| s\.role !== "admin"\) return no\(\);/.test(ru) || !/await staff\(\)/.test(ru)) no(RUTA, "solo un Admin con sus dos pasos");
  if (!/const ver = \(\) => tx\(\(c\) => auditar\(c, \{ actor: s\.id, action: "fotos\.caso\.ver"/.test(ru) || !/entregarPrivado\(req, \[[^\n]*\], cab, no, ver\)/.test(ru)) no(RUTA, "el renglón de auditoría va antes de entregar");
  if (!antes(ru, "if (!ok) return no();", "return entregarPrivado(") || !antes(ru, "if (await esSuPersona(db(), s.id, ...r.cuentas)) return no();", "return entregarPrivado(") || !/o\.quien_subio[\s\S]*o\.sha256 = r\.sha256[\s\S]*r\.copiada_at is not null/.test(fn(RD, "copiaDelCaso"))) no(RUTA, "solo con su copia hecha, y nunca si una de las cuentas que la subieron es de su persona");
  if (!ru.includes("abrir: (b) => abrirCopia(b, id, r.sha)") || !antes(fn(`${L}/entrega-privada.ts`, "entregarAbierto"), "if (!claro) return null;", "await alEntregar()")) no(RUTA, "se abre y se compara con su huella antes de contestar");
  if (/max-age|public/.test(ru) || (ru.match(/private, no-store/g) ?? []).length < 2) no(RUTA, "nunca se guarda en una caché");

  // (6) El equipo.
  if (!antes(fn(ACC, "decidirRetencion"), 's.role !== "admin"', "tx(") || !fn(ACC, "retenerPorMenores").includes("await esSuPersona(") || !fn(ACC, "abrirCaso").includes("casoSoloAdmin(s, q.subject_kind)") || !fn(ACC, "puedeTrabajar").includes("<> 'retencion_legal' or m.role = 'admin'")) no(ACC, "el caso lo ve, lo toma y lo decide solo un Admin; nadie retiene lo de su persona");
  if (!fn(ACC, "equipoDeCola").includes("(q.subject_kind <> 'retencion_legal' or m.role = 'admin')")) no(ACC, "equipoDeCola: el caso se le ofrece solo a un Admin");
  if (!/\(q\.subject_kind <> 'retencion_legal' or \$4::boolean\)/.test(fn(ACC, "tomarSiguiente")) || !/s\.role === "admin"\]/.test(fn(ACC, "tomarSiguiente"))) no(ACC, "tomarSiguiente: el caso le toca solo a un Admin");
  if (!/action: "fotos\.caso\.abrir", targetKind: "media", targetId: null, city: q\.city_id, after: null \}/.test(fn(ACC, "retenerPorMenores"))) no(ACC, "la auditoría de retener no dice qué foto ni por qué (queda en el caso)");
  for (const [f, k] of [["admin-analitica", 2], ["admin-confianza", 1], ["reporte-diario", 1]]) if ((sinComent(`${L}/${f}.ts`).match(/q\.subject_kind <> 'retencion_legal'/g) ?? []).length !== k) no(`${L}/${f}.ts`, "las cuentas de las colas no incluyen el caso del Admin");
  if (!/not \(a\.target_kind = 'media' and retencion_de_foto\(/.test(sinComent(`${L}/admin-confianza.ts`))) no(`${L}/admin-confianza.ts`, "la lista de apelaciones del equipo no incluye las que esperan al Admin");
  const ac = sinComent(`${L}/admin-colas.ts`);
  if ((ac.match(/\$\{LEGAL\(\d\)\}/g) ?? []).length !== 4 || !/casoSoloAdmin\(s, q\.subject_kind\)\) return null/.test(ac)) no(`${L}/admin-colas.ts`, "la lista, las cuentas y el caso lo enseñan solo a un Admin");

  // (7) El respaldo.
  const re = readFileSync(RESP, "utf8").replace(/^\s*#.*$/gm, "");
  if (!/--exclude "\/privado\/legal\/\*\*"/.test(re) || !/s3 >\/tmp\/tl-fotos\.log 2>&1 && conservado /.test(re)) no(RESP, "lo conservado aparte va en su propia copia, fuera de la general");
  if (!/copyto "G:medios\/privado\/legal\/\$id" "R:\$LEGAL\/\$id"/.test(re) || !/\[ "\$v" -gt 15 \]/.test(re) || !/where estado = 'levantada'/.test(re) || (re.match(/deletefile "R:\$LEGAL\//g) ?? []).length !== 1) no(RESP, "su copia va ya cifrada, sin caducidad, y sale solo si se levantó");
  if (!/--format psh --hash MD5/.test(re) || !/\[ "\$\{a%;\*\}" != "\$\{b%;\*\}" \] \|\| \{[^\n]*"\$\{a##\*;\}" != "\$\{b##\*;\}"/.test(re)) no(RESP, "la que ya está se compara por tamaño y huella, no por el nombre");
  const rp = readFileSync(REST, "utf8").replace(/^\s*#.*$/gm, "");
  if (!/restaurar-prueba\.sh" --conservado/.test(re) || !/abrir-conservado\.mjs "\$\{X% \*\}" "\$\{X#\* \}"/.test(rp) || !/createHash\("sha256"\)\.update\(claro\)\.digest\("hex"\) !== sha/.test(sinComent(ABRE))) no(REST, "cada día se baja una copia del respaldo, se abre y se compara con su huella");

  // (8) Toda subida, por su huella; y quien publica o aprueba.
  for (const f of archivos) {
    if (!/^apps\/web\/(?:app|lib)\/.*\.ts$/.test(f)) continue;
    const crudo = readFileSync(f, "utf8");
    if (!/insert into media|abrirImagenSubida\(|poster_url, seconds/.test(crudo)) continue;
    const x = sinComent(f), nuevas = [...x.matchAll(/insert into media \(([^)]*)\)\s*values/g)].map((k) => k[1]);
    if (nuevas.some((k) => !/\bsha256\b/.test(k))) no(f, "una foto nueva se anota con su huella (sha256)");
    if (/export function abrirImagenSubida|export async function abrirImagenSubida/.test(x) || f === FR || f === `${L}/retencion-video.ts` /* la fila de algo ya retenido */) continue;
    if ((nuevas.length || /abrirImagenSubida\(|insert into business_videos/.test(x)) && !/\bconHuella\(|\brechazoPorHuella\(/.test(x)) no(f, "toda foto que llega pasa por su huella (lib/retencion-subida.ts)");
  }
  // La huella es la del archivo ya reescrito: con otro tamaño o calidad, la misma foto tendría otra y no se reconocería.
  for (const r of ["medios", "ayuda/foto", "mandao/foto", "mensajes/foto", "repartidor/foto", "reclamo/documento"]) { const t = sinComent(`${W}/app/api/${r}/route.ts`);
    if (!/width: 1600, height: 1600, fit: "inside", withoutEnlargement: true \}\)\s*\.jpeg\(\{ quality: 82, mozjpeg: true \}\)/.test(t) || (t.match(/quality: \d+/g) ?? []).length !== 1) no(`${W}/app/api/${r}/route.ts`, "la misma foto se reescribe igual en toda subida (1600, calidad 82): si no, su huella cambia"); }
  for (const r of ["ayuda/foto", "mandao/foto", "mensajes/foto", "repartidor/foto", "reclamo/documento"]) if (!/\} catch \{\s*return noEsFoto\(\);\s*\}/.test(sinComent(`${W}/app/api/${r}/route.ts`)) || !/return conHuella\(\{[^}]*noSePudo: noEsFoto \}/.test(sinComent(`${W}/app/api/${r}/route.ts`))) no(`${W}/app/api/${r}/route.ts`, "una sola respuesta para la foto que no se pudo subir");
  const ma = JSON.parse(readFileSync("packages/db/mapa-de-datos.json", "utf8")).archivo.media;
  for (const k of ["rev_capa", "rev_sin_c2"]) if (ma.sale.includes(k) || !ma.no[k]) no("packages/db/mapa-de-datos.json", `media.${k} no sale en Mis datos: cómo se revisó una foto es del equipo`);
  if (!/aLaVista: true/.test(sinComent(`${W}/app/api/medios/route.ts`)) || !/\bde, sinC2, aLaVista: true/.test(sinComent(`${W}/app/api/medios/route.ts`)) || !fn(RS, "rechazoPorHuella").includes("sinC2: x.sinC2 ?? true")) no(RS, "la fila lleva el destino con que se subió");
  // (8b) La que no se acepta en una ruta privada no deja nada a la vista de quien la subió: lo decide un solo sitio.
  const gn = fn(FR, "guardarNoPublicada");
  if (!gn.includes("x.callada ? null : x.userId") || !gn.includes("if (!x.callada) await avisarFoto(")) no(FR, "una callada no queda a nombre de nadie ni avisa");
  if (!fn(RS, "rechazoPorHuella").includes("callada: !x.aLaVista")) no(RS, "una subida que no se acepta no deja nada a nombre de quien la subió");
  for (const f of archivos) if (/^apps\/web\/.*\.tsx?$/.test(f) && f !== RS && f !== `${W}/app/api/medios/route.ts` && /\baLaVista\b/.test(sinComent(f)) && /\brechazoPorHuella\b|\bconHuella\b|retencion-subida/.test(sinComent(f))) no(f, "aLaVista es solo de la subida que rechaza con su aviso");
  if (!sinComent(FR).includes("m.owner_kind = 'user' and m.uploaded_by is null)) as v`")) no(FR, "una callada no cuenta en la confianza");
  if (!sinComent(RD).includes("&& !f.callada &&")) no(RD, "una callada no se publica ni avisa al levantarla");
  if (!/if \(await rechazoPorHuella\([^\n]*\) return noEsVideo\(\);/.test(sinComent(`${W}/app/api/negocio/video/route.ts`))) no(`${W}/app/api/negocio/video/route.ts`, "una sola respuesta para el video que no se pudo subir");
  const rg = fn(RS, "rechazoGrave");
  if (!antes(rg, 'if (await contenidoRetenido(sha)) return "menores";', "ultimaDecision(") || !rg.includes("= 'rechazar'`") || !rg.includes("GRAVES.includes(x)")) no(RS, "no se acepta lo retenido ni lo que la última decisión rechazó por un motivo grave");
  const cr = fn(RS, "rechazoPorHuella");
  if (!antes(cr, "await rechazoGrave(sha)", "await guardarNoPublicada(") || !fn(RS, "conHuella").includes("esFotoRetenida(e) ? await no()") || !fn(RS, "conHuella").includes("(await rechazoPorHuella(x)) ? x.noSePudo() : null")) no(RS, "un contenido retenido se rechaza y queda retenido, también si se retuvo entre medias");
  for (const [f, k] of [[ACC, 1], [`${W}/app/admin/acciones-confianza.ts`, 2], [`${W}/app/admin/acciones-negocios.ts`, 1], [`${L}/moderacion.ts`, 1]]) if ((sinComent(f).match(/\.quedoRetenida\(/g) ?? []).length !== k) no(f, "quien publica o aprueba contesta un rechazo si ese contenido está retenido");

  // (9) Los videos de presentación (1129).
  const MV = "packages/db/migrations/1129_video_retenido.sql", RV = `${L}/retencion-video.ts`, SV = `${W}/app/api/negocio/video/route.ts`, AN = `${W}/app/admin/acciones-negocios.ts`;
  for (const f of [MV, RV, SV, AN, "pruebas/e2e/video-retenido.cjs"]) if (!existsSync(f)) return no(f, "falta una pieza de la regla de los videos retenidos");
  const orden = (t, ...p) => { let i = -1; for (const x of p) { const j = t.indexOf(x, i + 1); if (j < 0) return false; i = j; } return true; };
  const sv = readFileSync(MV, "utf8").replace(/--.*$/gm, "");
  if (!/create trigger business_video_retenido_i before insert on business_videos for each row when \(new\.status in \('revision', 'aprobado', 'oculto'\)\)/.test(sv)
    || !/create trigger business_video_retenido_u before update on business_videos for each row\s+when \(\(new\.status in \('revision', 'aprobado', 'oculto'\) and old\.status is distinct from new\.status\) or \(new\.publico_at is not null and old\.publico_at is null\)\)/.test(sv)
    || !/if video_retenido\(new\.id, h\) then raise exception [^\n]*hint = 'foto_retenida'/.test(ultimaFn("business_video_retenido"))) no(MV, "un video retenido no vuelve a verse, ni a revisión, ni se publica (disparador de business_videos)");
  if (!/retencion_de_sha\(s\)/.test(ultimaFn("video_retenido")) || !/r\.huellas @> array\[p_sha\]/.test(ultimaFn("retencion_de_sha"))) no(MV, "lo retenido se reconoce por cualquiera de sus huellas");
  if (!/order by x loop perform retencion_candado\(null, s\)/.test(ultimaFn("retencion_candados"))) no(MV, "retencion_candados: siempre en el mismo orden");
  if (!/owner_kind <> 'video' or \(status = 'removed' and private and uploaded_by is null\)/.test(sv)) no(MV, "la fila de media de un video: quitada, privada y sin nadie en uploaded_by");
  if (!/old\.huellas is not null and \(new\.huellas, new\.video_antes\)/.test(ultimaFn("retencion_legal_guardia"))) no(MV, "las huellas y el estado que tenía se escriben una vez");
  const rt = fn(RV, "retenerVideo"), ra = fn(RV, "retenerArchivo");
  if (!orden(rt, "await candadosVideo(c, H)", "`purga:${u}`", '`${IGUALES} for update of v`', "await deAlLado(", "exigir: hay })", "for (const a of lado) await retenerArchivo(", "exigir: true }", "set status = 'rechazado'")) no(RV, "retenerVideo: candados, purga de cada cuenta, filas por id, y la copia de cada archivo antes de tocar el video");
  if (!/v\.sha_mp4 = any \(\$1::text\[\]\) or v\.sha_origen = any \(\$1::text\[\]\) or v\.sha_portada = any \(\$1::text\[\]\)/.test(sinComent(RV)) || !rt.includes("(IGUALES, [H, elegido])")) no(RV, "retenerVideo: todas las filas con cualquiera de las tres huellas");
  if (!orden(ra, 'motivo: "menores"', "retencion_anotar_video(", "await conservar(c, id, { archivo: o.archivo, exigir: o.exigir })")) no(RV, "retenerArchivo: su veredicto, sus huellas y su copia, en la misma transacción");
  if (!/reject_reason = \$3, motivo_codigo = case when status = 'oculto' then motivo_codigo else 'reglas' end/.test(rt) || !rt.includes("staff, MOTIVO_TEXTO.reglas.es]") || !fn(RV, "avisarVideoRetenido").includes("motivo: MOTIVO_TEXTO.reglas }")) no(RV, "el dueño lee lo de cualquier video que no cumple las reglas");
  const lz = fn(RV, "levantarVideo");
  if (!/set status = 'revision'/.test(lz) || /set status = 'aprobado'/.test(lz) || !lz.includes("!v.libre) return;") || !/insert into queue_items/.test(lz)) no(RV, "al levantarlo vuelve a la cola de revisión, nunca a su página");
  if (/leerObjeto\(|readFile\(|arrayBuffer\(/.test(sinComent(RV)) || !orden(fn(RL, "copiarVideoAparte"), "await cifrarAparteArchivo(", "await guardarCopiaAparteArchivo(") || !fn(RL, "abrirCopiaEnDisco").includes("=== sha ? claro : null") || !ba.includes("x.video ? await enCarpeta(")) no(RL, "un video se conserva, se abre y se comprueba por partes, y vale solo si es el de su huella");
  if (!antes(fn(med, "guardarArchivo"), "if (esCopiaAparte(clave)) throw", "enviarArchivo(u,")) no(med, "guardarArchivo no escribe sobre lo conservado aparte");
  if (!antes(fn(RD, "sacarDeLoPublico"), "if (!(await sacarVideoRetenido(x.id))) return false;", "retencion_anotar_fuera(") || !/throw new Error\("una dirección pública que esto no sabe sacar"\)/.test(fn(RD, "sacarDeLoPublico"))) no(RD, "no se anota «fuera» lo que no salió");
  if (!antes(ru, 'if (r.tipo !== "foto") return entregarAbiertoEnDisco(', "return entregarPrivado(") || !ru.includes("abrir: (dir) => abrirCopiaEnDisco(id, r.sha, dir) }, cab, no, ver)") || !antes(ru, "if (await esSuNegocio(db(), s.id, ...r.negocios)) return no();", "return entregarAbiertoEnDisco(")) no(RUTA, "un video: solo si no es de su negocio, abierto y comprobado antes de contestar");
  if (!orden(fn(`${L}/entrega-privada.ts`, "entregarAbiertoEnDisco"), "if (!ruta) return siFalta();", "await alEntregar();", "new Response(", "finally { await borrarCarpetaSubida(dir); }")) no(`${L}/entrega-privada.ts`, "entregarAbiertoEnDisco: comprobado, auditado y sin dejar nada en el disco");
  const su = sinComent(SV);
  if (!orden(su, "const antes = await videoNoSeAcepta(huellas);", "if (antes) return await noEntra(antes);", "const fila = await tx(", "await candadosVideo(c, huellas);", "await videoNoSeAcepta(huellas, c);", "insert into business_videos", 'if ("no" in fila) return await noEntra(fila.no, id);') || !/await retenerResubido\([^\n]*\);\s*return noEsVideo\(\);/.test(su)) no(SV, "la subida mira sus huellas antes y, con su candado, otra vez en su transacción; contesta lo de un archivo que no es un video");
  if (!fn(ACC, "abrir").includes("await esSuNegocio(c, s.id, ...k.negocios)") || !fn(ACC, "decidirRetencion").includes("await esSuNegocio(c, s.id, ...(await L.negociosDelCaso(c, q.subject_id)))")) no(ACC, "nadie retiene ni decide el video de su negocio");
  if (!fn(ACC, "decidirVideo").includes("await L.videoQuedoRetenido(e, suyo)")) no(ACC, "decidirVideo: si está retenido contesta un rechazo");
  if (!rt.includes("oculto_at = case when status = 'aprobado' then now() else oculto_at end, oculto_motivo = case when status = 'aprobado' then $3 else oculto_motivo end") || !lz.includes("oculto_por = null, oculto_at = null, oculto_motivo = null")
    || !fn(`${L}/video-negocio.ts`, "videoPanel").includes('y.status === "rechazado" && y.oculto_at ? "oculto" : y.status') || !fn(`${L}/video-negocio.ts`, "videoPanel").includes("status = 'rechazado' and (oculto_at is not null or")) no(RV, "el panel del dueño: uno publicado sale como oculto y uno ya oculto no cambia");
  if (!/negocios := negocios \|\| retencion_negocios\(uuid_o_nulo\(q\.subject_id\)\)/.test(ultimaFn("caso_partes"))) no(MV, "caso_partes: lo retenido es también de los negocios en que se subió");
  const rn = ultimaFn("retencion_negocios");
  for (const k of ["video", "business", "logo", "item", "member", "review", "post", "event", "com_post", "chat"]) if (!rn.includes(`when '${k}' then`)) no(MV, `retencion_negocios: falta de qué negocio es lo de «${k}»`);
  if (!sinComent(`${L}/admin-colas.ts`).includes("legal: suyoP || suyoN ? null : await")) no(`${L}/admin-colas.ts`, "el caso de lo retenido no dice nada a quien es de ese negocio o lo subió");
  if (!/unnest\(array_append\(coalesce\(r\.huellas, '\{\}'\), r\.sha256\)\)/.test(ultimaFn("videos_vivos_retenidos")) || /owner_kind/.test(ultimaFn("videos_vivos_retenidos"))) no(MV, "el barrido busca los videos por las huellas de todo lo retenido, también de una foto");
  if (!antes(rt, 'if (!staff && "video" in o && !(await grupoDe(c, H)).sha) return [];', "for update of v")) no(RV, "retenerVideo: el sistema vuelve a mirar, con los candados, que siga retenido");
  if (!ba.includes("copiaEntera(x.id, x.sha, dir)") || !/descifrarAparteArchivo\(cifrada, id\)\) === sha/.test(fn(RL, "copiaEntera"))) no(RL, "la revisión diaria compara la copia sin escribirla abierta");
  const vr = fn(AN, "videoRetener");
  if (/includes\(v\.status\)/.test(vr)) no(AN, "un video quitado, cambiado o rechazado también se puede retener");
  if (!orden(vr, 'await hacer(id, "retirar", motivo,', "await esSuPersona(", "await L.retenerVideo(", 'action: "fotos.caso.abrir", targetKind: "media", targetId: null, city: b.city_id, after: null }') || !fn(AN, "videoOcultar").includes("if (retenido) return")) no(AN, "retener desde su 360°: motivo obligatorio y una auditoría que no dice qué video ni por qué; lo retenido no se restaura");
}
