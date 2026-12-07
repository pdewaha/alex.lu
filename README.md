# alex.lu — Luxembourg's Online Community (Est. 2000)

Modern React + Firebase revival of **alex.lu**, Luxembourg's community platform for event photos, nightlife & local agenda, singles discovery, live shoutbox, AMS direct messaging, and seasonal community features.

Built by [tauworks.org](https://www.tauworks.org).

---

## Features

- **Event Photo Galleries & 35mm Roll** — Upload up to 100 photos per event (client-side EXIF stripping, nostalgic corner stamp option, smart WebP/JPEG compression), interactive photo viewer with tagging ("That's me!"), comments, saves, and rolling 7-day charts.
- **Luxembourg Agenda & Venues** — Scheduled Cloud Function syncs upcoming Luxembourg events across 65+ venues, with one-click `"I'm going"` RSVP lists and singles counts.
- **Live Presence & Shoutbox** — Real-time online member list (with heartbeat expiry) and live shoutbox powered by Firebase Realtime Database.
- **AMS Messenger** — Real-time thread-based private messaging with read receipts, Web Push notifications, and delayed unread email digests with 1-click unsubscribe.
- **Singles & Profiles** — Gender/age/weekend filters, desktop grid + mobile swipe decks, friend requests, mutual vibes, guestbooks, and full self-service GDPR account deletion.
- **Adventsfilm** — Date-locked daily community Advent game (`/advent`).
- **Multilingual UI & PWA** — Luxembourgish (`lb`), French (`fr`), German (`de`), and English (`en`), installable as a PWA (iOS/Android/Desktop) with optional Capacitor Android wrapper.

---

## Tech Stack

- **Frontend**: React 19, Vite 6, Lucide Icons, custom editorial CSS (`src/styles.css`)
- **Backend**: Firebase Authentication (passwordless email OTP & magic link), Cloud Firestore, Firebase Realtime Database, Firebase Storage, Cloud Functions v2 (Node 22), Firebase Hosting
- **Email & Push**: Brevo SMTP (`nodemailer`) + Web Push (`web-push` with VAPID)
- **Mobile (optional)**: Capacitor 8 (`android/`)

---

## Prerequisites

- **Node.js 22+** and npm
- **Firebase CLI**: `npm install -g firebase-tools` (`firebase login`)
- A **Firebase project** on the Blaze plan (required for Cloud Functions v2) with:
  - Authentication (Email link / Passwordless + Anonymous)
  - Cloud Firestore (`europe-west1`)
  - Realtime Database (`europe-west1`)
  - Cloud Storage
  - Firebase Hosting
- A **Brevo** SMTP relay account (for login OTP/magic-link emails, waitlist invites, and AMS unread reminders)
- **VAPID key pair** for Web Push (`npx web-push generate-vapid-keys`)

---

## Quick Start (Local Development)

### 1. Install dependencies

```bash
npm install
cd functions && npm install && cd ..
```

### 2. Configure frontend environment variables

Copy the template and fill in your Firebase web app config and VAPID public key:

```bash
cp .env.example .env.development
# Optional, for production builds:
cp .env.example .env.production
```

| Variable | Description |
| --- | --- |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID |
| `VITE_FIREBASE_APP_ID` | Firebase web app ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Storage bucket (`<project>.firebasestorage.app`) |
| `VITE_FIREBASE_API_KEY` | Firebase web API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Auth domain (`<project>.firebaseapp.com`) |
| `VITE_FIREBASE_DATABASE_URL` | Realtime Database URL |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Messaging sender ID |
| `VITE_WAITLIST_GATE` | `true` to enable pre-launch waitlist splash gate, `false` for open access |
| `VITE_VAPID_PUBLIC_KEY` | Public VAPID key for Web Push |

### 3. Configure Cloud Functions environment variables & secrets

Copy the functions env template using your Firebase project ID as the filename suffix (Firebase CLI automatically loads `functions/.env.<project-id>` on deploy):

```bash
cp functions/.env.example functions/.env.<your-project-id>
```

Fill in:
- `VAPID_PUBLIC_KEY` — Same public VAPID key as in `.env.development`
- `BREVO_SMTP_USER` — Your Brevo SMTP relay login (`*@smtp-brevo.com`)
- `BOOTSTRAP_OWNER_EMAILS` — Comma-separated owner email(s) granted initial admin/owner access

Set the two runtime secrets in Google Cloud Secret Manager:

```bash
firebase functions:secrets:set BREVO_SMTP_KEY --project <your-project-id>
firebase functions:secrets:set VAPID_PRIVATE_KEY --project <your-project-id>
```

### 4. Run locally

```bash
npm run dev
```

Vite starts the local dev server using `.env.development`.

---

## Deploying to Firebase

Update `.firebaserc` with your Firebase project alias(es), then deploy rules, indexes, functions, and hosting.

### Deploy security rules & indexes (first time or after changes)

```bash
firebase deploy --project <your-project-id> --only firestore:rules,firestore:indexes,database,storage
```

### Build & deploy web app + Cloud Functions

```bash
# Development environment (.env.development + functions/.env.<dev-project>)
npm run build:dev
firebase deploy --project <dev-project-id> --only hosting,functions

# Production environment (.env.production + functions/.env.<prod-project>)
npm run build:prod
firebase deploy --project <prod-project-id> --only hosting,functions
```

> **Note:** Both environments run the exact same source code and Git branch. Environment-specific keys live strictly in gitignored `.env.*` files and Firebase Secret Manager.

---

## Optional Scripts

### Seed a fresh development database

```bash
export GOOGLE_APPLICATION_CREDENTIALS="/path/to/service-account.json"
node scripts/seed-firebase.mjs
```

### Regenerate PWA icons

```bash
node scripts/gen-pwa-icons.mjs
```

### Sync Android Capacitor project

```bash
npm run android:sync:dev
npm run android:open
```

---

## Project Structure

```text
├── public/                 # Static assets, PWA manifest & service worker (sw.js)
├── src/
│   ├── App.jsx             # Main shell, routing, editorial home, agenda, singles, charts
│   ├── i18n.jsx            # LB / FR / DE / EN translations
│   ├── styles.css          # Editorial theme & responsive layouts
│   ├── firebase/           # Firebase client config & Firestore/RTDB/Storage service layer
│   ├── components/         # PhotoViewer, AmsThreadView, SuspectSheet, AdminDashboard, Advent, etc.
│   ├── pwa/                # PWA install & Web Push subscription helpers
│   └── utils/              # Default avatars, haptics
├── functions/
│   ├── index.js            # Cloud Functions v2 (auth OTP/magic link, admin API, push, agenda sync, AMS digest, GDPR purge)
│   ├── mailer.js           # Branded HTML emails via Brevo SMTP
│   └── venues.js           # Luxembourg venue catalog
├── firestore.rules         # Hardened Cloud Firestore security rules
├── firestore.indexes.json  # Composite Firestore indexes
├── database.rules.json     # Realtime Database security rules
├── storage.rules           # Firebase Storage security rules
└── scripts/                # Asset, PWA icon, and dev seed utilities
```

---

## License

MIT License — see [LICENSE](./LICENSE).
