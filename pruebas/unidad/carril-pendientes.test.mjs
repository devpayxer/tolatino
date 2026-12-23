// Pendientes chicos de LAUNCH (conversión, sección «gam», «El barrio», bajar sin señal). Usa la base local (docker, tlprueba-db-1) y
// deshace todo lo que escribe. Corre con: node --test pruebas/unidad/carril-pendientes.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const RAIZ = new URL("../../", import.meta.url), leer = (f) => readFileSync(new URL(f, RAIZ), "utf8");
const ts = createRequire(new URL("apps/web/package.json", RAIZ))("typescript");
const sql = (q) => execFileSync("docker", ["exec", "-i", process.env.TL_DB ?? "tlprueba-db-1", "psql", "-U", "tolatino", "-d", "tolatino", "-qAt", "-v", "ON_ERROR_STOP=1"], { input: q }).toString().trim();
const modulo = (f, req) => {
  const m = { exports: {} };
  new Function("exports", "module", "require", ts.transpileModule(leer(f), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(m.exports, m, req);
  return m.exports;
};

test("conversión: nunca más de 100 %", () => {
  const e = /conv: (.+?) \}, \/\//.exec(leer("apps/web/lib/admin-negocio-oper.ts"))[1], conv = new Function("k", `return ${e}`);
  assert.equal(conv({ vistas: 0, ops30: 0 }), null);
  assert.equal(conv({ vistas: 8, ops30: 181 }), null);
  assert.equal(conv({ vistas: 200, ops30: 50 }), 25);
  assert.equal(conv({ vistas: 5, ops30: 5 }), 100);
});

test("0804: «Gamificación» en español, dos veces igual", () => {
  const m = leer("packages/db/migrations/0804_seccion_gamificacion_en_espanol.sql").replace(/^(begin|commit);$/gm, ""); // sin su transacción: aquí todo se deshace
  assert.equal(sql(`begin;\nupdate admin_sections set name = '{"es":"Gamification","en":"Gamification"}' where key = 'gam';\n${m}${m}select (name->>'es') || '|' || (name->>'en') from admin_sections where key = 'gam';\nrollback;`), "Gamificación|Gamification");
});

test("El barrio: lo que uno oculta para sí no le sale a él, y a los demás sí", async () => {
  const pedidas = [];
  const M = modulo("apps/web/lib/comunidad-inicio.ts", (n) => n === "./db" ? { db: () => ({ query: async (q) => { pedidas.push(q); return { rows: [] }; } }) }
    : n === "./comunidad" ? { ISO: (c) => `${c}::text`, autores: async () => () => ({}), sinBloqueos: () => "true" } : {});
  await M.barrioHablando("hzl", null);
  const q = pedidas.find((x) => x.includes("with base"));
  const [a, b] = sql("select id from users where status = 'active' and phone_verified_at is not null order by created_at, id limit 2").split("\n");
  const ver = (viewer) => sql(`begin;
    create temp table t_p (id bigint) on commit drop;
    create temp table t_c (n int, id bigint) on commit drop;
    with x as (insert into com_posts (city_id, author_user_id, author_kind, kind, topic, body, publish_at) values ('hzl', '${a}', 'user', 'pregunta', 'otro', 'prueba carril barrio', now()) returning id) insert into t_p select id from x;
    with x as (insert into com_comments (post_id, city_id, author_user_id, body) select id, 'hzl', '${a}', 'carril primera' from t_p returning id) insert into t_c select 1, id from x;
    with x as (insert into com_comments (post_id, city_id, author_user_id, body) select id, 'hzl', '${a}', 'carril segunda' from t_p returning id) insert into t_c select 2, id from x;
    set local session_replication_role = replica; -- los contadores son derivados (triggers): aquí se fijan a mano, y todo se deshace
    update com_posts set score = 30000 where id in (select id from t_p);
    update com_comments set score = case when id = (select id from t_c where n = 1) then 50 else 10 end where id in (select id from t_c);
    set local session_replication_role = origin;
    insert into com_hidden_for (user_id, target_kind, target_id) select '${a}', 'comment', id from t_c where n = 1;
    prepare barrio (text, uuid) as ${q};
    execute barrio ('hzl', ${viewer});
    rollback;`);
  assert.match(ver(`'${a}'`), /carril segunda/);
  assert.match(ver(`'${b}'`), /carril primera/);
  assert.match(ver("null"), /carril primera/);
});

test("bajar sin señal: avisa, no envía (no gasta el enlace) y lo de después corre al volver", () => {
  let red = false, enviados = 0, volver = null, avisos = 0, despues = 0;
  globalThis.document = { createElement: () => ({ style: {}, submit: () => enviados++, remove: () => undefined }), body: { appendChild: () => undefined } };
  const M = modulo("apps/web/lib/bajar-post.ts", () => ({ sinRed: () => !red, alCambiarRed: (f) => { volver = f; return () => { volver = null; }; } }));
  M.alBajarSinSenal(() => avisos++);
  M.bajarPorPost("/x", () => despues++);
  assert.deepEqual([enviados, avisos, despues], [0, 1, 0]);
  red = true; volver(true);
  assert.deepEqual([despues, volver], [1, null]);
  delete globalThis.document;
});
