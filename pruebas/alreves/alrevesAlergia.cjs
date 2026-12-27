// Prueba al revés del guardián alergiaPrivada (23 dic, C-6 pieza 7: la petición de alergia de un pedido es un dato de salud).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([alergiaPrivada]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'alergiaPrivada';
const L = 'apps/web/lib/alergia-pedido.ts', C = 'apps/web/lib/alergia-comun.ts', M = 'packages/db/migrations/0855_peticion_alergia.sql', RT = 'apps/web/lib/datos/retener.ts';
const MAPA = 'packages/db/mapa-de-datos.json', RLS = 'packages/db/rls.json', P = 'apps/web/app/(app)/n/[id]/pagar/AlergiaPedido.tsx';
const AL_FINAL = null; // sin texto que cambiar: el defecto se agrega al final del archivo
const LEE = '\nexport const _x = "select nota from operation_allergies";\n', TRAE = '\nexport const _x = () => import("@/lib/alergia-pedido");\n';
// [archivo, texto, defecto, lo que dice el guardián]
const casos = [
  // (a) y (b) Dónde se nombra.
  ['apps/web/lib/pedidos.ts', AL_FINAL, LEE, 'solo se lee y escribe en lib/alergia-pedido.ts'],
  ['apps/web/lib/datos/fusionar.ts', AL_FINAL, LEE, 'solo se lee y escribe en lib/alergia-pedido.ts'], // su línea de la lista vale; una consulta, no
  ['apps/web/lib/datos/exportar.ts', AL_FINAL, LEE, 'solo se lee y escribe en lib/alergia-pedido.ts'],
  ['apps/web/lib/barrido.ts', AL_FINAL, '\nexport const _x = "select alergias_retener(1)";\n', 'la llama solo la retención'],
  ...['repartidor', 'avisos', 'drive-despacho', 'compa/contexto-negocio'].map((f) => [`apps/web/lib/${f}.ts`, AL_FINAL, TRAE, 'no llega al repartidor']),
  ['packages/db/migrations/0852_opciones_en_dos_pasos.sql', AL_FINAL, '\ncreate view alergias_todas as select * from operation_allergies;\n', 'otra migración toca operation_allergies'],
  // (c) Quién pide.
  [L, 'if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: x.userId });', '', 'guardarPeticion: declara quién pide'],
  [L, 'qAcceso<Fila>({ equipo: l.equipo }', 'qAcceso<Fila>({ sistema: "soporte" }', 'cada lector declara lo suyo'],
  [L, ' and atiende_pedidos(o.business_id, $3::uuid)`, [op, l.negocio', '`, [op, l.negocio', 'solo quien atiende pedidos'],
  [L, 'if (soloLectura() || !uuidONulo(l.persona))', 'if (!uuidONulo(l.persona))', 'solo quien atiende pedidos'],
  [L, " and rp.section = 'sop' and rp.action = 'ver' and rp.allowed", '', 'solo con el permiso de Soporte'],
  [P, 'No escribas nombres ni edades', 'Cuenta lo que quieras', 'no lleva el nombre de nadie'],
  [L, "s.user_id = $3::uuid and s.status = 'active'", 's.user_id = $3::uuid', 'solo en sus ciudades y estando activo'],
  [L, AL_FINAL, '\nexport async function todas(c: Q) { return c.query(`select nota from operation_allergies`); }\n', 'otra función toca operation_allergies'],
  [L, "a.purged_at is null and atiende_pedidos(o.business_id, $3::uuid)`, [negocio", "a.purged_at is null and $3::uuid is not null`, [negocio", 'la cocina ve las alergias aceptadas'],
  [L, 'if (soloLectura() || !uuidONulo(persona)', 'if (!uuidONulo(persona)', 'la cocina ve las alergias aceptadas'],
  ['apps/web/app/panel/[id]/[[...r]]/page.tsx', 'persona: acc.soloVer ? null : acc.yo.id', 'persona: acc.yo.id', 'sin ella para el equipo'],
  // (d) Nada se copia.
  [L, 'JSON.stringify({ pedido: `#${o.number}` })', 'JSON.stringify({ pedido: `#${o.number}`, respuesta: x.respuesta })', 'nunca la alergia'],
  [L, '  if (!r.rowCount) return YA;\n', '  if (!r.rowCount) { console.error("alergia", x); return YA; }\n', 'no va a registros ni avisos'],
  [P, '  const marcar = (', '  localStorage.setItem("alergia", valor.nota);\n  const marcar = (', 'no se guarda en el teléfono'],
  // (e) Decide una persona.
  [L, 'if (!op) return true;', 'if (!op) return false;', 'ante la duda, decide una persona'],
  [L, 'select alergia_pide_persona($1::bigint) as pide', "select exists (select 1 from operations where id = $1::bigint and status = 'x') as pide", 'sin depender de la RLS'],
  [C, ' || a.some((k) => !NUEVE.includes(k))', '', 'un alérgeno desconocido se rechaza'],
  [P, 'Ninguna cocina puede garantizar cero contacto', 'La cocina garantiza cero contacto', 'nadie garantiza cero contacto'],
  // (f) La base.
  [M, 'alter table operation_allergies force row level security;', '', 'RLS forzada'],
  [M, "using (coalesce((select acceso_texto()) like 'sistema:%', false)", 'using ((select acceso_ve_todo())', 'el equipo solo con un caso abierto'],
  [M, "if o.status is distinct from 'pending' then raise", "if o.status = 'done' then raise", 'no nace aceptado'],
  [M, ' or not coalesce(atiende_pedidos(o.business_id, new.answered_by), false) then raise', ' then raise', 'contesta una vez quien atiende pedidos'],
  [M, "raise exception 'alergia: la petición no tiene su forma'", "raise exception 'alergia: la petición no tiene su forma: %', new.nota", 'no llevan lo que escribió la persona'],
  [M, 'returns boolean language sql stable security definer set search_path = public, pg_temp as $$\n  select exists (select 1 from operation_allergies', 'returns boolean language sql stable as $$\n  select exists (select 1 from operation_allergies', 'corre como su dueño'],
  [M, 'alergias boolean not null default true', 'alergias boolean not null default false', 'el negocio las atiende'],
  [RT, '  await una("alergias", () => retenerAlergias());\n', '', 'la retención de la petición corre'],
  [MAPA, '"exporta": "peticiones_de_alergia", ', '', 'se exporta'],
  [RLS, '"politica": "alergia"', '"politica": "operacion"', 'su política «alergia»'],
  // (e2) El enganche con el pedido y el cambio propuesto.
  ['apps/web/lib/pedir.ts', ' && !pa.peticion;', ';', 'no nace aceptado'],
  ['apps/web/lib/pedir.ts', 'if (!pa.ok) return pa;', '', 'no nace aceptado'],
  ['apps/web/lib/pedidos.ts', 'espera === "negocio" && !x.peticion', 'espera === "negocio" && false', 'no acepta'],
  ['apps/web/lib/pedidos.ts', 'espera === "cliente" && !x.cliente', 'espera === "cliente" && false', 'no acepta'],
  ['apps/web/lib/pedidos.ts', '(paso !== "aceptar" || espera !== "cliente")', 'paso !== "aceptar"', 'nunca su propio pedido'],
  ['apps/web/app/panel/acciones-pedidos.ts', '{ peticion: conPeticion === true,', '{ peticion: true,', 'con la petición delante'],
  ['apps/web/lib/alergia-pedido.ts', '{ es: "El negocio propuso un cambio", en: "The business suggested a change" }', '{ es: x_ajuste, en: "The business suggested a change" }', 'nunca cuál'],
  ['packages/db/migrations/0855_peticion_alergia.sql', 'if alergia_pide_persona(new.id) then raise exception', 'if false then raise exception', 'venga de donde venga'],
  ['packages/db/migrations/0855_peticion_alergia.sql', 'alergia_espera(p_op bigint) returns text language sql stable security definer', 'alergia_espera(p_op bigint) returns text language sql stable', 'dice a quién espera'],
  ['packages/db/migrations/0855_peticion_alergia.sql', 'nota = null, ajuste = null, purged_at', 'nota = null, purged_at', 'se borra con la petición'],
  // C-10 · la comida por semana: una sola escritura, al nacer el pedido ya cobrado
  ['packages/db/migrations/1432_comida_por_semana.sql', "d.alergia_nota, d.respuesta, d.contesto_por, d.contesto_at);", "d.alergia_nota, 'aceptada', s.publicada_por, now());", 'solo copia la alergia de su plan con la respuesta de verdad'],
  ['packages/db/migrations/1432_comida_por_semana.sql', 'and semana_cerrando(new) then', 'then', 'solo copia la alergia de su plan con la respuesta de verdad'],
];
let bien = 0, total = 0;
const correr = (dice) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, 'el guardián no dijo nada']; }
  catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); return [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que}) → ${out.trim().slice(0, falla ? 170 : 400)}`); if (falla) bien++; };
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (a !== AL_FINAL && !orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, a === AL_FINAL ? orig + b : orig.replace(a, () => b));
  let r; try { r = correr(dice); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${(a ?? b).trim().slice(0, 50)}`, r);
}
// (g) La excepción de ninosSinDatosSensibles es SOLO la petición del pedido: lo médico en otro sitio, o con otras palabras en la misma 0855, sigue prohibido.
const OTRA = 'packages/db/migrations/0852_opciones_en_dos_pasos.sql', EDU = 'apps/web/lib/ninos-privado.ts';
for (const [f, b] of [
  [M, '\nalter table operation_allergies add column diagnosis text;\n'],
  [M, '\nalter table class_enrollments add column alergias text[];\n'],
  [M, '\nalter table users add column if not exists alergias boolean not null default true;\n'],
  [M, '\nalter table operation_allergies add column birth_date date;\n'],
  [M, "\nselect 1; raise exception 'alergia: diagnosis de la persona';\n"],
  [OTRA, '\nalter table menu_settings add column if not exists alergias boolean not null default true;\n'],
  [EDU, '\nexport const alergias = 1;\n'],
]) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  fs.writeFileSync(ruta, orig + b);
  let r; try { execSync('node guardianes/run.mjs --solo ninosSinDatosSensibles', { cwd: R, stdio: 'pipe' }); r = [false, 'pasó sin avisar']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.includes('[ninosSinDatosSensibles]') && x.includes(f)); r = [!!l, l ?? String(e.stderr).slice(0, 200)]; } finally { fs.writeFileSync(ruta, orig); }
  informe(`salud fuera del pedido: ${b.trim().slice(0, 60)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
