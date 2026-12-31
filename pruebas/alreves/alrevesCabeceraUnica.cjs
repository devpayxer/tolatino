// Prueba al revés de unaCabeceraPorVista (decisión «una sola cabecera por vista»: una hoja de confirmar abierta trae su propio encabezado; la pantalla no pinta
// además el del detalle) y que la hoja de un detalle nombra su objeto («CONFIRMAR · <objeto>»). Se vuelve a poner el encabezado del detalle encima de la hoja, en cada forma que tuvo la clase; el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'unaCabeceraPorVista';
const A = 'apps/web/app/admin/';
const HEAD = '<PanelBloques bloques={[{ type: "head", eye: "X", t: "Y", onBack: () => setConf(null), h1: desk ? 26 : 22 }]} />';
const PRE = '      <ConfirmarMotivo c={conf} desk={desk} onBack={() => setConf(null)} onDone={';
const casos = [
  [A + 'Notificaciones.tsx', PRE + 'hecho} />', '      ' + HEAD + '\n' + PRE + 'hecho} />', 'el encabezado «Editar plantilla» encima de la hoja (en su propia línea)'],
  [A + 'TextosRotulos.tsx', PRE.replace('<ConfirmarMotivo ', '<ConfirmarMotivo objeto={`${conf.cat.id} · ${conf.campo}`} ') + 'hecho} />', '      ' + HEAD + '\n' + PRE.replace('<ConfirmarMotivo ', '<ConfirmarMotivo objeto={`${conf.cat.id} · ${conf.campo}`} ') + 'hecho} />', 'el encabezado de Rótulos encima de los campos y la hoja'],
  [A + 'HoyAdmin.tsx', PRE + '(r) => { setToast(', '      ' + HEAD + '\n' + PRE + '(r) => { setToast(', 'el encabezado de Hoy encima de la hoja'],
  [A + 'CatalogoEventos.tsx', 'maxWidth: 760 }}><ConfirmarMotivo c={conf}', 'maxWidth: 760 }}><PanelBloques bloques={[head]} h1={22} /><ConfirmarMotivo c={conf}', 'el encabezado `head` en la misma línea que la hoja'],
  [A + 'Tarifas.tsx', 'maxWidth: 720 }}><ConfirmarMotivo objeto={vista.ciudad.nombre} c={conf}', 'maxWidth: 720 }}>{cm}<ConfirmarMotivo objeto={vista.ciudad.nombre} c={conf}', 'el `{cm}` (cabecera guardada en una variable) encima de la hoja'],
  [A + 'Liquidaciones.tsx', 'gap: 14 }}><ConfirmarMotivo c={conf}', 'gap: 14 }}><PanelBloques bloques={[{ type: "head", eye: "X", t: "Y", onBack: () => setConf(null) }]} /><ConfirmarMotivo c={conf}', 'el encabezado del detalle en la misma línea (Liquidaciones)'],
  [A + 'Colas.tsx', 'if (conf) return <><ConfirmarMotivo objeto={titulo} c={conf} desk={false}', 'if (conf) return <><PanelBloques bloques={[out[0]!]} h1={22} /><ConfirmarMotivo objeto={titulo} c={conf} desk={false}', 'el encabezado del caso (out[0]) encima de la hoja de la cola'],
  [A + 'DriveAdmin.tsx', 'if (conf) return caja(<ConfirmarMotivo objeto={v.ciudad.nombre} key="c" c={conf} desk={desk} onBack={() => setConf(null)} onDone={(r) => hecho(r.mensaje ?? E2("Listo.", "Done."))} />);\n  if (revisar)',
    'if (conf) return caja(<PanelBloques key="h" bloques={[{ type: "head", eye: "DOORDASH", t: "X", onBack: () => setConf(null) }]} />, <ConfirmarMotivo objeto={v.ciudad.nombre} key="c" c={conf} desk={desk} onBack={() => setConf(null)} onDone={(r) => hecho(r.mensaje ?? E2("Listo.", "Done."))} />);\n  if (revisar)', 'DoorDash: encabezado del detalle y hoja en la misma vista'],
  [A + 'AnfitrionesAdmin.tsx', '<PanelBloques bloques={[{ type: "field", k: E2("MEDIO", "OUTLET")', '<PanelBloques bloques={[{ type: "head", eye: "X", t: "Y", onBack: () => setForma(null) }, { type: "field", k: E2("MEDIO", "OUTLET")', 'el encabezado dentro de la lista de campos que va encima de la hoja'],
  [A + 'N360.tsx', '<ConfirmarMotivo objeto={n.name} ', '<ConfirmarMotivo ', 'N360: la hoja ya no nombra el negocio (sin objeto)'],
  [A + 'U360.tsx', '<ConfirmarMotivo objeto={nombre} ', '<ConfirmarMotivo ', 'U360: la hoja ya no nombra a la persona (sin objeto)'],
  [A + 'DriveAdmin.tsx', 'objeto={x ? CLASE_DIF[x.clase][en ? "en" : "es"] : dia ? diaLargo(dia.dia, en) : undefined} ', '', 'DoorDash: la hoja de la diferencia ya no nombra la diferencia'],
  [A + 'Colas.tsx', '    if (conf) return <><ConfirmarMotivo objeto={titulo} ', '    if (conf) return <><ConfirmarMotivo ', 'Colas: la hoja del caso (liberación a dos firmas) ya no nombra el caso'],
  [A + 'Colas.tsx', ' eyebrow={objeto ? `${hojaEt(E2).eyebrow} · ${objeto}` : hojaEt(E2).eyebrow} />', ' />', 'ConfirmarMotivo recibe el objeto y no lo pone en el rótulo'],
];
let bien = 0, total = 0;
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; } };
for (const [f, a, b, que] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { console.log(`  ✗ el texto no está una sola vez en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r[0] ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (r[0]) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
