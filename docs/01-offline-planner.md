# 1. Build the offline planner

[BookShelf guide](../README.md) · Next chapter → [Study tools](02-study-tools.md)

**Goal** — Save an assignment, close BookShelf, and find it again without an internet connection. Build the list first so you can learn the sorting logic before debugging a database.

## Set up the mobile project

Install Node.js LTS and use a phone with a compatible Expo Go version or an Android emulator. Run these PowerShell commands once from the BookShelf folder when you are ready to start coding.

```powershell
npx create-expo-app@latest mobile --template blank-typescript
Set-Location mobile
npx expo install expo-sqlite expo-crypto
npx expo start
```

The first command creates a TypeScript app in a new folder. The last starts the development server. Open the app from the QR code on a phone on the same network, or press `a` with an Android emulator running. Change the text in `App.tsx` and check that the screen updates before continuing. See [Expo project templates](https://docs.expo.dev/more/create-expo/) and [starting the development server](https://docs.expo.dev/get-started/start-developing/).

## First screen

Sketch the screen with React Native's `View`, `Text`, `Pressable` and `FlatList`. Use the following example on a Monday before 10 AM.

```text
Today                                      + Add
  [All]  [Databases]  [Algorithms]

  Next up
  [ ] Revise joins         Databases    Mon 10:00
  [ ] Trace BFS            Algorithms   Tue 14:00

  Completed (1)
  [x] Read chapter 2       Databases    Mon 09:00
```

Start with an array in React state, the values a component remembers between renders. A second state value holds the selected subject ID. Calculate the visible list from those two values on each render. Keeping a second editable copy of the list makes it easy for the two lists to disagree.

**Try this before writing SQL.** Put the following in `mobile/src/domain/planner.ts`. The numbers 9, 10 and 38 in the exercise stand in for ordered timestamps. Real assignments will use milliseconds since 1 January 1970 UTC.

```ts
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
```

Trace the first call by hand. The filter drops the completed row and returns a new array. Sorting that array puts 10 before 38 and leaves the original array unchanged. The ID breaks ties. An overdue task stays visible until completed.

For **n** input rows and **k** matches, filtering checks **n** rows, written as O(n). A typical comparison sort takes O(k log k). If you only want the earliest task, try finding it in one pass without sorting. What should the screen show if every task is done?

## Add the form

1. Start with two subjects. Later add a small form for creating a subject by name.
2. Let the user enter a title, select a subject and choose a local date and time. Trim the title, reject blank text and check that the date is valid. Convert the selected date to milliseconds with `getTime()`. Display it in the device's local time.
3. Generate one stable ID per new assignment with [`Crypto.randomUUID()`](https://docs.expo.dev/versions/latest/sdk/crypto/). Two assignments can have the same title. The ID tells you which one to edit.
4. Disable Save while a write is in progress. Allow the same form to edit an existing assignment. A checkbox toggles completion. Leave permanent deletion for later.

## Move the data into SQLite

A **table** stores similar records. A **primary key** uniquely identifies a row. A **foreign key** links it to another row. Here one subject can have many assignments, while each assignment belongs to one subject.

Open the database with `await SQLite.openDatabaseAsync('bookshelf.db')` after importing `* as SQLite` from `expo-sqlite`. Run the following fixed setup SQL with `db.execAsync` before rendering the list. Enable foreign keys on every new connection. When you change the schema later, use numbered migrations, which are ordered updates to existing databases.

```sql
PRAGMA foreign_keys = ON;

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
```

An **index** is an extra ordered lookup structure. This one helps SQLite find unfinished tasks in due order. Each extra index also costs space and work on writes. Start with this one.

Keep database calls in `src/data/planner.ts`. The first time you run the app, create a subject before saving an assignment. Here is the call sequence inside an asynchronous function with an open `db`, an imported `Crypto` from `expo-crypto` and a validated `dueDate` of type `Date`.

```ts
const subjectId = Crypto.randomUUID();
await db.runAsync("INSERT INTO subjects (id, name) VALUES (?, ?)", subjectId, "Databases");

// On later saves, use the ID of the selected subject instead of creating it again.
await db.runAsync(
  "INSERT INTO assignments (id, subject_id, title, due_at_ms) VALUES (?, ?, ?, ?)",
  Crypto.randomUUID(), subjectId, "Revise joins", dueDate.getTime()
);
```

The question marks bind values separately from SQL. Use the same pattern for user input, including names such as `O'Brien`. Reserve `execAsync` for trusted, fixed SQL. See [Expo SQLite queries and parameters](https://docs.expo.dev/versions/latest/sdk/sqlite/).

Once the sample array works, ask SQLite for the list. Use `db.getAllAsync` with this query, passing the selected subject ID or `null` for All.

```sql
SELECT a.id, a.subject_id AS subjectId, a.title, a.due_at_ms AS dueAtMs,
       a.done, s.name AS subjectName
FROM assignments AS a
JOIN subjects AS s ON s.id = a.subject_id
WHERE a.done = 0 AND (?1 IS NULL OR a.subject_id = ?1)
ORDER BY a.due_at_ms, a.id;
```

`?1` refers to the same first parameter both times. Convert SQLite's numeric flag to a TypeScript boolean with `row.done === 1`. For the completed section, query for `done = 1`. After a checkbox tap, run `UPDATE assignments SET done = ? WHERE id = ?` with 0 or 1 and the assignment ID, then reload the lists. You can now retire the sample array and keep `nextUp` as a reference for tests.

## Check the milestone

| Try this | Expected result |
| --- | --- |
| Add two tasks with the same title in different subjects. | Changing one leaves the other unchanged. |
| Filter by Algorithms, then return to All. | The other tasks reappear in due order. |
| Save a blank title or an unknown subject ID. | The write fails and no invalid row appears. |
| Complete the earliest task, then reopen it. | It moves between sections and returns to its original place. |
| Turn off networking while the app is open and add a task. | The save succeeds immediately. |
| Fully close and reopen an installed build with its app code bundled, still offline. | The task is still there. Expo Go may need the development server to reload JavaScript, so use a standalone build for this last check. |

**Ready to continue?** You should be able to explain what survives a restart, why a task has an ID and how the query chooses the first row. Next, use the same subject IDs for [focus sessions](02-study-tools.md#focus-timer).
