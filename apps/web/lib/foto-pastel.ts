/* C-7c · Las fotos públicas de un pastel a la medida (los trabajos del negocio): las que pasaron la revisión y siguen puestas. */
export const FOTO_PASTEL = (id: string) => `array(select q.url from medida_pastel_fotos x join media q on q.id = x.media_id where x.pastel_id = ${id} and x.quitada_at is null and not q.private and q.status = 'visible' and q.purged_at is null order by x.sort, q.id)`;
