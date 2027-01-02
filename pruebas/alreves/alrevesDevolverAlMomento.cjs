// Prueba al revés del guardián devolverAlMomento (1 ene: devolver al momento en Comida).
const W = 'apps/web/lib', M = `${W}/ayuda-momento.ts`, P = `${W}/ayuda-platos.ts`, C = `${W}/cobros.ts`, S = 'packages/db/migrations/1514_ayuda_al_momento.sql';
const bien = require('../lib/alreves-casos.cjs')('devolverAlMomento', [
  [M, "then 'su_negocio'", "then null", 'ya no mira: su_negocio'],
  [M, " or x.card_fingerprint = p.card_fingerprint)) >=", ")) >=", 'la misma tarjeta'],
  [M, "x.state in ('pending', 'done', 'fuera')", "x.state in ('done')", 'la que va en camino'],
  [M, '${cfgSql("ayuda_momento_cents")}', '1500', 'sale de Configuración'],
  [M, "where h.id = $1::bigint and flag_en_ciudad('comida.devolver_al_momento', o.city_id)", 'where h.id = $1::bigint', 'apagado no sale ninguna'],
  [M, 'idem: `aym-${help}-p${d.pago}`', 'idem: `aym-${help}-${Date.now()}`', 'su llave fija'],
  [M, 'i.amount_cents as n, i.state as st from instant_refunds i join operations', 'i.amount_cents as n, i.why, i.state as st from instant_refunds i join operations', 'la causa ni la huella'],
  [P, ' and not foto_de_salud(media.id)', '', 'reporte de salud'],
  [P, '    await candadoTarjeta(c, userId, numero);\n', '', 'persona, tarjeta, cobros'],
  [C, ' ?? AL_MOMENTO.exec(idem);', ';', 'antes que el cobro'],
  [C, '  await parteDeFallida(h);\n  if (AL_MOMENTO.test(h.idem ?? "")) await avisaMomento(h.id);', '  await parteDeFallida(h);', 'días después'],
  [S, "status = 'open', respond_by = plazo_ayuda(h.business_id, now())", "status = 'open'", 'con plazo nuevo'],
  [S, 'if s = x.state then return null; end if;', '', 'una sola vez'],
  [S, "create policy acceso on instant_blocks to tolatino_app using ((select acceso_ve_todo()))", 'create policy acceso on instant_blocks to tolatino_app using (true)', 'solo el equipo y el sistema'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
