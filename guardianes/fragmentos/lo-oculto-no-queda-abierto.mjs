// Seguridad · S-84 · Guardián loOcultoNoQuedaAbierto: un archivo está en su dirección pública mientras algo visible lo usa (permisos y datos personales: CE,
// nace con su «al revés»). Reglas:
//   - Todo tipo de dueño de media (su check) tiene su regla en archivo_se_ve (1127), y cada tipo de la cola también.
//   - Toda columna que guarda la dirección de una foto (*photo_url, logo_url, photos) está en archivo_en_uso y tiene su disparador, o está en FUERA con su porqué.
//   - conciliar: retención → filas → copia; nada sale sin su copia privada comprobada; lo que vuelve pasa por volverEnUso. Nadie más llama a volverEnUso.
//   - Quien lee una foto que otra persona ve después (pedidos, citas, reservas, guardados, mensajes, perfiles) lo hace por lib/foto-se-ve.ts (la misma condición);
//     una lectura directa está contada en DIRECTAS con su porqué.
//   - La cola: una fila por dueño que se vuelve a abrir, pedida siempre en el mismo orden, y lo que sale antes que lo que vuelve.
//   - Nadie borra en el almacén de fotos públicas fuera de los archivos permitidos.
//   - La ruta comprueba el permiso antes de entregar, nunca se guarda y no entrega lo retenido ni lo de la revisión.
//   - nginx (pruebas y producción): solo la dirección de una foto y con la cookie de sesión llega a la app, con su límite y sin guardarse.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesArchivoOculto.cjs. Prueba: archivo-oculto.
const G = "loOcultoNoQuedaAbierto";
export const NOMBRE = G;

