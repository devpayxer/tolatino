// Seguridad · S-84 · Prueba al revés del guardián loOcultoNoQuedaAbierto (un archivo está en su dirección pública mientras algo visible lo usa): se quita cada
// pieza de la regla, el guardián debe fallar con SU nombre y nombrar el archivo de la regla; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'loOcultoNoQuedaAbierto', L = 'apps/web/lib';
const M = 'packages/db/migrations/1127_archivo_en_uso.sql', A = `${L}/archivo-publico.ts`, H = `${L}/almacen-huerfanas.ts`, RU = 'apps/web/app/api/medios/fuera/[clave]/route.ts', NP = 'infra/pruebas/nginx-pruebas.conf', NQ = 'infra/produccion/nginx-produccion.conf';
// La última definición de archivo_se_ve.
const MV = require('../lib/ultima-fn.cjs').archivoUltimaFn('archivo_se_ve');
const casos = [
  [G, MV, "when 'category', 'dm',", "when 'dm',", 'un tipo de dueño sin su regla'],
  [G, MV, "select i.status = 'live' and i.removed_at is null and", 'select', 'un artículo escondido cuenta como visible'],
  [G, M, "b.status in ('active', 'temp_closed', 'draft')", "b.status in ('active', 'temp_closed', 'draft', 'suspended')", 'un negocio suspendido cuenta como visible'],
  [G, M, "if m.rev_llave is not null then return 'no_tocar'; end if;", '', 'mira lo que es de la revisión'],
  [G, M, "if retencion_viva(m.id) or retencion_espera(m.id) then return 'no_tocar'; end if;", '', 'mira lo retenido'],
  [G, M, "union all select 'logo', b.id from businesses b where b.logo_url = dir", '', 'el logo no cuenta'],
  [G, M, 'or old.photos is distinct from new.photos', '', 'cambiar las fotos de un artículo no llena la cola'],
  [G, M, 'for each row when (old.status is distinct from new.status or old.logo_url is distinct from new.logo_url)', 'for each row when (old.logo_url is distinct from new.logo_url)', 'esconder un negocio no llena la cola'],
  [G, M, 'create trigger archivo_al_cambiar_i after insert on media', 'create trigger archivo_zz after insert on media', 'una copia nueva no llena la cola'],
  [G, M, 'create table if not exists archivos_por_conciliar (', 'alter table cities add column if not exists photo_url text;\ncreate table if not exists archivos_por_conciliar (', 'una columna de foto nueva sin mapear'],
  [G, A, 'await candadoCopia(c, uuid);\n', '', 'sin el candado de la copia'],
  [G, A, 'if (m ? !misma(m, k) : k !== null && !k.bytes) return "sin_copia";', '', 'saca sin comprobar la copia'],
  [G, A, '&& !!a.etag && a.etag === b.etag', '', 'la copia se compara solo por tamaño'],
  [G, A, 'await volverEnUso(c, { id: f.id, url })', '"repuesta" as string', 'vuelve sin sus bloqueos'],
  [G, A, 'order by q.sentido, q.proxima', 'order by q.proxima', 'lo que sale no va primero'],
  [G, A, 'or exists (select 1 from f where rev_llave is not null or retencion_viva(f.id)) as cerrada', 'as cerrada', 'la ruta da lo de la revisión'],
  [G, A, "equipo_hoy_puede(x.negocio, $2::uuid, array[x.parte])", "exists (select 1 from business_members z where z.business_id = x.negocio and z.user_id = $2::uuid)", 'la ruta sirve a quien ya no es del equipo'],
  [G, `${L}/carta-foto.ts`, 'if (!f.clave.startsWith("privado/carta/")) return;', '', 'la carta borra una foto pública'],
  [G, `${L}/barrido.ts`, '["archivos", async () => (await import("./archivo-publico")).barrerArchivos()],', '', 'la cola no corre'],
  [G, H, 'usos.get(f.maestra) === "sobra" ? { d: "sale" } : suya', 'usos.get(f.maestra) === "nunca" ? { d: "sale" } : suya', 'el barrido de huérfanas no pregunta si está en uso'],
  [G, `${L}/retencion-legal.ts`, 'if (!datos && m) datos = await (await import("./archivo-publico")).leerMovida(m.url);', '', 'conservar no busca la copia privada'],
  [G, `${L}/retencion-decidir.ts`, '?? (await leerMovida(m.url))', '', 'retener no busca la copia privada'],
  [G, `${L}/comunidad.ts`, 'export const UUID =', 'export const zz = (k: string) => borrarObjeto(k);\nexport const UUID =', 'otro archivo borra en el almacén'],
  [G, RU, 'if (!me) return no();', '', 'la ruta sin sesión'],
  [G, RU, 'if (s.cities.length && !ciudad) return no();', '', 'la ruta sin mirar la ciudad'],
  [G, RU, 'if (await esSuPersona(db(), s.id, ...p.equipo.subio)) return no();', '', 'la ruta con lo de su persona'],
  [G, NP, 'if ($tl_fuera = 0) { return 404; }', '', 'nginx manda todo a la app'],
  [G, NP, 'limit_req zone=tl_fuera burst=80 nodelay;', '', 'nginx sin límite'],
  [G, NQ, 'tl_s=[^;\\s]" 1;', '" 1;', 'nginx sin mirar la cookie'],
  [G, NQ, 'add_header Cache-Control "private, no-store" always;', 'add_header Cache-Control "public, max-age=60" always;', 'nginx deja guardar la respuesta'],
  [G, NQ, '    location @tl_maestra {\n        error_page 404 = @tl_fuera;\n', '    location @tl_maestra {\n', 'el respaldo de una variante no encadena'],
  [G, A, 'await anchoDeMaestra(m ? clave : copia)', 'null', 'sin el ancho anotado, la variante de ese ancho se queda'],
  [G, A, ', ...suya.filter((x) => x !== clave)', '', 'la clave por la que preguntó el barrido se queda'],
  [G, H, 'await conciliar(f!.maestra, x.clave)', 'await conciliar(f!.maestra)', 'el barrido no dice por qué clave preguntó'],
  [G, A, "'foto.sin_original'", "'x'", 'sin original en ningún lado, no deja rastro'],
  [G, M, 'on archivos_por_conciliar (tipo, dueno);', "on archivos_por_conciliar (tipo, dueno) where estado = 'pendiente';", 'la cola crece con cada cambio'],
  [G, M, "do update set estado = 'pendiente', hecha_at = null,", 'do update set', 'volver a pedir no abre la fila'],
  [G, M, 'gen = archivos_por_conciliar.gen + 1', 'gen = archivos_por_conciliar.gen', 'volver a pedir a mitad de un trabajo se pierde'],
  [G, M, 'order by z.tipo, z.dueno\n', '\n', 'la cola se pide en cualquier orden'],
  [G, `${L}/foto-se-ve.ts`, "case when archivo_se_ve('item', ${i}.id::text) then ${i}.photos[1] end", '${i}.photos[1]', 'la foto de un artículo sin mirar si se ve'],
  [G, `${L}/pedir.ts`, '(select ${FOTO_ITEM("i")} from', '(select i.photos[1] from', 'el pedido lee la foto directamente'],
  [G, `${L}/tabla.ts`, '${FOTO_CUENTA("u")} as photo_url', 'u.photo_url', 'la tabla lee la foto de la cuenta directamente'],
];
/* La regla de un archivo ajeno (un tipo, una columna) se dice en su migración; lo demás, en el archivo que se tocó. */
const lineas = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe', maxBuffer: 64 << 20 }); return []; } catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); } };
const ANTES = new Set(lineas());
let bien = 0, total = 0;
if (ANTES.size) console.log(`  ✗ el guardián no está limpio al empezar: ${[...ANTES][0]}`);
for (const [g, f, a, b, que] of casos) {
  total++;
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l; try { l = lineas().filter((x) => !ANTES.has(x) && x.includes(f === MV ? M : f)); } finally { fs.writeFileSync(ruta, orig); }
  if (l.length) bien++;
  console.log(`  ${l.length ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${l[0] ? ' → ' + l[0].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio && !ANTES.size ? 0 : 1);
