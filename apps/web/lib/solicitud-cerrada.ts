import "server-only";
import { DESTINO_VIVO } from "./fotos-privadas";

/* S-103 (24 dic) · Los avisos al negocio sobre una solicitud llevan el nombre de la persona o a cuántas millas está. Su texto se lee entero mientras el destino de ese negocio sigue vivo
   (DESTINO_VIVO, la misma regla del detalle, «Respondidas» y las fotos); después queda el número. La decide la base al leer: la campana (misAvisos), el SMS de respaldo y el archivo con
   sus datos. `n`: el nombre o alias de notifications. El negocio sale del enlace del propio aviso (/panel/<negocio>/…); sin enlace (los
   «eligieron a otro» ya guardados) se lee como cerrada. */
export const AVISOS_DE_SOLICITUD = ["biz_preest", "biz_pq", "biz_tr", "biz_pz", "biz_em", "pq_cerrado", "pz_cerrado"] as const;
export const AVISO_CERRADO = (n: "n" | "notifications") => `(${n}.ref_kind = 'request' and ${n}.tpl in ('${AVISOS_DE_SOLICITUD.join("', '")}')
  and not exists (select 1 from service_requests r join request_targets t on t.request_id = r.id where r.number = ${n}.ref_id and t.business_id = split_part(${n}.href, '/', 3) and ${DESTINO_VIVO}))`;
/* El texto que queda, en el idioma de quien lo lee (u = users). */
export const TEXTO_CERRADO = (n: "n" | "notifications", u: string) => `case when ${u}.lang = 'en' then 'Request ' || ${n}.ref_id || ' is no longer open for your business.' else 'La solicitud ' || ${n}.ref_id || ' ya no está abierta para tu negocio.' end`;
