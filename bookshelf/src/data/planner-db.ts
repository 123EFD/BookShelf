import type { SQLiteDatabase } from "expo-sqlite";
import type { Assignment } from "../domain/planner";

export type Subject = { id: string; name: string };
export type PlannerAssignment = Assignment & { subjectName: string };
type AssignmentRow = Omit<PlannerAssignment, "done"> & { done: number };

const INITIAL_SUBJECTS: Subject[] = [
  { id: "1", name: "Databases" },
  { id: "2", name: "Algorithms" },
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

    for (const subject of INITIAL_SUBJECTS) {
      await db.runAsync(
        "INSERT INTO subjects (id, name) VALUES (?, ?) ON CONFLICT(id) DO NOTHING",
        [subject.id, subject.name]
      );
    }
  });
}

export function loadSubjects(db: SQLiteDatabase) {
  return db.getAllAsync<Subject>("SELECT id, name FROM subjects ORDER BY name, id");
}

export async function loadAssignments(
  db: SQLiteDatabase,
  subjectId: string | null = null,
): Promise<PlannerAssignment[]> {
  const rows = await db.getAllAsync<AssignmentRow>(
    `SELECT a.id, a.subject_id AS subjectId, a.title,
            a.due_at_ms AS dueAtMs, a.done, s.name AS subjectName
     FROM assignments AS a
     JOIN subjects AS s ON s.id = a.subject_id
     WHERE ($subjectId IS NULL OR a.subject_id = $subjectId)
     ORDER BY a.done, a.due_at_ms, a.id`,
    { $subjectId: subjectId }
  );

  return rows.map(row => ({ ...row, done: row.done === 1 }));
}

export async function insertAssignment(db: SQLiteDatabase, assignment: Assignment) {
  await db.runAsync(
    "INSERT INTO assignments (id, subject_id, title, due_at_ms, done) VALUES (?, ?, ?, ?, ?)",
    [assignment.id, assignment.subjectId, assignment.title, assignment.dueAtMs, Number(assignment.done)]
  );
}

export async function updateAssignment(db: SQLiteDatabase, assignment: Omit<Assignment, "done">) {
  const result = await db.runAsync(
    "UPDATE assignments SET subject_id = ?, title = ?, due_at_ms = ? WHERE id = ?",
    [assignment.subjectId, assignment.title, assignment.dueAtMs, assignment.id]
  );

  if (result.changes !== 1) {
    throw new Error("The assignment no longer exists.");
  }
}

export async function updateAssignmentCompletion(db: SQLiteDatabase, id: string, done: boolean) {
  const result = await db.runAsync("UPDATE assignments SET done = ? WHERE id = ?", [Number(done), id]);

  if (result.changes !== 1) {
    throw new Error("The assignment no longer exists.");
  }
}
