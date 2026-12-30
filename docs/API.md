# API contract

The agreement between [`api/`](../api) and [`ui/`](../ui). Neither imports from the other,
so this file is what keeps them in step — change a route and change this in the same commit.

The generated, always-accurate version is at `/openapi.json`, rendered at `/docs`. This
document is the human summary: what exists, who may call it, and what the UI depends on.

**Base URL** — `http://localhost:8787` locally, or the deployed Worker's origin. The UI
calls it directly in both, with no dev proxy, so CORS applies in development exactly as it
does in production. Paths below carry no prefix; only Better Auth's routes sit under
`/api/auth`.

## Authentication

Sign in, read the token out of the **response header**, send it on every later request.

```http
POST /api/auth/sign-in/username
Content-Type: application/json

{ "username": "admin", "password": "admin12345" }
```

```http
200 OK
set-auth-token: eyJhbGciOi...
```

```http
GET /bookings
Authorization: Bearer eyJhbGciOi...
```

The token is in a header rather than the body because that is where Better Auth puts it. A
browser cannot read a response header cross-origin unless the server lists it in
`Access-Control-Expose-Headers` — the API does, in `create-application.ts`. Remove that line
and sign-in returns 200 with no usable token.

`POST /api/auth/sign-in/email` works identically with `{ email, password }`.

