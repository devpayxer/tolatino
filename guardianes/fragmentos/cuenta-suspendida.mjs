// 24 dic (S-92) · Guardián cuentaSuspendidaSoloLoSuyo (permisos y datos personales). Una cuenta suspendida entra solo a lo suyo: por qué, apelar, bajar sus datos, borrar la
// cuenta y mirar lo que tiene con dinero en curso (la baneada no se borra sola). Lo demás está cerrado en el servidor porque NO es una sesión:
//   (1) yo() sigue pidiendo una cuenta activa o silenciada, y no sabe nada de la ficha de la cuenta suspendida;
//   (2) la ficha: firmada con su propia marca, atada al dispositivo, vence, se compara en tiempo constante, httpOnly y solo bajo /entrar/suspendida; cada uso mira la base;
//   (3) solo la da verificarCodigo (el código por SMS recién probado) y solo la leen los archivos de app/entrar/suspendida;
//   (4) la lista de lo que puede hacer es cerrada, y cada acción pregunta primero quién es; de negocio no pide ni baja nada; lo del dinero solo se lee.
// Al revés: pruebas/alreves/alrevesCuentaSuspendida.cjs. De punta a punta: pruebas/e2e/cuenta-suspendida.cjs.
const G = "cuentaSuspendidaSoloLoSuyo";
export const NOMBRE = G;
const W = "apps/web/", L = `${W}lib/cuenta-suspendida.ts`, C = `${W}lib/cuenta.ts`, DIR = `${W}app/entrar/suspendida/`, A = `${DIR}acciones.ts`, P = `${DIR}page.tsx`, R = `${DIR}archivo/[id]/route.ts`;
const PUEDE = {
  suspApelar: 'const u = await quien(); if (!u) return FUERA; if (!u.sancion) return { ok: false,',
  suspArchivoCodigo: "const u = await quien(); return u ? pedirCodigoArchivo(u.phone) : FUERA; }",
  suspArchivoPedir: 'const u = await quien(); return u ? pedirArchivo(u, String(codigo ?? ""), null) : FUERA; }',
  suspBorrarCodigo: "const u = await quien(); return u ? (u.baneada ? SOPORTE : codigoBorrar(u)) : FUERA; }",
  suspBorrar: 'const u = await quien(); return u ? (u.baneada ? SOPORTE : borrarCuenta(u, String(codigo ?? ""), "otra")) : FUERA; }',
  suspNoBorrar: "const u = await quien(); return u ? cancelarBorrado(u.id) : FUERA; }",
  suspSalir: "await cerrarSuspendida(); }",
};
const DE = { [A]: ["@/lib/apelaciones", "@/lib/cuenta", "@/lib/cuenta-suspendida", "@/lib/datos/exportar", "@/lib/perfil"],
  [P]: ["next/navigation", "@/app/_ancho/Ancho", "@/lib/ancho", "@/lib/apelaciones", "@/lib/cuenta-suspendida", "@/lib/datos/exportar", "@/lib/idioma", "@/lib/perfil", "@/lib/titulo", "./Suspendida"],
  [R]: ["next/server", "@/lib/cuenta", "@/lib/cuenta-suspendida", "@/lib/datos/exportar", "@/lib/ir-a"] };
const u = (t) => t.replace(/\s+/g, " ");

