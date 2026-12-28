// Prueba al revés del guardián busquedaSinDecirla (S-75, 24 dic; guardianes/fragmentos/busqueda-sin-decirla.mjs): se inyecta cada defecto, el guardián falla con SU mensaje y se restaura.
// Solo textos (sin base). Lo que pasa de verdad en el navegador: pruebas/e2e/busqueda-sin-decirla.cjs.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'busquedaSinDecirla', L = 'apps/web/lib/busqueda.ts', N = 'apps/web/lib/numero-de-algo.ts', B = 'apps/web/app/_buscar/', AD = 'apps/web/app/admin/', P = 'apps/web/app/panel/';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [L, 'llaveDerivada("busqueda", uid)', 'llaveDerivada("busqueda", "todos")', 'la llave se cifra y se comprueba con la de esa persona'],
  [L, 'const HORAS = 12,', 'const HORAS = 900,', 'la llave caduca'],
  [L, 'return v === null ? null : { ...r, [campo]: v };', 'return { ...r, [campo]: v ?? "" };', 'una llave vencida o de otra persona enseña la lista entera'],
  [L, 'u.set("bv", "1"); ', '', 'una llave vencida o de otra persona enseña la lista entera'],
  [L, '!esNumeroDeAlgo(r[campo]!.trim()) ?', 'false ?', 'en ?q= solo vale el número'],
  [N, '\\d{1,6}|', '\\d{1,16}|', 'en ?q= solo vale el número'],
  [N, 'for (const k of ["q", "buscar"])', 'for (const k of ["buscar"])', 'la ruta a la que se vuelve tras entrar lleva lo buscado'],
  ['apps/web/middleware.ts', 'rutaSinBuscado(req.nextUrl.pathname, req.nextUrl.searchParams)', '(req.nextUrl.pathname + req.nextUrl.search)', 'la ruta a la que se vuelve tras entrar lleva lo buscado'],
  [B + 'acciones.ts', 'if (!u || !t)', 'if (!t)', 'la llave se da solo con sesión'],
  [B + 'acciones.ts', 'if (!(await dentroDelTope("buscar_llave", u.id, 120)))', 'if (false)', 'dar la llave no tiene tope'],
  [B + 'ir.ts', 'if (u.has(campo)) { u.delete(campo);', 'if (u.has(campo)) {', 'direccionDe quita lo escrito'],
  [AD + 'ui.tsx', '<AvisoBusqueda en={lang === "en"} />', '', 'la búsqueda vencida no se dice en pantalla'],
  [P + 'Panel.tsx', 'if (vencio) toast(', 'if (false) toast(', 'la búsqueda vencida no se dice en pantalla'],
  [AD + 'usuarios/page.tsx', 'conBusqueda("/admin/usuarios", await searchParams, s.id)', 'await searchParams', 'la página lee lo buscado sin abrir su llave'],
  [AD + 'acciones-tx.ts', 'if (!con) return', 'if (false) return', 'la exportación usa los filtros sin abrir la llave'],
  [AD + 'acciones-negocios.ts', 'leerFiltros(con)', 'leerFiltros(filtros ?? {})', 'la exportación usa los filtros sin abrir la llave'],
  [AD + 'Usuarios.tsx', 'await direccionDe(', 'await otraCosa(', 'este buscador pone lo escrito en la dirección'],
  [P + 'Pedidos.tsx', 'const h = await direccionDe(`/panel/${c.d.id}/hoy${c.lim ? "/pedidos" : ""}`, s, "q",', 'const h = ((..._x: unknown[]) => `/panel/${c.d.id}/hoy?${s}`)("q",', 'este `ir` navega con lo buscado sin pasar por direccionDe'],
  [AD + 'DisputasTx.tsx', 'const ir = (', 'const verNombre = (x: string) => router.push(`/admin/usuarios?nombre=${x}`); const ir = (', 'un enlace lleva «nombre» con un dato'],
  ['apps/web/lib/repartidor-dinero.ts', '`/admin/transacciones/ajustes?r=${repartidor}`', '`/admin/usuarios?q=${nombre}`', 'un enlace lleva lo buscado en la dirección'],
  [AD + 'Crecimiento.tsx', 'onChange: setQ, onClear: () => setQ("") }', 'onChange: setQ, onClear: () => ir({ zz: q }) }', 'lo escrito en la caja'],
  ['guardianes/fragmentos/busqueda-sin-decirla.mjs', '"admin/Planes.tsx", ', '', 'este archivo arma direcciones y navega'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n < 1) { console.log(`  ✗ no encontré el lugar a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'} (${f})`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
