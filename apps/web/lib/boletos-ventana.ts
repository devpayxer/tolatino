import "server-only";
/* 23 dic (Seguridad · S-61) · El primer día de UN boleto: de él se cuentan los plazos para cancelarlo, transferirlo y cambiarle el nombre. En un evento de varios días la orden vive en el
   último (evt_ancla), así que la fecha de la orden no sirve: el boleto del jueves cierra contando desde el jueves y el pase desde su primer día (bol_fechas_validas, que ya deja fuera un
   día cancelado). La MISMA expresión en la hoja, en la orden y donde se decide. Espera t = tickets y d = la fecha de su orden. Guardián boletosDineroJusto. */
export const INICIO_BOLETO = `(select coalesce(min(z.starts_at), d.starts_at) from unnest(bol_fechas_validas(t.id)) f(id) join event_dates z on z.id = f.id)`;
/* Seguridad · S-95 · Lo que ya volvió de UN cobro de boletos (alias p = payments) lo dice la única cuenta de la base (0612, lib/cobro-queda.ts). La MISMA en lo que enseña la hoja del
   equipo y en lo que se anota al devolver. En duda (una nuestra que Stripe pudo hacer ya, o una resuelta a mano sin confirmar) nadie decide con ella: se espera. */
export const DEVUELTO_COBRO = `cobro_devuelto(p.id)`;
export const DEVUELTO_EN_DUDA = `(cobro_en_duda(p.id) is not null)`;
/* Una persona del equipo sí puede con la resuelta a mano (ya miró Stripe): su tope es el de la base, y solo la que va en camino la hace esperar. */
export const QUEDA_EQUIPO = `cobro_tope_equipo(p.id)`;
export const EN_CAMINO = `(cobro_en_duda(p.id) is not distinct from 'camino')`;
