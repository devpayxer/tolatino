// 23 dic (A-2, El panel se entera; plan docs/diseno/plan/a2-el-panel-se-entera.md, reglas 2, 3 y 9) · Guardián panelEnVivo (permisos y datos personales: CE, nace con
// su «al revés»). Afirma:
//   (1) La base avisa solo «negocio|parte»: un único pg_notify al canal 'panel' en todas las migraciones vigentes, dentro de panel_avisar, y nadie le pasa otra cosa que
//       el id del negocio y una parte de la lista (o panel_parte(kind)).
//   (2) El aviso nunca tumba la escritura: cada disparador se traga su fallo; con el interruptor apagado o la cola a la mitad no avisa; el interruptor nace apagado.
//   (3) La ruta: 401 sin sesión, 404 apagada, 403 ajeno, tope por persona. Todo lo que sale pasa por «vuelta», que ANTES comprueba el interruptor, el acceso
//       (accesoPanel otra vez, y que siga siendo la misma persona) y el permiso de cada parte, en cada envío y también por reloj; sin acceso, «cerrada» y se corta.
//   (4) Lo que sale son solo partes y cuentas, y la cuenta se pide solo de las partes que esa persona puede ver.
//   (5) Cada aviso corre en el contexto de la petición que escucha (AsyncResource.bind), y cada parte tiene el permiso con el que el panel ya la abre.
// Al revés: pruebas/alreves/alrevesPanelEnVivo.cjs. De punta a punta: pruebas/e2e/a2-vivo-panel.cjs.
import { readdirSync, readFileSync } from "node:fs";
export const NOMBRE = "panelEnVivo";

