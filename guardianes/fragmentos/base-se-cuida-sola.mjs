// 14 dic · Guardián baseSeCuidaSola: tres protecciones que la base (y su script de migrar) hacen por sí solas, sin depender de que la app llame bien.
//   Seguridad · S-09 (0448): una línea de pedido con clase de alcohol conserva su clase y sus ml (disparador BEFORE UPDATE, sin excepción para nadie).
//   Seguridad · S-20 (0449): las lecturas definer de los papeles del repartidor exigen quién pide (acceso_exigir_lectura: comparación cerrada, sin
//     declaración es «no») y el despacho de lib/repartidor-ofertas.ts las llama declarando (qAcceso o ponerAcceso), nunca con db() suelto.
//   Seguridad · S-04 (packages/db/migrar.sh): la semilla de pruebas solo corre contra una base que dice que es de pruebas (o una recién migrada y
//     vacía, que marca su primera semilla, infra/pruebas/semilla/0000_entorno.sql); su prueba contra Postgres 16 es pruebas/infra/migrar.test.sh.
// Lo integra guardianes/run.mjs: `import { baseSeCuidaSola } from "./fragmentos/base-se-cuida-sola.mjs";` y el método
//   `baseSeCuidaSola() { baseSeCuidaSola({ readFileSync, readdirSync, existsSync, falla }); },`
// Al revés: pruebas/alreves/alrevesBaseSeCuidaSola.cjs.
const G = "baseSeCuidaSola";
export const NOMBRE = G;
const MD = "packages/db/migrations";
const M09 = `${MD}/0448_alcohol_linea_no_se_quita.sql`, M20 = `${MD}/0449_papeles_lecturas_exigen_quien.sql`;
const OF = "apps/web/lib/repartidor-ofertas.ts", MI = "packages/db/migrar.sh", MT = "pruebas/infra/migrar.test.sh";
const sinComentariosSql = (t) => t.split("\n").map((l) => l.replace(/--.*$/, "")).join("\n");

