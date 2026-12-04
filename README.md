# GymPal

A private, offline-first gym planning and workout tracking app — a SkachCorp product.

## Overview

GymPal is a mobile application for planning workouts and tracking training progress, with **zero** cloud dependency. All data lives in an encrypted local database on the user's device.

### Stages of Delivery

- **Stage 1** — Interface: a three-step onboarding wizard (name, measurements, injury areas) with an on/off switch for injury messages, editors in Settings for those areas and for the name, height and weight, and a tabbed app with Home, History, Progress and Settings screens.
- **Stage 2** — Storage: an encrypted, device-local database with a secure key, migrations, and a data access layer the UI never bypasses.
- **Stage 3** — Product: a plan builder, an active workout screen that logs every set, and a history you can look back through.

## Core Principles

- **Offline-first**: No backend, no account, no analytics, no cloud sync. Everything is stored locally.
- **Encrypted by default**: Database uses SQLCipher. The encryption key is generated once on the device and stored in the platform keystore (iOS Keychain / Android Keystore).
- **Privacy-first**: No data leaves the device. Android backups are disabled. iOS file protection is enabled.
- **Resumable workouts**: Sessions survive app backgrounding and restarts because state is stored as timestamps in the database.

## Running the App

A **development build** is required for an encrypted database. Expo Go still runs the app during development, but stores the database unencrypted in its own sandbox, because Expo Go ships plain SQLite and cannot be rebuilt. The privacy screen says so; the two environments do not share data.

### 1. Install dependencies

```bash
npm install
```

### 2. Build and run a development build

```bash
# iOS simulator or connected iPhone (macOS only)
npx expo run:ios

# Android emulator or device
npx expo run:android
```

iOS builds switch off Xcode's User Script Sandboxing through
`plugins/with-no-user-script-sandboxing`: the generated project enables it, and
CocoaPods' resource-copy script writes into `ios/Pods` without declaring the
file, which fails the widgets target with `Sandbox: bash … deny(1)
file-write-create …/Pods/resources-to-copy-ExpoWidgetsTarget.txt`. CocoaPods
also needs a UTF-8 locale, so `pod install` and `expo prebuild` expect
`LANG=en_US.UTF-8`; a POSIX-locale shell aborts with a Ruby
unicode-normalization error.

From then on:

```bash
npm start          # QR code opens the installed development build
```

### 3. Building with EAS (no Mac required)

```bash
# Development profile (includes SQLCipher)
npx eas-cli@latest build --profile development --platform ios

# Preview profile (release-quality, no dev server needed)
npx eas-cli@latest build --profile preview --platform ios
```

#### All-skins build for a personal phone

The `skins` EAS profile is an internal-distribution build that compiles every
skin as owned. Use it only on a personal test device; store builds never set
the flag.

```bash
# Once per iPhone: register it for ad hoc installs
npx eas-cli@latest device:create

# Build and get an install link / QR code
npx eas-cli@latest build --profile skins --platform ios
```

Open the install link on the phone. The build is a release bundle, so it runs
without a development server; Appearance labels it as a test build and shows
every skin as available. The same profile produces an Android APK:

```bash
npx eas-cli@latest build --profile skins --platform android
```

Internal iOS installs need an Apple distribution certificate and a provisioning
profile that includes the device. EAS prompts for the Apple ID and creates both
on the first interactive build; if it reports a certificate that is not
validated, run the command interactively so EAS can repair it.

### Web target

The web build works for development but **is not encrypted** — the database is stored in browser plaintext storage. The privacy screen acknowledges this.

```bash
npm run web
```

### Encryption setup requirements

For the database to be encrypted, all of the following must be true:

| Requirement | How it is satisfied |
|---|---|
| Binary contains SQLCipher | `expo-sqlite` config plugin with `useSQLCipher: true` in `app.json` |
| App rebuilt after flag set | `npx expo prebuild --clean`, then rebuild |
| Build is not Expo Go | Expo Go ships plain SQLite, so it runs unencrypted in development only |
| Escape hatch off | `EXPO_PUBLIC_ALLOW_UNENCRYPTED_DATABASE` unset, or the bundle is a release build |
| Key in platform keystore | `expo-secure-store` with `WHEN_UNLOCKED_THIS_DEVICE_ONLY` |

Expo Go is detected automatically, so an unencrypted development run needs no configuration. Any other run verifies encryption at runtime by querying `PRAGMA cipher_version` before writing anything, and refuses to start if SQLCipher is missing. That refusal means the installed binary is stale: regenerate the native project with `npx expo prebuild --clean` and rebuild it.

