# Offline planner issue tracker

[BookShelf guide](../README.md) · [Planner tutorial](01-offline-planner.md)

Reviewed against `0ccbd8a`. Assignment storage, subject filtering, and reloading after writes are implemented. The SQLite queries have been tested against a local database file. The offline milestone remains open until the planner displays separate assignment sections, handles database startup errors, and passes the installed-app offline test.

## Fixed

- [x] Packages are aligned to Expo SDK 58. Expo Doctor passed all 20 checks. The default TypeScript check passes with the SDK 58 base config. [Dependencies](../bookshelf/package.json)
- [x] `SQLiteProvider` opens `bookshelf.db` at startup. Setup enables foreign keys and creates both tables and the `assignments_next` index. It seeds **Databases** (`1`) and **Algorithms** (`2`) without duplicates. [Database setup](../bookshelf/src/data/planner-db.ts#L13)
- [x] The planner loads saved assignments on startup and converts the SQLite `done` flag to a boolean. A failed assignment read displays an error and a retry button. [Read query](../bookshelf/src/data/planner-db.ts#L49) · [Planner screen](../bookshelf/app/index.tsx#L43)
- [x] Add uses a UUID and stores the due date in milliseconds. Edits and completion changes use the assignment ID. All three writes bind their values and update the screen after SQLite confirms success. [Save handler](../bookshelf/app/index.tsx#L86) · [Database writes](../bookshelf/src/data/planner-db.ts#L66)
- [x] Failed writes show an error, keep the draft and re-enable Save. A new save attempt clears the old error. [Save handler](../bookshelf/app/index.tsx)
- [x] The Android picker resets after selection or cancellation so it can reopen. The obsolete callback and the web starter link to `/explore` are gone. [Planner screen](../bookshelf/app/index.tsx)
- [x] The form and assignment filter use subjects read from SQLite. The filter selection is separate from the form subject. The assignment list displays the joined subject name. [Planner screen](../bookshelf/app/index.tsx#L199) · [Read queries](../bookshelf/src/data/planner-db.ts#L45)
- [x] Add, edit, and completion changes reload the selected list from SQLite after the write succeeds. Editing uses the saved assignment ID even if the current filter hides that row. [Save and completion handlers](../bookshelf/app/index.tsx#L86)

## SQLite guide items still open

- [ ] Show separate **Next up** and **Completed** sections. The query sorts by completion, due time, and ID, and the screen renders the rows in a single list. [Read query](../bookshelf/src/data/planner-db.ts#L49) · [Planner screen](../bookshelf/app/index.tsx#L254)
- [ ] Show loading and recovery feedback if opening the database or initializing the schema fails. The current loading and retry UI covers the reads after the provider starts. [Provider](../bookshelf/app/index.tsx#L20) · [Read retry](../bookshelf/app/index.tsx#L247)

## First schema upgrade

- [ ] Add `PRAGMA user_version` when introducing the first schema upgrade. The current initializer reruns the initial schema and seed. [Database setup](../bookshelf/src/data/planner-db.ts#L13)

## Local verification

TypeScript and Expo lint pass on the current checkout. Earlier checks also passed Expo Doctor and Android and iOS JavaScript bundle exports.

A SQLite test created a database file, added two assignments with the same title, edited and completed one by ID, and closed and reopened the file. Both assignments reloaded correctly. Toggling completion back also survived a second reopen. The test also checked repeat initialization, rejected writes and subject foreign keys.

## Final device test

- [ ] Run the following on an Android device with an installed build that includes the JavaScript bundle.

  1. Open the date picker, select a date, reopen it and cancel. Repeat with the time picker. The selected date and time should survive cancellation.
  2. Turn on airplane mode. Try saving a blank title, then add two assignments with the same title. The validation message should clear on save. Edit one title and mark that assignment complete.
  3. Fully close and reopen BookShelf while still offline. Both assignments should appear. Only the edited assignment should have the new title and be complete.
  4. Mark that assignment incomplete and reopen BookShelf again. Its new status should still be visible.

- [ ] Switch between All and a subject, verify due-date order within each completion group, and confirm that edits and completion changes appear after the list reloads.
- [ ] Once the sections are implemented, check that toggling completion moves the assignment between **Next up** and **Completed**.