export function baseSeCuidaSola({ readFileSync, readdirSync, existsSync, falla }) {
  for (const f of [M09, M20, OF, MI, MT]) if (!existsSync(f)) { falla(G, f, 0, "falta el archivo"); return; }
  const migs = readdirSync(MD).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort();
  // La última definición de una función en las migraciones (la que vale).
  const ultima = (fn) => {
    let cuerpo = null, archivo = null;
    for (const f of migs) {
      const t = sinComentariosSql(readFileSync(`${MD}/${f}`, "utf8"));
      const re = new RegExp(`create or replace function ${fn}\\([^)]*\\)[^$]*\\$\\$([\\s\\S]*?)\\$\\$`, "g");
      for (const m of t.matchAll(re)) { cuerpo = m[1]; archivo = f; }
    }
    return { cuerpo, archivo };
  };
  // Lo que viene después de una migración no lo deshace.
  const despues = (desde, re, que) => {
    for (const f of migs.filter((x) => x > desde)) if (re.test(sinComentariosSql(readFileSync(`${MD}/${f}`, "utf8")))) falla(G, `${MD}/${f}`, 0, que);
  };

  // ── S-09 ──
  const t09 = sinComentariosSql(readFileSync(M09, "utf8"));
  const f09 = ultima("operation_lines_alcohol_no_se_quita").cuerpo ?? "";
  if (!/if old\.alcohol_class is not null\s+and \(new\.alcohol_class is distinct from old\.alcohol_class or new\.alcohol_ml is distinct from old\.alcohol_ml\) then\s+raise exception/.test(f09))
    falla(G, M09, 0, "Seguridad · S-09: una línea con clase de alcohol conserva su clase y sus ml (la función rechaza cualquier cambio de los dos)");
  if (/acceso_es_dueno|return null/.test(f09)) falla(G, M09, 0, "Seguridad · S-09: la regla vale para todos, el dueño incluido, y rechaza (no ignora en silencio)");
  if (!/create trigger operation_lines_alcohol_no_se_quita before update of alcohol_class, alcohol_ml, item_id on operation_lines for each row\s+when \(old\.alcohol_class is not null\) execute function operation_lines_alcohol_no_se_quita\(\);/.test(t09))
    falla(G, M09, 0, "Seguridad · S-09: el disparador BEFORE UPDATE OF alcohol_class, alcohol_ml, item_id en operation_lines, cuando la línea ya tiene clase");
  despues("0448_alcohol_linea_no_se_quita.sql", /drop trigger[^;]*operation_lines_alcohol_no_se_quita|disable trigger/i, "Seguridad · S-09: una migración posterior quita o apaga el disparador de la línea con alcohol");

  // ── S-20 ──
  const ex = ultima("acceso_exigir_lectura").cuerpo ?? "";
  if (!/create or replace function acceso_exigir_lectura\(p_usuario uuid, p_que text\) returns void language plpgsql stable set search_path = public, pg_temp as \$\$/.test(sinComentariosSql(readFileSync(M20, "utf8"))))
    falla(G, M20, 0, "Seguridad · S-20: acceso_exigir_lectura con search_path fijo (public, pg_temp), como acceso_exigir_persona desde 0392");
  if (!/if not \(acceso_es_dueno\(\) or acceso_ve_todo\(\) or \(p_usuario is not null and acceso_usuario\(\) is not distinct from p_usuario\)\) then\s+raise exception [^;]*errcode = '42501';/.test(ex))
    falla(G, M20, 0, "Seguridad · S-20: acceso_exigir_lectura con la comparación cerrada (is not distinct from): sin declaración es «no»");
  for (const fn of ["driver_antecedentes_vigentes", "driver_documentos_vigentes", "driver_papeles_falta"]) {
    const { cuerpo, archivo } = ultima(fn);
    if (!cuerpo || !new RegExp(`^\\s*begin\\s+perform acceso_exigir_lectura\\(u, '${fn}'\\);`).test(cuerpo))
      falla(G, archivo ? `${MD}/${archivo}` : M20, 0, `Seguridad · S-20: ${fn} exige quién pide antes de nada (perform acceso_exigir_lectura(u, '${fn}'))`);
  }
  const of = readFileSync(OF, "utf8");
  for (const m of of.matchAll(/\bdb\(\)\.query[^`]{0,160}`[^`]*\bdespacho_(fase|candidatos|ofrecer|aceptar)\(/g))
    falla(G, OF, of.slice(0, m.index).split("\n").length, `Seguridad · S-20: despacho_${m[1]} lee papeles: va por qAcceso (o tras ponerAcceso), no por db() suelto`);
  if (!/if \(a\) await ponerAcceso\(c, DESPACHO\);[^\n]*\n\s*const oferta = a \? \(await c\.query<\{ id: string \}>\(`select despacho_ofrecer\(/.test(of))
    falla(G, OF, 0, "Seguridad · S-20: reasignar declara al despacho (ponerAcceso) antes de despacho_ofrecer");

  // ── S-04 ──
  const mi = readFileSync(MI, "utf8").split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
  const sem = (/\nif \[ "\$SOLO_SEMILLA" = 1 \]; then\n([\s\S]*?)\n  leer schema_seeds pruebas\//.exec(mi) ?? [])[1] ?? "";
  const piezas = [
    /to_regprocedure\('public\.legal_entorno\(\)'\) is null then raise exception/,
    /if legal_entorno\(\) = 'pruebas' then return; end if;/,
    /select exists \(select 1 from users where phone is not null or email is not null\)' into personas;/,
    /if personas or exists \(select 1 from schema_seeds where name like 'pruebas\/%'\) then\s+raise exception/,
    /\bend \\\$\\\$;" \\\n/,
    /\|\| \{ echo "\[migrar\] ✗ la semilla de pruebas no corre contra esta base[^"]*" >&2; exit 1; \}/,
  ];
  if (!sem || piezas.some((re) => !re.test(sem)))
    falla(G, MI, 0, "Seguridad · S-04: --semilla-pruebas comprueba el candado (la base dice que es de pruebas, o está recién migrada y vacía) antes de leer y aplicar nada");
  const mt = readFileSync(MT, "utf8");
  for (const c of ["candado: una base que dice otro entorno no recibe la semilla de pruebas", "candado: sin la marca y con una persona, tampoco", "candado: sin legal_entorno() la semilla de pruebas no corre"])
    if (!mt.includes(`ok "${c}"`)) falla(G, MT, 0, `Seguridad · S-04: migrar.test.sh prueba «${c}»`);
  const marca = "infra/pruebas/semilla/0000_entorno.sql";
  if (!existsSync(marca) || !/insert into platform_config \(key, value, note, updated_by\) values\s+\('entorno', '"pruebas"'::jsonb/.test(readFileSync(marca, "utf8")))
    falla(G, marca, 0, "Seguridad · S-04: la PRIMERA semilla de pruebas marca la base (entorno = pruebas): si una semilla falla a mitad, la vuelta siguiente pasa el candado");
}
