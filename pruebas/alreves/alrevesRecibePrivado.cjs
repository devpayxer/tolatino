// Prueba al revés del guardián recibePrivado (30 dic, C-7a: los datos de quien recibe un pedido de otra persona).
const L = 'apps/web/lib/recibe-otra.ts', PE = 'apps/web/lib/pedir.ts', RT = 'apps/web/lib/datos/retener.ts', M = 'packages/db/migrations/1502_pedir_para_otra_persona.sql', PD = 'apps/web/lib/pedidos.ts', MAPA = 'packages/db/mapa-de-datos.json';
const bien = require('../lib/alreves-casos.cjs')('recibePrivado', [
  [PD, 'import ', 'export const espia = "select nombre from operation_recibe";\nimport ', 'solo lo hace lib/recibe-otra.ts'],
  [L, 'case when ${VE_TELEFONO("o")} then r.telefono end as telefono', 'r.telefono', 'mientras vería el del cliente'],
  [L, 'select 1 from operation_recibe r where r.operation_id = $1::bigint', 'select r.nombre from operation_recibe r where r.operation_id = $1::bigint', 'nunca sus datos'],
  [L, 'soloLectura() || ', '', 'solo a quien los atiende'],
  [L, ' and atiende_pedidos(o.business_id, $3::uuid)', '', 'solo a quien los atiende'],
  [L, 'where o.user_id = $1::uuid and o.number = $2`', 'where $1::uuid is not null and o.number = $2`', 'solo sus pedidos'],
  [L, 'export function errorRecibe', 'export const reg = (v: Recibe) => console.log(v.nombre);\nexport function errorRecibe', 'no van a avisos, registros'],
  [PE, '    if (conAlcohol && RB.v)', '    if (false && RB.v)', 'sin DoorDash ni alcohol'],
  [PE, 'if (RD && RB.v)', 'if (false)', 'sin DoorDash ni alcohol'],
  [PE, 'if (RB.v) await guardarRecibe(c, { opId, userId, negocio: b.id, v: RB.v });', 'if (RB.v) await guardarRecibe(c, { opId, userId, negocio: b.id, v: RB.v }); void RB.v.nombre;', 'no se copian al pedido'],
  [M, "and p_user = acceso_usuario() ", '', 'solo los suyos'],
  [M, "and o.status = 'confirmed' and r.purged_at", 'and r.purged_at', 'mientras lo lleva'],
  [M, 'if o.alcohol then', 'if false then', 'sin alcohol'],
  [RT, '  await una("recibe", () => retenerRecibe());\n', '', 'se vacían'],
  [MAPA, '"nombre": "null", "telefono": "null"', '"nombre": "null"', 'al borrar la cuenta se vacían'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
