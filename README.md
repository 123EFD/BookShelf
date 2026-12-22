# BookShelf

**Beginner's technical guide · Design draft · Mobile first**

BookShelf is a study planner you can use without a connection. Imagine leaving a lecture, adding a database assignment on the bus, and opening the app later in airplane mode. The assignment should still be there. That is the first version to build.

This repository currently contains the design and learning exercises. The app, server and cloud resources have yet to be created. BookShelf is a working name.

## Start here

| Build in this order | What you should be able to demonstrate | What you will learn |
| --- | --- | --- |
| 1. [Offline planner](docs/01-offline-planner.md) | Add two subjects, save assignments, filter them and mark one complete. Reopen the app offline. | React state, TypeScript, arrays, sorting, SQL and indexes |
| 2. [Focus and history](docs/02-study-tools.md#focus-timer) | Start a timer, leave the app and see one entry in the weekly total when you return. | App lifecycle, timestamps and `Map` |
| 3. [Duplicate files](docs/02-study-tools.md#duplicate-files) | Pick three small files and identify the two with identical contents. | Hashing, grouping and file permissions |
| 4. [Topic planner](docs/02-study-tools.md#topic-planner) | Explain what a topic requires and compare two alternative study routes. | Graph traversal, topological sorting and Dijkstra's algorithm |
| 5. [Rust and cloud sync](docs/03-cloud-and-security.md) | Save offline, reconnect, retry a failed upload and check that a second account cannot read the first account's data. | HTTP, Rust, managed databases, identity and access control |
| 6. [Optional desktop companion](docs/02-study-tools.md#optional-desktop-companion) | Use Rust to compare selected files on a laptop. | Tauri commands, file I/O and bounded memory use |

For your **first study session**, work through [the first screen](docs/01-offline-planner.md#first-screen) using three sample assignments. Leave the timer, accounts and server for later. Each row above is a separate milestone.

The [offline planner issue tracker](docs/planner-issue-tracker.md) records the current bugs, proposed fixes and checks for closing them.

## How the parts fit together

```mermaid
flowchart LR
  subgraph Phone
    UI["Expo + React Native screens"] --> Logic["TypeScript study logic"]
    Logic --> Store["Local data functions"]
    Store <--> DB[("SQLite")]
    Logic --> OS["Notifications and file picker"]
    Sync["Sync worker"] <--> DB
  end
  subgraph Cloud["Later, when signed in and online"]
    Auth["Supabase Auth"]
    API["Rust HTTP API"]
    Data["Supabase Data API"]
    PG[("PostgreSQL")]
    API <--> Data
    Data <--> PG
  end
  UI -. Sign in .-> Auth
  Sync <-->|HTTPS| API
```

| Part | Its job in BookShelf |
| --- | --- |
| Expo + React Native + TypeScript | Expo provides mobile development tools and device libraries. React Native draws the screens. TypeScript describes data such as an assignment and checks how you use it. |
| [SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/) | Keeps a database file on the phone. Screens read and write here, including after cloud sync is added. |
| Rust | Runs a separate web service later. It validates requests, checks who is signed in and coordinates sync. The phone can run the first version on its own. |
| [Supabase](https://supabase.com/docs/guides/database/overview) | Hosts a PostgreSQL database for the cloud copy. Supabase Auth handles accounts. Another provider would need equivalents for both jobs. |
| [Tauri](https://v2.tauri.app/concept/architecture/) + React | An optional second app with a web interface and local Rust commands. Keep it separate from the Expo app. Pure TypeScript functions can be shared, while screens and device APIs differ. |

### Follow one tap

1. You enter **Revise SQL joins** and tap **Save**.
2. TypeScript checks that the title contains text and the due date is valid.
3. A data function saves the assignment in SQLite. If saving fails, the form keeps your input and shows an error.
4. The Today screen reads the saved rows and displays the earliest unfinished assignment first.
5. In the cloud version, the same local save also records a pending change. A separate worker sends it when possible. A slow connection never holds up the local save.

## Suggested layout as the project grows

```text
BookShelf/
  README.md
  docs/                 Design and exercises
  mobile/               Create this first
    App.tsx             First screen
    src/
      features/         Planner, timer, files and topics
      domain/           Types and algorithms that work without a phone
      data/             SQLite setup, queries and later the sync worker
  api/                  Later, the Rust web service
  desktop/              Optional Tauri application
```

Only create a folder when you have something to put in it. Keep the first version to one person on one device. A local database can be lost if the app is uninstalled or the device is lost. Use practice data while learning.

## What has been checked

The sorting, countdown and weekly total examples ran with sample data in Node.js. The local schema and planner queries ran against an in-memory SQLite database. Device behaviour, Expo integration, Rust endpoints, PostgreSQL policies and sync are exercises to implement and test.
