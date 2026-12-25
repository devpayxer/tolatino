// 24 dic · Decisión KR · Guardián huellaDeBaneo (permisos y datos personales). Una cuenta baneada por fraude o seguridad que se borra deja solo la huella de su teléfono:
//   (1) la tabla guarda solo la huella, la clase, el caso y la fecha; nadie la lee, la lista ni la exporta: se guarda y se pregunta por UNA con funciones de la base;
//   (2) la huella es un HMAC con su propia llave derivada de la del servidor, nunca un hash simple, y se calcula en un solo archivo;
//   (3) solo la purga la guarda, en la misma transacción en que el teléfono sale, con el candado del baneo, y solo con un baneo grave vigente; al levantarlo se borra;
//   (4) las puertas por donde entra un número son dos (abrir la cuenta y cambiar de teléfono) y las dos la miran DESPUÉS de comprobar el código, y deshacen lo escrito;
//   (5) quien coincide lee un texto neutral y recibe una ficha firmada, de su aparato y con hora; el caso lo ve y lo decide solo un Admin que no puso el baneo, con motivo y auditoría;
//   (6) no se banea sin decir la clase.
// Al revés: pruebas/alreves/alrevesHuellaBaneo.cjs. De punta a punta: pruebas/e2e/huella-baneo.cjs.
const G = "huellaDeBaneo";
export const NOMBRE = G;
const M = "packages/db/migrations/1344_huella_de_baneo.sql", H = "apps/web/lib/huella-baneo.ts", C = "apps/web/lib/cuenta.ts", PF = "apps/web/lib/perfil.ts", P = "apps/web/lib/datos/purgar.ts";
const AC = "apps/web/app/admin/acciones-confianza.ts", CO = "apps/web/app/admin/acciones-colas.ts", AD = "apps/web/lib/admin-colas.ts", AP = "apps/web/lib/apelaciones.ts", R = "apps/web/app/api/cuenta/revisar/route.ts";
const u = (t) => t.replace(/\s+/g, " ");

