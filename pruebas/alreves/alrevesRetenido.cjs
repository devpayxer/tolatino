// Seguridad · S-47 · Prueba al revés del guardián retenidoSeConserva (lo retenido por protección de menores se conserva aparte y lo ve solo un Admin): se
// quita cada pieza de la regla, el guardián debe fallar con SU nombre; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'retenidoSeConserva', L = 'apps/web/lib', API = 'apps/web/app/api';
const M = 'packages/db/migrations/1123_retencion_legal.sql', RL = `${L}/retencion-legal.ts`, FR = `${L}/fotos-revision.ts`, FC = `${L}/fotos-revision-copia.ts`, MED = `${L}/medios.ts`, AP = `${L}/apelaciones.ts`, LEG = `${API}/medios/legal/[id]/route.ts`,
  ACC = 'apps/web/app/admin/acciones-colas.ts', RESP = 'infra/comun/respaldos/respaldar.sh';
const casos = [
  [G, M, "when (new.decision = 'rechazar' and new.motivo = 'menores')", "when (new.decision = 'rechazar' and new.motivo = 'otro')", 'la retención no entra sola'],
  [G, M, "if tg_op = 'DELETE' then raise exception", "if false then raise exception", 'la tabla se puede borrar'],
  [G, M, "perform retencion_exigir_admin(p_staff, 'retencion_levantar');", '', 'levanta cualquiera del equipo'],
  [G, M, "levantada_motivo = p_motivo, datos_cifrados = null", 'levantada_motivo = p_motivo', 'levantar deja los datos'],
  [G, M, 'create trigger media_retenida_no_vuelve_u before update on media', 'create trigger media_zz before update of w on media', 'media sin su respaldo'],
  [G, M, 'if retencion_espera(old.id) then return null; end if;', '', 'se vacía sin su copia'],
  [G, `${L}/datos/purgar.ts`, 'and not retencion_espera(x.id)', '', 'la purga saca lo que espera su copia'],
  [G, `${L}/datos/purgar.ts`, 'datosAntesDePurgar(c, cuenta)', 'toString()', 'la purga no guarda antes los datos'],
  [G, MED, 'if (esCopiaAparte(clave)) { console.error', 'if (false) { console.error', 'borrarObjeto lo borra'],
  [G, MED, 'if (esCopiaAparte(clave)) throw', 'if (false) throw', 'guardarObjeto escribe encima'],
  [G, `${L}/almacen-huerfanas.ts`, '.filter((p) => !esCopiaAparte(p))', '', 'huérfanas lo recorre'],
  [G, `${L}/almacen-huerfanas.ts`, 'esCopiaAparte, listarObjetos', 'esCopiaAparte, borrarCopiaAparte, listarObjetos', 'otro archivo puede sacar la copia'],
  [G, RL, "estado = 'levantada' and copia_fuera_at is null for update", 'copia_fuera_at is null for update', 'la copia sale sin levantarse'],
  [G, FR, 'if (rechazada && r.d.motivo === "menores") await conservar(c, r.id, { datos: x.datos });', '', 'la subida no la conserva'],
  [G, FR, 'for (const x of filas) await conservar(c as PoolClient, x.id);', '', 'el barrido y la capa 3 no la conservan'],
  [G, FR, 'if (await contenidoRetenido(sha, c)) return', 'if (false) return', 'la memoria la deja pasar'],
  [G, FR, 'if (bloquear) await candadoRetencion(c, id);', '', 'filaRev sin candado'],
  [G, FR, ' and not retencion_de_foto(id)', '', 'filaRev la devuelve'],
  [G, FR, 'if (await fotoRetenida(f.id, c)) throw', 'if (false) throw', 'aVisible la publica'],
  [G, FC, 'if (await fotoRetenida(f.id, c)) return "rechazada";', '', 'vuelve a lo público'],
  [G, FC, 'await candadoRetencion(c, x.id);', '', 'devolverQuitada sin candado'],
  [G, `${L}/fotos-decision.ts`, 'MOTIVO_TEXTO[motivoVisible(d.motivo)]', 'MOTIVO_TEXTO[d.motivo]', 'la respuesta dice otro motivo'],
  [G, FR, 'MOTIVO_TEXTO[motivoVisible(motivo as MotivoRechazo)]', 'MOTIVO_TEXTO[motivo as MotivoRechazo]', 'el aviso dice otro motivo'],
  [G, AP, '!ap && !cerrada && Date', '!ap && Date', 'se puede apelar'],
  [G, AP, 'fotoRetenida(a.tid, c)', 'fotoRetenida("", c)', 'su apelación se decide fuera del caso'],
  ...['medios/privada/[id]', 'mensajes/foto/[id]', 'ayuda/foto/[id]', 'entrega/foto/[id]'].map((r) => [G, `${API}/${r}/route.ts`, 'if (await fotoRetenida(id)) return no();', '', `${r} la entrega`]),
  [G, `${API}/medios/revision/[id]/route.ts`, ' and not retencion_viva(id)', '', 'medios/revision la entrega'],
  [G, `${API}/mandao/foto/route.ts`, 'if (await fotoRetenida(llave)) return no();', '', 'mandao la entrega'],
  [G, 'apps/web/app/envio/[token]/foto/route.ts', 'if (await fotoRetenida(llave)) return no();', '', 'envio la entrega'],
  [G, `${L}/disputas.ts`, ' and not retencion_viva(m.id)', '', 'va como prueba a la pasarela'],
  [G, LEG, 'if (!s || s.role !== "admin") return no();', 'if (!s) return no();', 'la abre cualquiera del equipo'],
  [G, LEG, ', cab, no, ver)', ', cab, no)', 'se entrega sin la auditoría'],
  [G, LEG, 'const cab = { "cache-control": "private, no-store"', 'const cab = { "cache-control": "private, max-age=60"', 'se guarda en caché'],
  [G, ACC, " || casoSoloAdmin(s, q.subject_kind)", '', 'el caso lo abre cualquiera'],
  [G, ACC, "($4::text <> 'retencion_legal' or m.role = 'admin')", '($4::text is not null)', 'el caso se le asigna a cualquiera'],
  [G, `${L}/admin-colas.ts`, ' || casoSoloAdmin(s, q.subject_kind)) return null', ') return null', 'el caso lo ve cualquiera'],
  [G, `${L}/admin-colas.ts`, " and ${LEGAL(3)} group by", ' group by', 'la cuenta lo dice'],
  [G, RESP, '--exclude "/privado/legal/**" ', '', 'va en la copia general'],
  [G, RESP, " where estado = 'levantada'", '', 'su copia sale sin levantarse'],
  ['rlsTablasDelicadas', M, "or (select acceso_es_admin()))\n  with check", "or (select acceso_ve_todo()))\n  with check", 'la lee todo el equipo'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
for (const [g, f, a, b, que] of casos) {
  total++;
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++;
  console.log(`  ${r[0] ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
