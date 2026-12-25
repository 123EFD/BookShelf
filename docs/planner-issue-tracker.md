# Offline planner issue tracker

[BookShelf guide](../README.md) · [Planner tutorial](01-offline-planner.md)

iOS is the current device target. Assignment storage, subject filtering, separate assignment sections, and database startup recovery are implemented. The iOS airplane-mode test passed according to the device test report.

## Fixed

- [x] Packages are aligned to Expo SDK 58. Expo Doctor passed all 20 checks. The default TypeScript check passes with the SDK 58 base config. [Dependencies](../bookshelf/package.json)
- [x] `SQLiteProvider` opens `bookshelf.db` at startup. Setup enables foreign keys and creates both tables and the `assignments_next` index. It seeds **Databases** (`1`) and **Algorithms** (`2`) without duplicates. [Database setup](../bookshelf/src/data/planner-db.ts#L13)
- [x] The planner loads saved assignments on startup and converts the SQLite `done` flag to a boolean. A failed assignment read displays an error and a retry button. [Read query](../bookshelf/src/data/planner-db.ts#L49) · [Planner screen](../bookshelf/app/index.tsx#L43)
- [x] Add uses a UUID and stores the due date in milliseconds. Edits and completion changes use the assignment ID. All three writes bind their values and update the screen after SQLite confirms success. [Save handler](../bookshelf/app/index.tsx#L86) · [Database writes](../bookshelf/src/data/planner-db.ts#L66)
- [x] Failed writes show an error, keep the draft and re-enable Save. A new save attempt clears the old error. [Save handler](../bookshelf/app/index.tsx)
- [x] The iOS date and time picker has a **Close picker** action. [Planner screen](../bookshelf/app/index.tsx#L193)
- [x] The form and assignment filter use subjects read from SQLite. The filter selection is separate from the form subject. The assignment list displays the joined subject name. [Planner screen](../bookshelf/app/index.tsx#L199) · [Read queries](../bookshelf/src/data/planner-db.ts#L45)
- [x] Add, edit, and completion changes reload the selected list from SQLite after the write succeeds. Editing uses the saved assignment ID even if the current filter hides that row. [Save and completion handlers](../bookshelf/app/index.tsx#L86)

- [x] The planner displays **Next up** and **Completed**. The query sorts each group by due time and uses the assignment ID to break ties. [Read query](../bookshelf/src/data/planner-db.ts#L49) · [Planner screen](../bookshelf/app/index.tsx#L284)
- [x] The route shows **Opening database…** during startup and a **Try again** action if opening or initialization fails. [Startup and error boundary](../bookshelf/app/index.tsx#L20)

## First schema upgrade

- [ ] Add `PRAGMA user_version` when introducing the first schema upgrade. The current initializer reruns the initial schema and seed. [Database setup](../bookshelf/src/data/planner-db.ts#L13)

## Local verification

TypeScript passed on the latest review. Earlier checks also passed Expo lint, Expo Doctor, and the iOS JavaScript bundle export.

A SQLite test created a database file, added two assignments with the same title, edited and completed one by ID, and closed and reopened the file. Both assignments reloaded correctly. Toggling completion back also survived a second reopen. The test also checked repeat initialization, rejected writes and subject foreign keys.

## iOS device verification

- [x] Airplane-mode test passed on iOS, as reported by the user. This covers saving and updating assignments offline and checking persistence after closing and reopening the app.
- [ ] Check that the iOS date and time pickers reopen and retain the last selection.
- [ ] Check subject filtering, due-date order, and that toggling completion moves an assignment between **Next up** and **Completed**.
- [ ] Exercise **Try again** after a startup failure and **Retry loading** after a read failure.
