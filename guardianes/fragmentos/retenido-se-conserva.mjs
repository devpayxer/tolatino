// Seguridad · S-47 · Guardián retenidoSeConserva: lo retenido por protección de menores se conserva aparte y nadie más que un Admin lo ve (permisos y datos
// personales: CE, nace con su «al revés»). Reglas:
//   - La fila entra sola con el veredicto (disparador de photo_reviews); la tabla es del sistema y de un Admin; nada se borra; levantar vacía los datos.
//   - Su copia aparte tiene un solo prefijo, que borrarObjeto y guardarObjeto rechazan por el nombre, y una sola salida: la levantó un Admin.
//   - Nada la publica: los caminos de vuelta la miran bajo el candado, y un disparador de media lo respalda. Ni se vacía sin su copia aparte.
//   - Las rutas de fotos contestan su 404 de siempre; la suya es solo del Admin, con el renglón de auditoría antes de entregar.
//   - Quien la subió lee el mismo texto que en cualquier foto rechazada, y su apelación espera el caso del Admin.
//   - El respaldo la guarda en su propia copia cifrada, sin caducidad.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesRetenido.cjs. Prueba: retenido-se-conserva.
const G = "retenidoSeConserva";
export const NOMBRE = G;

export function retenidoSeConserva({ readFileSync, existsSync, falla, sinComent, ultimaFn, archivos }) {
  const W = "apps/web", L = `${W}/lib`, M = "packages/db/migrations/1123_retencion_legal.sql", RL = `${L}/retencion-legal.ts`, RD = `${L}/retencion-decidir.ts`, RUTA = `${W}/app/api/medios/legal/[id]/route.ts`,
    RESP = "infra/comun/respaldos/respaldar.sh", ACC = `${W}/app/admin/acciones-colas.ts`;
  for (const f of [M, RL, RD, RUTA, RESP, ACC]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la regla de lo retenido");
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
    if (/\b(?:guardarCopiaAparte|borrarCopiaAparte)\b/.test(t) && f !== med && f !== RL) no(f, "la copia aparte la escribe y la saca solo lib/retencion-legal.ts");
    if (/\bcopiaAparte\(/.test(t) && ![med, RD, RUTA].includes(f)) no(f, "la llave de la copia aparte la usan solo su ruta y quien decide el caso");
    if (/privado\/legal/.test(t) && f !== med) no(f, "el prefijo de lo conservado aparte vive solo en lib/medios.ts");
  }
  if ((sinComent(RL).match(/borrarCopiaAparte\(/g) ?? []).length !== 1 || !antes(fn(RL, "sacarCopiaLevantada"), "estado = 'levantada' and copia_fuera_at is null for update", "borrarCopiaAparte(")) no(RL, "la copia aparte sale solo si un Admin levantó su retención, con su fila tomada");
  if (!antes(fn(RL, "conservar"), "await guardarCopiaAparte(", "retencion_anotar_copia(")) no(RL, "conservar: primero la copia y después se anota");

  // (3) Las vías que retienen la conservan antes de confirmar, y nada la publica.
  const FR = `${L}/fotos-revision.ts`, FC = `${L}/fotos-revision-copia.ts`;
  if (!/if \(rechazada && r\.d\.motivo === "menores"\) await conservar\(c, r\.id, \{ datos: x\.datos \}\);\s*\}\);/.test(fn(FR, "guardarNoPublicada"))) no(FR, "guardarNoPublicada: la copia aparte, dentro de la transacción");
  if (!/if \(v\.motivo === "menores"\)[\s\S]*await conservar\(/.test(fn(FR, "aRechazada"))) no(FR, "aRechazada: la copia aparte, dentro de la transacción");
  if (!antes(fn(FR, "memoria"), 'if (await contenidoRetenido(sha, c)) return { estado: "rechazada", motivo: "menores" }', "photo_reviews")) no(FR, "memoria: un contenido retenido se rechaza siempre");
  if (!antes(fn(FR, "filaRev"), "if (bloquear) await candadoRetencion(c, id)", "from media") || !fn(FR, "filaRev").includes("not retencion_de_foto(id)")) no(FR, "filaRev: toma el candado y no devuelve lo retenido");
  if (!antes(fn(FR, "aVisible"), "if (await fotoRetenida(f.id, c)) throw", "guardarObjeto(")) no(FR, "aVisible: lo retenido no se escribe en lo público");
  if (!antes(fn(FC, "prepararVuelta"), 'if (await fotoRetenida(f.id, c)) return "rechazada"', "guardarObjeto(") || !antes(fn(FC, "devolverQuitada"), "await candadoRetencion(c, x.id)", "for update")) no(FC, "lo retenido no vuelve (bajo su candado, antes de escribir)");

  // (4) Lo que lee quien la subió.
  if (!/export const motivoVisible = [^;]*\(m === "menores" \? "reglas" : m\)/.test(sinComent(`${L}/fotos-decision.ts`)) || !/MOTIVO_TEXTO\[motivoVisible\(/.test(fn(`${L}/fotos-decision.ts`, "mensajeSubida"))) no(`${L}/fotos-decision.ts`, "la respuesta de la subida lleva el texto de cualquier foto rechazada");
  if (/MOTIVO_TEXTO\[(?!motivoVisible\()/.test(sinComent(FR))) no(FR, "un texto para quien la subió pasa por motivoVisible");
  const ap = sinComent(`${L}/apelaciones.ts`);
  if (!/!ap && !cerrada && Date/.test(ap) || !/fotoRetenida\(a\.tid, c\)/.test(fn(`${L}/apelaciones.ts`, "decidirApelacion"))) no(`${L}/apelaciones.ts`, "lo retenido no se apela y su apelación espera el caso del Admin");

  // (5) Las rutas de fotos.
  const R = { [`${W}/app/api/medios/privada/[id]/route.ts`]: "fotoRetenida(id)", [`${W}/app/api/medios/revision/[id]/route.ts`]: "not retencion_viva(id)", [`${W}/app/api/mensajes/foto/[id]/route.ts`]: "fotoRetenida(id)", [`${W}/app/api/ayuda/foto/[id]/route.ts`]: "fotoRetenida(id)",
    [`${W}/app/api/entrega/foto/[id]/route.ts`]: "fotoRetenida(id)", [`${W}/app/api/mandao/foto/route.ts`]: "fotoRetenida(llave)", [`${W}/app/envio/[token]/foto/route.ts`]: "fotoRetenida(llave)", [`${L}/disputas.ts`]: "not retencion_viva(m.id)" };
  for (const [f, x] of Object.entries(R)) { if (!existsSync(f)) { no(f, "el guardián nombra una ruta que no está"); continue; } if (!sinComent(f).includes(x)) no(f, "lo retenido no se entrega por aquí"); }
  const ru = sinComent(RUTA);
  if (!/if \(!s \|\| s\.role !== "admin"\) return no\(\);/.test(ru) || !/await staff\(\)/.test(ru)) no(RUTA, "solo un Admin con sus dos pasos");
  if (!/const ver = \(\) => tx\(\(c\) => auditar\(c, \{ actor: s\.id, action: "fotos\.caso\.ver"/.test(ru) || !/entregarPrivado\(req, \[[^\n]*\], cab, no, ver\)/.test(ru)) no(RUTA, "el renglón de auditoría va antes de entregar");
  if (/max-age|public/.test(ru) || (ru.match(/private, no-store/g) ?? []).length < 2) no(RUTA, "nunca se guarda en una caché");

  // (6) El equipo.
  if (!antes(fn(ACC, "decidirRetencion"), 's.role !== "admin"', "tx(") || !fn(ACC, "retenerPorMenores").includes("await esSuPersona(") || !fn(ACC, "abrirCaso").includes("casoSoloAdmin(s, q.subject_kind)") || !fn(ACC, "puedeTrabajar").includes("<> 'retencion_legal' or m.role = 'admin'")) no(ACC, "el caso lo ve, lo toma y lo decide solo un Admin; nadie retiene lo de su persona");
  const ac = sinComent(`${L}/admin-colas.ts`);
  if ((ac.match(/\$\{LEGAL\(\d\)\}/g) ?? []).length !== 4 || !/casoSoloAdmin\(s, q\.subject_kind\)\) return null/.test(ac)) no(`${L}/admin-colas.ts`, "la lista, las cuentas y el caso lo enseñan solo a un Admin");

  // (7) El respaldo.
  const re = readFileSync(RESP, "utf8").replace(/^\s*#.*$/gm, "");
  if (!/--exclude "\/privado\/legal\/\*\*"/.test(re) || !/s3 >\/tmp\/tl-fotos\.log 2>&1 && conservado /.test(re)) no(RESP, "lo conservado aparte va en su propia copia, fuera de la general");
  if (!/age -r "\$pub"/.test(re) || !/where estado = 'levantada'/.test(re) || (re.match(/deletefile "R:\$L\//g) ?? []).length !== 1) no(RESP, "su copia va cifrada, sin caducidad, y sale solo si se levantó");
}