export function huellaDeBaneo({ readFileSync, existsSync, falla, sinComent, ultimaFn, archivos }) {
  for (const f of [M, H, C, PF, P, AC, CO, AD, AP, R]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la huella de un baneo");
  const no = (f, m) => falla(G, f, 0, m), sql = (f) => readFileSync(f, "utf8").replace(/--.*$/gm, ""), m = u(sql(M)), fn = (n) => u(ultimaFn(n).replace(/--.*$/gm, ""));
  const de = (f, n) => { const t = u(sinComent(f)), i = t.search(new RegExp(`(?:export )?(?:async )?function ${n}\\(`)), k = i + 30 + n.length, j = t.slice(k).search(/ (?:export )?(?:async )?function \w+\(/); return i < 0 ? "" : t.slice(i, j < 0 ? undefined : k + j); };
  const antes = (t, ...L) => L.reduce((a, x) => (a < 0 ? a : t.indexOf(x, a)), 0) >= 0;
  // (1)
  const tabla = m.match(/create table if not exists baneo_huellas \((.*?)\); create/)?.[1] ?? "";
  if (tabla.split(/, (?=\w+ +(?:uuid|text|bigint|timestamptz)|unique)/).map((x) => x.trim().split(/ +/)[0]).join() !== "id,huella,clase,caso,at,unique") no(M, "la tabla guarda solo la huella, la clase, el caso y la fecha");
  if (!m.includes("revoke all on baneo_huellas, baneo_revisiones from public;") || !m.includes("array['tolatino_app', 'tolatino_lectura', 'tolatino_monitor']") || !m.includes("revoke all on baneo_huellas, baneo_revisiones from %I")) no(M, "nadie tiene permiso sobre la tabla de huellas");
  if (!m.includes("revoke execute on function caso_partes(bigint), baneo_casos(bigint), baneo_grave_de(uuid), baneo_huella_guardar(uuid, text), baneo_huella_buscar(text), baneo_revision_pedir(uuid, text), baneo_revision_decidir(bigint, uuid, boolean, text), sanctions_suelta_huella() from public;")) no(M, "sus funciones no son de public");
  for (const f of archivos.filter((x) => /^packages\/db\/(?:migrations|seeds)\/.*\.sql$/.test(x) && existsSync(x))) {
    const t = u(sql(f));
    if (/grant [^;]*\bbaneo_huellas\b/.test(t) || (f !== M && /\balter table baneo_huellas\b/.test(t))) no(f, "nadie recibe permiso sobre baneo_huellas, ni se le suman columnas");
    if (f !== M) for (const k of t.matchAll(/create or replace function (\w+)\(((?:(?!create or replace function ).)*)/g)) if (/\bbaneo_huellas\b/.test(k[2]) && !["baneo_huella_guardar", "baneo_huella_buscar", "baneo_revision_pedir", "baneo_revision_decidir", "baneo_casos", "sanctions_suelta_huella"].includes(k[1])) no(f, "una función nueva que lee las huellas se decide primero (lista cerrada)");
  }
  if ((m.match(/create or replace function (?!pg_temp)\w+\(/g) ?? []).length !== 8 || !fn("baneo_huella_buscar").includes("where h.huella = p_huella order by") || !fn("baneo_huella_buscar").includes("limit 1")) no(M, "se pregunta por UNA huella: ninguna función las lista");
  for (const f of archivos.filter((x) => /^(?:apps|packages|scripts|infra)\/.*\.(?:tsx?|mjs|cjs|js|sh)$/.test(x) && existsSync(x))) {
    const t = sinComent(f);
    if (/\bbaneo_huellas\b/.test(t)) no(f, "la app no toca la tabla de huellas: solo sus funciones");
    if (/baneo_huella_(?:guardar|buscar)|telefono-baneado/.test(t) && f !== H) no(f, "la huella se calcula, se guarda y se busca solo en lib/huella-baneo.ts");
    // (4) Otra puerta por donde entre un número.
    if (/^apps\/web\//.test(f)) {
      if (/insert into users\s*\(/.test(t) && f !== C) no(f, "una cuenta nace solo en verificarCodigo (lib/cuenta.ts): otra puerta no miraría la huella");
      for (const k of t.matchAll(/update users\b[^`;]*?\bphone\s*=\s*([^\s,`]+)/g)) if (k[1] !== "null" && f !== PF) no(f, "el teléfono de una cuenta cambia solo en cambiarTelefono (lib/perfil.ts): otra puerta no miraría la huella");
    }
  }
  if ((sinComent(C).match(/insert into users\s*\(/g) ?? []).length !== 1 || (sinComent(PF).match(/update users set phone = \$/g) ?? []).length !== 1) no(C, "las puertas de un número son dos, una en cada archivo");
  // (2)
  const h = u(sinComent(H));
  if (!h.includes('const huellaDe = (tel: string) => createHmac("sha256", llaveDerivada(ETIQUETA, "v1")).update(tel).digest("hex");') || !h.includes('const ETIQUETA = "telefono-baneado"') || /createHash/.test(h)) no(H, "la huella es un HMAC con su propia llave, nunca un hash simple");
  // (3)
  const g = fn("baneo_huella_guardar"), gr = fn("baneo_grave_de"), su = fn("sanctions_suelta_huella");
  if (!g.includes("perform acceso_exigir_sistema('baneo_huella_guardar');") || !g.includes("current_setting('tl.purga', true), '') <> 'si' then raise exception")) no(M, "la huella solo la guarda la purga");
  if (!gr.includes("s.kind = 'ban' and s.lifted_at is null") || !gr.includes("s.ban_class in ('fraude', 'seguridad')")) no(M, "solo un baneo vigente por fraude o seguridad deja huella");
  if (!antes(g, "order by s.id for update;", "if not found or baneo_grave_de(p_user) is null then return 'nada'", "if u.phone is not null then return 'espera'", "raise exception 'baneo_huella_guardar: esa cuenta no está borrada'", "insert into baneo_huellas")) no(M, "con el candado del baneo, y solo cuando el teléfono ya salió");
  if (!su.includes("delete from baneo_huellas where caso = new.id;") || !m.includes("after update of lifted_at on sanctions for each row when (new.kind = 'ban' and old.lifted_at is null and new.lifted_at is not null)")) no(M, "al levantarse el baneo, su huella se borra");
  const pu = u(sinComent(P)); if (!antes(pu, "await paso(c, f, cuenta, u.phone, lote)", 'if (u.phone) await (await import("../huella-baneo")).guardarHuella(c, cuenta, u.phone);', "insert into purge_runs")) no(P, "la purga guarda la huella en su transacción, después de sacar el teléfono");
  // (4)
  const v = de(C, "verificarCodigo"), t = de(PF, "cambiarTelefono");
  if (!antes(v, "await gastarCodigo(", 'await c.query("savepoint alta");', "insert into users", "marcado = x.nuevo ? await H.mirarHuella(c, tel) : null;", '"rollback to savepoint alta"', "return marcado ? null : x;", 'if (marcado) throw new ErrorCuenta("numero_revision"')) no(C, "abrir la cuenta mira la huella después del código y deshace el alta");
  if (!antes(t, "consumirCodigo(", 'await c.query("savepoint cambio");', "update users set phone = $2", "const h = await H.mirarHuella(c, tel);", 'if (h) { await c.query("rollback to savepoint cambio"); return h; }')) no(PF, "cambiar de teléfono mira la huella después del código y deshace el cambio");
  if ((h.match(/mirarHuella/g) ?? []).length !== 1 || archivos.some((f) => /^apps\/web\/.*\.tsx?$/.test(f) && ![H, C, PF].includes(f) && existsSync(f) && /\bmirarHuella\b/.test(sinComent(f)))) no(H, "nada más pregunta por un número: nadie averigua uno ajeno");
  // (5)
  if (/fraude|segurid|banea|suspend/i.test(h.match(/TEXTO_NUMERO: Bi = \{.*?\};/)?.[0] ?? "fraude") || !u(sinComent("apps/web/app/api/cuenta/_respuesta.ts")).includes('numero_revision: [403, "No pudimos usar este número.')) no(H, "el texto es neutral: ni el motivo ni que hubo un baneo");
  if (!h.includes(".update(`revisar-numero:${cuerpo}:${dev}`)") || !h.includes("a.length === b.length && timingSafeEqual(a, b) && Number(m[2]) * 1000 >= Date.now()") || !antes(de(H, "pedirRevision"), "leerFicha(ficha, dev)", "if (!id) return", "baneo_revision_pedir")) no(H, "la ficha va firmada, es de su aparato y vence");
  if (!antes(u(sinComent(R)), 'if (!(await mismoOrigen())) throw new ErrorCuenta("origen");', "await dispositivo(false)")) no(R, "pedir la revisión exige el mismo origen y el aparato");
  const d = fn("baneo_revision_decidir"), dn = de(AC, "decidirNumero");
  if (!antes(d, "m.status = 'active' and m.role = 'admin') then raise exception", "in (cuenta_que_queda(s.by_staff), cuenta_que_queda(uuid_o_nulo(s.target_id)))) then raise exception", "update baneo_revisiones set estado")) no(M, "decide un Admin que no puso el baneo, y no sobre su persona");
  if (!d.includes("perform acceso_exigir_equipo(p_staff,") || !fn("baneo_revision_pedir").includes("perform acceso_exigir_sistema(")) no(M, "pedir y decidir exigen quién llama");
  if (!d.includes("texto = null, decided_by = p_staff, decided_at = now(), motivo = p_motivo") || !d.includes("if p_dejar then delete from baneo_huellas")) no(M, "al decidir queda quién y por qué, lo escrito se vacía, y dejar entrar borra la huella");
  if (!antes(dn, 's.role !== "admin"', "if (!m) return", "abrir(c, s, id, \"apel\")", "baneo_revision_decidir(", "await auditar(c, {")) no(AC, "decidirNumero: un Admin, con motivo y auditoría");
  if (!de(AC, "decidirApel").includes('if (q.subject_kind !== "appeal") return')) no(AC, "una revisión de número no se decide como apelación");
  const ad = u(sinComent(AD)), co = u(sinComent(CO));
  if (!ad.includes("(q.subject_kind <> 'baneo_revision' or $${n}::boolean)`") || !ad.includes('[SOLO_ADMIN, "baneo_revision"].includes(kind) && !esAdmin(s)') || (co.match(/<> 'baneo_revision' or (?:m\.role = 'admin'|\$4::boolean)\)/g) ?? []).length !== 3) no(AD, "el caso lo ve, lo toma y lo decide solo un Admin");
  if (!u(sinComent(AC)).includes("|| casoSoloAdmin(s, q.subject_kind) ||")) no(AC, "el caso lo ve, lo toma y lo decide solo un Admin");
  for (const [f, n] of [["admin-analitica", 2], ["reporte-diario", 1], ["admin-confianza", 1]]) if ((sinComent(`apps/web/lib/${f}.ts`).match(/q\.subject_kind <> 'baneo_revision'/g) ?? []).length !== n) no(`apps/web/lib/${f}.ts`, "nadie más lo cuenta");
  if (!u(sinComent("apps/web/app/admin/acciones-usuarios.ts")).includes('if (fuera && s.role !== "admin") return')) no("apps/web/app/admin/acciones-usuarios.ts", "en una cuenta borrada, el baneo lo levanta un Admin (borra la huella)");
  if (!fn("caso_partes").includes("when 'baneo_revision' then")) no(M, "el caso sabe de quién es");
  // (6)
  if (!u(sinComent(AP)).includes('if (s.kind === "ban" && !s.clase) throw new SancionNoAplica(') || !u(sinComent("apps/web/lib/sanciones.ts")).includes("return c && Object.hasOwn(CLASES, c) ? { kind, clase: c as ClaseBaneo } : null;")) no(AP, "no se banea sin decir la clase");
}
