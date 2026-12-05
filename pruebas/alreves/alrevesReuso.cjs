// Prueba al revés del guardián reusoDeCorrida (4 dic, decisión BE): un push a main reusa los carriles largos de una corrida COMPLETA del mismo
// árbol (scripts/ci/reuso.mjs en «cambios»). Cada caso siembra un hueco en el reuso (otro árbol, segundo intento, con «solo», pull_request, rojo,
// error de la API o de git, fuera de un push a main, que el reuso apague otro trabajo o que «la tubería» lo perdone sin decirlo); el guardián debe
// fallar con SU renglón ([reusoDeCorrida]) y SU mensaje; se restaura.
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..');
const G = 'reusoDeCorrida', Y = '.github/workflows/ci.yml', S = 'scripts/ci/reuso.mjs';
const casos = [
  // Las condiciones de la otra corrida.
  [S, 'if (r.run_attempt !== 1) return no(', 'if (r.run_attempt > 2) return no(', 'el segundo intento'],
  [S, 'if (r.head_commit?.tree_id !== arbol) return no(', 'if (false) return no(', 'otro árbol según la API'],
  [S, 'if (arbolDeRun !== arbol) return no(', 'if (false) return no(', 'otro árbol según git'],
  [S, '["workflow_dispatch", "push"]', '["workflow_dispatch", "push", "pull_request"]', 'de pull_request'],
  [S, '["workflow_dispatch", "push"]', '["workflow_dispatch", "push", "schedule"]', 'programada'],
  [S, ' || !ENTRADAS_ENTERAS.test(entradas[0])) return no(', ') return no(', 'una dirigida con «solo»'],
  [S, 'if (r.status !== "completed" || r.conclusion !== "success") return no(', 'if (r.status !== "completed") return no(', 'roja'],
  [S, ' || r.head_repository?.full_name !== repo) return no(', ') return no(', 'de un fork'],
  [S, 'if (corridaActual !== null && String(r.id) === String(corridaActual)) return no(', 'if (false) return no(', 'esta misma corrida'],
  [S, 'if (reusoDe(trabajos)) return no(', 'if (false) return no(', 'que a su vez reusó'],
  [S, 'if (!t.ok) return no(`no es una pasada completa', 'if (false) return no(`no es una pasada completa', 'sin un dispositivo'],
  [S, 'export const VENTANA_H = 24;', 'export const VENTANA_H = 72;', 'de hace dos días'],
  // Cuándo se busca, y los errores de la API o de git.
  [S, 'if (evento !== "push") return no(', 'if (evento === "nunca") return no(', 'buscarReuso con programada'],
  [S, 'if (ref !== "refs/heads/main") return no(', 'if (false) return no(', 'un push a otra rama'],
  [S, 'if (alcance !== "todo") return no(', 'if (false) return no(', 'un push de solo documentos'],
  [S, 'try { arbolDeRun = arbolDe(r.head_sha); } catch (e) { motivos.push(', 'try { arbolDeRun = arbolDe(r.head_sha); } catch (e) { arbolDeRun = arbol; } if (false) { motivos.push(', 'git no puede leer el commit de la candidata'],
  [S, '    return no(`la API o git fallaron', '    return { ok: true, corrida: "40", arbol: "" }; return no(`la API o git fallaron', 'la API falla al listar'],
  [S, 'if (!Array.isArray(lista)) return no(', 'if (!Array.isArray(lista)) return { ok: true, corrida: "40", arbol }; if (false) return no(', 'la API no da una lista'],
  [S, 'pide(`repos/${repo}/actions/runs/${id}/attempts/1/jobs?per_page=100`)', 'pide(`repos/${repo}/actions/runs/${id}/jobs?per_page=100`)', 'los del PRIMER intento'],
  [S, ' || d.total_count !== d.jobs.length) throw new Error(', ') throw new Error(', 'la lista entera'],
  [S, 'const reusa = r.ok && /^\\d+$/', 'const reusa = /^\\d+$/', 'UNA vez y al final'],
  // ci.yml: el cálculo en «cambios», qué trabajos lo miran y lo que dice «la tubería».
  [Y, 'run: node scripts/ci/reuso.mjs || echo "reusa=" >> "$GITHUB_OUTPUT"', 'run: node scripts/ci/reuso.mjs || echo "reusa=1" >> "$GITHUB_OUTPUT"', '«cambios» calcula el reuso'],
  [Y, ', ALCANCE: "${{ steps.calcular.outputs.alcance }}", GH_TOKEN', ', GH_TOKEN', '«cambios» calcula el reuso'],
  [Y, "- name: \"reuso: ${{ steps.reuso.outputs.reusa != '' && format('corrida {0} · árbol {1}', steps.reuso.outputs.reusa, steps.reuso.outputs.arbol) || 'no' }}\"", '- name: "reuso: no"', 'en el nombre de un paso'],
  [Y, "    name: web · build una vez para todos los grupos\n    needs: cambios\n    if: ${{ needs.cambios.outputs.alcance != 'documentos' }}\n", "    name: web · build una vez para todos los grupos\n    needs: cambios\n    if: ${{ needs.cambios.outputs.alcance != 'documentos' && needs.cambios.outputs.reusa == '' }}\n", 'solo los tres carriles largos'],
  [Y, "    needs: [cambios, rapida, contratos, imagenes, basedatos, web]\n    if: ${{ !cancelled() }}\n", "    needs: [cambios, rapida, contratos, imagenes, basedatos, web]\n    if: ${{ !cancelled() && needs.cambios.outputs.reusa != '1' }}\n", 'solo los tres carriles largos'],
  [Y, 'const porReuso = !!reusa && !docs && (k === "alreves" || k === "regresion" || k === "dispositivos");', 'const porReuso = !!reusa;', '«la tubería» perdona'],
  [Y, "REUSA: ${{ github.event_name == 'push' && needs.cambios.outputs.reusa || '' }}", 'REUSA: ${{ needs.cambios.outputs.reusa }}', '«la tubería» perdona'],
  [Y, 'const reusa = /^\\d+$/.test(process.env.REUSA || "") && /^[0-9a-f]{40}$/.test(process.env.REUSA_ARBOL || "") ? process.env.REUSA : "";', 'const reusa = process.env.REUSA || "";', '«la tubería» perdona'],
  [Y, 'console.log("::notice::" + deReuso);', '', '«la tubería» perdona'],
  // 5 dic · Decisión BF (punto 6) · «imágenes» se apaga con el reuso y «verificar» la perdona: solo a ella, solo saltada, solo en un push con un reuso
  // de verdad, y lo dice. Que perdone de más, sin el push, sin decirlo o que deje de contar; que el reuso apague otro trabajo o que «imágenes» deje de apagarse.
  [Y, 'const porReuso = !ok && !!reusa && !docs && k === "imagenes" && r === "skipped";', 'const porReuso = !ok && !!reusa;', '«verificar» perdona «imágenes» saltada solo en un push'],
  [Y, 'const porReuso = !ok && !!reusa && !docs && k === "imagenes" && r === "skipped";', 'const porReuso = !ok && !!reusa && !docs && (k === "imagenes" || k === "basedatos") && r === "skipped";', '«verificar» perdona «imágenes» saltada solo en un push'],
  [Y, "REUSO: ${{ github.event_name == 'push' && needs.cambios.outputs.reusa || '' }}", 'REUSO: ${{ needs.cambios.outputs.reusa }}', '«verificar» perdona «imágenes» saltada solo en un push'],
  [Y, '              if (!ok && !porReuso) mal++;', '              if (!ok && !porReuso && k !== "imagenes") mal++;', '«verificar» perdona «imágenes» saltada solo en un push'],
  [Y, '" (a propósito: reusa la corrida " + reusa + ", mismo árbol " + process.env.REUSO_ARBOL', '" (a propósito)"', '«verificar» perdona «imágenes» saltada solo en un push'],
  [Y, "    name: verificación · imágenes y producción como código\n    needs: cambios\n    if: ${{ needs.cambios.outputs.alcance != 'documentos' && needs.cambios.outputs.reusa == '' }}\n", "    name: verificación · imágenes y producción como código\n    needs: cambios\n    if: ${{ needs.cambios.outputs.alcance != 'documentos' }}\n", 'e «imágenes» se apagan'],
  [Y, "    name: verificación · base real (migraciones · ayuda · legales · cadenas · semilla)\n    needs: cambios\n    if: ${{ needs.cambios.outputs.alcance != 'documentos' }}\n", "    name: verificación · base real (migraciones · ayuda · legales · cadenas · semilla)\n    needs: cambios\n    if: ${{ needs.cambios.outputs.alcance != 'documentos' && needs.cambios.outputs.reusa == '' }}\n", 'e «imágenes» se apagan'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${g}]`)); return [l.length > 0, l.join(' | ')]; }
};
const informe = (que, [falla, out], msg) => { const ok = falla && (!msg || out.includes(msg)); total++; console.log(`  ${ok ? '✓' : '✗'} ${G} al revés (${que})${msg && !ok ? ` [esperaba «${msg}»]` : ''}${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (ok) bien++; };
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { total++; console.log(`  ✗ el texto a cambiar no está una sola vez en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.slice(0, 40).replace(/\n/g, ' ')}`, r, msg);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
