import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { SCHEMA } from "./schema";

const g = globalThis as unknown as { __finderDb?: DatabaseSync };
export function openDb(file = process.env.FINDER_DB ?? path.join(process.cwd(), "data", "internships.db")): DatabaseSync {
  if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA busy_timeout = 4000");
  db.exec(SCHEMA);
  return db;
}
export const db = () => (g.__finderDb ??= openDb());
export function tx<T>(d: DatabaseSync, fn: () => T): T {
  d.exec("BEGIN IMMEDIATE");
  try { const r = fn(); d.exec("COMMIT"); return r; } catch (e) { d.exec("ROLLBACK"); throw e; }
}
