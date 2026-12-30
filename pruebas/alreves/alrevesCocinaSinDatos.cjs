// Prueba al revés del guardián cocinaSinDatos (31 dic, C-4b: la pantalla de la cocina y el ticket).
const L = 'apps/web/lib/cocina-estaciones.ts', AC = 'apps/web/app/panel/acciones-comida.ts', M = 'packages/db/migrations/1505_estaciones_de_cocina.sql';
const bien = require('../lib/alreves-casos.cjs')('cocinaSinDatos', [
  [L, "coalesce(o.confirmed_at, o.sent_at) as aceptado,", "coalesce(o.confirmed_at, o.sent_at) as aceptado, (select u.phone from users u where u.id = o.user_id) as tel,", 'no lee quién pidió'],
  [L, "coalesce(o.confirmed_at, o.sent_at) as aceptado,", "coalesce(o.confirmed_at, o.sent_at) as aceptado, o.total_cents as t,", 'ni el dinero'],
  [L, ' and atiende_pedidos(b.id, $2::uuid)`', ' and $2::uuid is not null`', 'la cocina es solo de su negocio'],
  [L, "from operations o join cities c on c.id = o.city_id where o.business_id = $1 and", "from operations o join cities c on c.id = o.city_id where $1::text is not null and", 'la cocina es solo de su negocio'],
  [L, "nullif(btrim(u.first_name), '') as nombre,", "nullif(btrim(u.first_name || ' ' || u.last_name), '') as nombre,", 'el ticket no lleva'],
  [L, "o.status in ('confirmed', 'done') and atiende_pedidos(o.business_id, $3::uuid)", "o.status in ('confirmed', 'done') and $3::uuid is not null", 'el ticket es solo de su negocio'],
  [L, 'mira ? f.lineas.map((l) => ({ ...l, i: null })) : f.lineas', 'f.lineas', 'las notas, solo mientras'],
  [L, "o.stage is distinct from 'on_the_way' and atiende_pedidos(o.business_id, $3::uuid)", "o.stage is distinct from 'on_the_way'", '«hecho» lo dice quien atiende'],
  [AC, 'export async function cocinaHecha(id: string, x: { numero: string; estacion: string | null; hecha: boolean }): Promise<Res> {\n  const a = await entrar(id, "ord");', 'export async function cocinaHecha(id: string, x: { numero: string; estacion: string | null; hecha: boolean }): Promise<Res> {\n  const a = await entrar(id, "home");', 'cocinaHecha pide su permiso'],
  [M, 'e.business_id = o.business_id', 'true', 'dos negocios'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