export function panelEnVivo({ existsSync, falla, sinComent }) {
  const G = NOMBRE, L = "apps/web/lib/panel-vivo.ts", R = "apps/web/app/api/panel/vivo/route.ts", DM = "packages/db/migrations", M = `${DM}/0568_panel_en_vivo.sql`, P = "apps/web/app/panel/[id]/[[...r]]/page.tsx";
  for (const f of [L, R, M, P]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del panel en vivo");
  const no = (f, t) => falla(G, f, 0, t), l = sinComent(L), r = sinComent(R), sql = (f) => readFileSync(f, "utf8").replace(/--.*$/gm, "");
  const m = sql(M);

  // (1) y (2) · La base: 0568 y cualquier migración posterior que la toque.
  const PARTES = ["pedidos", "encargos", "mercado", "apartados", "citas", "mesas", "noche", "fiestas", "privados", "viajes", "inscripciones", "visitas", "rentas", "solicitudes", "envios"];
  const EXACTO = "perform pg_notify('panel', p_negocio || '|' || p_parte);";
  for (const n of readdirSync(DM).filter((x) => x.endsWith(".sql")).sort()) {
    const f = `${DM}/${n}`, t = sql(f);
    if (!/panel_avisar|_panel_vivo|'panel'/.test(t)) continue;
    for (const x of t.match(/(?:pg_notify\s*\(\s*'panel'|\bnotify\s+panel\b)[^\n]*/gi) ?? []) if (`perform ${x}` !== EXACTO) no(f, "el aviso de la base lleva solo «negocio|parte»: nunca nombres, montos ni números");
    for (const x of t.matchAll(/function (panel_avisar)\([\s\S]*?\$\$([\s\S]*?)\$\$/g)) {
      const c = x[2], i = c.indexOf(EXACTO), a = c.indexOf("f.key = 'panel.en_vivo' and f.enabled) then return;"), b = c.indexOf("if pg_notification_queue_usage() > 0.5 then return;");
      if (i < 0 || a < 0 || a > i) no(f, "panel_avisar: con el interruptor apagado la base no avisa");
      if (i < 0 || b < 0 || b > i) no(f, "panel_avisar: con la cola de avisos a la mitad se salta el aviso (llena, el commit fallaría)");
    }
    for (const x of t.matchAll(/perform panel_avisar\(([^,()]+), ([^;]*?)\)(?: from [^;]*)?;/g))
      if (!/^(?:p_negocio|new\.business_id|t\.business_id)$/.test(x[1]) || !(x[2] === "panel_parte(p_kind)" || x[2] === "'equipo'" /* 24 dic (Equipo E-4): cambió quién está; cada panel vuelve a mirar su acceso */ || PARTES.includes(/^'([a-z]+)'$/.exec(x[2])?.[1] ?? ""))) no(f, "panel_avisar recibe solo el id del negocio y una parte de la lista");
    if ((t.match(/panel_avisar\(/g) ?? []).length !== (t.match(/perform panel_avisar\(([^,()]+), ([^;]*?)\)(?: from [^;]*)?;/g) ?? []).length + (t.match(/function panel_avisar\(/g) ?? []).length) no(f, "panel_avisar recibe solo el id del negocio y una parte de la lista");
    for (const x of t.matchAll(/function (\w+_panel_vivo)\(\) returns trigger[\s\S]*?\$\$([\s\S]*?)\$\$/g))
      if (!/exception when others then\s+raise warning 'panel en vivo: sin aviso \(%\)', sqlstate;\s+return null;\s+end\s*$/.test(x[2])) no(f, `${x[1]}: un fallo del aviso no puede tumbar la escritura`);
  }
  if (!m.includes(EXACTO)) no(M, "el aviso de la base lleva solo «negocio|parte»: nunca nombres, montos ni números");
  if (!/\('panel\.en_vivo', false, false,/.test(m)) no(M, "el interruptor panel.en_vivo nace apagado");
  for (const x of m.match(/create trigger \w+_panel_vivo_\w+ [^;]*;/g) ?? []) {
    if (!/ after (?:insert|update) on /.test(x)) no(M, "los disparadores del panel van después de escribir (AFTER)");
    if (/ after update on /.test(x) && !/ is distinct from new\./.test(x)) no(M, "un disparador de cambio avisa solo si cambió algo que el panel enseña");
  }
  const partesSql = [.../function panel_parte\([\s\S]*?\$\$([\s\S]*?)\$\$/.exec(m)?.[1].matchAll(/then '([a-z]+)'/g) ?? []].map((x) => x[1]);
  if (partesSql.length !== 14 || partesSql.some((x) => !PARTES.includes(x))) no(M, "panel_parte: una parte de la lista por cada clase de operación");

  // (5) · Cada parte con su permiso, y el contexto.
  const perm = Object.fromEntries([...(/export const PERMISO_PARTE = \{([\s\S]*?)\} as const;/.exec(l)?.[1].matchAll(/(\w+): "(\w+)"/g) ?? [])].map((x) => [x[1], x[2]]));
  if (Object.keys(perm).sort().join() !== [...PARTES].sort().join() || PARTES.some((p) => perm[p] !== (p === "envios" ? "dlv" : "ord"))) no(L, "PERMISO_PARTE: cada parte pide el permiso con el que el panel ya la abre («Hoy y pedidos»; Envíos, «Entrega»)");
  const det = /const DET_PARTE[^{]*\{([\s\S]*?)\n\};/.exec(sinComent(P))?.[1] ?? "";
  if (["ped", "rsv", "cita", "noche", "insc", "vis", "sol", "renta", "apt", "merc", "fiesta", "viaje", "evp"].some((k) => !new RegExp(`\\b${k}: "ord"`).test(det)) || !/\benv: "dlv"/.test(det)) no(P, "el panel cambió el permiso de una parte: PERMISO_PARTE (lib/panel-vivo.ts) tiene que decir lo mismo");
  if (!/const f: Cb = AsyncResource\.bind\(cb\);/.test(l) || !/\bs\.add\(f\);/.test(l) || /\.add\(cb\)/.test(l)) no(L, "cada aviso corre en el contexto de la petición que escucha (AsyncResource.bind)");
  if (!/where x\.parte = any\(\$2::text\[\]\) group by 1`, \[negocio, partes, hace\]\)/.test(l) || !/if \(!partes\.length\) return \{ esperan: n \};/.test(l) || !/for \(const x of r\.rows\) if \(esParte\(x\.parte\) && x\.parte in n\)/.test(l) || (l.match(/business_id = \$1/g) ?? []).length !== (l.match(/\bselect (?:case|'\w+')/g) ?? []).length) no(L, "esperanRespuesta cuenta solo lo de ese negocio y de las partes que se piden");

  // (3) y (4) · La ruta.
  const orden = [/const u = await yo\(\);\s*if \(!u\) return NO\(401\);/, /try \{ if \(!\(await panelEnVivo\(\)\)\) return NO\(404\); \} catch \{ return NO\(503\); \}/, /if \(!\(await accesoPanel\(negocio\)\)\) return NO\(403\);/, /if \(!\(await dentroDelTope\("panel_vivo", u\.id, 60, 600\)\)\) return NO\(429,/, /new ReadableStream\(/].map((x) => r.search(x));
  if (orden.some((x, i) => x < 0 || (i > 0 && x < orden[i - 1]))) no(R, "la puerta: sesión, interruptor, miembro de ese negocio y tope, antes de abrir el canal");
  if (!/const puede = async \(\)[^{]*=> \{\s*const a = await accesoPanel\(negocio\);\s*if \(!a \|\| a\.yo\.id !== u\.id\) return null;\s*todas = \[\.\.\.a\.partes\]\.sort\(\)\.join\(\);\s*return \(Object\.keys\(PERMISO_PARTE\) as ParteViva\[\]\)\.filter\(\(p\) => puedeParte\(a\.partes, PERMISO_PARTE\[p\]\)\);\s*\};/.test(r)) no(R, "«puede» vuelve a leer el acceso, que sea la misma persona, y el permiso de cada parte");
  const v = r.slice(r.indexOf("const vuelta = async"), r.indexOf("const pronto ="));
  if (!/if \(!\(await panelEnVivo\(\)\)\) \{ mandar\("apagada", \{\}\); fin\(\); return; \}\s*const ve = await puede\(\);\s*if \(!ve\) \{ mandar\("cerrada", \{\}\); fin\(\); return; \}/.test(v)) no(R, "antes de cada envío: el interruptor y el acceso; sin acceso, «cerrada» y se corta");
  if (!/const partes = que === "listo" \? ve : ve\.filter\(\(p\) => cambiaron\.has\(p\)\);/.test(v) || !/mandar\(que, \{ partes, \.\.\.\(await esperanRespuesta\(negocio, ve, \(Date\.now\(\) - desde\) \/ 1000\)\) \}\);/.test(v)) no(R, "sale solo {partes, esperan}, y solo de las partes que esa persona puede ver");
  if (/panelEnVivo\(\)[^{]*\{[^}]*catch/.test(l) || !/'panel\.en_vivo'`\)\)\.rows\[0\]\?\.on === true;/.test(l)) no(L, "no poder leer el interruptor no es «apagado»: con «apagada» el panel deja de escuchar y de sonar para siempre");
  if (!/if \(antes !== null && antes !== `\$\{ve\.join\(\)\}\|\$\{todas\}`\) que = "listo";\s*antes = `\$\{ve\.join\(\)\}\|\$\{todas\}`;\s*if \(que === "revisar"\)/.test(v)) no(R, "si le cambian el permiso con el panel abierto, sale «listo» otra vez: la cuenta y el sonido de lo que ya no puede ver se olvidan");
  if (!/\} catch \{ fin\(\);/.test(v)) no(R, "si no se pudo comprobar el acceso, no se manda nada y se corta");
  if ((r.match(/\bmandar\(/g) ?? []).length !== 3 || (v.match(/\bmandar\(/g) ?? []).length !== 3 || (r.match(/\bescribir\(/g) ?? []).length !== 2 || (r.match(/\.enqueue\(/g) ?? []).length !== 1) no(R, "todo lo que sale pasa por «vuelta»: ningún otro envío");
  if (!/const JUNTA_MS = 250, REVISA_MS = 30_000,/.test(r) || !/setInterval\(\(\) => \{ if \(!ocupado\) void vuelta\("revisar"\); \}, REVISA_MS\)/.test(r)) no(R, "el acceso se vuelve a comprobar cada 30 s aunque no haya cambios");
}
