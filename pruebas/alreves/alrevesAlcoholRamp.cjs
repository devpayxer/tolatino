// Prueba al revés de alcoholRamp (9al-13 · plan alcohol.md §3.5, §4.4, §4.6, §4.7, §7.1, §7.2, §7.4; migración 0443): las pantallas de la constancia RAMP
// y de la vuelta sin ID no abren una puerta que la base cierra. La subida (solo el negocio, parte Entrega, bandera encendida, su repartidor), el almacén
// privado, el enlace firmado de 5 minutos para el equipo que revisa, el Super Admin con permiso y nota, nada del archivo en el panel ni en la app del
// repartidor, el botón «Volvió a la tienda» decidido por la MISMA regla, y Cobros contando los devueltos. Cada caso mete el defecto en el archivo que
// cuida y el guardián tiene que fallar con SU mensaje (y solo ese); después se restaura y el guardián vuelve a quedar limpio.
// De punta a punta: pruebas/e2e/alc9al13.cjs y pruebas/e2e/alc9al13servidor.cjs.
// Corre el guardián integrado (node guardianes/run.mjs --solo alcoholRamp) si ya está en run.mjs; si no, el fragmento
// (guardianes/fragmentos/alcohol-ramp.mjs), que imprime con el mismo formato.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'alcoholRamp';
const SUB = 'apps/web/app/api/alcohol/ramp/route.ts', VER = 'apps/web/app/api/alcohol/ramp/[id]/route.ts', L = 'apps/web/lib/alcohol-ramp.ts', E = 'apps/web/lib/alcohol-ramp-estado.ts';
const AR = 'apps/web/app/admin/acciones-ramp.ts', PA = 'apps/web/lib/panel-alcohol.ts', AP = 'apps/web/app/panel/AlcoholPanel.tsx', AC = 'apps/web/app/panel/acciones-alcohol.ts';
const AE = 'apps/web/lib/alcohol-entrega.ts', RB = 'apps/web/app/repartidor/alcohol-bloques.ts', RP = 'apps/web/app/repartidor/page.tsx', CR = 'apps/web/app/admin/ColasRamp.tsx';
// 14 dic · Integrado = método en run.mjs o fragmento que run.mjs engancha solo (cargarFragmentos): las dos formas corren con --solo.
const integrado = ((t) => new RegExp(`\\n  ${G}\\(\\) \\{`).test(t) || /\nawait cargarFragmentos\(\);\n/.test(t))(fs.readFileSync(path.join(R, 'guardianes/run.mjs'), 'utf8'));
const ORDEN = integrado ? `node guardianes/run.mjs --solo ${G}` : 'node guardianes/fragmentos/alcohol-ramp.mjs';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
// [archivo, texto que se cambia (aparece UNA vez, o todas con «todas»), qué defecto, mensaje que tiene que salir, todas]
const casos = [
  // (1) La subida.
  [SUB, 'if (!(await mismoOrigen())) return err(403', 'if (!(await mismoOrigen()) && false) return err(403', 'la subida sin mismo origen', 'la subida exige mismo origen'],
  [SUB, 'if (!a || a.soloVer || a.yo.id !== me.id) return err(403', 'if (!a || a.yo.id !== me.id) return err(403', 'sube quien solo tiene lectura', 'nunca en solo lectura'],
  [SUB, 'accesoPanel(negocio, "dlv");\n  if', 'accesoPanel(negocio, "ord");\n  if', 'la subida con la parte de pedidos en vez de Entrega', 'con la parte Entrega (dlv)'],
  [SUB, 'if (!on) return err(403', 'if (!on && false) return err(403', 'se sube con la bandera apagada', 'sin «alcohol.entrega» encendido'],
  [SUB, "where id = $1::bigint and business_id = $2 and kind = 'fixed' and status = 'active'`", "where id = $1::bigint and kind = 'fixed' and status = 'active'`", 'la constancia para el repartidor de otro negocio', 'solo para un repartidor fijo y activo de ESE negocio'],
  [SUB, "'panel.alcohol_ramp_subir'", "'panel.alcohol_subir'", 'la subida sin su renglón de auditoría', 'deja su renglón de auditoría'],
  // (2) guardarRamp.
  [L, 'clave = `privado/ramp/${id}.${pdf ? "pdf" : "jpg"}`;', 'clave = `ramp/${id}.${pdf ? "pdf" : "jpg"}`;', 'la constancia al almacén público', 'la constancia va al almacén privado'],
  [L, 'const ab = await abrirImagenSubida(a.ruta);', 'const ab = { ok: true as const, img: null as never };', 'la foto sin abrirla con la pieza', 'se abre con abrirImagenSubida'],
  [L, 'if (pdf && pdfActivo(pdf)) return no(', 'if (pdf && false) return no(', 'un PDF con contenido activo', 'un PDF solo si es un PDF de verdad'],
  [L, '    await borrarObjeto(clave).catch(() => undefined);\n', '', 'el archivo huérfano se queda si la fila no entra', 'el archivo sale del almacén'],
  [L, 'equipo.puede("dlv", "aprobar") && (!equipo.cities.length', 'equipo.puede("dlv", "ver") && (!equipo.cities.length', 'el archivo lo ve quien solo mira la cola', 'el archivo lo ve solo quien lo revisa'],
  [L, 'export const ENLACE_RAMP_SEG = 300;', 'export const ENLACE_RAMP_SEG = 86400;', 'el enlace del archivo dura un día', 'firmado, de 5 minutos'],
  [L, '|| !timingSafeEqual(a, b)) return NO;', '|| !a.equals(b)) return NO;', 'la firma se compara sin tiempo constante', 'firmado, de 5 minutos'],
  [L, '!d.clave.startsWith("privado/ramp/")', '!d.clave', 'se entrega cualquier llave del almacén', 'solo se entrega una llave de privado/ramp/'],
  // (3) Ver el archivo.
  [VER, '  const s = await staff();\n  if (!s) return no();', '  const s = await staff();', 'el archivo sin sesión del equipo', 'sin equipo o sin permiso, el mismo 404'],
  [VER, '"repartidor.ramp.ver"', '"repartidor.ver"', 'ver la constancia sin su auditoría', 'queda en la auditoría'],
  [VER, '"content-security-policy": "sandbox;', '"content-security-policy": "', 'el archivo fuera de la caja de arena', 'sale en caja de arena'],
  // (4) El Super Admin.
  [AR, 'if (!s || !s.puede("dlv", "aprobar")) return { ok: false', 'if (!s) return { ok: false', 'cualquiera del equipo abre la constancia', 'rampEnlace: solo Repartidores › aprobar'],
  [AR, 'if (!s || !s.puede("dlv", "aprobar")) return no(E2("Tu rol no revisa', 'if (!s || !s.puede("dlv", "ver")) return no(E2("Tu rol no revisa', 'aprueba quien solo mira', 'rampRevisar: solo Repartidores › aprobar'],
  [AR, 'if (!s || !s.puede("dlv", "aprobar")) return no(E2("Tu rol no revoca', 'if (!s) return no(E2("Tu rol no revoca', 'revoca cualquiera del equipo', 'rampRevocar: solo Repartidores › aprobar'],
  [AR, 'RECHAZOS_RAMP[motivo]!.es } : {}), ref: { constancia: x.id } }, reason: n }));', 'RECHAZOS_RAMP[motivo]!.es } : {}), ref: { constancia: x.id } } }));', 'la revisión sin la nota en la auditoría', 'rampRevisar: con nota'],
  [AR, 'Object.hasOwn(RECHAZOS_RAMP, rechazo)', 'rechazo.length > 0', 'el motivo del rechazo es texto libre', 'el motivo del rechazo sale de la lista'],
  // (5) Nada del archivo en el panel ni en el repartidor.
  [PA, 'const RAMP_VIVAS = new Set(["review", "approved", "rejected", "expired"]);', 'const RAMP_VIVAS = new Set(["review", "approved", "rejected", "expired", "object_key"]);', 'el panel nombra la llave del archivo', 'nunca el archivo ni su llave'],
  [E, "flag_en_ciudad('alcohol.entrega', b.city_id)", "flag_en_ciudad('alcohol.entrega', b.city_id) and exists (select object_key from driver_alcohol_certs)", 'la vista del repartidor lee la llave', 'nunca el archivo ni su llave'],
  [AP, 'await fetch(`/api/alcohol/ramp?${', 'await fetch(`/api/alcohol/ramp/ver?${', 'el panel apunta al archivo', 'nunca el archivo ni su llave'],
  [AE, 'r.status = \'approved\' and r.expires_on >= fecha_en_ciudad(r.city_id, now()) as vigente,\n            to_char(r.created_at', 'r.status = \'approved\' and r.expires_on >= fecha_en_ciudad(r.city_id, now()) as vigente, r.object_key,\n            to_char(r.created_at', 'misRamp lee la llave del archivo', 'misRamp no lee la llave'],
  [RB, 'compact: true, chev: false };\n  }) }', 'compact: true, chev: false, acts: [] };\n  }) }', 'el repartidor puede actuar sobre su constancia', 'el repartidor solo ve su constancia'],
  // (6) La vuelta.
  [AE, '  if (soloMirar) return { ok: true };\n', '', 'mirar la vuelta la cierra', 'con soloMirar no cierra nada'],
  [AE, 'const r = await volvioALaTienda(negocio, numero, actorId, undefined, true);', 'const r = { ok: x.avisada, msg: null as never };', 'el botón con una copia de la regla', 'lo decide la misma regla'],
  [AC, 'alcVolvio(id: string, numero: string): Promise<Res> {\n  const a = await entrar(id, "ord");\n  if (!a) return SIN_ACCESO;\n  if (a.soloVer) return SIN_ACCESO;', 'alcVolvio(id: string, numero: string): Promise<Res> {\n  const a = await entrar(id, "ord");\n  if (!a) return SIN_ACCESO;', 'la vuelta en solo lectura', 'nunca en solo lectura'],
  [AC, 'volvioALaTienda(a.negocio.id, numero, a.yo.id,', 'volvioALaTienda(a.negocio.id, numero, String(id),', 'la vuelta con otra persona que la de la sesión', 'quien está en sesión'],
  [AC, 'return { ok: false, mensaje: errorDeEntrega(e) ?? { es: "No pudimos cerrar la vuelta', 'return { ok: false, mensaje: { es: String((e as Error).message), en: "No pudimos cerrar la vuelta', 'el error de la base sale crudo', 'el error de la base se dice en palabras'],
  [AC, 'if (!(await rampDeNegocio(a.negocio.id, { negocio: a.negocio.id })).some((x) => x.id === cert && (x.estado === "review" || x.estado === "approved"))) return no(', 'if (false) return no(', 'se retira la constancia de otro negocio', 'solo una constancia de ESTE negocio'],
  [AP, 'if (V.puede) out.push(', 'if (V) out.push(', 'el botón sale aunque el servidor diga que no', 'sale solo cuando el servidor dice que se puede'],
  [AP, 'if (V && !c.d.soloVer)', 'if (V)', 'el botón en solo lectura', 'en solo lectura no sale'],
  // (7) Cobros.
  [PA, " or (o.status = 'done' and o.status_detail = 'devuelto'))::int", ")::int", 'Cobros sin los devueltos', 'cuenta los devueltos'],
  // (9) La revisión de seguridad.
  [L, '  if (await esSuNegocio(db(), staffId, x.negocio)) return true;\n', '', 'rampEsSuya sin su negocio', 'rampEsSuya pregunta su negocio'],
  [L, '  if (await esSuPersona(db(), staffId, x.usuario)) return true;\n', '', 'rampEsSuya sin su persona', 'rampEsSuya pregunta su negocio'],
  [L, '  if (await rampEsSuya(equipo.id, certId)) return null;\n', '', 'el enlace para su propio negocio', 'el enlace del archivo nunca para lo suyo'],
  [L, '  if (await rampEsSuya(equipo.id, certId)) return NO;\n', '', 'la ruta entrega lo suyo', 'la ruta del archivo tampoco entrega lo suyo'],
  [L, '  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== vence) return false;', '  if (Number.isNaN(t)) return false;', '2026-02-31 pasa', 'la fecha de vencimiento: un día que existe'],
  [L, 'export const RAMP_MAX_ANOS = 5;', 'export const RAMP_MAX_ANOS = 50;', 'tope de 50 años', 'la fecha de vencimiento: un día que existe'],
  [SUB, '  if (!venceRampValido(vence)) return err(400', '  if (false) return err(400', 'la ruta abre el archivo con una fecha imposible', 'la ruta mira la fecha (venceRampValido)'],
  [AR, '  if (await rampEsSuya(s.id, String(id))) return no(E2("Esta constancia es de un negocio tuyo o tuya: la revisa', '  if (false) return no(E2("Esta constancia es de un negocio tuyo o tuya: la revisa', 'aprueba la de su propio negocio', 'rampRevisar: pregunta si es lo suyo'],
  [AR, '  if (await rampEsSuya(s.id, String(id))) return no(E2("Esta constancia es de un negocio tuyo o tuya: la revoca', '  if (false) return no(E2("Esta constancia es de un negocio tuyo o tuya: la revoca', 'revoca la de su propio negocio', 'rampRevocar: pregunta si es lo suyo'],
  [AR, '  if (await rampEsSuya(s.id, String(id ?? ""))) return { ok: false', '  if (false) return { ok: false', 'abre la de su propio negocio', 'rampEnlace: pregunta si es lo suyo'],
  [AE, '  if (!x || !x.puede) return null;', '  if (!x) return null;', 'la vuelta le habla a cualquiera', 'estadoVuelta solo le dice algo al equipo'],
  [PA, 'rampDeNegocio(negocio, { negocio }).then((L) => L.filter((x) => RAMP_VIVAS.has(x.estado))),', 'rampDeNegocio(negocio, { negocio }),', 'el panel cuenta las retiradas', 'solo cuenta las constancias vivas'],
  // (10) Seguridad · S-08.
  [SUB, '  if (!(await dentroDelTope("ramp_subir", me.id, RAMP_SUBIDAS_HORA, RAMP_VENTANA_S)))\n', '  if (false)\n', 'la subida sin tope por persona y hora', 'el tope de constancias por persona y hora (dentroDelTope'],
  [SUB, '    tope: MAX_RAMP, campo: "constancia",\n', '    tope: MAX_RAMP, campo: "constancia", textos: ["negocio"],\n', 'lo que decide vuelve a leerse del cuerpo', 'el cuerpo solo trae el archivo'],
  [SUB, '  const a = await accesoPanel(negocio, "dlv");\n  if (!a || a.soloVer || a.yo.id !== me.id) return err(403, "No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");\n', '  const a = (await accesoPanel(negocio, "dlv"))!;\n', 'el permiso solo después de recibir el archivo', 'la sube solo una persona del negocio con la parte Entrega'],
  [L, 'export const RAMP_SUBIDAS_HORA = 20, RAMP_VENTANA_S = 3600;', 'export const RAMP_SUBIDAS_HORA = 20, RAMP_VENTANA_S = 60;', 'el tope por minuto en vez de por hora', 'su valor en una constante (RAMP_SUBIDAS_HORA'],
  [L, '      await borrarObjeto(x.object_key);\n      return', '      return', 'la purga marca la fila y deja el archivo', 'purgarRamp borra del almacén'],
  [L, 'user_id::text as repartidor from driver_alcohol_certs where id = $1::bigint and purged_at is null`', 'user_id::text as repartidor from driver_alcohol_certs where id = $1::bigint`', 'el enlace entrega una purgada', 'no entrega una constancia purgada'],
  ['apps/web/lib/barrido.ts', '        ["rampPurga", async () => (await import("./alcohol-ramp")).purgarRamp()],\n', '', 'el barrido sin la purga de las constancias', 'el barrido corre la purga'],
  ['apps/web/lib/topes.ts', '  | "ramp_subir";', '  | "ramp_subir_x";', 'el tope sin su ventana compartida', 'su ventana compartida en lib/topes.ts'],
  ['packages/db/migrations/0451_ramp_retencion_y_tope.sql', "select interval '30 days'", "select interval '3650 days'", 'la foto que ya no vale se guarda diez años', 'se guarda 30 días'],
  // La que manda es la última topes_purgar: desde la 1229 el defecto va ahí (en la 0451 ya no cambia nada).
  ['packages/db/migrations/1229_derechos_correo.sql', "\n                                                            when scope = 'ramp_subir' then interval '70 minutes'", '', 'el barrido vacía la ventana de la hora', 'topes_purgar guarda la ventana de una hora'],
  // 0464 · alcohol_ramp_purgada y alcohol_ramp_por_purgar se redefinieron allí (el plazo de la aprobada y retirada): los casos apuntan a la última definición.
  ['packages/db/migrations/0464_ramp_retirada_aprobada_un_ano.sql', "     or alcohol_ramp_purga_desde(r.status, r.reviewed_by, r.ended_at, r.reviewed_at, r.created_at) >= now() then", "     then", 'se purga antes del plazo', 'solo pasado su plazo'],
  ['packages/db/migrations/0464_ramp_retirada_aprobada_un_ano.sql', "       and alcohol_ramp_purga_desde(r.status, r.reviewed_by, r.ended_at, r.reviewed_at, r.created_at) < now()\n", "", 'el barrido busca sin mirar el plazo', 'solo pasado su plazo'],
  ['packages/db/migrations/0464_ramp_retirada_aprobada_un_ano.sql', "select interval '365 days'", "select interval '30 days'", 'la aprobada y retirada guarda su foto solo 30 días', 'guarda su foto 365 días desde que se retiró'],
  ['packages/db/migrations/0464_ramp_retirada_aprobada_un_ano.sql', "case when p_status = 'withdrawn' and p_reviewed_by is not null then", "case when false then", 'la aprobada y retirada con el plazo de las demás', 'guarda su foto 365 días desde que se retiró'],
  ['packages/db/migrations/0464_ramp_retirada_aprobada_un_ano.sql', "  returns timestamptz language sql immutable parallel safe", "  returns timestamptz language sql stable parallel safe", 'el plazo sin poder servir de índice', 'guarda su foto 365 días desde que se retiró'],
  ['packages/db/migrations/0451_ramp_retencion_y_tope.sql', "    if (to_jsonb(new) - 'purged_at') <> (to_jsonb(old) - 'purged_at') or old.status not in", "    if old.status not in", 'la purga cambia también otras columnas', 'solo deja poner purged_at una vez'],
  ['packages/db/migrations/0451_ramp_retencion_y_tope.sql', "or old.status not in ('rejected', 'withdrawn', 'expired') then", "or old.status not in ('rejected', 'withdrawn', 'expired', 'review', 'approved') then", 'se purga una en revisión o aprobada', 'solo deja poner purged_at una vez'],
  ['packages/db/migrations/0451_ramp_retencion_y_tope.sql', "  perform acceso_exigir_sistema('alcohol_ramp_vencer'); -- el barrido\n", '', 'vencer una aprobada sin ser el sistema', 'alcohol_ramp_vencer (solo el sistema)'],
  ['packages/db/migrations/0451_ramp_retencion_y_tope.sql', "and r.expires_on < fecha_en_ciudad(r.city_id, now())", "and r.expires_on <= fecha_en_ciudad(r.city_id, now()) + 1", 'vence una aprobada todavía vigente', 'alcohol_ramp_vencer (solo el sistema)'],
  [L, '  await B.uno("vencer", async () => { await qAcceso(BARRIDO_RAMP, `select alcohol_ramp_vencer(200)`); });\n', '', 'las aprobadas vencidas nunca entran a la purga', 'antes de buscar qué purgar'],
  [L, '`select city_id as ciudad from driver_alcohol_certs where id = $1::bigint and purged_at is null`', '`select city_id as ciudad from driver_alcohol_certs where id = $1::bigint`', 'el enlace se firma para una purgada', 'no entrega una constancia purgada'],
  // (8) Sin emoji.
  [CR, '"use client";', '"use client"; // \u{1F37A}', 'un emoji en la cola', 'sin emoji'],
];
const correr = () => {
  try { execSync(ORDEN, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const t0 = Date.now();
console.log(`al revés de ${G} (constancia RAMP y vuelta sin ID) con: ${ORDEN}`);
const limpio0 = correr();
if (limpio0.length) { console.log(`  ✗ el guardián ya falla ANTES de meter defectos: ${limpio0[0].trim().slice(0, 200)}`); process.exit(1); }
for (const [f, a, b, que, msg, todas] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  const veces = orig.split(a).length - 1;
  if (todas ? veces < 1 : veces !== 1) { total++; console.log(`  ✗ «${que}»: el texto a cambiar aparece ${veces} veces en ${f} (tiene que ser ${todas ? 'al menos una' : 'una'}): ${a.trim().slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, todas ? orig.split(a).join(b) : orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  const otros = lineas.filter((x) => !x.includes(msg));
  // Rojo por SU motivo (y solo por ese) y verde al deshacer.
  const despues = correr();
  caso(!!l && !otros.length && !despues.length, `${G} al revés (${path.basename(f)}: «${que}»)`,
    !l ? (lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló')
      : otros.length ? 'además falló por otro motivo: ' + otros[0].trim().slice(0, 160)
        : despues.length ? 'al deshacer sigue rojo: ' + despues[0].trim().slice(0, 160) : l.trim().slice(0, 200));
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(bien === total && limpio ? 0 : 1);
