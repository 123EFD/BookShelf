# 3. Add a Rust backend and cloud sync

[BookShelf guide](../README.md) · Previous → [Study tools](02-study-tools.md)

**Goal** — Add an assignment offline, send it to the cloud when the connection returns, then read it on a second device signed into the same account. A different account must never see it.

Start with **subjects and assignments only**. Keep sessions, topic graphs and study files local until you can explain and test every step of the first sync. This chapter proposes an API contract and exercises. It does not provision a server or database.

## Start with a small Rust service

An API is an agreement about which requests a program accepts and what it returns. Build a Rust web service with [Axum](https://docs.rs/axum/latest/axum/) and use [Serde](https://serde.rs/) to convert JSON into Rust structs. Begin with a local service and sample data.

| Exercise | Request | Expected behaviour |
| --- | --- | --- |
| 1. Reach the service | `GET /health` | Return HTTP 200 and `{"status":"ok"}`. No user data or configuration. |
| 2. Check identity | `GET /me` | Return the verified account ID. Missing, expired or invalid credentials return 401. |
| 3. Save a subject | `PUT /subjects/{id}` | Validate a nonblank name and save it under the signed-in account. |
| 4. Save an assignment | `PUT /assignments/{id}` | Check the fields and subject ownership, then create or update one assignment. |
| 5. Read a small account | `GET /planner` | Return only the caller's subjects and assignments with their version numbers. |

Learn one Rust concept at a time. Write a `struct` for the input, a validation function returning `Result`, then an `async` handler that waits for the database. Unit-test validation before adding the network call. A physical phone's `localhost` refers to the phone itself. Test the first endpoint from the development computer. Use HTTPS for authenticated traffic.

### Example request

Suppose the subject has already synced. Send `PUT /assignments/88402d92-a313-43ae-87e1-a3db788b72ca` with the signed-in user's access token in the HTTP Authorization header as `Bearer <access-token>`. The example body uses a fresh operation ID for this particular edit.

```json
{
  "operationId": "3be23084-2b9f-4e13-b941-696cdf402a62",
  "baseVersion": 0,
  "subjectId": "f2852ae9-a9d0-463e-86d9-b549e55578cc",
  "title": "Revise joins",
  "dueAtMs": 1797292800000,
  "done": false
}
```

| Field | Why it exists |
| --- | --- |
| ID in the URL | Identifies the same assignment across devices and edits. |
| `operationId` | Identifies one attempt to change the record. Reuse it for retries of exactly that change. |
| `baseVersion` | The last server version the phone saw. Zero means create. The server increments the version on each accepted change. |
| `subjectId`, `title`, `dueAtMs`, `done` | The same data used by the offline planner. Validate it again on the server. |

On first success, return the assignment ID and `version: 1`. The server gets the owner from the verified identity. A caller cannot choose another owner by adding an `ownerId` field.

## Keep the offline experience

SQLite remains the phone's working database. [Supabase PostgreSQL](https://supabase.com/docs/guides/database/overview) stores the shared copy. The sync code is responsible for moving changes between them. Changing the connection string alone cannot do this.

1. **Prepare the account.** Keep a separate local database per account. On first sign-in, offer to copy the guest planner into that account, explaining what will upload. Keep guest data local until the user chooses. On sign-out, stop sync, clear the active session and close the account database before showing another account.
2. **Record a local edit.** Add a server version to each synced row and a SQLite table called `outbox` for pending operations. Save the row and its pending operation in one transaction, meaning both changes succeed together or both roll back. Show **Saved on device**.
3. **Push pending changes.** Run the worker when the app opens, reconnects or the user taps Sync. Send subjects before their assignments. Start with one upload at a time. For several edits to the same record, send them in order using the version acknowledged for the previous edit. Keep an in-flight request unchanged until its result is known.
4. **Handle retries.** If the connection drops, keep the operation and retry later with the same ID and body. Store the previous result on the server under a unique `(owner_id, operation_id)` key. Check for a replay before comparing versions. Commit the change and its recorded result in the same database transaction. Reject reuse of an ID with a different body.
5. **Acknowledge and pull.** On success, update the local version and remove only that acknowledged operation in a transaction. Fetch the account's planner. Merge clean rows by ID, preserving any local edit still pending. Display **Synced** only when the queue is empty and the latest pull succeeded.

### What happens when two devices edit the same assignment?

Both devices read version 3. The phone marks it complete. The server accepts this change and stores version 4. The tablet edits the title offline and later sends `baseVersion: 3`. Its version is now stale.

The server should check and update the version **in one atomic database operation**. On a mismatch return **409 Conflict**. Keep the tablet's draft and load version 4. Show both copies so the user can choose the server copy or apply a reviewed edit against version 4 with a new operation ID. Pause later edits for that row until the conflict is resolved.

For a learning project, pulling the full planner is simple. As it grows, measure response sizes and request counts before adding pagination or fetching only changes. Leave deletion out of this first protocol. Later, record deletions explicitly so a stale device cannot restore removed tasks.

## Protect each student's data

**Authentication** answers “Who signed in?” **Authorization** answers “Which rows may this person read or change?” Both checks matter even if you hide other students' tasks in the interface.

| Layer | BookShelf rule |
| --- | --- |
| Phone | Use Supabase Auth for sign-in. Use a supported secure session storage adapter and [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/) for small sensitive values. Keep tokens out of planner tables and logs. Ordinary SQLite storage is not a promise of encryption. |
| Rust API | Verify the [signed access token](https://supabase.com/docs/guides/auth/jwts) with a maintained library, including its signature, expected issuer, audience and expiry. Use the verified user ID. Validate IDs, dates, title length and request size. |
| Database access | Rust calls the Supabase Data API with the project's publishable key and the user's bearer token so database policies see that user. Keep [secret and service-role keys](https://supabase.com/docs/guides/api/api-keys) out of shipped apps. These elevated keys bypass row policies. |
| PostgreSQL | Store `owner_id` on every synced row. Enable [Row Level Security (RLS)](https://supabase.com/docs/guides/database/postgres/row-level-security) so PostgreSQL checks which records a caller may access. Enforce data constraints in the database too. |

### Read a small policy

This is an illustrative **PostgreSQL** policy for a future cloud table, separate from the phone's SQLite schema. Assume the table `private.assignments` exists in a schema named `private`, has a non-null UUID `owner_id` and grants authenticated users the appropriate privileges.

```sql
ALTER TABLE private.assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY read_own_assignments
ON private.assignments FOR SELECT
TO authenticated
USING ((SELECT auth.uid()) = owner_id);
```

Read the last line as “the current user's ID must equal this row's owner.” This example only covers reads. For `GET /planner`, expose a read function through the Data API that queries the private tables with the caller's permissions. Apply the same ownership principle to subjects and any accessible sync records. Review other policies too, since a broader policy can grant additional access.

### Protect writes

- **Check the owner.** Use RLS `WITH CHECK` for inserted or changed rows and `USING` for existing rows. Require a unique `(owner_id, id)` on subjects and a matching foreign key from `assignments(owner_id, subject_id)`. This prevents linking an assignment to another student's subject.
- **Keep sync checks together.** Have Rust call a transactional [database function](https://supabase.com/docs/guides/database/functions) through the Data API. The function checks identity, ownership, inputs, retries and versions. Restrict execution to the intended role. Keep writable tables in a schema outside the exposed Data API schemas so callers cannot bypass the function through a direct table endpoint.
- **Use the caller's permissions.** Start with a `SECURITY INVOKER` function, which uses the caller's database privileges and row policies. Grant only the permissions it needs. Test both allowed and denied requests before connecting a second device.

## Test before using real study data

Use two test accounts, A and B, and made-up assignments in a development project.

| Scenario | What to verify |
| --- | --- |
| A saves offline and restarts. | The task and pending operation survive. Reconnecting creates one cloud row. |
| The server saves but the reply is lost. | Retrying the same operation returns the original result. The version increases only once. |
| A signs in on another device. | The subject and assignment appear together after sync. |
| B signs in on A's former device. | A's tasks and pending uploads remain isolated. |
| B requests A's assignment or links to A's subject. | No private data is returned and no row changes. Check the database as well as the screen. |
| The token expires. | Sync pauses for sign-in or session renewal. Local edits remain safe. |
| Two devices send edits based on the same version. | Only one succeeds. The second device shows a conflict and retains its draft. |

**Cloud exercise** — Deploy the Rust service to a development environment only after local tests pass. Configure the project URL and keys outside source control. Check the health endpoint, watch request counts and errors, and review usage limits. Log status codes and request IDs without tokens, task titles or file contents. Practise restoring a backup of test data before relying on the cloud copy.
