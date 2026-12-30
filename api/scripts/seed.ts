import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
/**
 * Two-phase seed.
 *
 *   Phase 1 (SQL)  — creates exactly ONE account: the admin. This is the irreducible
 *                    chicken-and-egg — no account exists yet, so no authenticated endpoint
 *                    can be called. It is the only place that writes Better Auth's own
 *                    tables by hand, so phase 2 immediately signs in with that account and
 *                    aborts if it cannot. That makes a Better Auth row-shape change fail
 *                    loudly on every seed run rather than silently at deploy time.
 *
 *   Phase 2 (HTTP) — signs in as that admin and creates everything else through the real
 *                    endpoints, so the seed exercises the same code paths an operator does.
 *                    A seed that writes straight to the database instead will happily
 *                    produce rows the API itself would have rejected.
 *
 * Usage:
 *   npx jiti scripts/seed.ts --sql             # phase 1: write .seed.generated.sql
 *   npx jiti scripts/seed.ts --http <baseUrl>  # phase 2: against a running Worker
 *
 * Both phases run for you via `npm run db:seed:local`.
 *
 * Run through jiti rather than `node` directly: jiti loads TypeScript with no flag on any
 * supported Node version, and this script needs it anyway to import `@/lib/auth` (see
 * `loadAuth` below).
 */
import { createJiti } from "jiti";

import { APP_METADATA } from "../src/config/app-metadata";

// `dirname(fileURLToPath(import.meta.url))` rather than `new URL("../src", import.meta.url)`.
// This package's tsconfig is shaped for the Worker runtime, whose global `URL` is not
// node:url's — passing one to `fileURLToPath` is a type error. Staying on strings sidesteps
// the collision entirely, and is what surfaced the moment `scripts/` was typechecked.
const HERE = dirname(fileURLToPath(import.meta.url));

const MODE = process.argv[2] ?? "--sql";
const BASE_URL = process.argv[3] ?? "http://localhost:8787";
const EMAIL_DOMAIN = "app.local";
const OUTPUT = "./.seed.generated.sql";

/**
 * One password for every seeded account, for a demo on the public internet. Those below are
 * in the repository, so anyone who can read it could sign in as admin.
 */
const SEED_PASSWORD = process.env["SEED_PASSWORD"] || undefined;

/** ⚠️ Development credentials. Never seed these into anything reachable from the internet. */
const ADMIN = {
  name: "Admin",
  password: SEED_PASSWORD ?? "admin12345",
  role: "admin",
  username: "admin",
} as const;

const MANAGER = {
  email: "manager@app.local",
  name: "Mira Manager",
  password: SEED_PASSWORD ?? "manager12345",
  username: "manager",
} as const;

const CUSTOMER = {
  email: "customer@app.local",
  name: "Cara Customer",
  password: SEED_PASSWORD ?? "customer12345",
  username: "customer",
} as const;

/** Fills the seats, so the customer's own ticket list starts empty. */
const AUDIENCE = {
  email: "audience@app.local",
  name: "Audience",
  password: SEED_PASSWORD ?? "audience12345",
  username: "audience",
} as const;

/**
 * What Indian cinemas were showing on 30 December 2026, in display order. Runtimes and
 * certificates are as reported from the CBFC. Synopses are our own words.
 *
 * Posters are linked from TMDB, not copied. That is fine for development; a live site needs
 * TMDB's API terms (an account, attribution) or artwork from the distributor.
 */
const POSTERS = "https://image.tmdb.org/t/p/w780";

