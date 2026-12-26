// Prueba al revés de velorioEscondido (Ig-7, 23 dic; guardianes/fragmentos/velorio-escondido.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/fe-velorio.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'velorioEscondido';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "old.status in ('published', 'cancelled') then\n    -- Cualquier", "old.status = 'published' then\n    -- Cualquier", "sube la versión en cualquier estado que se ve"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "if cambia or new.status <> old.status then", "if new.status <> old.status then", "sube la versión en cualquier estado que se ve"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "if not cambia and old.ok_version >= old.version then", "if old.ok_version >= old.version then", "cancelar da por revisado solo"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "  if new.status in ('published', 'cancelled') and new.version", "  if new.status = 'published' and new.version", "también cancelado"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "'quitar', now());\n    update wake_removals set decision = 'quitar', decided_at = now() where notice_id = p_id and decision is null;\n    update wake_notices set hidden_at = coalesce(hidden_at, now())", "'quitar', now());\n    update wake_removals set decision = 'quitar', decided_at = now() where notice_id = p_id and decision is null;\n    update wake_notices set ok_version = version, hidden_at = coalesce(hidden_at, now())", "no dan por revisado lo que nadie aprobó"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "  if sigue then\n", "  if false then\n", "hay un caso abierto"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "ok_version = least(ok_version, version - 1)", "ok_version = ok_version", "la foto sin aprobar la manda a revisar"],
  ["apps/web/app/admin/ColasVelorio.tsx", "...(!v.revisada ? [", "...(!v.revisada && v.estado === \"published\" ? [", "también en uno cancelado"],
  ["apps/web/app/admin/N360.tsx", "...(!n.puedeVelorio ? []", "...(false ? []", "se esconde y se devuelve desde Negocios 360°"],
  ["apps/web/lib/admin-negocios.ts", "puedeVelorio: !suyo && ", "puedeVelorio: ", "nunca el de un negocio suyo"],
  ["apps/web/app/admin/acciones-velorio.ts", "!s.cities.includes(w.city)", "false", "la misma puerta: permiso, cola, ciudad"],
  ["apps/web/app/admin/N360.tsx", "x.visible ? \"\" : E2(\" · no se ve\", \" · not showing\")", "\"\"", "dice cuándo un aviso publicado no se ve"],
  ["apps/web/app/api/aviso/foto/[id]/route.ts", "  if (!ok) return no();\n", "  if (!f || !url) return no();\n", "da 404 al público"],
  ["apps/web/app/api/aviso/foto/[id]/route.ts", "colasVisibles(s).includes(\"velorio\") && ", "", "solo con la cola y su ciudad"],
  ["apps/web/app/api/aviso/foto/[id]/route.ts", "const cab = { \"cache-control\": \"private, no-store\"", "const cab = { \"cache-control\": \"private, max-age=600\"", "nunca se guarda en una caché"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "  perform acceso_exigir_sistema('velorio_quitar');", "  perform 1;", "quitar lo llama solo la app"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "update wake_notices set ok_version = version, photo_ok_id = photo_id where id = p_id;", "update wake_notices set hidden_at = null, ok_version = version, photo_ok_id = photo_id where id = p_id;", "solo «devolver» del equipo"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "new.hidden_at := old.hidden_at; ", "", "nunca cambia hidden_at"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "  if es_su_negocio(p_staff, array[w.business_id]) then", "  if false then", "quien es del negocio no decide"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "ult is distinct from p_peticion then return 'cambio'", "false then return 'cambio'", "la última petición que vio"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "return case when w.hidden_at is not null then 'ok' else 'cola' end; end if;", "return 'ok'; end if;", "dice que se escondió solo si de verdad no se ve"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "    update wake_notices set hidden_at = now() where id = p_id;\n", "    perform 1;\n", "esconde al momento"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "where status = 'open' do update set priority = 'alta';\n", "where status = 'open' do nothing;\n", "entra en la cola urgente"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "w.hidden_at is null\n", "true\n", "deja fuera lo escondido"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "w.photo_id = w.photo_ok_id and m.owner_kind", "m.owner_kind", "la que aprobó una persona"],
  ["apps/web/lib/velorio.ts", "if (i >= 3 || (codigo !== \"40P01\" && codigo !== \"55P03\")) throw e;", "throw e;", "no pierde la petición"],
  ["apps/web/app/(app)/aviso/[id]/page.tsx", "const NO = { index: false,", "const NO = { index: true,", "noindex de fábrica"],
  ["apps/web/app/(app)/aviso/[id]/page.tsx", "images: v.comparteFoto ?", "images: v.foto ?", "la foto va en la vista previa solo"],
  ["apps/web/next.config.ts", "value: \"noindex, noarchive, noimageindex\"", "value: \"noarchive\"", "por cabecera"],
  ["apps/web/lib/fe-publico.ts", "await hayVelorios(b.id)", "(await veloriosDe(b.id)) as never", "la ficha recibe solo si hay"],
  ["apps/web/lib/velorio.ts", "if ((await db().query<{ v: boolean }>(`select velorio_visible($1::uuid) as v`, [x.n])).rows[0]?.v !== true) { await devolver(); return; }", "", "justo antes de avisar"],
  ["apps/web/lib/admin-colas.ts", "title: `Aviso de velorio · ${b}`", "title: `Aviso de velorio · ${b} · ${x.uname}`", "no dice de quién es"],
  ["apps/web/lib/admin-colas.ts", "title: `Funeral notice · ${b}`", "title: `Funeral notice · ${b} · ${x.uname}`", "no dice de quién es"],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