export function loOcultoNoQuedaAbierto({ readFileSync, readdirSync, existsSync, falla, sinComent, ultimaFn, archivos }) {
  const L = "apps/web/lib", MD = "packages/db/migrations", M = `${MD}/1127_archivo_en_uso.sql`, A = `${L}/archivo-publico.ts`, H = `${L}/almacen-huerfanas.ts`, R = "apps/web/app/api/medios/fuera/[clave]/route.ts";
  for (const f of [M, A, R]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la regla de los archivos públicos");
  const no = (f, t) => falla(G, f, 0, t);
  const migs = readdirSync(MD).filter((x) => x.endsWith(".sql")).sort().map((x) => readFileSync(`${MD}/${x}`, "utf8").replace(/--[^\n]*/g, ""));
  const sql = migs.join("\n;\n"), m1127 = readFileSync(M, "utf8").replace(/--[^\n]*/g, "");
  const orden = (t, ...p) => { let i = -1; for (const x of p) { const j = t.indexOf(x, i + 1); if (j < 0) return false; i = j; } return true; };
  const fn = (f, n) => { const t = sinComent(f), i = t.search(new RegExp(`(?:async )?function ${n}\\(`)); if (i < 0) { no(f, `${n}: esa función no existe`); return ""; } return t.slice(i, t.indexOf("\n}", i)); };

  // (1) Cada tipo con su regla.
  const se = ultimaFn("archivo_se_ve"), eu = ultimaFn("archivo_en_uso"), dd = ultimaFn("archivos_del_dueno");
  // Los tipos: el check de la tabla, sus reemplazos y los que lo amplían leyendo el que había (quote_literal('…')), en las migraciones que lo nombran.
  const tipos = new Set();
  for (const x of migs) {
    if (/create table (?:if not exists )?media\s*\(/.test(x) || /media_owner_kind_check/.test(x)) {
      for (const m of x.matchAll(/owner_kind\s*(?:in\s*\(|=\s*any\s*\(\s*array\s*\[)([^)\]]*)/gi)) if (/'business'/.test(m[1])) for (const y of m[1].matchAll(/'([a-z_]+)'/g)) tipos.add(y[1]);
      if (/media_owner_kind_check/.test(x)) for (const y of x.matchAll(/quote_literal\('([a-z_]+)'\)|''([a-z_]+)''::text/g)) tipos.add(y[1] ?? y[2]);
      for (const m of x.matchAll(/'media_owner_kind_check', array\[([^\]]*)\]/g)) for (const y of m[1].matchAll(/'([a-z_]+)'/g)) tipos.add(y[1]);
    }
  }
  if (tipos.size < 21) no(M, `no pude leer los tipos de dueño de media (${tipos.size}: ${[...tipos].join(" ")})`);
  const conRegla = new Set([...se.matchAll(/when ((?:'[a-z_]+'(?:, )?)+) then/g)].flatMap((m) => [...m[1].matchAll(/'([a-z_]+)'/g)].map((y) => y[1])));
  for (const t of tipos) if (t !== "user" && !conRegla.has(t)) no(M, `el tipo de dueño «${t}» no tiene su regla en archivo_se_ve: di si se ve con la condición de la app`);
  if (!/elsif m\.owner_kind = 'user' then/.test(eu)) no(M, "archivo_en_uso: una foto «user» la deciden las columnas que la usan");
  for (const [t, re] of [["negocio", /b\.status in \('active', 'temp_closed', 'draft'\)/]]) if (!re.test(ultimaFn("archivo_negocio_se_ve"))) no(M, `${t}: su condición de «se ve» cambió`);
  for (const re of [/i\.status = 'live' and i\.removed_at is null and archivo_negocio_se_ve/, /m\.status = 'active' and m\.hidden_by_admin is null and archivo_negocio_se_ve/, /r\.status = 'visible' and archivo_negocio_se_ve/, /p\.status <> 'removed' and p\.hidden_at is null and archivo_negocio_se_ve/,
    /e\.status <> 'rejected' and e\.hidden_at is null and archivo_negocio_se_ve/, /select p\.status = 'visible' into v from com_posts/, /u\.status in \('active', 'muted', 'suspended'\)/]) if (!re.test(se)) no(M, `archivo_se_ve: falta la condición ${re.source.slice(0, 60)}`);
  if (!orden(eu, "retencion_viva(m.id) or retencion_espera(m.id) then return 'no_tocar'", "if m.rev_llave is not null then return 'no_tocar'", "d.done_at is null) then return 'no_tocar'", "if se_ve then return 'en_uso'", "return 'sobra'")) no(M, "archivo_en_uso: lo retenido, lo de la revisión y lo de la purga no se toca; después se mira si se ve");

  // (2) Cada columna con una dirección de foto: en la función y con su disparador.
  const COLUMNAS = { "users.photo_url": "users", "business_members.photo_url": "business_members", "businesses.logo_url": "businesses", "items.photos": "items" };
  const FUERA = { "subcategories.photo_url": "sin uso: la pone la semilla del catálogo, nunca una subida" };
  const cols = new Set();
  for (const m of sql.matchAll(/create table (?:if not exists )?([a-z_]+)\s*\(([\s\S]*?)\n\s*\)\s*(?:;|partition)/g)) for (const c of m[2].matchAll(/^\s*([a-z_]*photo_url|logo_url|photos)\s+text/gm)) cols.add(`${m[1]}.${c[1]}`);
  for (const m of sql.matchAll(/alter table (?:if exists )?([a-z_]+)\s([^;]*)/g)) for (const c of m[2].matchAll(/add column (?:if not exists )?([a-z_]*photo_url|logo_url|photos)\s+text/g)) cols.add(`${m[1]}.${c[1]}`);
  for (const c of Object.keys(COLUMNAS)) if (!cols.has(c)) no(M, `no encontré la columna ${c} en las migraciones (el guardián nombra las de verdad)`);
  for (const c of cols) if (!(c in COLUMNAS) && !(c in FUERA)) no(M, `${c} guarda la dirección de una foto: va en archivo_en_uso, en archivos_del_dueno y con su disparador`);
  for (const [c, t] of Object.entries(COLUMNAS)) {
    const col = c.split(".")[1];
    if (!new RegExp(`from ${t} \\w+ where \\w+\\.${col} (?:= dir|@> array\\[dir\\])`).test(eu)) no(M, `${c}: no cuenta en archivo_en_uso`);
    if (!new RegExp(`\\.${col}\\b`).test(dd)) no(M, `${c}: no está en archivos_del_dueno`);
    if (!new RegExp(`create trigger archivo_al_cambiar_u after update on ${t} for each row\\s+when \\([^;]*old\\.${col} is distinct from new\\.${col}`).test(m1127)) no(M, `${c}: cambiarla no llena la cola (su disparador)`);
  }
  for (const [t, col] of [["businesses", "status"], ["items", "status"], ["items", "removed_at"], ["business_members", "status"], ["business_members", "hidden_by_admin"], ["users", "status"], ["reviews", "status"], ["business_posts", "status"], ["business_posts", "hidden_at"], ["events", "status"], ["events", "hidden_at"], ["com_posts", "status"], ["media", "status"], ["media", "owner_id"], ["media", "rev_llave"]])
    if (!new RegExp(`create trigger archivo_al_cambiar_u after update on ${t} for each row\\s+when \\([^;]*old\\.${col} is distinct from new\\.${col}`).test(m1127)) no(M, `${t}.${col}: cambiarla no llena la cola (su disparador, solo si cambió)`);
  for (const t of ["items", "business_members", "media"]) if (!new RegExp(`create trigger archivo_al_cambiar_i after insert on ${t} for each row when \\(`).test(m1127)) no(M, `${t}: una fila nueva que usa el archivo de otra no llena la cola`);
  if (/drop trigger (?:if exists )?archivo_al_cambiar_[ui] on [a-z_]+;(?!\s*create trigger archivo_al_cambiar)/.test(sql) || /disable trigger (?:all|user|archivo_)/.test(sql.slice(sql.indexOf("archivo_al_cambiar_u")))) no(M, "un disparador de la cola se quitó o se apagó");
  if (!/raise exception/.test(ultimaFn("archivos_por_conciliar_sin_borrar")) || !/before delete on archivos_por_conciliar/.test(m1127)) no(M, "la cola no se borra (estados)");

  // (3) El único que mueve, y cómo.
  const co = fn(A, "conciliar"), pu = co.slice(co.indexOf('if (uso !== "sobra")'));
  if (!orden(co, "await candadoRetencion(c, uuid)", "for update skip locked", 'return "cambio"', "await candadoCopia(c, uuid)", "select archivo_en_uso($1)")) no(A, "conciliar: retención, filas (sin esperar) y copia, y con ellos tomados pregunta si está en uso");
  if (!orden(pu, 'if (uso !== "sobra") return "no_tocar"', "await guardarObjeto(llaveRevision(uuid), await leerObjeto(clave)", "k = await infoObjeto(copia)", 'if (m ? !misma(m, k) : k !== null && !k.bytes) return "sin_copia"', "await encolarBorde([clave, ...vars]", "await borrarObjeto(v)", "await borrarObjeto(clave)", "purgarBordeYa(borde)")) no(A, "conciliar: nada sale de su dirección sin su copia privada comprobada; después las variantes, la maestra y el borde");
  if (!/a\.bytes === b\.bytes && !!a\.etag && a\.etag === b\.etag/.test(sinComent(A))) no(A, "la copia vale si es la misma: tamaño y ETag");
  if (!orden(co, 'if (uso === "en_uso") {', "await volverEnUso(c, { id: f.id, url })", 'if (v !== "repuesta") return')) no(A, "conciliar: lo que vuelve pasa por volverEnUso, con sus bloqueos");
  if (/rev_llave\s*=/.test(sinComent(A))) no(A, "mover una foto no la marca como de la revisión (rev_llave)");
  if (!/order by q\.sentido, q\.proxima, q\.id limit 1 for update skip locked/.test(fn(A, "barrerArchivos")) || !/where id = \$1::bigint and gen = \$2::int and estado = 'pendiente'/.test(fn(A, "barrerArchivos"))) no(A, "la cola atiende primero lo que sale y no cierra lo que se volvió a pedir");
  if (!orden(co, "const ancho = vivas.some((r) => r.w == null) ? await anchoDeMaestra(m ? clave : copia) : null;", "clavesVariantes(clave, r.w ?? ancho, r.var_widths)", "...suya.filter(", "await encolarBorde([clave, ...vars]")) no(A, "conciliar: salen las variantes de todos los anchos posibles (sin ancho anotado, el de la foto) y la clave por la que preguntó el barrido");
  if (!orden(co, "await borrarObjeto(clave)", "if (!m && !k) {", "'foto.sin_original'", 'return "ya_fuera"')) no(A, "conciliar: sin maestra ni copia salen las variantes, queda anotado y la fila se cierra");
  if (!/create unique index if not exists archivos_por_conciliar_uq on archivos_por_conciliar \(tipo, dueno\);/.test(m1127) || !/on conflict \(tipo, dueno\)\s+do update set estado = 'pendiente', hecha_at = null, [^;]*gen = archivos_por_conciliar\.gen \+ 1/.test(ultimaFn("archivo_al_cambiar"))) no(M, "la cola tiene una fila por dueño: volver a pedirla la abre y sube gen");
  if (!/order by z\.tipo, z\.dueno\s+on conflict/.test(ultimaFn("archivo_al_cambiar"))) no(M, "la cola se pide siempre en el mismo orden (tipo, dueno)");
  if (!/\["archivos", async \(\) => \(await import\("\.\/archivo-publico"\)\)\.barrerArchivos\(\)\]/.test(sinComent(`${L}/barrido.ts`))) no(`${L}/barrido.ts`, "barrerArchivos no corre en el barrido");
  if (!/suya\.d === "viva" && f\?\.fam === "n" && usos\.get\(f\.maestra\) === "sobra" \? \{ d: "sale" \} : suya/.test(sinComent(H)) || !/select k, archivo_en_uso\(k\) as u from unnest/.test(sinComent(H)) || !/if \(dec\.d === "sale"\) \{ const v = await conciliar\(f!\.maestra, x\.clave\)/.test(sinComent(H))) no(H, "el barrido de huérfanas pregunta por cada archivo si está en uso, y lo que sobra sale por conciliar");
  if (!/leerMovida\(m\.url\)/.test(fn(`${L}/retencion-legal.ts`, "conservar"))) no(`${L}/retencion-legal.ts`, "conservar busca también la copia privada de una foto que ya no está en su dirección");
  if (!/leerMovida\(m\.url\)/.test(fn(`${L}/retencion-decidir.ts`, "retenerFoto"))) no(`${L}/retencion-decidir.ts`, "retenerFoto busca también la copia privada de una foto que ya no está en su dirección");
  if (!/leerMovida\(publica\)/.test(fn(`${L}/fotos-privadas.ts`, "moverAPrivada"))) no(`${L}/fotos-privadas.ts`, "moverAPrivada busca también la copia privada");
  const BORRAN = [A, H, ...["fotos-revision", "fotos-revision-copia", "fotos-variantes", "fotos-privadas", "retencion-subida", "alcohol-ramp", "repartidor-papeles", "medios", "video-archivo", "datos/purgar", "datos/exportar", "carta-foto"].map((x) => `${L}/${x}.ts`), "apps/web/app/api/medios/route.ts"];
  for (const f of archivos) {
    if (!/^apps\/web\/.*\.tsx?$/.test(f)) continue;
    const crudo = readFileSync(f, "utf8");
    if (!/borrarObjeto|volverEnUso|copiaPrivadaDe/.test(crudo)) continue;
    const t = sinComent(f);
    if (/\bborrarObjeto\(/.test(t) && !BORRAN.includes(f)) no(f, "borra en el almacén fuera de los archivos permitidos (una foto pública sale de su dirección por conciliar)");
    if (/\bvolverEnUso\(/.test(t) && f !== A && f !== `${L}/fotos-revision-copia.ts`) no(f, "una foto vuelve a su dirección solo por conciliar o devolverQuitada");
    if (/\bcopiaPrivadaDe\(/.test(t) && f !== A && f !== R) no(f, "la copia privada de una foto la entrega solo su ruta");
  }

  if (!orden(sinComent(`${L}/carta-foto.ts`), 'if (!f.clave.startsWith("privado/carta/")) return;', "await borrarObjeto(f.clave)") || (sinComent(`${L}/carta-foto.ts`).match(/borrarObjeto\(/g) ?? []).length !== 1) no(`${L}/carta-foto.ts`, "la foto de una carta se borra solo dentro de privado/carta/ (nunca una pública)");

  // (3b) Quien lee: la misma condición, o contado con su porqué.
  const FV = `${L}/foto-se-ve.ts`, fv = existsSync(FV) ? sinComent(FV) : "";
  for (const [n, re] of [["FOTO_ITEM", /archivo_se_ve\('item', /], ["FOTO_CUENTA", /archivo_se_ve\('cuenta', /], ["FOTO_PERSONA", /archivo_se_ve\('member', /], ["LOGO_NEG", /archivo_negocio_se_ve\(/], ["FOTO_NEG", /archivo_negocio_se_ve\(/], ["FOTO_EVENTO", /archivo_se_ve\('event', /]]) {
    const i = fv.indexOf(`export const ${n} =`); if (i < 0 || !re.test(fv.slice(i, fv.indexOf("export const", i + 5) < 0 ? undefined : fv.indexOf("export const", i + 5)))) no(FV, `${n}: pregunta a la base si se ve, con la misma condición que decide dónde está el archivo`);
  }
  const DIRECTAS = {
    "su propio negocio o su propia cuenta (la sigue viendo por la ruta)": { "app/(app)/acciones.ts": 1, "app/(app)/eventos/publicar/page.tsx": 1, "app/(app)/publica/acciones.ts": 2, "lib/comunidad.ts": 4, "lib/invitar.ts": 1, "lib/mi-cuenta.ts": 1, "lib/perfil.ts": 1, "lib/tabla.ts": 1, "lib/vecinos.ts": 2 },
    "el equipo de To'Latino (la ve por la ruta)": { "app/admin/acciones-colas.ts": 4, "app/admin/acciones-negocios.ts": 4, "app/admin/acciones-usuarios.ts": 1, "lib/admin-catalogo.ts": 1, "lib/admin-colas.ts": 3, "lib/admin-negocios.ts": 3, "lib/admin-usuarios.ts": 2, "lib/apelaciones.ts": 1, "lib/repartidor-admin.ts": 1 },
    "la página que alguien señala por derechos de autor: solo lo que hoy se ve en ella": { "lib/derechos.ts": 3 },
    "el panel del negocio (la ve por la ruta)": { "app/panel/Menu.tsx": 5, "app/panel/acciones-equipo.ts": 1, "app/panel/acciones-menu.ts": 3, "app/panel/acciones.ts": 8, "lib/apartados.ts": 5, "lib/autos.ts": 1, "lib/combos.ts": 1, "lib/evt-revision.ts": 3, "lib/evt.ts": 7, "lib/inmuebles.ts": 1, "lib/inventario-buscar.ts": 2, "lib/menu.ts": 1, "lib/novedades.ts": 5, "lib/oficios.ts": 1, "lib/panel.ts": 6, "lib/rentas.ts": 3, "lib/servicios.ts": 2 },
    "la consulta ya pide lo que está en vivo (negocio activo, artículo en vivo, persona que se muestra)": { "lib/autos-publico.ts": 3, "lib/buscar-platos.ts": 3, "lib/categoria.ts": 3, "lib/citas.ts": 3, "lib/directorio.ts": 2, "lib/evento-privado.ts": 1, "lib/evt-publico.ts": 1, "lib/fe-publico.ts": 2, "lib/ficha.ts": 5, "lib/fiestas-publico.ts": 2, "lib/fiestas-reservas.ts": 1, "lib/hoy.ts": 9, "lib/inmuebles-publico.ts": 3, "lib/inscripciones-publico.ts": 2, "lib/inscripciones.ts": 2, "lib/jobs.ts": 3, "lib/merc-publico.ts": 2, "lib/noche-publico.ts": 2, "lib/noche-reservas.ts": 2, "lib/oficios-publico.ts": 2, "lib/pedir.ts": 2, "lib/pro-publico.ts": 3, "lib/reclamos.ts": 2, "lib/resenas.ts": 2, "lib/reservas.ts": 1, "lib/salud-publico.ts": 3, "lib/solicitudes.ts": 6, "lib/tienda-vitrina.ts": 1, "lib/trans-publico.ts": 2, "lib/unidades-menu.ts": 2, "lib/viajes.ts": 1, "lib/visitas-inm.ts": 4, "lib/visitas.ts": 1 },
    "no la enseña: la mueve, la guarda o la cuenta": { "lib/archivo-publico.ts": 5, "lib/derechos-vuelta.ts": 1, "lib/fotos-catalogo.ts": 2, "lib/fotos-revision-copia.ts": 1, "lib/fotos-revision.ts": 3, "lib/retencion-decidir.ts": 1 },
  };
  const LEE = /\b(?:i|m|b|u|z|x|mb|bm)\.(?:photos|photo_url|logo_url)\b|\bselect (?:[a-z_, ]*)\b(?:photos|photo_url|logo_url)\b|\blogo_url as\b|\bowner_kind = '(?:business|event)'/g;
  const tope = Object.assign({}, ...Object.values(DIRECTAS));
  for (const f of archivos) {
    if (!/^apps\/web\/.*\.tsx?$/.test(f) || f === FV) continue;
    const n = (sinComent(f).match(LEE) ?? []).length, k = f.slice("apps/web/".length), t = tope[k] ?? 0;
    if (n !== t) no(f, `lee ${n} fotos directamente y van contadas ${t}: si la ve otra persona, usa lib/foto-se-ve.ts (un hueco, no una foto rota); si no hace falta, cuéntala en DIRECTAS con su porqué`);
  }

  // (4) La ruta.
  const r = sinComent(R), pe = fn(A, "permisoArchivo");
  if (!orden(r, "NOMBRE_PUBLICO.exec(", "const me = await yo();", "if (!me) return no();", "const p = await permisoArchivo(id, me.id);", "if (!p) return no();", "if (!ok) {", "const s = await staff();", 's.puede("neg", "ver") || s.puede("cont", "ver")', "if (s.cities.length && !ciudad) return no();", "if (await esSuPersona(", "if (await esSuNegocio(", "auditar(", "if (!ok) return no();", "return entregarPrivado(")) no(R, "la ruta comprueba la dirección, la sesión y el permiso (con su ciudad y su auditoría) antes de entregar");
  if ((r.match(/"cache-control": "private, no-store"/g) ?? []).length !== 2 || /"public|s-maxage/.test(r)) no(R, "ni la foto ni el 404 se guardan");
  if (!/retencion_viva\(\$1::uuid\) or exists \(select 1 from f where rev_llave is not null or retencion_viva\(f\.id\)\) as cerrada/.test(pe) || !/if \(!r\?\.hay \|\| r\.cerrada\) return null/.test(pe) || !/ok: r\.visible && \(r\.propia \|\| r\.panel\)/.test(pe)) no(A, "permisoArchivo: lo retenido y lo de la revisión no sale para nadie; una quitada, no para quien la subió ni el negocio");
  if (!/exists \(select 1 from usos x where x\.status = 'visible' and equipo_hoy_puede\(x\.negocio, \$2::uuid, array\[x\.parte\]\)\) as panel/.test(pe)) no(A, "permisoArchivo: el equipo del negocio, activo y con esa parte del panel");

  // (5) nginx, los dos.
  for (const N of ["infra/pruebas/nginx-pruebas.conf", "infra/produccion/nginx-produccion.conf"]) {
    const t = readFileSync(N, "utf8").replace(/^\s*#.*$/gm, ""), bloque = (k) => { const i = t.indexOf(`    location ${k} {`); return i < 0 ? "" : t.slice(i, t.indexOf("\n    }", i)); };
    const mapa = /^map "\$uri\|\$http_cookie" \$tl_fuera \{ default 0; "~\^\(\?:\/medios\)\?\/n\/\[0-9a-f\]\{8\}-\[0-9a-f\]\{4\}-\[0-9a-f\]\{4\}-\[0-9a-f\]\{4\}-\[0-9a-f\]\{12\}\\\.\(\?:jpg\|w\[1-9\]\[0-9\]\{0,4\}\\\.webp\)\\\|\(\?:\.\*;\\s\*\)\?tl_s=\[\^;\\s\]" 1; \}$/m;
    if (!mapa.test(t)) no(N, "a la app llega solo la dirección de una foto (uuid) con la cookie de sesión");
    if (!/^limit_req_zone \$binary_remote_addr zone=tl_fuera:2m rate=20r\/s;$/m.test(t)) no(N, "falta el límite por conexión de tl_fuera");
    const b = bloque("@tl_fuera");
    if (!orden(b, "limit_req zone=tl_fuera burst=80 nodelay;", "if ($tl_fuera = 0) { return 404; }", "/api/medios/fuera/$1 break;", "proxy_pass ")) no(N, "@tl_fuera: su límite, el 404 sin sesión y recién entonces la app");
    if (!b.includes("proxy_hide_header Cache-Control;") || !b.includes('add_header Cache-Control "private, no-store" always;')) no(N, "@tl_fuera: nunca se guarda (tampoco el 404)");
    for (const k of ["/medios/", "@tl_maestra", "@tl_maestra_sin_webp"]) { const x = bloque(k); if (!x.includes("error_page 404 = @tl_fuera;") || !x.includes("proxy_intercept_errors on;") || (k !== "/medios/" && !x.includes("recursive_error_pages on;"))) no(N, `${k}: el 404 del almacén no llega a @tl_fuera`); }
  }
  const CK = `${L}/cuenta.ts`; if (!/export const COOKIE = "tl_s";/.test(readFileSync(CK, "utf8"))) no(CK, "la cookie de sesión cambió de nombre: nginx (tl_fuera) la busca por él");
  for (const p of ["pruebas/e2e/archivo-oculto.cjs", "pruebas/alreves/alrevesArchivoOculto.cjs"]) if (!existsSync(p)) no(p, "falta su prueba");
}