Sign-in is **rate limited** (Better Auth's default, stored in D1). A burst returns 429; the
UI surfaces that as "too many attempts" rather than as a credentials error.

### Routes Better Auth owns

Everything under `/api/auth/*` — sign-up, sign-in, sign-out, session, password change, and
the admin plugin's user management. They are mounted as a catch-all handler and are **not**
in `/openapi.json`. They have their own reference:

| Path                                     | What                          |
| ---------------------------------------- | ----------------------------- |
| `GET /api/auth/reference`                | Scalar UI for the auth routes |
| `GET /api/auth/open-api/generate-schema` | The raw document behind it    |

## Conventions

|                       |                                                                                                                                                                                                                |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Content type**      | `application/json` in and out, except `204`, which has no body.                                                                                                                                                |
| **Money** | Integers in paise. `22000` is ₹220. |
| **Errors**            | `{ "message": "..." }` from our handlers.                                                                                                                                                                      |
| **Validation errors** | `422` with `{ "error": { "issues": [...] } }` — Zod's issue list, so the UI can name the offending field.                                                                                                      |
| **Ids**               | Integers. Better Auth is configured with `generateId: "serial"` so account ids and application ids share one shape.                                                                                            |
| **Timestamps**        | ISO 8601 strings — `"2026-08-24T18:16:19.127Z"`. Stored as integer epoch ms in D1; Drizzle's `mode: "timestamp_ms"` hands back a `Date`, which serialises this way. `new Date(show.startsAt)` in the browser. |
| **Booleans**          | Real JSON booleans. D1 stores them as 0/1; Drizzle's `mode: "boolean"` converts at the edge.                                                                                                                   |
| **Query booleans**    | `?all=true` — strings, coerced by `z.stringbool()`.                                                                                                                                                      |

## Endpoints

### Public

| Method | Path            | Returns                                                   |
| ------ | --------------- | --------------------------------------------------------- |
| `GET`  | `/`             | `{ name, version, description, docs: { openapi, ui } }`   |
| `GET`  | `/health`       | `{ ok, db: "up" \| "down" }` — 503 when D1 is unreachable |
| `GET`  | `/openapi.json` | The OpenAPI 3.0 document                                  |
| `GET`  | `/docs`         | Scalar reference UI                                       |
| `GET`  | `/movies`       | `{ items: Movie[] }`. `?all=true` includes unlisted ones  |
| `GET`  | `/movies/{id}`  | `{ movie, shows }`, shows in the next 14 days, soonest first |
| `GET`  | `/shows/{id}`   | `{ show, movie, screen, theatre, taken }`, the seat map   |

`/health` runs a real `SELECT 1`. It distinguishes "the Worker is up" from "the Worker is up
and can reach its database", which is the only distinction worth monitoring.

### Customer (any signed-in account)

| Method | Path                     | Notes                                               | Statuses                          |
| ------ | ------------------------ | --------------------------------------------------- | --------------------------------- |
| `GET`  | `/me`                    | The live account row, re-read every request         | 200, 401                          |
| `GET`  | `/bookings`              | Your newest 50                                      | 200, 401, 500                     |
| `POST` | `/bookings`              | Holds 1 to 8 seats for 8 minutes. Returns `{ id }`  | 201, 400, 401, 404, 409, 422, 500 |
| `GET`  | `/bookings/{id}`         | Yours only                                          | 200, 401, 403, 404, 422, 500      |
| `POST` | `/bookings/{id}/confirm` | **Simulated payment.** Safe to repeat               | 200, 401, 403, 404, 409, 422, 500 |
| `POST` | `/bookings/{id}/cancel`  | Until the show starts, unless the ticket was used   | 200, 401, 403, 404, 409, 422, 500 |

### Manager, for theatres they run (an admin runs all of them)

| Method   | Path                     | Notes                                                | Statuses                               |
| -------- | ------------------------ | ---------------------------------------------------- | -------------------------------------- |
| `GET`    | `/theatres`              | With their screens and layouts                       | 200, 401, 403, 500                     |
| `POST`   | `/theatres/{id}/screens` | `{ name, format, layout }`                           | 201, 401, 403, 404, 422, 500           |
| `GET`    | `/shows`                 | Upcoming, with `seatsSold`, `capacity` and `revenue` | 200, 401, 403, 500                     |
| `POST`   | `/shows`                 | 409 if the screen is busy, including 20 min turnaround | 201, 400, 401, 403, 404, 409, 422, 500 |
| `DELETE` | `/shows/{id}`            | 409 once anyone has paid for or is holding a seat    | 204, 401, 403, 404, 409, 422, 500      |
| `POST`   | `/bookings/check-in`     | `{ code }`. Admits a ticket once                     | 200, 401, 403, 404, 409, 422, 500      |

### Admin

| Method  | Path                     | Notes                                                     | Statuses                     |
| ------- | ------------------------ | --------------------------------------------------------- | ---------------------------- |
| `POST`  | `/movies`                |                                                           | 201, 401, 403, 422, 500      |
| `PATCH` | `/movies/{id}`           | Send changed fields. `isActive: false` unlists it         | 200, 401, 403, 404, 422, 500 |
| `POST`  | `/theatres`              |                                                           | 201, 401, 403, 422, 500      |
| `POST`  | `/theatres/{id}/manager` | `{ email }` of an existing account, which becomes a manager | 200, 401, 403, 404, 422, 500 |

`GET /me` returns 401 not only for a missing or invalid token but also for a valid session
whose account has since been deleted. The middleware reads the user row rather than trusting
the token, so a deletion or a role change takes effect on the very next request.

Prices are never accepted from the client: `POST /bookings` takes seats, and the server works
out what each costs from its row's tier.

#### Shapes

```jsonc
// Screen layout, in metres. Rows run front to back; `blocks` are seats between aisles.
{
  "screenWidth": 11, "screenHeight": 4.6, "screenBottom": 1.1,
  "firstRow": 5, "rowPitch": 1.1, "rowRise": 0.3,
  "rows": [{ "label": "A", "tier": "standard", "blocks": [3, 8, 3] }]
}

// POST /bookings
{ "showId": 5, "seats": [{ "row": "F", "number": 9 }] }

// Booking
{
  "id": 1, "code": "Y6U2S8Z5N7",
  "status": "confirmed",   // held | confirmed | cancelled | expired
  "totalAmount": 32000,
  "expiresAt": "…", "paidAt": "…", "checkedInAt": null,
  "seats": [{ "row": "F", "number": 9, "price": 32000 }],
  "show": { "id": 5, "startsAt": "…" },
  "movie": { "id": 5, "title": "…", "certificate": "U", "runtimeMinutes": 98, "scene": "forest", "posterUrl": null },
  "screen": { "name": "Screen 1", "format": "2D" },
  "theatre": { "id": 1, "name": "…", "city": "…", "address": "…" }
}
```

## Changing this contract

1. Change `api/src/api/routes/<feature>/<feature>.routes.ts` — including the status list.
2. Update the handler; TypeScript will refuse anything the route did not declare.
3. Update the test file next to it.
4. Update this document.
5. Update the UI type in `ui/routes/` or `ui/lib/`.

Steps 4 and 5 are the ones that get skipped, and a route renamed on one side only is
invisible until a user hits it.
