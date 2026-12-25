import "server-only";

/* S-105 · De quién es el depósito de una cita en un negocio que renta sillas: de quien renta la silla o del negocio. Lo dice la propia cita (details.cuenta, lo pone lib/citas.ts al
   reservar); en las de antes, si quien la atiende renta. Es la misma cuenta de citas-negocio › pueden y vale aunque después esa persona deje la silla. `o` y `m`: los alias, siempre
   textos fijos, de operations y de business_members (m.id = o.member_id, con left join). Guardián dineroDeLaSilla. */
export const EN_SILLA = (o: string, m: string) => `(${o}.kind = 'appointment' and coalesce(${o}.details->>'cuenta', case when ${m}.kind = 'renter' then 'silla' end, 'negocio') = 'silla')`;
/* Lo mismo, para un cobro que solo sabe de qué operación es. */
export const PAGO_DE_SILLA = (op: string) => `exists (select 1 from operations so left join business_members sm on sm.id = so.member_id where so.id = ${op} and ${EN_SILLA("so", "sm")})`;
/* Lo que ve el panel: quién lo tiene y si es quien está mirando. Nada de su cuenta ni de su cobro. `$n`: el parámetro con la persona que mira. */
export const SILLA_VISTA = (o: string, m: string, quien: string) => `case when ${EN_SILLA(o, m)} then jsonb_build_object('nombre', coalesce(${m}.display_name, ''), 'mia', coalesce(${m}.user_id::text = ${quien}::text, false)) end`;
export type SillaVista = { nombre: string; mia: boolean };
