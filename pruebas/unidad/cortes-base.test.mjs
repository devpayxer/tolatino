// Seguridad · S-75 (infra) · Si la base se corta, ninguna conexión de los pools suelta un error sin tratar, y lo anotado es solo el código (lib/db.ts ›
// atenderCortes, la función real con el pg real; sin base). Corre con: node --test pruebas/unidad/cortes-base.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createRequire } from "node:module";

const req = createRequire(import.meta.url), web = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const { Pool } = web("pg"), { cargar } = req("../lib/ts-servidor.cjs");
const { atenderCortes } = cargar("apps/web/lib/db.ts");
const corte = () => Object.assign(new Error("zzmarca"), { code: "57P01", detail: "zzmarca" });

test("sin atenderCortes, un corte es un error sin tratar (el control)", () => {
  assert.throws(() => new Pool().emit("error", corte()), /zzmarca/);
});
test("la conexión libre y la que está en uso: atendidas, y solo el código", () => {
  const p = atenderCortes(new Pool()), c = new EventEmitter(), dicho = [], antes = console.warn;
  console.warn = (...a) => dicho.push(a.join(" "));
  try { p.emit("connect", c); c.emit("error", corte()); p.emit("error", corte(), c); } finally { console.warn = antes; }
  assert.equal(dicho.length, 1);
  assert.match(dicho[0], /57P01/); assert.doesNotMatch(dicho[0], /zzmarca/);
});
