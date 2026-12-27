// Seguridad · S-47 · Guardián videoEnSuSitio: un video está en su dirección pública (v/) mientras se ve en la página; su original vive en privado/v/ (datos
// personales y permisos: CE, nace con su «al revés»). Reglas:
//   - La subida escribe solo en privado/v/ y su respuesta no trae ninguna dirección. A v/ se escribe solo por copiarObjeto, en lib/video-archivo.ts.
//   - Se publica con la copia comprobada; publico_at después de copiar y con las filas tomadas; sale de v/ y del borde solo con el original comprobado.
//   - Nadie borra en privado/v/ (borrarObjeto lo niega) y nadie deja una fila sin el código de su original.
//   - Quien cambia lo que se ve llama a conciliar; el barrido termina lo que falte, y lo que no tiene fila no se borra.
//   - La ruta mira la sesión y el permiso antes que Range; panel y equipo usan la dirección privada, nunca la de v/ (salvo videosVivos).
//   - nginx (pruebas y producción): v/ con caché de cinco minutos.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesVideoOculto.cjs. Prueba: video-oculto.
const G = "videoEnSuSitio";
export const NOMBRE = G;

export function videoEnSuSitio({ readFileSync, existsSync, falla, sinComent, ultimaFn, archivos }) {
  const W = "apps/web", A = `${W}/lib/video-archivo.ts`, M = "packages/db/migrations/1128_video_en_su_sitio.sql", S = `${W}/app/api/negocio/video/route.ts`, R = `${W}/app/api/medios/video/[id]/[archivo]/route.ts`,
    MD = `${W}/lib/medios.ts`, V = `${W}/lib/video-negocio.ts`;
  for (const f of [A, M, S, R, MD, V]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la regla de los videos");
  const no = (f, t) => falla(G, f, 0, t);
  const orden = (t, ...p) => { let i = -1; for (const x of p) { const j = t.indexOf(x, i + 1); if (j < 0) return false; i = j; } return true; };
  const fn = (f, n) => { const t = sinComent(f), i = t.search(new RegExp(`(?:async )?function ${n}\\(`)); if (i < 0) { no(f, `${n}: esa función no existe`); return ""; } return t.slice(i, t.indexOf("\n}", i)); };

  // (1) La subida.
  const s = sinComent(S);
  if (!/cv = claveOriginal\(id, "mp4"\), cp = claveOriginal\(id, "jpg"\);/.test(s) || !/export const claveOriginal = [^\n]*`\$\{ORIGINAL_VIDEO\}\$\{uuid\}\.\$\{ext\}`/.test(sinComent(A)) || !/export const ORIGINAL_VIDEO = "privado\/v\/";/.test(readFileSync(MD, "utf8"))) no(S, "la subida guarda el video y su portada solo en privado/v/ (claveOriginal)");
  const resp = s.slice(s.indexOf("NextResponse.json({ ok: true"));
  if (/\bsrc\b|\bposter\b|urlPublica|\/medios\//.test(resp)) no(S, "la respuesta de la subida no trae ninguna dirección");
  if (!/huella: true/.test(s) || !/sha_origen, sha_mp4, sha_portada, privado_at\)/.test(s)) no(S, "la subida guarda las tres huellas y que su original ya está en su sitio");

  // (2) Poner y sacar.
  const u = fn(A, "unaVuelta"), a = sinComent(A);
  if (!orden(u, "pg_try_advisory_xact_lock", "await asegurarOriginal(uuid, url, F)", "if (F.some((f) => f.se)) {", "copia_publica_at = now()", 'await copiar(claveOriginal(uuid, "jpg"), cp, TIPO.jpg)', 'await copiar(claveOriginal(uuid, "mp4"), cv, TIPO.mp4)', 'return nada("sin_copia")', "await tomarFilas(c, url)", "set publico_at = now()")) no(A, "poner: candado, original, se anota, copia comprobada, filas tomadas y recién entonces publico_at");
  const sa = u.slice(u.lastIndexOf("for (const e of EXTS)")), gu = fn(A, "guardarAntesDeSacar");
  if (!orden(u, "F = await tomarFilas(c, url);", "if (F.some((f) => f.se)) return", "for (const e of EXTS)") || !orden(gu, "if (!p?.bytes) return true;", "if (!o?.bytes) return copiar(pub, priv, TIPO[e]);", "await misma(priv, pub, o, p)", "=== huella", "return !!x && copiar(pub, `${ORIGINAL_VIDEO}${uuid}.${x.slice(0, 16)}.${e}`") || !orden(sa, "await guardarAntesDeSacar(uuid, e, F[0]?.[e] ?? null)", 'return nada("sin_copia")', 'const borde = await encolarBorde([cv, cp], "ocultar");', "await borrarObjeto(cv);", "await borrarObjeto(cp);", "purgarBordeYa(borde);", "await c.query(SACAR")) no(A, "sacar: con las filas tomadas, ninguna se ve y cada archivo queda guardado en lo privado; después el archivo, el borde y la fila");
  if (!/ia\.bytes !== ib\.bytes\) return false;\s*if \(ia\.etag && ia\.etag === ib\.etag\) return true;/.test(a) || !/return !!x && x === y;/.test(a) || !/await copiarObjeto\(de, a, tipo\);\s*return misma\(/.test(a)) no(A, "la copia vale si es la misma: tamaño y ETag, o el sha de las dos");
  if (!/order by id for update/.test(fn(A, "tomarFilas"))) no(A, "tomarFilas: las filas por id, con candado");

  // (3) Nadie borra el original, y a v/ no escribe ni borra nadie más.
  if (!/if \(esOriginalVideo\(clave\)\) \{[^}]*return "retenida"; \} await pedir\("DELETE"/.test(fn(MD, "borrarObjeto").replace(/\s+/g, " "))) no(MD, "borrarObjeto no toca privado/v/");
  for (const f of archivos) {
    if (!/^apps\/web\/.*\.tsx?$/.test(f)) continue;
    const crudo = readFileSync(f, "utf8");
    if (!/copiarObjeto|ORIGINAL_VIDEO|claveOriginal|["'`]v\/|privado\/v\/|delete from business_videos/.test(crudo)) continue;
    const t = sinComent(f);
    if (/\bcopiarObjeto\(/.test(t) && f !== A && f !== MD) no(f, "copiar dentro del almacén (poner un video en su dirección) es solo de lib/video-archivo.ts");
    if (/(?:guardarObjeto|guardarArchivo|borrarObjeto)\(\s*[`"']\/?v\//.test(t)) no(f, "escribe o borra en v/ por su cuenta: lo público de un video lo pone y lo saca lib/video-archivo.ts");
    if (/borrarObjeto\([^\n]*(?:ORIGINAL_VIDEO|claveOriginal|privado\/v\/)/.test(t)) no(f, "borra el original de un video");
    if (/delete from business_videos/.test(t)) no(f, "la fila de un video no se borra (estados)");
  }

  // (4) Quien cambia lo que se ve, y el barrido.
  const LLAMAN = [[`${W}/app/admin/acciones-colas.ts`, "decidirVideo", /conciliarYa\(video\)/], [`${W}/app/admin/acciones-colas.ts`, "decidirNuevo", /conciliarNegocio\(nuevo\)/], [`${W}/app/panel/acciones.ts`, "videoQuitar", /conciliarYa\(\.\.\.n\)/],
    [`${W}/app/admin/acciones-negocios.ts`, "cambiarEstado", /if \(r\.ok\) await \(await import\("@\/lib\/video-archivo"\)\)\.conciliarNegocio\(id\)/], [`${W}/app/admin/acciones-negocios.ts`, "restaurar", /if \(r\.ok\) await \(await import\("@\/lib\/video-archivo"\)\)\.conciliarNegocio\(id\)/],
    [`${W}/app/admin/acciones-negocios.ts`, "videoOcultar", /conciliarYa\(String\(video\)\)/], [`${W}/lib/suscripcion.ts`, "plan", /conciliarPronto\(negocio\)/], [`${W}/lib/negocio-cambios.ts`, "aplicarFusion", /conciliarPronto\(d\.id\)/]];
  for (const [f, n, re] of LLAMAN) if (!re.test(fn(f, n))) no(f, `${n}: cambia lo que se ve y no llama a conciliar el video`);
  // Ocultar y restaurar: las dos con su permiso y su motivo obligatorio (hacer(), sin «sinMotivo») y su renglón en la auditoría con ese motivo.
  const AN = `${W}/app/admin/acciones-negocios.ts`, vo = fn(AN, "videoOcultar"), au = [...vo.matchAll(/([^\n]*)await auditar\(c, \{([^\n]*)/g)];
  if (!/const res = await hacer\(id, "retirar", motivo, async \(c, s, b, m\) => \{/.test(vo) || /\}, ocultar \?[^\n]*, true\);/.test(vo) || !/if \(!m && !sinMotivo\) return \{ error:/.test(fn(AN, "entrar"))) no(AN, "videoOcultar: ocultar y restaurar piden motivo, las dos (hacer con el motivo, sin saltárselo)");
  if (au.length !== 1 || au[0][1].trim() !== "" || !/action: ocultar \? "negocio\.video\.ocultar" : "negocio\.video\.restaurar"/.test(au[0][2]) || !/reason: m \}\);/.test(au[0][2])) no(AN, "videoOcultar: ocultar y restaurar dejan su renglón en la auditoría, las dos, con el motivo");
  if (!/\["videos", async \(\) => \(await import\("\.\/video-archivo"\)\)\.barrerVideos\(\)\]/.test(sinComent(`${W}/lib/barrido.ts`))) no(`${W}/lib/barrido.ts`, "barrerVideos no corre en el barrido");
  if (!/not video_se_ve\(v\.id\)/.test(ultimaFn("videos_por_conciliar")) || !/v\.privado_at is null/.test(ultimaFn("videos_por_conciliar"))) no(M, "videos_por_conciliar: lo que no se ve y sigue puesto, lo que falta poner y lo que no tiene original");
  const ra = fn(A, "revisarAlmacen");
  if (!/insert into video_sin_explicar/.test(ra) || /borrarObjeto/.test(ra) || !/>= MARGEN_MS/.test(ra)) no(A, "la revisión del almacén anota lo que no tiene fila y no borra nada");

  // (5) La ruta.
  const r = sinComent(R), g = r.slice(r.indexOf("export async function GET"));
  if (!orden(g, "await videoGuardado(id)", "if (!v) return no();", 'v.duenoLoVe && !!(await accesoPanel(v.negocio, "page"))', "if (!ok) {", "await staff()", 's.puede("neg", "ver") || colasVisibles(s).includes("medios")', "if (s.cities.length && !s.cities.includes(v.ciudad)) return no();", "if (await esSuPersona(db(), s.id, v.subio)) return no();", "if (await esSuNegocio(db(), s.id, v.negocio)) return no();", "anotarVista(", "if (!ok) return no();", "return entregarPorPartes(req,")) no(R, "la ruta comprueba el permiso (ciudad, su persona, su negocio) antes de entregar, y queda en la auditoría");
  if (/headers\.get\(/.test(r)) no(R, "la ruta no mira Range ni otra cabecera antes que el permiso");
  if ((r.match(/"cache-control": "private, no-store"/g) ?? []).length !== 2) no(R, "ni el video ni el 404 se guardan");
  if (!/v\.status in \('revision', 'aprobado', 'oculto'\)/.test(fn(A, "videoGuardado")) || !/duenoLoVe: v\.status !== "oculto"/.test(fn(A, "videoGuardado"))) no(A, "videoGuardado: en revisión y aprobado; el oculto, solo el equipo; lo demás, nadie");
  const v = sinComent(V), fuera = v.replace(/export async function videosVivos[\s\S]*?\n\}\n/, "");
  if (/\bposter_url\b|\bv?\.?url\b as src/.test(fuera)) no(V, "la dirección pública de un video la da solo videosVivos (el panel y el equipo usan la privada)");

  // (6) nginx, los dos.
  for (const N of ["infra/pruebas/nginx-pruebas.conf", "infra/produccion/nginx-produccion.conf"]) {
    const t = readFileSync(N, "utf8").replace(/^\s*#.*$/gm, ""), i = t.indexOf("    location /medios/v/ {"), b = i < 0 ? "" : t.slice(i, t.indexOf("\n    }", i));
    if (!/proxy_pass http:\/\/[^\s;]+:3902\/v\/;/.test(b) || !b.includes("proxy_hide_header Cache-Control;") || !/max-age=300/.test(b) || /immutable|31536000/.test(b)) no(N, "/medios/v/: un video público con caché de cinco minutos");
  }
  if (!/v\/\[0-9a-f\]\{8\}/.test(readFileSync(M, "utf8").replace(/--[^\n]*/g, ""))) no(M, "edge_purges admite las direcciones de v/");
  for (const p of ["pruebas/e2e/video-oculto.cjs", "pruebas/alreves/alrevesVideoOculto.cjs"]) if (!existsSync(p)) no(p, "falta su prueba");
}