export function cuentaSuspendidaSoloLoSuyo({ existsSync, falla, sinComent, archivos }) {
  for (const f of [L, C, A, P, R]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la cuenta suspendida");
  const l = u(sinComent(L)), c = u(sinComent(C)), fn = (t, n) => { const i = t.indexOf(`export async function ${n}(`), j = t.indexOf("export ", i + 10); return i < 0 ? "" : t.slice(i, j < 0 ? undefined : j); };
  // (1)
  const y = fn(c, "yo");
  if ((y.match(/cuenta_estado\(u\.status, u\.status_until\) in \('active', 'muted'\)/g) ?? []).length !== 2 || /suspend|tl_sp|banned/i.test(y)) falla(G, C, 0, "yo() es solo para una cuenta activa o silenciada");
  // (2)
  if (!l.includes('.update(`cuenta-suspendida:${cuerpo}:${dev}`)') || !l.includes("if (a.length !== b.length || !timingSafeEqual(a, b) || Number(m[2]) * 1000 < Date.now()) return null;") || !l.includes("if (!m || !UUID.test(dev)) return null;")) falla(G, L, 0, "la ficha va firmada con su marca y su dispositivo, se compara en tiempo constante y vence");
  if (!l.includes('RUTA_SUSPENDIDA = "/entrar/suspendida"') || !l.includes('{ httpOnly: true, sameSite: "strict", secure: await cookieSegura(), path: RUTA_SUSPENDIDA, maxAge: MINUTOS * 60 }')) falla(G, L, 0, "la cookie es httpOnly y solo viaja bajo /entrar/suspendida");
  const ys = fn(l, "yoSuspendido");
  if (!ys.includes("cuenta_estado(u.status, u.status_until) in ('suspended', 'banned') and (u.delete_at is null or u.delete_at > now())") || !ys.includes("not exists (select 1 from blocked_devices d where d.device = $2::uuid and d.lifted_at is null)")) falla(G, L, 0, "cada uso mira la base: sigue suspendida, no se borró y el dispositivo no está bloqueado");
  if (/\b(?:insert into|update \w+ set|delete from)\b/.test(l)) falla(G, L, 0, "lo del dinero en curso solo se lee");
  const de = fn(l, "dineroEnCurso");
  if (!de.includes("where f.status = 'pending' and f.manual_at is null") || !de.includes("f.status = 'failed' and f.manual_at is null and f.outside_at is null") || !de.includes("(f.status = 'done' or f.manual_at is not null or f.outside_at is not null)")) falla(G, L, 0, "un reembolso resuelto a mano o por fuera ya salió: ni en camino ni detenido");
  if (!fn(l, "dineroEnCurso").includes("where o.user_id = $1::uuid") || !fn(l, "dineroEnCurso").includes("qAcceso<EnCurso>({ usuario: uid },")) falla(G, L, 0, "solo lo de esa persona");
  // (3) Quien abre una sesión cierra la ficha que hubiera en ese dispositivo.
  const CIERRA = 'await (await import("./cuenta-suspendida")).cerrarSuspendida();';
  if (!fn(c, "ponerSesion").includes(CIERRA)) falla(G, C, 0, "abrir una sesión cierra la cuenta suspendida que quedara abierta en ese dispositivo");
  const vc = fn(c, "verificarCodigo");
  if ((c.match(/abrirSuspendida/g) ?? []).length !== 1 || !vc.includes('if ("sancion" in res && res.sancion) await (await import("./cuenta-suspendida")).abrirSuspendida(res.sancion.uid, dev as string);')) falla(G, C, 0, "la ficha la da solo verificarCodigo, a quien probó su teléfono y tiene una suspensión viva");
  for (const f of archivos.filter((x) => /^apps\/web\/.*\.tsx?$/.test(x) && x !== L && existsSync(x))) {
    const t = sinComent(f);
    if (/\btl_sp\b/.test(t)) falla(G, f, 0, "la cookie de la cuenta suspendida se lee solo en lib/cuenta-suspendida.ts");
    if (/\b(?:yoSuspendido|dineroEnCurso|cerrarSuspendida)\b/.test(f === C ? t.replace(CIERRA, "") : t) && ![A, P, R].includes(f)) falla(G, f, 0, "nada más abre con la cuenta suspendida: solo app/entrar/suspendida");
    if (/\babrirSuspendida\b/.test(t) && f !== C) falla(G, f, 0, "la ficha la da solo verificarCodigo");
    if (f.startsWith(DIR) && ![A, P, R, `${DIR}Suspendida.tsx`].includes(f)) falla(G, f, 0, "una pantalla o ruta nueva para la cuenta suspendida se decide primero (lista cerrada)");
  }
  // (4)
  const a = u(sinComent(A)), hay = [...a.matchAll(/export (?:async )?(?:function|const) (\w+)/g)].map((m) => m[1]);
  if (hay.join() !== Object.keys(PUEDE).join()) falla(G, A, 0, "la lista de lo que puede hacer una cuenta suspendida es cerrada");
  for (const [n, t] of Object.entries(PUEDE)) if (!fn(a, n).includes(t)) falla(G, A, 0, `${n}: primero quién es, y solo lo suyo`);
  if (!a.includes("const quien = async () => ((await mismoOrigen()) ? yoSuspendido() : null);") || !fn(a, "suspApelar").includes('return apelar(u.id, "sanction", u.sancion, ')) falla(G, A, 0, "quién es lo dice yoSuspendido, y se apela solo su suspensión");
  for (const [f, L2] of Object.entries(DE)) for (const m of sinComent(f).matchAll(/(?:from|import\(?)\s*"([^"]+)"/g)) if (!L2.includes(m[1])) falla(G, f, 0, `importa «${m[1]}»: lo que alcanza la cuenta suspendida es una lista cerrada`);
  const p = u(sinComent(P)), r = u(sinComent(R));
  if (!p.includes('if (!u) redirect("/entrar");') || !p.includes("misArchivos(u.id, null)") || !p.includes("dineroEnCurso(u.id)")) falla(G, P, 0, "sin la ficha, a entrar; y solo lo suyo");
  if (!r.includes("if (!(await mismoOrigen())) return new NextResponse(null, { status: 403 }); const u = await yoSuspendido(); if (!u) return new NextResponse(null, { status: 404 });") || !/bajarExportacion\(String\(id \?\? ""\), u\.id, await ipCliente\(\), true\)/.test(r)) falla(G, R, 0, "baja solo su archivo, nunca el de un negocio");
  if (!u(sinComent(`${W}lib/datos/exportar.ts`)).includes("if (soloPersona && e.business_id) return { ok: false, status: 404 };")) falla(G, `${W}lib/datos/exportar.ts`, 0, "con la cuenta suspendida no se baja el archivo de un negocio");
}
