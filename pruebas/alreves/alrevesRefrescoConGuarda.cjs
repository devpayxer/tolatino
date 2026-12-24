// Prueba al revés del guardián refrescoConGuarda (12 dic, QA2): sin red, router.refresh() recarga la página entera y la deja en blanco (se vio en
// /pedido/<n> y /reserva/<n>). Cada caso rompe el código a propósito y el guardián tiene que fallar con SU mensaje; después se restaura y los
// guardianes quedan limpios:
//   un router.refresh() directo en una pantalla del vecino y en una del Super Admin · router.refresh pasado como función · refrescar sin la guarda
//   sinRed() · el run() del panel sin el aviso «Sin conexión» antes de llamar la acción.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'refrescoConGuarda';
const PE = 'apps/web/app/(app)/pedido/[num]/Pedido.tsx', AD = 'apps/web/app/admin/U360.tsx', SE = 'apps/web/lib/nativo/senal.ts', PA = 'apps/web/app/panel/Panel.tsx';
const DESEST = 'refresh sacado del router por desestructuración', PEND = 'queda pendiente y se hace, una vez, al volver la red', CORTA = 'responde fin(false) y corta (return)';
const DIRECTO = 'router.refresh directo', FUNCION = 'router.refresh directo', GUARDA = 'refrescar(router) refresca solo si hay red', AVISO = 'run() del panel avisa';
const casos = [
  [PE, 'refrescar(router)', 'router.refresh()', DIRECTO],
  [AD, '    refrescar(router);\n  };', '    router.refresh();\n  };', DIRECTO],
  [AD, '    refrescar(router);\n  };', '    setTimeout(router.refresh);\n  };', FUNCION],
  [SE, 'if (!sinRed()) { router.refresh(); return; }', 'router.refresh(); return;', GUARDA],
  [SE, 'if (!sinRed()) { router.refresh(); return; }', 'if (sinRed()) return;\n  router.refresh();', GUARDA],
  [PA, 'if (sinRed()) { toast(', 'if (false) { toast(', AVISO],
  [PA, 'fin(false); return; }\n    start(async', 'fin(false); }\n    start(async', CORTA],
  [PA, 'fin(false); return; }\n    start(async', 'return; }\n    start(async', CORTA],
  [PE, 'refrescar(router)', '(() => { const { refresh } = useRouter(); refresh(); })()', DESEST],
  [PE, 'refrescar(router)', 'router?.refresh()', DIRECTO],
  [PE, 'refrescar(router)', 'router["refresh"]()', DIRECTO],
  [PE, 'refrescar(router)', 'setTimeout(useRouter().refresh, 10)', DIRECTO],
  [PE, 'refrescar(router)', '(() => { const r = router; setTimeout(r.refresh, 10); })()', DIRECTO],
  [SE, '  pendiente = router;\n', '', PEND],
  [SE, '  if (r && !sinRed()) r.refresh();', '  if (r) r.refresh();', PEND],
];
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  total++;
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  try {
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    const lineas = correr();
    const l = soloTextos ? lineas[0] : lineas.find((x) => x.includes(msg));
    console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${path.basename(f)}: «${msg}»)${l ? ' → ' + l.trim().slice(0, 160) : lineas.length ? ' → otro mensaje: ' + lineas[0].trim().slice(0, 160) : ' → el guardián NO falló'}`);
    if (l) bien++;
  } finally { fs.writeFileSync(ruta, orig); }
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R)) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
