// Seguridad · S-47 · Prueba al revés del guardián retenidoSeConserva (lo retenido por protección de menores se conserva aparte y lo ve solo un Admin): se
// quita cada pieza de la regla, el guardián debe fallar con SU nombre; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'retenidoSeConserva', L = 'apps/web/lib', API = 'apps/web/app/api';
const M = 'packages/db/migrations/1123_retencion_legal.sql', RL = `${L}/retencion-legal.ts`, RD = `${L}/retencion-decidir.ts`, FR = `${L}/fotos-revision.ts`, FC = `${L}/fotos-revision-copia.ts`, MED = `${L}/medios.ts`, AP = `${L}/apelaciones.ts`, LEG = `${API}/medios/legal/[id]/route.ts`,
  ACC = 'apps/web/app/admin/acciones-colas.ts', RESP = 'infra/comun/respaldos/respaldar.sh';
const VNEG = `${L}/video-negocio.ts`, MV = 'packages/db/migrations/1129_video_retenido.sql', RV = `${L}/retencion-video.ts`, SUB = `${API}/negocio/video/route.ts`, AN = 'apps/web/app/admin/acciones-negocios.ts';
const casos = [
  [G, M, "when (new.decision = 'rechazar' and new.motivo = 'menores')", "when (new.decision = 'rechazar' and new.motivo = 'otro')", 'la retención no entra sola'],
  [G, MV, "if tg_op = 'DELETE' then raise exception", "if false then raise exception", 'la tabla se puede borrar'],
  [G, M, "perform retencion_exigir_admin(p_staff, 'retencion_levantar');", '', 'levanta cualquiera del equipo'],
  [G, M, "levantada_motivo = p_motivo, datos_cifrados = null", 'levantada_motivo = p_motivo', 'levantar deja los datos'],
  [G, M, 'create trigger media_retenida_no_vuelve_u before update on media', 'create trigger media_zz before update of w on media', 'media sin su respaldo'],
  [G, M, 'if retencion_espera(old.id) then return null; end if;', '', 'se vacía sin su copia'],
  [G, `${L}/datos/purgar.ts`, 'and not retencion_espera(x.id)', '', 'la purga saca lo que espera su copia'],
  [G, `${L}/datos/purgar.ts`, 'datosAntesDePurgar(c, cuenta)', 'toString()', 'la purga no guarda antes los datos'],
  [G, MED, 'if (esCopiaAparte(clave)) { console.error', 'if (false) { console.error', 'borrarObjeto lo borra'],
  [G, MED, 'if (esCopiaAparte(clave)) throw', 'if (false) throw', 'guardarObjeto escribe encima'],
  [G, `${L}/almacen-huerfanas.ts`, '.filter((p) => !esCopiaAparte(p))', '', 'huérfanas lo recorre'],
  [G, `${L}/almacen-huerfanas.ts`, 'esCopiaAparte, listarObjetos', 'esCopiaAparte, borrarCopiaAparte, listarObjetos', 'otro archivo puede sacar la copia'],
  [G, RL, "estado = 'levantada' and copia_fuera_at is null for update", 'copia_fuera_at is null for update', 'la copia sale sin levantarse'],
  [G, FR, 'if (rechazada && r.d.motivo === "menores") await conservar(c, r.id, { datos: x.datos });', '', 'la subida no la conserva'],
  [G, FR, 'for (const x of filas) await conservar(c as PoolClient, x.id, { datos });', '', 'el barrido y la capa 3 no la conservan'],
  [G, FR, '          await conservar(c, f.id, { datos });\n', '', 'la revisión no la conserva si la cuenta se borró'],
  [G, FR, 'await candadoCopia(c, uuid);\n  const llave = llaveRevision(uuid);', 'const llave = llaveRevision(uuid);', 'su copia de revisión sin candado'],
  [G, RD, 'const datos = (await bytesDe([m.rev, llaveDeUrl(m.url)]))', 'const datos = (await bytesDe([]))', 'retener sin los bytes'],
  [G, RD, 'exigir: !retencion', 'exigir: false', 'retener sin exigir la copia'],
  [G, RD, '[`purga:${u}`]', '[u]', 'retener sin esperar a la purga'],
  [G, RD, 'union select s.id from media s where s.sha256 = $2::text', '', 'retener sin las de su huella'],
  [G, RL, 'await guardarCopiaAparte(r.id, cifrarAparte(datos, r.id))', 'await guardarCopiaAparte(r.id, datos)', 'la copia sin cifrar'],
  [G, RL, 'huella(d) === sha ? d : null', 'd ? d : null', 'una copia distinta vale'],
  [G, `${L}/cifrado.ts`, 'const v = Buffer.from([APARTE_VERSION])', 'const v = Buffer.alloc(0)', 'sin versión'],
  [G, 'infra/comun/respaldos/abrir-conservado.mjs', 'tl:conservado:v1', 'otra', 'la restauración usa otra llave'],
  [G, `${L}/barrido.ts`, '(await import("./retencion-legal")).barrerRetenciones()', 'null', 'el barrido no corre'],
  [G, RL, 'if (F) await B.uno("copias"', 'if (false) await B.uno("copias"', 'una copia que falta no avisa'],
  [G, RL, 'B.uno(`copia ${++n}`', 'B.uno(`copia ${x.m}`', 'el registro la nombra'],
  [G, FR, 'if (await contenidoRetenido(sha, c)) return', 'if (false) return', 'la memoria la deja pasar'],
  [G, FR, 'if (bloquear) await candadoRetencion(c, id);', '', 'filaRev sin candado'],
  [G, FR, ' and not retencion_de_foto(id)', '', 'filaRev la devuelve'],
  [G, FR, 'if (await fotoRetenida(f.id, c)) throw', 'if (false) throw', 'aVisible la publica'],
  [G, FC, 'if (await fotoRetenida(f.id, c)) return "rechazada";', '', 'vuelve a lo público'],
  [G, FC, 'await candadoRetencion(c, x.id);', '', 'devolverQuitada sin candado'],
  [G, `${L}/fotos-decision.ts`, 'MOTIVO_TEXTO[motivoVisible(d.motivo)]', 'MOTIVO_TEXTO[d.motivo]', 'la respuesta dice otro motivo'],
  [G, FR, 'MOTIVO_TEXTO[motivoVisible(motivo as MotivoRechazo)]', 'MOTIVO_TEXTO[motivo as MotivoRechazo]', 'el aviso dice otro motivo'],
  [G, `${L}/fotos-decision.ts`, '["desnudez", "violencia", "menores"]', '["menores"]', 'los graves dicen motivos distintos'],
  [G, AP, 'MOTIVO_TEXTO[motivoVisible(fmot as MotivoRechazo)]', 'MOTIVO_TEXTO[fmot as MotivoRechazo]', 'la pantalla dice otro motivo'],
  [G, `${L}/datos/exportar.ts`, 'o.rev_motivo = motivoVisible(o.rev_motivo)', 'o.rev_motivo = o.rev_motivo', 'Mis datos dice otro motivo'],
  [G, `${L}/retencion-subida.ts`, '? x.noSePudo() : null', '? Response.json({ ok: false }, { status: 422 }) : null', 'la subida contesta otra cosa'],
  [G, `${L}/retencion-subida.ts`, '&& GRAVES.includes(x)', '&& false', 'una rechazada grave entra por una ruta privada'],
  [G, `${L}/retencion-subida.ts`, 'sinC2: x.sinC2 ?? true', 'sinC2: true', 'la fila lleva otro destino'],
  [G, `${L}/datos/exportar.ts`, 'o.removed_note = `No se publicó: ', 'o.rev_nota = `No se publicó: ', 'Mis datos trae la nota del equipo'],
  [G, 'packages/db/mapa-de-datos.json', '"rev_at", "rev_motivo"', '"rev_at", "rev_capa", "rev_motivo"', 'Mis datos dice cómo se revisó'],
  [G, FR, 'x.callada ? null : x.userId', 'x.userId', 'queda a su nombre'],
  [G, FR, 'if (!x.callada) await avisarFoto(', 'await avisarFoto(', 'le avisa'],
  [G, `${L}/retencion-subida.ts`, 'callada: !x.aLaVista', 'callada: false', 'la puerta la deja a la vista'],
  [G, `${L}/repartidor-papeles.ts`, 'rechazoPorHuella({ datos: foto, userId }', 'rechazoPorHuella({ datos: foto, userId, aLaVista: true }', 'los papeles la dejan a la vista'],
  [G, FR, "m.owner_kind = 'user' and m.uploaded_by is null)) as v", "false)) as v", 'cuenta en la confianza'],
  [G, RD, ' && !f.callada &&', ' &&', 'al levantarla se publica'],
  [G, `${API}/negocio/video/route.ts`, 'userId: a.yo.id })) return noEsVideo();', 'userId: a.yo.id })) return err(422, "", "");', 'el video contesta otra cosa'],
  [G, AP, 'puedeApelar: !ap && Date', 'puedeApelar: !ap && !x.fm && Date', 'su aviso es distinto'],
  [G, AP, "|| coalesce(m.rev_capa, '')", "|| coalesce(m.rev_capa, '') || case when retencion_de_foto(m.id) then ':x' else '' end", 'su aviso lleva una marca'],
  [G, M, 'create trigger retencion_su_cola before insert on queue_items', 'create trigger zz before insert on queue_items', 'su apelación sale en la cola general'],
  [G, M, 'create trigger retencion_al_apelar after insert on appeals', 'create trigger zz after insert on appeals', 'su apelación no llega al Admin'],
  [G, ACC, 'await L.seguirApelaciones(', 'void (', 'sus apelaciones se quedan'],
  [G, AP, 'fotoRetenida(a.tid, c)', 'fotoRetenida("", c)', 'su apelación se decide fuera del caso'],
  ...['medios/privada/[id]', 'mensajes/foto/[id]', 'ayuda/foto/[id]', 'entrega/foto/[id]'].map((r) => [G, `${API}/${r}/route.ts`, 'if (await fotoRetenida(id)) return no();', '', `${r} la entrega`]),
  [G, `${API}/admin/reclamo/[id]/route.ts`, 'if (await fotoRetenida(r.media)) return no();', '', 'admin/reclamo la entrega'],
  [G, `${API}/medios/privada/[id]/route.ts`, 'if (await fotoRetenida(id)) return no();', 'await fotoRetenida(id);', 'se mira sin contestar'],
  [G, 'guardianes/run.mjs', '"apps/web/app/api/admin/reclamo/[id]/route.ts": "foto",', '"apps/web/app/api/admin/reclamo/[id]/route.ts": "foto", "apps/web/app/api/negocio/video/route.ts": "foto",', 'una ruta nueva sin la comprobación'],
  [G, `${API}/medios/revision/[id]/route.ts`, ' and not retencion_viva(id)', '', 'medios/revision la entrega'],
  [G, `${API}/medios/revision/[id]/route.ts`, '  if (ok && !m.propia) return no();', '', 'una rechazada se le entrega a quien la subió'],
  [G, `${API}/medios/revision/[id]/route.ts`, 'if (ok && !m.propia) return no();', 'if (ok && !m.propia) return new NextResponse(null, { status: 410 });', 'contesta distinto a quien la subió'],
  [G, `${API}/medios/revision/[id]/route.ts`, 'if (await esSuPersona(db(), s.id, m.subio)) return no();', '', 'el equipo abre la de su persona'],
  [G, `${L}/foto-propia.ts`, ".status = 'review' and not retencion_viva", ".status in ('review', 'removed') and not retencion_viva", 'seVe incluye las rechazadas'],
  [G, `${L}/foto-propia.ts`, " is distinct from 'rechazar')", " is distinct from 'x')", 'seVe no mira si su contenido se rechazó'],
  [G, AP, 'and ${seVe("m")} then', 'then', 'el aviso lleva la foto rechazada'],
  [G, AP, "coalesce(left(p.body, 120), ''), null, false", "coalesce(left(p.body, 120), ''), m.url, false", 'el aviso lleva la foto quitada'],
  [G, 'apps/web/app/(app)/cuenta/moderacion/Moderacion.tsx', '...(a.fotoRev?.estado === "rechazada" ? { ic: "image" } : { ph: a.foto, phIc: true })', 'ph: a.foto, phIc: true', 'la lista pinta la rechazada'],
  [G, 'apps/web/app/(app)/cuenta/moderacion/Moderacion.tsx', 'if (fr && fr.estado !== "rechazada") B.push', 'if (fr) B.push', 'el detalle pinta la rechazada'],
  [G, 'apps/web/app/AvisoFoto.tsx', '{a.id && rev ? <span', '{a.id ? <span', 'la hoja pinta la rechazada'],
  [G, 'apps/web/app/panel/Panel.tsx', 'window.location.assign("/cuenta/moderacion")', 'window.location.assign("/api/medios/revision/x")', 'otra pantalla usa el visor'],
  [G, `${API}/mandao/foto/route.ts`, 'if (await fotoRetenida(llave)) return no();', '', 'mandao la entrega'],
  [G, 'apps/web/app/envio/[token]/foto/route.ts', 'if (await fotoRetenida(llave)) return no();', '', 'envio la entrega'],
  [G, `${L}/disputas.ts`, ' and not retencion_viva(m.id)', '', 'va como prueba a la pasarela'],
  [G, LEG, 'if (!s || s.role !== "admin") return no();', 'if (!s) return no();', 'la abre cualquiera del equipo'],
  [G, LEG, 'if (await esSuPersona(db(), s.id, ...r.cuentas)) return no();', '', 'el Admin abre lo de su persona'],
  [G, RD, " and r.copiada_at is not null`", '`', 'sin su copia hecha'],
  [G, LEG, ', abrir: (b) => abrirCopia(b, id, r.sha)', '', 'sale sin abrir ni comparar'],
  [G, LEG, ', cab, no, ver)', ', cab, no)', 'se entrega sin la auditoría'],
  [G, LEG, 'const cab = { "cache-control": "private, no-store"', 'const cab = { "cache-control": "private, max-age=60"', 'se guarda en caché'],
  [G, ACC, " || casoSoloAdmin(s, q.subject_kind)", '', 'el caso lo abre cualquiera'],
  [G, ACC, "($4::text <> 'retencion_legal' or m.role = 'admin')", '($4::text is not null)', 'el caso se le asigna a cualquiera'],
  [G, ACC, "        and (q.subject_kind <> 'retencion_legal' or m.role = 'admin')\n", '', 'se le ofrece a cualquiera del equipo'],
  [G, ACC, "(q.subject_kind <> 'retencion_legal' or $4::boolean)", '$4::boolean is not null', 'le toca a cualquiera'],
  [G, ACC, 'targetKind: "media", targetId: null, city', 'targetKind: "media", targetId: media, city', 'la auditoría dice qué foto'],
  ...[['admin-analitica'], ['admin-confianza'], ['reporte-diario']].map(([x]) => [G, `${L}/${x}.ts`, " and q.subject_kind <> 'retencion_legal'", '', `${x} lo cuenta`]),
  [G, `${L}/admin-confianza.ts`, "retencion_de_foto(uuid_o_nulo(a.target_id))", 'false', 'su apelación sale en la lista'],
  [G, `${L}/admin-colas.ts`, ' || casoSoloAdmin(s, q.subject_kind)) return null', ') return null', 'el caso lo ve cualquiera'],
  [G, `${L}/admin-colas.ts`, " and ${LEGAL(3)} and ${NO_RESERVADO(\"$4\")} group by", ' and ${NO_RESERVADO("$4")} group by', 'la cuenta lo dice'],
  [G, RESP, '--exclude "/privado/legal/**" ', '', 'va en la copia general'],
  [G, RESP, " where estado = 'levantada'", '', 'su copia sale sin levantarse'],
  [G, RESP, '--format psh --hash MD5', '--format p', 'el respaldo mira solo el nombre'],
  [G, RESP, '[ "$v" -gt 15 ]', 'false', 'el respaldo acepta algo sin cifrar'],
  [G, RESP, 'restaurar-prueba.sh" --conservado', 'restaurar-prueba.sh" --nada', 'nadie prueba a restaurarla'],
  ...['mandao/foto', 'repartidor/foto'].map((x) => [G, `${API}/${x}/route.ts`, 'quality: 82', 'quality: 80', `${x} la reescribe con otra calidad`]),
  ...['ayuda/foto', 'mandao/foto', 'mensajes/foto', 'repartidor/foto', 'reclamo/documento'].flatMap((x) => [[G, `${API}/${x}/route.ts`, 'return conHuella(', 'return sinHuella(', `${x} sin su huella`], [G, `${API}/${x}/route.ts`, ', sha256, ${COL_DE}) values', ', ${COL_DE}) values', `${x} no la anota`], [G, `${API}/${x}/route.ts`, 'noSePudo: noEsFoto }', 'noSePudo: () => err(422, "", "") }', `${x} contesta otra cosa`]]),
  ...[`${API}/negocio/video/route.ts`, `${L}/repartidor-papeles.ts`, `${L}/alcohol-ramp.ts`].map((x) => [G, x, 'rechazoPorHuella({', 'otra({', `${x.split('/').slice(-2)[0]} sin su huella`]),
  ...['acciones-colas', 'acciones-confianza', 'acciones-negocios'].map((x) => [G, `apps/web/app/admin/${x}.ts`, '.quedoRetenida(', '.otra(', `${x}: un error en vez de un rechazo`]),
  [G, `${L}/moderacion.ts`, '.quedoRetenida(', '.otra(', 'moderacion: un error en vez de un rechazo'],
  // Los videos (1129).
  [G, MV, "when (new.status in ('revision', 'aprobado', 'oculto')) execute", 'when (false) execute', 'un video nuevo con ese contenido entra'],
  [G, MV, 'or (new.publico_at is not null and old.publico_at is null)', '', 'se puede publicar'],
  [G, MV, 'if video_retenido(new.id, h) then raise exception', 'if false then raise exception', 'la base lo deja volver'],
  [G, MV, "r.huellas @> array[p_sha]", 'false', 'vale una sola huella'],
  [G, MV, 'where x is not null order by x loop', 'where x is not null loop', 'los candados sin orden'],
  [G, MV, "status = 'removed' and private and uploaded_by is null", 'private', 'su fila lleva a quien lo subió'],
  [G, RV, "await candadosVideo(c, H);\n  if (!staff", 'if (!staff', 'retener sin los candados'],
  [G, RV, 'for (const a of lado) await retenerArchivo(c, a, { ...comun, exigir: true });', '', 'lo guardado al lado no se conserva'],
  [G, RV, 'exigir: hay }', 'exigir: false }', 'retener sin exigir la copia'],
  [G, RV, ' or v.sha_portada = any ($1::text[])', '', 'la portada no cuenta'],
  [G, RV, 'await conservar(c, id, { archivo: o.archivo, exigir: o.exigir });', '', 'sin su copia aparte'],
  [G, RV, "else 'reglas' end", "else 'menores' end", 'el video dice el motivo'],
  [G, RV, "oculto_at = case when status = 'aprobado' then now() else oculto_at end", 'oculto_at = null', 'uno publicado sale distinto que uno oculto'],
  [G, VNEG, "y.status === \"rechazado\" && y.oculto_at ? \"oculto\" : y.status", 'y.status', 'el panel lo dice distinto'],
  [G, VNEG, 'oculto_at is not null or reviewed_at', 'reviewed_at', 'a los 30 días el panel cambia'],
  [G, require('../lib/ultima-fn.cjs').archivoUltimaFn('caso_partes'), ' negocios := negocios || retencion_negocios(uuid_o_nulo(q.subject_id));', '', 'el caso de su negocio se toma y se lee'],
  [G, MV, "      when 'business' then o.owner_id\n", '', 'la foto de su negocio no cuenta'],
  [G, `${L}/admin-colas.ts`, 'legal: suyoP || suyoN ? null : await', 'legal: await', 'el caso se le cuenta a quien es del negocio'],
  [G, MV, "unnest(array_append(coalesce(r.huellas, '{}'), r.sha256)) h", 'unnest(r.huellas) h', 'el barrido no busca lo de una foto'],
  [G, RV, 'if (!staff && "video" in o && !(await grupoDe(c, H)).sha) return [];', '', 'el sistema retiene lo que se acaba de levantar'],
  [G, RL, 'copiaEntera(x.id, x.sha, dir)', 'abrirCopiaEnDisco(x.id, x.sha, dir).then(Boolean)', 'la revisión diaria escribe la copia abierta'],
  [G, AN, "    await ponerAcceso(c, { equipo: s.id });\n    R = await L.retenerVideo(", "    if (![\"aprobado\"].includes(v.status)) return \"no\";\n    await ponerAcceso(c, { equipo: s.id });\n    R = await L.retenerVideo(", 'uno quitado no se puede retener'],
  [G, RV, "set status = 'revision', reject_reason = null", "set status = 'aprobado', reject_reason = null", 'al levantarlo se publica'],
  [G, RL, 'await cifrarAparteArchivo(claro, join(dir, "aparte"), id)', 'id', 'la copia del video sin cifrar'],
  [G, RL, '=== sha ? claro : null', '? claro : null', 'se abre sin mirar su huella'],
  [G, MED, 'if (esCopiaAparte(clave)) throw new Error("almacenamiento: lo conservado aparte no se escribe por aquí");', '', 'guardarArchivo escribe encima'],
  [G, RD, 'if (!(await sacarVideoRetenido(x.id))) return false;', '', 'se anota fuera sin salir'],
  [G, LEG, 'if (await esSuNegocio(db(), s.id, ...r.negocios)) return no();', '', 'abre el de su negocio'],
  [G, `${L}/entrega-privada.ts`, 'if (!ruta) return siFalta();\n    await alEntregar();', 'if (!ruta) return siFalta();', 'verlo no queda en la auditoría'],
  [G, SUB, 'if (antes) return await noEntra(antes);', '', 'la subida no mira sus huellas'],
  [G, SUB, 'await candadosVideo(c, huellas);', '', 'la subida no espera a quien retiene'],
  [G, ACC, 'await L.videoQuedoRetenido(e, suyo)', 'false', 'aprobarlo da un error'],
  [G, ACC, 'if (await esSuNegocio(c, s.id, ...(await L.negociosDelCaso(c, q.subject_id)))) return MIO(E2);', '', 'decide el de su negocio'],
  [G, AN, 'action: "fotos.caso.abrir", targetKind: "media", targetId: null, city: b.city_id, after: null', 'action: "fotos.caso.abrir", targetKind: "media", targetId: video, city: b.city_id, after: null', 'la auditoría dice qué video'],
  ['rlsTablasDelicadas', M, "or (select acceso_es_admin()))\n  with check", "or (select acceso_ve_todo()))\n  with check", 'la lee todo el equipo'],
];
let bien = 0, total = 0;
/* Caza solo si la línea nombra la regla Y lo que se tocó (el archivo o su tabla): un fallo ajeno del mismo guardián no cuenta. */
const lineas = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe', maxBuffer: 64 << 20 }); return []; } catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${g}]`)); } };
const ANTES = new Map();
const correr = (g, f) => {
  const nuevas = lineas(g).filter((x) => !ANTES.get(g).has(x)), l = nuevas.find((x) => (g === 'rlsTablasDelicadas' ? /\bretencion_legal\b/.test(x) : NOMBRA(x, f)));
  return [!!l, l ?? nuevas[0] ?? ''];
};
// Los que la regla dice en otro archivo que el cambiado (el que manda la regla).
const EN = { [MV]: [M], [require('../lib/ultima-fn.cjs').archivoUltimaFn('caso_partes')]: [MV], [VNEG]: [RV], [RD]: [LEG], 'guardianes/run.mjs': [`${API}/negocio/video/route.ts`], 'infra/comun/respaldos/abrir-conservado.mjs': [`${L}/cifrado.ts`], [RESP]: ['infra/comun/respaldos/restaurar-prueba.sh'] };
const NOMBRA = (x, f) => [f, ...(EN[f] ?? [])].some((y) => x.includes(y));
for (const g of new Set(casos.map((x) => x[0]))) ANTES.set(g, new Set(lineas(g)));
for (const [g, f, a, b, que] of casos) {
  total++;
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g, f); } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++;
  console.log(`  ${r[0] ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