const MOVIES = [
  {
    opens: "2026-12-24",
    title: "King",
    synopsis: "A ruthless assassin takes on a young woman set on avenging her parents. Hunting the men responsible drags them both into the underworld, and him back into his own past.",
    genre: "Action, Thriller",
    language: "Hindi",
    certificate: "UA 16+",
    runtimeMinutes: 198,
    scene: "monsoon",
    posterUrl: `${POSTERS}/mCeqj456ZX9ylpdgOfUAdffF8xM.jpg`,
  },
  {
    opens: "2026-12-17",
    title: "Avengers: Doomsday",
    synopsis: "Doctor Doom sets the multiverse collapsing. The Avengers, the Fantastic Four and the X-Men have to stand together, or lose all three of their worlds.",
    genre: "Superhero",
    language: "English",
    certificate: "UA 13+",
    runtimeMinutes: 150,
    scene: "orbit",
    posterUrl: `${POSTERS}/hMotqODyfCeyKCgZSrjAskZ10zt.jpg`,
  },
  {
    opens: "2026-12-18",
    title: "Dune: Part Three",
    synopsis: "Paul Atreides holds the throne of the Known Universe. Now he has to live with what it cost, as rebellion gathers and his visions darken.",
    genre: "Sci-fi",
    language: "English",
    certificate: "UA 16+",
    runtimeMinutes: 150,
    scene: "dunes",
    posterUrl: `${POSTERS}/d43fvHQsIMa4kpyhKXw0haEJIvI.jpg`,
  },
  {
    opens: "2026-12-25",
    title: "Irandu Vaanam",
    synopsis: "A teacher and a radio jockey meet through a community radio station, and find an unlikely way to help each other through.",
    genre: "Romance, Fantasy",
    language: "Tamil",
    certificate: "UA 13+",
    runtimeMinutes: 159,
    scene: "forest",
    posterUrl: `${POSTERS}/yebcpkAmZBU2m9JpFUkPwPatgWe.jpg`,
  },
  {
    opens: "2026-12-24",
    title: "Athimanoharam",
    synopsis: "Sub-Inspector Lovelajan's troubles begin with a special posting to Sabarimala. Soon he is the one who has to clear his name.",
    genre: "Thriller",
    language: "Malayalam",
    certificate: "UA 16+",
    runtimeMinutes: 179,
    scene: "highway",
    posterUrl: `${POSTERS}/7pu7DK7X1RxwimDee5dNPB2TMrV.jpg`,
  },
  {
    opens: "2026-12-04",
    title: "Eetha",
    synopsis: "The stage was her life. A musical inspired by the Tamasha performer Vithabai Narayangaonkar.",
    genre: "Musical, Biography",
    language: "Hindi",
    certificate: "UA 16+",
    runtimeMinutes: 172,
    scene: "dunes",
    posterUrl: `${POSTERS}/fWyiD2s9bxwbpEv18FRDNNwStp4.jpg`,
  },
  {
    opens: "2026-12-31",
    title: "Jumanji: Open World",
    synopsis: "A repairman sets off the broken console, and this time the game comes out to play: Jumanji spills into the real world.",
    genre: "Adventure, Comedy",
    language: "English",
    certificate: "UA 16+",
    runtimeMinutes: 121,
    scene: "forest",
    posterUrl: `${POSTERS}/qGFuvcXqQdXS5ZNblDlVTOmK6mq.jpg`,
  },
] as const;

type Tier = "premium" | "recliner" | "standard";

/** Rows front to back, as [tier, how many, seats between aisles]. */
const rows = (...groups: [Tier, number, number[]][]) =>
  groups
    .flatMap(([tier, count, blocks]) =>
      Array.from({ length: count }, () => ({ blocks, tier })))
    .map((row, index) => ({ ...row, label: String.fromCharCode(65 + index) }));

const THEATRES = [
  {
    name: "Regal Arcade",
    city: "Mumbai",
    address: "14 Harbour Road, Colaba",
    screens: [
      {
        name: "Screen 1",
        format: "Large format",
        layout: {
          screenWidth: 18,
          screenHeight: 9.4,
          screenBottom: 0.9,
          firstRow: 7.5,
          rowPitch: 1.2,
          rowRise: 0.45,
          rows: rows(
            ["standard", 4, [4, 10, 4]],
            ["premium", 5, [4, 10, 4]],
            ["recliner", 2, [3, 8, 3]],
          ),
        },
      },
      {
        name: "Screen 2",
        format: "2D",
        layout: {
          screenWidth: 11,
          screenHeight: 4.6,
          screenBottom: 1.1,
          firstRow: 5,
          rowPitch: 1.1,
          rowRise: 0.3,
          rows: rows(
            ["standard", 4, [3, 8, 3]],
            ["premium", 3, [3, 8, 3]],
            ["recliner", 1, [2, 6, 2]],
          ),
        },
      },
    ],
  },
  {
    name: "Lakeside Picture House",
    city: "Bengaluru",
    address: "2 Tank Bund Road, Ulsoor",
    screens: [
      {
        name: "The Balcony",
        format: "2D",
        layout: {
          screenWidth: 9,
          screenHeight: 4.8,
          screenBottom: 1.2,
          firstRow: 4.2,
          rowPitch: 1.05,
          rowRise: 0.38,
          rows: rows(["standard", 3, [5, 5]], ["premium", 3, [5, 5]], ["recliner", 1, [4, 4]]),
        },
      },
    ],
  },
];

const SHOW_TIMES = [
  [10, 30],
  [14, 15],
  [18, 0],
  [21, 45],
] as const;

const DAYS = 5;

