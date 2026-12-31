// Prueba al revés del guardián notaClientePrivada (31 dic, C-12: las notas de clientes, el cierre del día y los informes).
const W = 'apps/web', L = `${W}/lib/clientes-comida.ts`, C = `${W}/lib/cierre-dia.ts`, AC = `${W}/app/panel/acciones-comida.ts`, M = 'packages/db/migrations/1508_notas_de_clientes.sql', MAPA = 'packages/db/mapa-de-datos.json';
const bien = require('../lib/alreves-casos.cjs')('notaClientePrivada', [
  [`${W}/lib/pedidos.ts`, 'import ', 'export const espia = "select nota from cliente_notas";\nimport ', 'solo lo hace lib/clientes-comida.ts'],
  [L, 'export const clienteValido', 'export const reg = (n: string) => console.log(n);\nexport const clienteValido', 'no van a avisos, registros'],
  [L, ' and atiende_pedidos(b.id, $2::uuid)`', ' and $2::uuid is not null`', 'solo quien atiende pedidos'],
  [L, 'soloLectura() ? { ...f, nota: null, notaAt: null, conNota: false } : f', 'f', 'ni ve ni escribe notas'],
  [L, "DE_AQUI = `o.business_id = $1 and o.status", "DE_AQUI = `$1::text is not null and o.status", 'sus pedidos de ese negocio'],
  [L, "from operations o where o.business_id = $1 and o.kind = 'order' and o.user_id = u.id", "from operations o where o.kind = 'order' and o.user_id = u.id", 'sus últimos pedidos'],
  [AC, 'auditar(c, a, "clientes.nota", { nota: x.habia }, { nota: x.hay })', 'auditar(c, a, "clientes.nota", { nota: x.habia }, { nota: texto })', 'se audita sin su texto'],
  [AC, 'export async function diaEmpieza(id: string, hora: number): Promise<Res> {\n  const a = await entrar(id, "pay");', 'export async function diaEmpieza(id: string, hora: number): Promise<Res> {\n  const a = await entrar(id, "ord");', 'pide Cobros'],
  [C, ' and not cuenta_de_dueno_anterior($1, operacion_cuenta_cobro(o.id))`', '`', 'de su cuenta de hoy'],
  ['apps/web/lib/cobro-tardio.ts', "where o.business_id = $1 and o.kind = 'order' and not o.mayoreo and not cuenta_de_dueno_anterior($1, operacion_cuenta_cobro(o.id)) and k.dado", "where o.business_id = $1 and o.kind = 'order' and k.dado", 'el efectivo del cierre es de ese negocio'],
  [C, "from payments p join operations o on o.id = p.operation_id where o.kind = 'order' and ${MIO} and p.kind = 'tip'", "from payments p join operations o on o.id = p.operation_id where p.kind = 'tip'", 'no empieza por el negocio'],
  [M, 'alter table cliente_notas force row level security;', '', 'RLS forzada'],
  [M, 'o.business_id = new.business_id and o.user_id = new.user_id', 'o.user_id = new.user_id', 'ya pidió ahí'],
  [MAPA, '"accion": "borrar", "exporta": "notas_de_negocios"', '"accion": "borrar"', 'sale en el archivo'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
