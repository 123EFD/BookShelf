export type Assignment = {
  id: string;
  subjectId: string;
  title: string;
  dueAtMs: number;
  done: boolean;
};

export function nextUp(rows: Assignment[], subjectId?: string) {
  return rows
    .filter(row => !row.done && (subjectId === undefined || row.subjectId === subjectId))
    .sort((a, b) => a.dueAtMs - b.dueAtMs || a.id.localeCompare(b.id));
}

const sample: Assignment[] = [
  { id: "b", subjectId: "algo", title: "Trace BFS", dueAtMs: 38, done: false },
  { id: "c", subjectId: "db", title: "Read chapter 2", dueAtMs: 9, done: true },
  { id: "a", subjectId: "db", title: "Revise joins", dueAtMs: 10, done: false },
];

console.log(nextUp(sample).map(row => row.title));         // ["Revise joins", "Trace BFS"]
console.log(nextUp(sample, "algo").map(row => row.title)); // ["Trace BFS"]