/** Quotes a value for inline SQL. Phase 1 only — everything else uses bound parameters. */
const q = (value: boolean | null | number | string | undefined): string => {
  if (value === null || value === undefined)
    return "NULL";
  if (typeof value === "number")
    return String(value);
  if (typeof value === "boolean")
    return value ? "1" : "0";
  return `'${value.replaceAll("'", "''")}'`;
};

/** The shape this script needs from `@/lib/auth` — enough to hash a password. */
type AuthModule = {
  auth: {
    $context: Promise<{
      password: { hash: (password: string) => Promise<string> };
    }>;
  };
};

/**
 * Imports the app's Better Auth instance.
 *
 * Through jiti with an explicit `alias`, because `src/lib/auth.ts` imports `@/db/schema`
 * and jiti does not read tsconfig `paths` on its own — the alias has to be handed to it.
 * (The Better Auth CLI resolves the same alias itself, via get-tsconfig; jiti does not.)
 */
async function loadAuth(): Promise<AuthModule["auth"]> {
  const jiti = createJiti(import.meta.url, {
    alias: { "@": join(HERE, "../src") },
  });

  const module = (await jiti.import("../src/lib/auth.ts")) as AuthModule;
  return module.auth;
}

async function phaseSql(): Promise<void> {
  const auth = await loadAuth();
  const ctx = await auth.$context;

  // Better Auth's own hasher, so the stored format is never guessed at. Hardcoding a
  // scrypt string here would work until the day Better Auth changed its parameters.
  const hash = await ctx.password.hash(ADMIN.password);
  const { createLocalAccountIssuer } = await import("better-auth/db");
  const now = Date.now();

  const sql = [
    "-- GENERATED by scripts/seed.ts — do not edit, do not commit.",
    "-- Phase 1: the admin account only. Everything else is created over HTTP in phase 2.",
    `-- Signs in as ${ADMIN.username}.`,
    "",
    `DELETE FROM booking_seats;`,
    `DELETE FROM bookings;`,
    `DELETE FROM shows;`,
    `DELETE FROM screens;`,
    `DELETE FROM theatres;`,
    `DELETE FROM movies;`,
    `DELETE FROM account;`,
    `DELETE FROM session;`,
    `DELETE FROM rate_limit;`,
    `DELETE FROM "user";`,
    // Ids restart at 1, so a bookmarked /shows/5 still works after re-seeding.
    `DELETE FROM sqlite_sequence;`,
    "",
    `INSERT INTO "user"`,
    `  (name, email, email_verified, created_at, updated_at,`,
    `   username, display_username, role, banned)`,
    `VALUES (${[
      q(ADMIN.name),
      q(`${ADMIN.username}@${EMAIL_DOMAIN}`),
      1,
      q(now),
      q(now),
      q(ADMIN.username),
      q(ADMIN.name),
      q(ADMIN.role),
      0,
    ].join(", ")});`,
    "",
    // `issuer` is required and uniquely indexed with `account_id`. Better Auth derives it
    // rather than storing a bare provider name, so a local method can never collide with an
    // OAuth provider of the same name.
    `INSERT INTO account (issuer, account_id, provider_id, user_id, password, created_at, updated_at)`,
    `SELECT ${q(createLocalAccountIssuer("credential"))}, CAST(id AS TEXT), 'credential', id, ${q(hash)}, ${q(now)}, ${q(now)}`,
    `  FROM "user" WHERE username = ${q(ADMIN.username)};`,
    "",
  ].join("\n");

  writeFileSync(OUTPUT, sql);
  console.log(`Wrote ${OUTPUT} — apply it with wrangler d1 execute.`);
}

async function post<T>(path: string, token: null | string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });

  if (!res.ok)
    throw new Error(`POST ${path} failed (HTTP ${res.status}): ${await res.text()}`);

  return (await res.json()) as T;
}

