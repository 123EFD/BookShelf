# Offline planner issue tracker

[BookShelf guide](../README.md) · [Planner tutorial](01-offline-planner.md)

The planner fixes are implemented. The remaining check is the offline test on a device.

## Fixed

- [x] Packages are aligned to Expo SDK 58. Expo Doctor passed all 20 checks. The default TypeScript check passes with the SDK 58 base config. [Dependencies](../bookshelf/package.json)
- [x] SQLite opens when the planner starts, enables foreign keys, and seeds **Databases** (`1`) and **Algorithms** (`2`) without duplicates. [Database setup](../bookshelf/src/data/planner-db.ts)
- [x] The planner loads saved assignments on startup. A failed read displays an error and a retry button. [Planner screen](../bookshelf/app/index.tsx)
- [x] Edits and completion changes use the assignment ID. The screen updates after the write succeeds. [Database queries](../bookshelf/src/data/planner-db.ts)
- [x] Failed writes show an error, keep the draft and re-enable Save. A new save attempt clears the old error. [Save handler](../bookshelf/app/index.tsx)
- [x] The Android picker resets after selection or cancellation so it can reopen. The obsolete callback and the web starter link to `/explore` are gone. [Planner screen](../bookshelf/app/index.tsx)

## Local verification

TypeScript, Expo lint, Expo Doctor and Android and iOS JavaScript bundle exports passed.

A SQLite test created a database file, added two assignments with the same title, edited and completed one by ID, and closed and reopened the file. Both assignments reloaded correctly. Toggling completion back also survived a second reopen. The test also checked repeat initialization, rejected writes and subject foreign keys.

## Final device test

- [ ] Run the following on an Android device with an installed build that includes the JavaScript bundle.
  1. Open the date picker, select a date, reopen it and cancel. Repeat with the time picker. The selected date and time should survive cancellation.
  2. Turn on airplane mode. Try saving a blank title, then add two assignments with the same title. The validation message should clear on save. Edit one title and mark that assignment complete.
  3. Fully close and reopen BookShelf while still offline. Both assignments should appear. Only the edited assignment should have the new title and be complete.
  4. Mark that assignment incomplete and reopen BookShelf again. Its new status should still be visible.
