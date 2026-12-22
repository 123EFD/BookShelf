import type { SQLiteDatabase } from "expo-sqlite";

export const SUBJECTS = [
  { id: "1", title: "Databases" },
  { id: "2", title: "Algorithms" },
];

export async function initializePlannerDatabase(db: SQLiteDatabase) {
  // SQLite enables foreign keys per connection, outside a transaction.
  await db.execAsync("PRAGMA foreign_keys = ON;");

  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS subjects (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) > 0)
      );

      CREATE TABLE IF NOT EXISTS assignments (
        id TEXT PRIMARY KEY NOT NULL,
        subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
        title TEXT NOT NULL CHECK (length(trim(title)) > 0),
        due_at_ms INTEGER NOT NULL,
        done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1))
      );

      CREATE INDEX IF NOT EXISTS assignments_next
        ON assignments(done, due_at_ms, id);
    `);

    for (const subject of SUBJECTS) {
      await db.runAsync(
        "INSERT INTO subjects (id, name) VALUES (?, ?) ON CONFLICT(id) DO NOTHING",
        [subject.id, subject.title]
      );
    }
  });
}
