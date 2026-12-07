// Prueba al revés del encargo 9w-12q1 (7 dic; auditoría del triángulo de 9w, hueco 1): el código de entrega del tramo bloqueado lo abre SOLO
// tramo_codigo_abrir (guardián codigoDelTramoSoloLoAbreLaBase) y el equipo no abre lo suyo (equipoNoActuaSobreSuPersona / equipoNoActuaSobreSuNegocio).
// Solo textos (sin base): cada caso siembra el defecto de una clase cazada y su guardián lo caza ([guardián] en la salida); los controles no caen; cada
// archivo se restaura siempre y los guardianes quedan limpios. Lo que pasa de verdad (la base, la librería, la pantalla) está en pruebas/e2e/adm9w12q1.cjs.
// Uso: node pruebas/alreves/alreves9w12q1.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const MIG = 'packages/db/migrations/0308_abrir_codigo_del_tramo_12q1.sql', L = 'apps/web/lib/reparto-codigo-admin.ts', AV = 'apps/web/app/admin/acciones-reparto-vivo.ts', V = 'apps/web/app/admin/Reparto9w.tsx',
  AD = 'apps/web/lib/admin-reparto-9w.ts', OTRO = 'apps/web/lib/reparto-admin-vivo.ts';
const A = 'codigoDelTramoSoloLoAbreLaBase';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer, (segundo texto, su cambio)]
  // La base decide.
  [A, 'abrir sin candado del tramo', MIG, 'select * into l from delivery_legs where id = p_leg for update;', 'select * into l from delivery_legs where id = p_leg;', true],
  [A, 'abrir sin candado del código', MIG, 'select * into c from delivery_leg_codes where leg_id = p_leg for update;', 'select * into c from delivery_leg_codes where leg_id = p_leg;', true],
  [A, 'abrir un código que no está bloqueado', MIG, 'c.leg_id is null or c.locked_at is null or c.verified_at is not null then raise exception', 'c.leg_id is null then raise exception', true],
  [A, 'abrir con el tramo fuera de la entrega', MIG, "  if l.status <> 'at_dropoff' then raise exception 'tramo_codigo_abrir: ese tramo no está en la entrega'; end if;\n", '', true],
  [A, 'abrir más de una vez por tramo', MIG, "if exists (select 1 from delivery_leg_code_opens o where o.leg_id = p_leg) then raise exception", "if false then raise exception", true],
  [A, 'abrir sin «Transacciones › aprobar» en la base', MIG, "if not found or not equipo_puede(p_actor, 'tx', 'aprobar') then raise exception", "if not found then raise exception", true],
  [A, 'abrir fuera de las ciudades del rol', MIG, "(cardinality(coalesce(ciudades, '{}')) > 0 and not l.city_id = any(ciudades)) then raise exception", "false then raise exception", true],
  [A, 'abrir lo suyo (quien pidió o quien lleva)', MIG, 'unnest(array[s.requested_by, drv])', 'unnest(array[]::uuid[])', true],
  [A, 'abrir lo de un negocio suyo', MIG, "or (s.business_id is not null and es_su_negocio(p_actor, array[s.business_id])) then", "then", true],
  [A, 'abrir sin motivo', MIG, 'if char_length(m) < 3 or char_length(m) > 200 then raise exception', 'if char_length(m) > 200 then raise exception', true],
  [A, 'abrir sin dejar su apertura', MIG, '  insert into delivery_leg_code_opens (leg_id, operation_id, city_id, opened_by, reason, attempts_before, locked_at) values (l.id, l.operation_id, l.city_id, p_actor, m, c.attempts, c.locked_at);\n', '', true],
  [A, 'reiniciar ANTES de dejar la apertura', MIG, '  insert into delivery_leg_code_opens (leg_id, operation_id, city_id, opened_by, reason, attempts_before, locked_at) values (l.id, l.operation_id, l.city_id, p_actor, m, c.attempts, c.locked_at);\n  update delivery_leg_codes set attempts = 0, locked_at = null where leg_id = p_leg;\n', '  update delivery_leg_codes set attempts = 0, locked_at = null where leg_id = p_leg;\n  insert into delivery_leg_code_opens (leg_id, operation_id, city_id, opened_by, reason, attempts_before, locked_at) values (l.id, l.operation_id, l.city_id, p_actor, m, c.attempts, c.locked_at);\n', true],
  [A, 'abrir sin la auditoría del motivo', MIG, "jsonb_build_object('intentos', 0, 'bloqueado', false), new.reason);", "jsonb_build_object('intentos', 0, 'bloqueado', false), null);", true],
  [A, 'una apertura sin auditar (sin su trigger después de insertar)', MIG, 'after insert on delivery_leg_code_opens for each row execute function delivery_leg_code_opens_auditar();', 'after update on delivery_leg_code_opens for each row execute function delivery_leg_code_opens_auditar();', true],
  [A, 'la función abre sin pasar por la regla', MIG, '  m := tramo_codigo_apertura_valida(p_leg, p_actor, p_reason);\n', "  m := btrim(p_reason);\n", true],
  [A, 'vuelve la bandera de sesión', MIG, '  update delivery_leg_codes set attempts = 0, locked_at = null where leg_id = p_leg;\n', "  perform set_config('tl.tramo_codigo_abrir', '1', true);\n  update delivery_leg_codes set attempts = 0, locked_at = null where leg_id = p_leg;\n", true],
  [A, 'el trigger reinicia sin una apertura de esta transacción', MIG, 'o.leg_id = old.leg_id and o.at = now() and', 'o.leg_id = old.leg_id and', true],
  [A, 'el trigger deja reiniciar a cualquier número', MIG, 'old.verified_at is null and new.attempts = 0 and new.locked_at is null', 'old.verified_at is null and new.locked_at is null', true],
  [A, 'el trigger obedece a una bandera de sesión', MIG, "  if old.locked_at is not null and old.verified_at is null and new.attempts = 0", "  if current_setting('tl.tramo_codigo_abrir', true) = '1' then return new; end if;\n  if old.locked_at is not null and old.verified_at is null and new.attempts = 0", true],
  [A, 'el bloqueo con la hora de la transacción (una apertura serviría para otro bloqueo)', MIG, 'then clock_timestamp() end where leg_id = p_leg;', 'then now() end where leg_id = p_leg;', true],
  [A, 'el trigger deja cambiar el código', MIG, "  if (new.leg_id, new.operation_id, new.city_id, new.code, new.created_at) is distinct from (old.leg_id, old.operation_id, old.city_id, old.code, old.created_at) then\n    raise exception 'delivery_leg_codes: el código no cambia';\n  end if;\n", '', true],
  [A, 'una apertura escrita a mano con la hora que quiera', MIG, '  new.at := now();\n', '', true],
  [A, 'una apertura a mano sin la regla entera (solo el bloqueo)', MIG, 'if new.reason is distinct from tramo_codigo_apertura_valida(new.leg_id, new.opened_by, new.reason) then', 'if false then', true],
  [A, 'la apertura se puede cambiar (sin su trigger de solo inserción)', MIG, 'before update or delete on delivery_leg_code_opens for each row execute function envio_solo_insercion();', 'before insert on delivery_leg_code_opens for each row execute function envio_solo_insercion();', true],
  [A, 'dos aperturas por tramo (sin unique)', MIG, 'leg_id          bigint not null unique references delivery_legs (id),', 'leg_id          bigint not null references delivery_legs (id),', true],
  [A, 'una migración posterior deja el trigger sin la regla', MIG, '\ncommit;', "\ncreate or replace function delivery_leg_codes_antes() returns trigger language plpgsql as $$ begin return new; end $$;\ncommit;", true],
  // La app.
  [A, 'la app abre sin «Transacciones › aprobar»', L, 'if (!s.puede("tx", "aprobar")) return no("Tu rol no abre códigos."', 'if (!s.puede("tx", "ver")) return no("Tu rol no abre códigos."', true],
  [A, 'la app abre sin acotar a las ciudades del rol', L, "l.city_id = any($2::text[])) for update of l", "l.city_id is not null) for update of l", true],
  [A, 'la app audita ella misma (doble renglón)', L, '      return { ok: true as const, numero: j.numero, repartidor: j.repartidor };', '      await c.query(`insert into audit_entries (actor_kind, action, target_kind) values (\'staff\', \'reparto.codigo.abrir\', \'delivery_leg\')`);\n      return { ok: true as const, numero: j.numero, repartidor: j.repartidor };', true],
  [A, 'abrir sin avisar al repartidor', L, 'await avisar(r.repartidor, "drv_codigo_abierto", { num: r.numero }', 'await avisar(r.repartidor, "otro_aviso", { num: r.numero }', true],
  [A, 'otra librería reinicia el código a mano', OTRO, '\nexport ', '\nconst _x = `update delivery_leg_codes set attempts = 0, locked_at = null where leg_id = 1`;\nexport ', true],
  [A, 'otra librería llama a la función (sin las reglas de la app)', OTRO, '\nexport ', '\nconst _y = `select tramo_codigo_abrir(1, null, \'x\')`;\nexport ', true],
  [A, 'la acción sin la sesión del equipo', AV, 'if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no abre códigos."', 'if (!s) return no(E2("Tu rol no abre códigos."', true],
  [A, 'el botón sale con solo mirar (sin puedeAbrirCodigo)', V, 'if (t.puedeAbrirCodigo) B.push(', 'if (t.codigoBloqueado) B.push(', true],
  [A, 'el detalle ofrece abrir un código ya abierto antes', AD, 'aprobar && bloq && !k!.en', 'aprobar && bloq', true],
  [A, 'el detalle ofrece abrir fuera de la entrega', AD, ' && l.estado === "at_dropoff";', ';', true],
  [A, 'el detalle lee el código', AD, '`select k.leg_id::text as tramo, k.locked_at is not null as bloqueado,', '`select k.leg_id::text as tramo, k.code as codigo, k.locked_at is not null as bloqueado,', true],
  // Lo suyo (los guardianes de siempre ya cubren la acción nueva).
  ['equipoNoActuaSobreSuPersona', 'abrir sin preguntar por su persona', L, '      if (await esSuPersona(c, s.id, k.pide, k.repartidor)) return no(', '      if (false && await esSuPersona(c, s.id, k.pide, k.repartidor)) return no(', true],
  ['equipoNoActuaSobreSuNegocio', 'abrir sin preguntar por su negocio', L, '      if (await esSuNegocio(c, s.id, k.negocio)) return no(', '      if (false && await esSuNegocio(c, s.id, k.negocio)) return no(', true],
  // Controles: no deben caer.
  [A, 'control: otro estilo del botón', V, 'l: E2("Abrir el código", "Open the code"), v: "secondary"', 'l: E2("Abrir el código", "Open the code"), v: "danger"', false],
  [A, 'control: otra palabra del aviso', MIG, 'Pídeselo otra vez a quien recibe y escríbelo en la puerta.', 'Pídeselo otra vez a quien recibe y escríbelo en la puerta, por favor.', false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer, a2, b2] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a) || (a2 && !orig.includes(a2))) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${(orig.includes(a) ? a2 : a).slice(0, 70)}`); continue; }
    const sembrado = orig.replace(a, () => b);
    fs.writeFileSync(ruta, a2 ? sembrado.replace(a2, () => b2) : sembrado);
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
