// Prueba al revés del guardián recibeEnLaBase (1 ene, Comida: quién ve los datos de quien recibe lo decide la base).
const M = 'packages/db/migrations/1520_recibe_quien_lo_ve.sql', L = 'apps/web/lib/recibe-otra.ts', V = 'apps/web/lib/ve-telefono.ts', J = 'packages/db/rls.json';
const bien = require('../lib/alreves-casos.cjs')('recibeEnLaBase', [
  [M, "using (coalesce((select acceso_texto()) like 'sistema:%', false) or", 'using (coalesce(business_id = (select acceso_negocio()), false) or', 'solo quien pidió y el sistema'],
  [M, 'select tolatino_privilegios();', 'alter table operation_recibe disable row level security;\nselect tolatino_privilegios();', 'su RLS puesta y forzada'],
  [J, '"operation_recibe": { "clase": "datos", "politica": "persona_sola"', '"operation_recibe": { "clase": "datos", "politica": "pago"', 'persona_sola'],
  [M, ' and p_user = acceso_usuario()', '', 'solo quien entró y los atiende hoy'],
  [M, ' and atiende_pedidos(o.business_id, p_user)', '', 'solo quien entró y los atiende hoy'],
  [M, 'then r.telefono end, r.nota', 'then r.telefono else r.telefono end, r.nota', 'la misma regla que lib/ve-telefono.ts'],
  [V, "${o}.status = 'done' and ${o}.done_at", "${o}.status <> 'pending' and ${o}.done_at", 'la misma regla que lib/ve-telefono.ts'],
  [M, 'select acceso_ve_todo() and exists', 'select exists', 'solo para el equipo'],
  [L, '{ usuario: persona }', '{ negocio }', 'con la persona que entró'],
  [M, 'revoke execute on function recibe_de_negocio(text, uuid, text[]) from public;', '', 'solo la llama la app'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
