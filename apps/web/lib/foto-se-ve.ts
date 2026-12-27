/* Seguridad · S-84 · Quien LEE una foto usa la misma condición que decide si su archivo está en su dirección pública (archivo_se_ve, 1127): si no se ve, null, y
   la pantalla pinta el hueco sin foto. Para lo que lee otra persona después de que algo cambió (pedidos, citas, reservas, guardados, mensajes, perfiles).
   No la necesita quien ya pide que esté en vivo, ni el panel o el admin, que la siguen viendo por su ruta (/api/medios/fuera/…).
   Trozos de SQL: cada uno recibe el alias de su tabla, siempre un texto fijo del código. Guardián loOcultoNoQuedaAbierto (cuenta las lecturas directas). */
export const FOTO_ITEM = (i: string) => `case when archivo_se_ve('item', ${i}.id::text) then ${i}.photos[1] end`;
export const FOTO_CUENTA = (u: string) => `case when archivo_se_ve('cuenta', ${u}.id::text) then ${u}.photo_url end`;
export const FOTO_PERSONA = (m: string) => `case when archivo_se_ve('member', ${m}.id::text) then ${m}.photo_url end`;
export const LOGO_NEG = (b: string) => `case when archivo_negocio_se_ve(${b}.id) then ${b}.logo_url end`;
export const FOTO_NEG = (b: string) =>
  `(select fm.url from media fm where fm.owner_kind = 'business' and fm.owner_id = ${b}.id and fm.status = 'visible' and archivo_negocio_se_ve(${b}.id) order by fm.sort limit 1)`;
/* El logo o, si no tiene, la primera foto. */
export const CARA_NEG = (b: string) => `coalesce(${LOGO_NEG(b)}, ${FOTO_NEG(b)})`;
export const FOTO_EVENTO = (e: string) =>
  `(select fm.url from media fm where fm.owner_kind = 'event' and fm.owner_id = ${e}.id::text and fm.status = 'visible' and archivo_se_ve('event', ${e}.id::text) order by fm.sort, fm.created_at limit 1)`;