/** Signs up and returns the new account's token. */
async function signUp(account: typeof AUDIENCE | typeof CUSTOMER | typeof MANAGER): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/auth/sign-up/email`, {
    method: "POST",
    // Node's fetch sends browser-style `sec-fetch-*` headers, which makes Better Auth's
    // CSRF check expect the `Origin` a browser would also have sent.
    headers: { "content-type": "application/json", "origin": BASE_URL },
    body: JSON.stringify(account),
  });
  const token = res.headers.get("set-auth-token");
  if (!token)
    throw new Error(`Could not create ${account.email} (HTTP ${res.status}): ${await res.text()}`);
  return token;
}

/** A group of 2 to 4 seated together, mostly in the back two thirds like a real audience. */
function pickGroup(layout: { rows: { blocks: number[]; label: string }[] }, salt: number) {
  const { rows: all } = layout;
  const row = all[Math.min(all.length - 1, 2 + ((salt * 5) % (all.length - 2)))]!;
  const width = row.blocks.reduce((sum, block) => sum + block, 0);
  const size = 2 + (salt % 3);
  const start = 1 + ((salt * 7) % (width - size + 1));
  return Array.from({ length: size }, (_, index) => ({ row: row.label, number: start + index }));
}

/**
 * Several projects can share this template, its default port and its admin login, so a
 * successful sign-in does not prove this is the right server. Its name does.
 */
async function assertOurApi(): Promise<void> {
  const res = await fetch(BASE_URL);
  const { name } = (await res.json().catch(() => ({}))) as { name?: string };
  if (name !== APP_METADATA.NAME) {
    throw new Error(
      `${BASE_URL} is "${name ?? "unknown"}", not "${APP_METADATA.NAME}". `
      + `Another project is probably using that port, so nothing was written.`,
    );
  }
}

async function phaseHttp(): Promise<void> {
  await assertOurApi();

  const signIn = await fetch(`${BASE_URL}/api/auth/sign-in/username`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      username: ADMIN.username,
      password: ADMIN.password,
    }),
  });

  const token = signIn.headers.get("set-auth-token");

  if (!token) {
    throw new Error(
      `Could not sign in as ${ADMIN.username} (HTTP ${signIn.status}). `
      + `Phase 1 either did not run or wrote a row shape Better Auth no longer accepts: `
      + `${await signIn.text()}`,
    );
  }

  await signUp(MANAGER);
  await signUp(CUSTOMER);
  const audience = await signUp(AUDIENCE);

  // The API lists newest first, so add them last to first to keep the order above.
  const films: { id: number; opensAt: number }[] = [];
  for (const { opens, ...movie } of [...MOVIES].reverse()) {
    const { id } = await post<{ id: number }>("/movies", token, movie);
    films.unshift({ id, opensAt: new Date(`${opens}T00:00`).getTime() });
  }

  let screenIndex = 0;
  let showCount = 0;

  for (const [index, { screens, ...theatre }] of THEATRES.entries()) {
    const { id: theatreId } = await post<{ id: number }>("/theatres", token, theatre);

    // The manager runs the first theatre only, so the ownership rules have something to show.
    if (index === 0)
      await post(`/theatres/${theatreId}/manager`, token, { email: MANAGER.email });

    for (const screen of screens) {
      const { id: screenId } = await post<{ id: number }>(
        `/theatres/${theatreId}/screens`,
        token,
        screen,
      );

      for (let day = 0; day < DAYS; day++) {
        for (const [slot, [hour, minute]] of SHOW_TIMES.entries()) {
          const startsAt = new Date();
          startsAt.setDate(startsAt.getDate() + day);
          startsAt.setHours(hour, minute, 0, 0);
          if (startsAt.getTime() < Date.now() + 5 * 60_000)
            continue;

          const showing = films.filter(film => film.opensAt <= startsAt.getTime());
          const film = showing[(screenIndex * 2 + slot + day) % showing.length]!;
          const { id: showId } = await post<{ id: number }>("/shows", token, {
            movieId: film.id,
            screenId,
            startsAt: startsAt.toISOString(),
            priceStandard: 22_000,
            pricePremium: 32_000,
            priceRecliner: 55_000,
          });
          showCount++;

          for (let group = 0; group < 5; group++) {
            const hold = await fetch(`${BASE_URL}/bookings`, {
              method: "POST",
              headers: {
                "content-type": "application/json",
                "authorization": `Bearer ${audience}`,
              },
              body: JSON.stringify({ showId, seats: pickGroup(screen.layout, showId + group * 11) }),
            });
            // 409 means two generated groups overlapped. Skip that one.
            if (hold.status === 409)
              continue;
            if (!hold.ok)
              throw new Error(`Seeding a booking failed (HTTP ${hold.status}): ${await hold.text()}`);
            const { id } = (await hold.json()) as { id: number };
            await post(`/bookings/${id}/confirm`, audience, {});
          }
        }
      }
      screenIndex++;
    }
  }

  console.log(`Seeded ${MOVIES.length} movies and ${showCount} shows. Sign in as:`);
  for (const account of [ADMIN, MANAGER, CUSTOMER])
    console.log(`  ${account.username} / ${SEED_PASSWORD ? "(your SEED_PASSWORD)" : account.password}`);
}

if (MODE === "--sql") {
  await phaseSql();
}
else if (MODE === "--http") {
  await phaseHttp();
}
else {
  console.error(`Unknown mode "${MODE}". Use --sql or --http <baseUrl>.`);
  process.exit(1);
}
