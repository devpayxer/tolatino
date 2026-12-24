// Prueba al revés de Hogar H-3 (23 dic): declaradoNoEsVerificado, garantiaCongelada y reporteSeguridadPrivado. Se inyecta el defecto, el guardián debe fallar; se restaura.
// Solo textos (sin base). Lo que pasa de verdad en la base y en el servidor: pruebas/e2e/hogar-confianza.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), { execSync } = require('child_process');
const LOTE = require('../lib/guardian-lote.cjs');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
const V = 'declaradoNoEsVerificado', C = 'garantiaCongelada', S = 'reporteSeguridadPrivado', M = 'packages/db/migrations/';
const CF = 'apps/web/lib/confianza.ts', AH = 'apps/web/app/admin/acciones-confianza-hogar.ts', SG = 'apps/web/lib/seguridad-cita.ts', D = 'apps/web/app/(app)/cita/[num]/';
const casos = [
  [V, M + '0832_confianza_lectura_filtros.sql', "case when k.tipo in ('licencia', 'registro') and permiso_vigente", "case when permiso_vigente"], // el seguro puede salir verificado
  [V, M + '0832_confianza_lectura_filtros.sql', "then 'declarada' else 'sin' end", "then 'verificada' else 'sin' end"], // lo declarado sale verificado
  [V, M + '1142_aviso_de_cuenta_de_cobro_para_todos.sql', "and permiso_vigente(b.id, k.key)) then pone := pone || 'lic'", ") then pone := pone || 'lic'"], // el filtro sin revisar
  [V, M + '0830_confianza_declarada.sql', "\n     and (d.expires_on is null or d.expires_on >= fecha_en_ciudad(b.city_id, now()))", ''], // lo vencido cuenta
  [V, 'apps/web/lib/apartados.ts', 'import "server-only";', 'import "server-only";\nconst _x = "update business_declarations set status = 1";'], // otra puerta
  [V, CF, 'if (a?.status === "removed") return { no: "retirada" };', ''], // redeclara lo retirado
  [V, CF, "where business_id = $1 and class = $2 and status = 'on'`", "where business_id = $1 and class = $2`"], // «dejar de declarar» limpia el retiro
  [V, CF, 'export async function dejarDeDeclarar', 'const _y = "update licenses set status = 1";\nexport async function dejarDeDeclarar'], // declarar toca licencias
  [V, AH, '!s.puede("neg", "editar")', 'false'], // sin permiso
  [V, AH, 'if (await esSuNegocio(c, s.id, negocio)) return', 'if (false) return'], // su propio negocio
  [V, AH, ' and (cardinality($3::text[]) = 0 or b.city_id = any($3::text[]))', ' and $3::text[] is not null'], // otra ciudad
  [V, 'apps/web/app/(app)/publica/acciones.ts', 'if (d.cat === "NEG-HOGAR") await confianzaDelAlta(c, slug, me.id, dv.cx);', ''], // el alta no lo declara
  [C, M + '0831_garantia_del_trabajo.sql', 'create trigger operation_warranties_solo_insercion before update or delete', 'create trigger operation_warranties_solo_insercion before delete'], // se puede cambiar
  [C, M + '0831_garantia_del_trabajo.sql', " and new.details->'warr' is null", ''], // el regreso estrena garantía
  [C, M + '0834_no_me_siento_seguro.sql', 'select tolatino_privilegios();', 'drop trigger operations_garantia on operations;\nselect tolatino_privilegios();'], // otra migración lo quita
  [C, CF, 'from operation_warranties where operation_id = $1::bigint', 'from work_warranties where id = $1::bigint'], // la de hoy
  [C, CF, "update work_warranties set status = 'withdrawn'", "update work_warranties set months = 1, status = 'withdrawn'"], // edita la anterior
  [S, M + '0834_no_me_siento_seguro.sql', 'alter table safety_reports force row level security;', ''], // sin RLS forzada
  [S, M + '0834_no_me_siento_seguro.sql', 'revoke update, delete on safety_reports from tolatino_app;', ''], // se cambia
  [S, 'apps/web/lib/citas-panel.ts', 'import "server-only";', 'import "server-only";\nconst _x = "select 1 from safety_reports";'], // el panel lo lee
  [S, SG, 'await abrirCaso({ userId: yo, negocio: null }', 'await abrirCaso({ userId: yo, negocio: o.id }'], // el caso con el negocio
  [S, SG, "m.status = 'active' and (m.id = o.member_id or m.kind = 'owner')", "m.status = 'active'"], // cualquiera del equipo
  [S, D + 'acciones-seguridad.ts', '(await mismoOrigen()) ? await yo() : null', 'await yo()'], // otro origen
  [S, SG, 'enVisita: { id: o.id, ciudad: o.ciudad }', 'enVisita: null'], // sin la visita: no se sabe quién es la otra parte
  [S, 'apps/web/lib/soporte-equipo.ts', ' and not caso_reservado(c.id, $3::uuid)', ''], // la ficha del caso, por su número
  [S, 'apps/web/lib/admin-colas.ts', 'q.id = $1 and ${NO_RESERVADO("$2")}', 'q.id = $1 and $2::uuid is not null'], // la ficha en Colas
  [S, D + 'NoMeSientoSeguro.tsx', 'href="tel:911"', 'href="/ayuda"'], // sin el 911
  [V, CF, 'const NUMERO = ', '// el número\nconst NUMERO = ', false], // control: un comentario
];
let bien = 0;
if (!SOLO_TEXTOS) LOTE.preparar(casos.map((c) => c[0]), R); // un proceso por guardián, con el árbol limpio
for (const [g, f, a, b, debeCaer = true] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { if (SOLO_TEXTOS) execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); else LOTE.correrGuardian(g, R); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  const ok = falla === debeCaer && (!falla || out.includes(g));
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${debeCaer ? 'al revés' : 'no cae (control)'} (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (ok) bien++;
}
LOTE.cerrar();
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