SQLCipher is bundled cryptography, so the app declares `ITSAppUsesNonExemptEncryption: true`. The submission paperwork this creates is listed under [Export compliance](#export-compliance).

### Privacy and data deletion

- **Data deletion**: Settings → Privacy & local data closes the connection, deletes the database file, destroys the key, and restarts the app with an empty database.
- **Recovery**: There is no cloud copy. If the database or key is lost (device failure, restore without keychain, Android reinstall), data cannot be recovered.

## App Navigation

Expo Router file-based routing in `src/app/`. The navigation structure:

```
(Root Stack)
  ├── onboarding        # Three-step wizard: name + measurements/units + injury areas
  ├── start             # Pick or create a workout
  ├── profile           # Edit name, height and weight
  ├── injuries          # Edit the areas protected by exercise warnings
  ├── (tabs)            # Bottom tab group: Home, History, Progress
  │   ├── home          # Greeting, measurements, Start workout, options menu
  │   ├── history       # List of completed sessions
  │   └── progress      # Dashboard: metrics, charts, progress entries
  ├── plans/            # Plan builder (split templates, exercise selection)
  ├── workouts/         # Workout overview and start
  ├── session/[id]      # Active workout screen
  ├── sessions/[id]     # Finished session summary
  └── progress/[metricKey]  # Detailed chart for one metric
```

### Home tab

- Greeting with user's name
- Height and weight from onboarding
- "Start workout" button
- "..." options menu: View workouts or create new workout

### History tab

- List of all completed sessions (newest first)
- Each entry shows title, date, set count, and status (in progress / abandoned)

### Progress tab

- Metric cards: body weight, strength progress (weight, reps, sets, volume, 1RM estimate)
- Pin/unpin and reorder metrics
- Chart view with range selection (1W, 1M, 3M, 6M, 1Y, All)
- Manual weight logging by date

## Workout Tracking

### Plan builder

1. **Split** — Choose: full body, upper/lower, push/pull/legs, bro split, or custom
2. **Name** — Prefilled from the split selection
3. **One workout at a time** — Workouts are built as a sequence; each is named and filled with exercises

Exercises come from a local library of 37 movements (searchable by name, muscle group, or equipment). Within a workout, exercises can be reordered, replaced, and removed (swipe left to delete).

### Active workout screen

The screen shows a **timeline of phases**:

```
work set 1 → rest → work set 2 → rest → … → work set 3
```

- **Swipe left** — Log the current set and start the rest timer
- **Swipe right** — Go back to the previous phase (set or rest). Going back never loses data.
- **Back / Log Set buttons** — the same navigation without a gesture, for screen readers and Switch Control. "Finish Rest" replaces "Log Set" while resting.
- **Set bar** — the planned sets sit under the exercise name: completed sets are filled, the set in hand is outlined, and `+` adds a set. Removing a set lives in the "..." menu.
- **Finish** — a bold text action in the header, next to the "..." menu, so the bottom of the screen belongs to Back and Log Set only.

#### Timing mechanism

- **One timer in the body**: the ring counts up through the set (it breathes, because a set has no fixed end) and depletes through the rest countdown. The whole-workout time is a quiet clock in the header, so no two numbers compete
- Both are derived from **timestamps**, not running counters — they remain correct after backgrounding
- The work clock pauses during rest, so the two never double-count
- The work clock runs **per set**: every set starts its own work clock, so the timer during the exercise portion measures the set in progress, not the whole exercise
- Rest timer is **not** cut short when it reaches zero — it continues past zero (showing `-0:05` and blinking red) until the user moves on

#### Set logging

- A set is written to the encrypted database **the moment the swipe or Log Set button confirms it**, and only then does the rest timer start
- Weight and reps have `−` / `+` steppers (±2.5 kg, ±5 lb, ±1 rep) alongside direct tap-to-type, and the previous session's numbers are shown above the fields
- While resting the fields edit the set that was just logged — labelled "Just logged · Set 2 of 4" — and the upcoming set is named underneath ("Next: Set 3 of 4")
- The session survives the app being closed — it stays in progress and the workout offers to resume it
- Optional warm-ups, supersets, drop sets, and AMRAP sets can be configured per exercise. Straight sets remain the default. Each completed segment is saved locally and can be reviewed in the session summary.

### Finishing a workout

- "Finish" asks for confirmation
- Stores end time and duration
- Marks the session completed
- Recalculates personal records from what was actually logged
- Shows a summary: duration, sets, reps, volume, and every recorded set

### Workout Live Activity (iOS only)

> **Temporarily disabled** — requires a development build with the `expo-widgets` native module.

On iOS, the current phase is mirrored into a Live Activity (Lock Screen / Dynamic Island) so the timer keeps running even when the app is in a pocket. The card shows the phase, exercise, set, and workout underneath.

## Skins

The default Mono palette is free. The other seven are locked on a fresh
install and can be obtained in two ways:

- **Skin pack** — a one-time `$1.99` non-consumable (`com.skachcorp.gympal.skins`) that unlocks every palette. The localized price comes from StoreKit; `SKIN_PACK_FALLBACK_PRICE` is `$1.99`.
- **Monthly case** — complete a workout on 10 different days in a month to earn one roll, which unlocks one random locked palette.

Before a release build can sell the pack, create a non-consumable with the id
`com.skachcorp.gympal.skins` in App Store Connect and set it to the `$1.99`
price tier (Apple localizes it). Until that product exists and resolves, a
release build shows "Skins unavailable" and never simulates a purchase. `storekit/GymPal.storekit` mirrors it for local StoreKit testing,
and Settings → Appearance offers the purchase and a restore control. A
development build without StoreKit shows a clearly labelled simulated purchase
that lasts only for that app session. Only a real App Store purchase is stored
as an entitlement; an `unlocked` flag left by an older build is ignored on
update.

For a personal test build that skips both paths, set
`EXPO_PUBLIC_UNLOCK_ALL_SKINS=1`; the `skins` EAS profile does that. Every other
EAS profile pins the value to `0`, and `.env` is gitignored, so a stray shell
or local value cannot leak into a store build. The value is compiled into the
JS bundle, and the unlock is never written to the keychain, so installing a
normal build over the test build returns to the locked state.

## Data Model (SQLite + SQLCipher)

### Core tables

| Table | Holds | Notable constraints |
|---|---|---|
| `profile` | name, height, weight, unit preference, injury selections and message preference | single row (`id = 1`), range checks |
| `exercises` | name, muscle group, equipment, instructions | unique name |
| `workout_plans` | name, split type, weekly frequency | split type enum, 1–7 days |
| `plan_schedule` | the days a plan is trained | `ON DELETE CASCADE`, one row per day |
| `planned_exercises` | order, target sets, rep range, rest | `ON DELETE CASCADE`, unique position, `rep_range_max >= rep_range_min` |
| `workout_sessions` | plan, start, end, duration, status | `ON DELETE SET NULL` for the plan, `ended_at >= started_at` |
| `logged_sets` | exercise, set number, weight, reps, RPE | `ON DELETE CASCADE`, unique per session and exercise, RPE 1–10 |
| `personal_records` | derived bests per exercise | primary key (exercise, type) |

### Additional tables (Stage 3)

| Table | Holds |
|---|---|
| `workouts` | the workouts that make up a plan, in order |
| `workout_exercises` | the exercises of a workout with their targets |
| `session_exercises` | where the user got to in a session, and what was skipped |

### Views

- `exercise_progress` — per exercise totals
- `session_summary` — per session totals

### Migrations

Schema version lives in the database (`PRAGMA user_version`). Migrations are applied in order, each in its own transaction. A failed upgrade rolls back and leaves the last good version. A database written by a newer app version is refused (not downgraded).

To add a migration: add a file and append it to the list, never edit an existing one.

### Migration files (src/db/migrations/)

| File | Description |
|---|---|
| `001-initial.ts` | Initial schema |
| `002-workouts.ts` | Workout-related tables |
| `003-exercise-library.ts` | Exercise library seed |
| `004-session-timers.ts` | Two clocks on sessions |
| `005-session-phases.ts` | Phase indexing |
| `006-progress.ts` | Progress entries and metric preferences |
| `007-session-exercise-fields.ts` | Exercise prescriptions copied into live sessions |
| `008-flexible-set-styles.ts` | Warm-ups, set styles, superset groups, and logged-set context |
| `009-session-work-total.ts` | Work-time total on sessions |
| `010-injuries.ts` | Injury areas on the profile, used for exercise strain warnings |
| `011-injury-messages.ts` | On/off preference for injury messages on the profile |

## Encryption and Key Management

The database is encrypted with **SQLCipher**. The key is generated once on the device using the platform CSPRNG (`expo-crypto`, 32 bytes / 256 bits) and stored in the platform keystore (`expo-secure-store`: iOS Keychain or Android SharedPreferences encrypted by the Android Keystore).

### Key ordering in `src/db/client.ts`

1. Read the key from the keystore. If none exists, generate one in memory only.
2. Open the database and apply the key with `PRAGMA key`.
3. Check `PRAGMA cipher_version`. Except in Expo Go, a missing value means no SQLCipher — the app **refuses to run** before anything is written.
4. Verify the unlock by reading the schema. A failure means the file belongs to a different key — existing data is left untouched.
5. Run SQLCipher's integrity check.
6. Only then is a newly generated key written to the keystore — a key is never trusted before it proves it can read the file.

### Consequences (covered by tests)

- A missing key never silently replaces the database. If the keystore entry is gone but the file remains, the app reports it and offers to delete data deliberately.
- A wrong key is reported, not worked around.
- A corrupt database is detected by the integrity check and reported.
- The key is never logged — no console output contains the key.
- The key is stored with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`: unreadable while the device is locked, never migrated to another device by a backup.

### Web preview

The web build has no SQLCipher and stores data in plaintext. The privacy screen labels it as unencrypted.

### Export compliance

SQLCipher is standard AES-256, so Apple requires no CCATS for it; a CCATS is only required for proprietary or non-standard algorithms. Every version needs the App Encryption Documentation questions answered and the declaration linked to the build before Beta App Review, and Apple issues the `ITSEncryptionExportComplianceCode` only after approving an uploaded document — adding that code ends the per-version questions. Distributing in France additionally requires a French encryption declaration uploaded in App Store Connect, which rests on a separate ANSSI filing (it may cite Zetetic's SQLCipher declaration, 16060359). The BIS annual self-classification report is due by 1 February for the previous calendar year when the app is exported under the mass-market ENC exception without a CCATS; Apple's own note is that this report is not additionally required when documentation is supplied to Apple.

## Dependencies (runtime)

| Package | Version | Purpose |
|---|---|---|
| `expo` | `~58.0.17` | Expo SDK 58 (React Native 0.88, React 19.3) |
| `expo-router` | `~58.0.25` | File-based routing |
| `expo-sqlite` | `~58.0.13` | Encrypted local database (SQLCipher) |
| `expo-secure-store` | `~58.0.2` | Keychain / Keystore for the database key |
| `expo-crypto` | `~58.0.7` | CSPRNG key material |
| `expo-widgets` | `~58.0.25` | Live Activity card for workout phase |
| `react` | `19.3.0` | React 19 |
| `react-native` | `0.88.0` | React Native 0.88 |

## Test Suite

```bash
npm test
```

Test suites cover:

| Suite | Covers |
|---|---|
| `db-key.test.ts` | Key generation, keychain storage, encryption policy, missing/wrong/corrupt keys, deletion, key never reaching console |
| `encryption-policy.test.ts` | Browser never encrypts, native builds always do, Expo Go falls back in development only |
| `db-schema.test.ts` | Every table, view, index; schema version; migrations idempotent; newer database refused; foreign keys enforced |
| `db-repositories.test.ts` | Data access layer: constraints, cascades, transactions, session summaries, personal records |
| `db-persistence.test.ts` | Data and key survive restart; lost key does not replace database |
| `onboarding-navigation.test.tsx` | Wizard, injury step, tabs, home menu, database-backed greeting, data deletion flow |
| `injuries.test.ts` | Injury normalization, per-exercise risk rules, muscle-group fallback, workout summaries |
| `profile-save-queue.test.ts` | Serialized profile writes: merged patches, failure recovery, pre-load guard |
| `injury-warnings.test.tsx` | Injury warnings on workout lists, overview, exercise picker, and active sessions; Settings toggle; editing injury areas from Settings |
| `profile-settings.test.tsx` | Editing name, height and weight from Settings: validation, discard, imperial values, precision, failed-save retry |
| `start-flow.test.tsx` | Home screen, empty picker → builder, building a workout, resuming session |
| `workout-flow.test.tsx` | Build plan, start workout, log sets, finish, history — plus resuming session and Live Activity |
| `workout-activity.test.ts` | Live Activity content: phase, timer ranges, progress, overdue rest fallbacks |
| `skin-locking.test.tsx` | Default locking, the $1.99 pack, session-only simulated purchases, App Store restore |
| `skin-unlocked-build.test.tsx` | The compiled all-skins test build |
| `progress-flow.test.tsx` | Dashboard, metric chart, range change, log/delete entry, pin/reorder metrics |
| `progress-model.test.ts` | Chart math: measures, same-day collapse, pinned defaults, timeframes, zoom/pan, formatting, calendar grid |
| `plan-builder.test.tsx` | Builder flow: split, name, one workout at a time, add/remove/replace/reorder exercises |
| `swipe-to-delete.test.ts` | Swipe gesture rules: drag distance, when row is removed |
| `session-runner.test.ts` | Set validation, workout phases, forward/backward movement, correcting sets during rest, two clocks, rest countdown past zero |
| `plan-draft.test.ts` | Split templates, schedule, add/remove/reorder/replace/retarget exercises |
| `timer.test.ts` | Timing helpers: elapsed time, rest countdown, formatting |

Native modules (`expo-sqlite`, `expo-secure-store`, `expo-crypto`, `expo-widgets`) are replaced with doubles in `test-support/`. The SQLite double uses Node's built-in SQLite, so schema, constraints, foreign keys, and transactions are exercised by a real SQL engine.

## License

Private — © SkachCorp.
