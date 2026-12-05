// Prueba al revés del guardián reusoDelBuild (5 dic, decisión BF, revisión del proceso 2, punto 5): el trabajo «web» reusa el build de otra corrida
// solo con la MISMA huella de todo lo que el build lee (scripts/ci/reuso-build.mjs). Cada caso siembra un hueco (una huella que no ve algo que el build
// lee, reusar otra huella, un reuso encadenado, un artefacto vencido, pull_request, programada, la confirmación de producción, la API que falla, la web
// que importa de una carpeta que la huella deja fuera, o ci.yml que se salta la comprobación de la huella o de los mapas); el guardián debe fallar con
// SU renglón ([reusoDelBuild]) y SU mensaje; se restaura.
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..');
const G = 'reusoDelBuild', Y = '.github/workflows/ci.yml', S = 'scripts/ci/reuso-build.mjs';
const casos = [
  // Lo que entra en la huella.
  [S, 'export const FUERA_DEL_BUILD = Object.freeze(["pruebas/", "guardianes/", "scripts/ci/", "docs/", ".github/", ".claude/", "semgrep/", "CLAUDE.md", "README.md"]);', 'export const FUERA_DEL_BUILD = Object.freeze(["pruebas/", "guardianes/", "scripts/", "docs/", ".github/", ".claude/", "semgrep/", "CLAUDE.md", "README.md"]);', 'la lista de lo que el build no lee es cerrada'],
  [S, 'export const DENTRO_DEL_BUILD = Object.freeze(["docs/LAUNCH-CHECKLIST.md"]);', 'export const DENTRO_DEL_BUILD = Object.freeze([]);', 'la lista de lo que el build no lee es cerrada'],
  [S, '  if (!r || DENTRO_DEL_BUILD.includes(r)) return !!r;', '  if (!r) return false;', 'docs/LAUNCH-CHECKLIST.md no entra en la huella'],
  [S, '  const dentro = entradas.filter((e) => entraAlBuild(e?.ruta))', '  const dentro = entradas.filter((e) => entraAlBuild(e?.ruta) && !String(e?.ruta).startsWith("packages/"))', 'cambiar packages/ui/x.tsx no cambia la huella'],
  [S, '    h.update(`${e.modo} ${e.blob}\\t${e.ruta}\\n`);', '    h.update(`${e.blob}\\t${e.ruta}\\n`);', 'cambiar el modo de un archivo del build no cambia la huella'],
  [S, 'trabajo ${createHash("sha256").update(web).digest("hex")}\\n`', 'trabajo\\n`', 'cambiar el trabajo «web» de ci.yml no cambia la huella'],
  [S, '  h.update(`tolatino · build de la web · huella 1\\nimagen ${imagen}\\n', '  h.update(`tolatino · build de la web · huella 1\\nimagen\\n', 'otra imagen de la máquina (otro Node) no cambia la huella'],
  [S, '  if (!/^[A-Za-z0-9._-]+\\/[A-Za-z0-9._-]+$/.test(String(imagen ?? ""))) throw new Error(', '  if (false) throw new Error(', 'sin la imagen de la máquina'],
  // La otra corrida.
  [S, '    if (b.huella !== huella) return no(', '    if (false) return no(', 'otra huella: NO puede reusarse'],
  [S, '    if (b.como !== "aquí" || !b.construyo) return no(', '    if (false) return no(', 'su build que a su vez reusó: NO puede reusarse'],
  [S, '    if (a[0].expired !== false || !(Number(a[0].size_in_bytes) > 0)) return no(', '    if (false) return no(', 'el artefacto vencido: NO puede reusarse'],
  [S, '    if (a.length !== 1) return no(', '    if (a.length > 2) return no(', 'dos artefactos «web»: NO puede reusarse'],
  [S, '    if (b.trabajo?.status !== "completed" || b.trabajo?.conclusion !== "success") return no(', '    if (b.trabajo?.status !== "completed") return no(', 'su «web» rojo: NO puede reusarse'],
  [S, '    if (r.run_attempt !== 1) return no(', '    if (r.run_attempt > 2) return no(', 'el segundo intento: NO puede reusarse'],
  [S, ' || r.head_repository?.full_name !== repo) return no("de otro repositorio (o de un fork)");', ') return no("de otro repositorio (o de un fork)");', 'de un fork: NO puede reusarse'],
  [S, 'export const EVENTOS_BUILD = Object.freeze(["push", "workflow_dispatch"]);', 'export const EVENTOS_BUILD = Object.freeze(["push", "workflow_dispatch", "pull_request", "schedule"]);', 'programada: NO puede reusarse'],
  [S, 'export const VENTANA_BUILD_H = 20;', 'export const VENTANA_BUILD_H = 48;', 'como mucho 20 h'],
  [S, '    if (corridaActual !== null && String(r.id) === String(corridaActual)) return no(', '    if (false) return no(', 'esta misma corrida: NO puede reusarse'],
  // Cuándo se busca, y los errores de la API.
  [S, '    if (confirmar === "si") return no(', '    if (false) return no(', 'buscarBuild con la confirmación de producción'],
  [S, '      try { c = buildReusable(r, api.trabajos1(r.id), api.artefactos(r.id), { huella, repo, corridaActual, ahora }); } catch (e) { c = no(', '      try { c = buildReusable(r, api.trabajos1(r.id), api.artefactos(r.id), { huella, repo, corridaActual, ahora }); } catch (e) { c = { ok: true }; if (false) c = no(', 'buscarBuild con la API falla al leer los trabajos'],
  [S, '    return no(`la API falló (${String(e?.message ?? e).split("\\n")[0].slice(0, 160)})`);\n  }\n}', '    return { ok: true, corrida: "40" };\n  }\n}', 'buscarBuild con la API falla al listar'],
  [S, 'pide(`repos/${repo}/actions/runs/${id}/attempts/1/jobs?per_page=100`)', 'pide(`repos/${repo}/actions/runs/${id}/jobs?per_page=100`)', 'mira los trabajos del PRIMER intento'],
  [S, 'const reusa = r.ok && /^\\d+$/.test(r.corrida) && /^[0-9a-f]{64}$/.test(huella) ? r.corrida : "";', 'const reusa = /^\\d+$/.test(r.corrida ?? "") ? r.corrida : "";', 'escribe su salida UNA vez y al final'],
  [S, 'buscarBuild({ evento: e.GITHUB_EVENT_NAME, confirmar:', 'buscarBuild({ evento: e.EVENTO || e.GITHUB_EVENT_NAME, confirmar:', 'toma el evento, el repo y la corrida de lo que pone el runner'],
  // La web que lee de una carpeta que la huella deja fuera (se crea el archivo, se corre y se borra).
  ['apps/web/lib/zz-lee-de-pruebas.ts', null, 'import { x } from "../../../pruebas/lib/entorno.cjs";\nexport const y = x;\n', 'que la huella del build deja fuera'],
  ['apps/web/lib/zz-lee-de-docs.ts', null, 'import path from "node:path";\nexport const f = () => path.join(process.cwd(), "../../docs/zz-nota.md");\n', 'que la huella del build deja fuera'],
  ['apps/web/next.config.ts', '  outputFileTracingIncludes: { "/admin/ciudades": ["../../docs/LAUNCH-CHECKLIST.md"] },', '  outputFileTracingIncludes: { "/admin/ciudades": ["../../docs/LAUNCH-CHECKLIST.md", "../../docs/zz-nota.md"] },', 'outputFileTracingIncludes lleva'],
  // ci.yml: el trabajo «web».
  [Y, '        run: node scripts/ci/reuso-build.mjs --build || echo "reusa=" >> "$GITHUB_OUTPUT"\n', '        run: node scripts/ci/reuso-build.mjs --build || echo "reusa=1" >> "$GITHUB_OUTPUT"\n', 'calcula la huella y el reuso'],
  [Y, 'CONFIRMAR: "${{ inputs.confirmar }}", GH_TOKEN', 'GH_TOKEN', 'calcula la huella y el reuso'],
  [Y, '      - run: pnpm --filter @tolatino/web build\n        if: ${{ steps.build.outputs.reusa == \'\' }}\n', '      - run: pnpm --filter @tolatino/web build\n        if: ${{ steps.build.outputs.reusa != \'\' }}\n', 'construye cuando no reusa'],
  [Y, '          test -n "$HUELLA" && test "$(cat "$RUNNER_TEMP/web/huella.txt")" = "$HUELLA"\n', '', 'comprueba que el artefacto trae ESTA huella'],
  [Y, '          tar xzf "$RUNNER_TEMP/web/web.tgz" -C "$GITHUB_WORKSPACE"\n          test -z "$(find apps/web/.next/static -name \'*.map\' -print -quit)" && test -n "$(find apps/web/.next/standalone/apps/web/.next/mapas -name \'*.map\' -print -quit)"\n', '          tar xzf "$RUNNER_TEMP/web/web.tgz" -C "$GITHUB_WORKSPACE"\n', 'tras bajar un build reusado'],
  [Y, '        with: { name: web, path: "${{ runner.temp }}/web", run-id: "${{ steps.build.outputs.reusa }}", github-token: "${{ github.token }}" }\n', '        with: { name: web, path: "${{ runner.temp }}/web", github-token: "${{ github.token }}" }\n', 'baja el artefacto «web» de ESA corrida'],
  [Y, "      - name: \"build: ${{ steps.build.outputs.reusa != '' && format('reusa la corrida {0}', steps.build.outputs.reusa) || 'aquí' }} · huella ${{ steps.build.outputs.huella }}\"\n", '      - name: "build: aquí · huella ${{ steps.build.outputs.huella }}"\n', 'dice en el nombre de un paso'],
  [Y, '    permissions: { contents: read, actions: read }\n    steps:\n      - uses: actions/checkout@v4\n      - id: build\n', '    steps:\n      - uses: actions/checkout@v4\n      - id: build\n', 'permiso de solo lectura'],
  [Y, "      - name: Empaquetar con tar (conserva los enlaces de pnpm; sin la caché del build) y la huella al lado\n        if: ${{ steps.build.outputs.reusa == '' }}\n", '      - name: Empaquetar con tar (conserva los enlaces de pnpm; sin la caché del build) y la huella al lado\n', 'los 6 pasos del build'],
  [Y, "      - uses: actions/download-artifact@v4\n        if: ${{ steps.build.outputs.reusa != '' }}\n        with: { name: web, path: \"${{ runner.temp }}/web\", run-id:", '      - uses: actions/download-artifact@v4\n        with: { name: web, path: "${{ runner.temp }}/web", run-id:', 'los 2 del reuso'],
  [Y, "    needs: [cambios, web]\n    if: ${{ needs.cambios.outputs.alcance != 'documentos' && needs.cambios.outputs.reusa == '' && (inputs.alcance || 'todo') != 'regresion' }}\n", "    needs: [cambios, web]\n    if: ${{ needs.cambios.outputs.alcance != 'documentos' && needs.cambios.outputs.reusa == '' && needs.web.outputs.reusa == '' && (inputs.alcance || 'todo') != 'regresion' }}\n", 'ningún otro trabajo mira el reuso del build'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${g}]`)); return [l.length > 0, l.join(' | ')]; }
};
const informe = (que, [falla, out], msg) => { const ok = falla && (!msg || out.includes(msg)); total++; console.log(`  ${ok ? '✓' : '✗'} ${G} al revés (${que})${msg && !ok ? ` [esperaba «${msg}»]` : ''}${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (ok) bien++; };
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f);
  if (a === null) {
    // «crear»: el archivo nuevo, el guardián y se borra (en git: el guardián mira la lista de archivos, que incluye los nuevos sin seguimiento).
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ya existe ${f}`); continue; }
    fs.writeFileSync(ruta, b);
    let r; try { r = correr(G); } finally { fs.unlinkSync(ruta); }
    informe(`crear ${f.split('/').pop()}`, r, msg);
    continue;
  }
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
