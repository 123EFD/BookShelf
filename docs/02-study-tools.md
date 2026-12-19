# 2. Add study tools one at a time

[BookShelf guide](../README.md) · Previous → [Offline planner](01-offline-planner.md) · Next → [Cloud and security](03-cloud-and-security.md)

Use the planner's subjects as the common link. You can focus on **Algorithms**, check for duplicate lecture notes, and plan the topics you need for next week's lesson. Each tool should work in airplane mode with locally available data.

## Focus timer

**First version** — Choose a subject, start a 25-minute session, then finish or cancel. Show completed minutes per subject for the current week. Save pause and resume for a later exercise.

Run `npx expo install expo-notifications` in `mobile`. A [local notification](https://docs.expo.dev/versions/latest/sdk/notifications/) is a reminder scheduled on the device. BookShelf can use it without a push server.

### What if the phone locks?

Suppose a session starts at 14:00 and ends at 14:25. At 14:10 the phone locks. You reopen the app at 14:28. Counting how many times a JavaScript callback fired can give the wrong answer because the operating system may suspend the app.

Store the planned finish time. Use a one-second interval only to repaint the screen while the app is visible.

```ts
export function secondsLeft(endsAtMs: number, nowMs: number) {
  return Math.max(0, Math.ceil((endsAtMs - nowMs) / 1000));
}
```

At 14:10 the result is 900 seconds. At 14:28 it is zero. Credit exactly 25 minutes. This measures scheduled study time and cannot tell whether the student actually studied.

### Store one row per session

Add this migration after creating the planner tables. The partial unique index applies only to running rows. It prevents a second running session even if Start is tapped twice.

```sql
CREATE TABLE IF NOT EXISTS focus_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  started_at_ms INTEGER NOT NULL,
  ends_at_ms INTEGER NOT NULL CHECK (ends_at_ms > started_at_ms),
  status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'cancelled')),
  notification_id TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS one_running_session
  ON focus_sessions(status) WHERE status = 'running';
```

| Event | What the app does |
| --- | --- |
| Start | Save a running session. Ask for notification permission when the user enables reminders. If allowed, schedule a reminder for the end time and save its identifier. If denied, keep the timer usable. |
| Return to the app or reach zero | Read the running row. If it has expired, update its status to completed only where the ID matches and the status is still running. Repeating this step leaves one completed row. |
| Cancel before the end | Mark the row cancelled and cancel its pending notification by identifier. Give it zero minutes. |
| Show weekly history | Count completed sessions starting from Monday at local midnight up to, but excluding, next Monday at local midnight. For simplicity, assign the whole session to the week it started. |

**Practice a hash map.** A `Map` stores one value per key. Use the subject ID as the key and the total milliseconds as the value. Pass in just the completed sessions for the chosen week.

```ts
type Session = { subjectId: string; startedAtMs: number; endsAtMs: number };

export function weeklyTotals(sessions: Session[]) {
  const totals = new Map<string, number>();
  for (const session of sessions) {
    const previous = totals.get(session.subjectId) ?? 0;
    totals.set(session.subjectId, previous + session.endsAtMs - session.startedAtMs);
  }
  return totals;
}
```

Divide by 60,000 for minutes when displaying the result. For Databases 25, Algorithms 15 and Databases 20, expect **Databases 45 min** and **Algorithms 15 min**. The loop visits each session once and keeps one total per subject.

**Check it** — Start a one-minute test, lock the phone, reopen after two minutes and reopen again. History should still contain one minute. Repeat with permission denied and with a cancelled session.

## Duplicate files

**First version** — Let the student select a few small, local files and show identical groups. Keep the originals untouched. No file, path or hash needs to go to the server.

Install `expo-document-picker` and `expo-file-system` with `npx expo install expo-document-picker expo-file-system`. Reuse `expo-crypto` from chapter 1. Ask the [document picker](https://docs.expo.dev/versions/latest/sdk/document-picker/) for multiple files with `copyToCacheDirectory: true` so the [file system](https://docs.expo.dev/versions/latest/sdk/filesystem/) can read the selected copies. Cache copies use device space and may disappear. Treat this as a single scan.

| Selected file | Size | SHA-256 fingerprint, abbreviated for illustration |
| --- | ---: | --- |
| joins.pdf | 12,000 bytes | `a91…` |
| joins-copy.pdf | 12,000 bytes | `a91…` |
| graphs.pdf | 12,000 bytes | `f07…` |
| notes.txt | 400 bytes | Skip, unique size |

1. Handle picker cancellation. As a starter limit, accept up to five files of at most 5 MiB each. Check the size before reading bytes and skip unreadable or unknown-size files with a message. The picker may already have cached them.
2. Group by size with a `Map<number, File[]>`. Files with different lengths cannot be identical.
3. For each remaining candidate, read the raw bytes and compute [SHA-256 with Expo Crypto](https://docs.expo.dev/versions/latest/sdk/crypto/). A hash is a short fingerprint of the contents. Convert the full result to a consistent hexadecimal string for the second map. Process one file at a time.
4. For matching fingerprints, compare the bytes to confirm equality. Show groups of two or more verified matches. A hash match alone is strong evidence, and the byte check makes the answer exact.

The expected result is **joins.pdf** and **joins-copy.pdf** together, assuming their bytes match. Renaming a file leaves its contents unchanged. Two PDFs that look alike can have different metadata and different bytes.

**Check it** — Try renamed copies, equal-size files containing different text, two empty files and a cancelled selection. Confirm the originals still exist. Time spent hashing grows with the total number of bytes hashed.

## Topic planner

A graph has **nodes** (topics) and **edges** (relationships). Decide what an arrow means before selecting an algorithm. BookShelf has two different questions.

### What do I have to learn first?

In this example an arrow means “is required before.” Every incoming requirement must be satisfied.

```text
Arrays ──→ Graphs ────────┐
                          ├──→ Dijkstra
Arrays ──→ Priority queues ┘
```

There is one Arrays topic with two outgoing edges. Model this with `topics(id, subject_id, title)` and `prerequisites(required_id, topic_id)`. Both IDs reference topics. Make the pair unique and reject a topic requiring itself.

To plan for Dijkstra, first walk **backwards** through incoming edges using depth-first search (DFS) or breadth-first search (BFS). A `Set` keeps Arrays from appearing twice. Include the target and all its ancestors, leaving unrelated topics out.

Next, apply **topological sorting** to this smaller graph. A valid order places each requirement before the topic that needs it. Try Kahn's algorithm with a queue.

| Step | Ready to study | Why |
| --- | --- | --- |
| 1 | Arrays | It has zero unmet requirements. |
| 2 | Graphs, Priority queues | Finishing Arrays unlocks both. Either can come first. |
| 3 | Priority queues | After Graphs, Dijkstra still has one unmet requirement. |
| 4 | Dijkstra | Both requirements have now been met. |

Count incoming edges for each node. Queue nodes with count zero. Remove one, append it to the plan, and reduce the counts of its dependants. Queue each dependant when its count reaches zero. If the queue empties before all nodes are processed, report a cycle and ask the user to fix the prerequisites. For example, adding Dijkstra → Arrays creates a cycle. With adjacency lists and a queue with a moving head, this takes O(V + E) for V topics and E edges. See [topological sorting](https://cp-algorithms.com/graph/topological-sort.html).

### Which alternative route takes the least time?

Now an arrow means “can reach this next study milestone by spending this many minutes.” Each route is independently sufficient. Store these edges separately as `study_routes(from_id, to_id, minutes)` with nonnegative costs.

```text
Start ─── 45 min ───────────────────→ Quiz ready
Start ─── 10 min ─→ Worked examples ─── 20 min ─→ Quiz ready
```

**BFS** picks the direct route because it has one edge. [**Dijkstra's algorithm**](https://cp-algorithms.com/graph/dijkstra.html) picks the two-edge route because 10 + 20 = **30 minutes**, saving 15 minutes.

1. Set Start's distance to 0 and every other distance to infinity.
2. Process Start. Record 45 for Quiz ready and 10 for Worked examples.
3. Process the lowest unvisited distance, 10. Reaching the quiz through this node costs 30, so replace 45 with 30 and remember the predecessor.
4. Process Quiz ready at 30. Follow predecessors backwards to reconstruct the route.

**Practice** — Change the second leg from 20 to 40. The direct route should win at 45. Remove both routes and show “No route available.” Once the small example works, replace the linear search for the smallest distance with a min-priority queue.

Choosing a single cheapest path through the prerequisite graph would skip a required branch. Keep the two questions separate in the interface, for example **Show prerequisites** and **Compare study routes**.

## Optional desktop companion

If you want to practise Rust file I/O, reuse the duplicate finder as a desktop exercise. A React web screen calls a [Tauri command](https://v2.tauri.app/develop/calling-rust/) running locally. Let Rust open only files chosen through the native picker, hash them in chunks, compare candidates and return display names grouped by match. Avoid exposing a general command that reads arbitrary paths. Test with copies of the same files used on mobile.

This Rust code runs on the laptop. The [Rust web service](03-cloud-and-security.md) runs on a server and has a separate job.
