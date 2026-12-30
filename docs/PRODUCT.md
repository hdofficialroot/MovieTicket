# Product: logins, pages and data

Sightline sells movie tickets. Its difference is the seat picker: choosing a seat puts you in
it, in a 3D room built from that screen's real measurements.

## Logins

One sign-in form for everyone. The account's `role` decides what opens.

| Who             | How they get an account              | What they can do                                            |
| --------------- | ------------------------------------ | ----------------------------------------------------------- |
| Guest           | none needed                          | Browse, see showtimes, try the view from any seat           |
| Customer        | signs up                             | Hold seats, pay, cancel, see tickets                        |
| Theatre manager | signs up, then an admin assigns them | Shows, sales, screens and check-in, for their theatres only |
| Admin           | created by the seed                  | All of the above everywhere, plus movies and theatres       |

Gate staff use the manager's check-in page. Give them their own role if they should not be
able to see sales or change shows.

## Pages

| Path                | For             | What it does                                        |
| ------------------- | --------------- | --------------------------------------------------- |
| `/`                 | everyone        | What's showing                                      |
| `/movies/:id`       | everyone        | Details, and showtimes by day and theatre           |
| `/shows/:id`        | everyone        | The 3D room and seat map. `?seats=F9,F10` preselects |
| `/login`, `/signup` | everyone        |                                                     |
| `/bookings`         | signed in       | My tickets                                          |
| `/bookings/:id`     | signed in       | Checkout while held, then the ticket with its QR code |
| `/manage`           | manager, admin  | Schedule shows, seats sold, revenue                 |
| `/manage/theatres`  | manager, admin  | Add screens with a live 3D preview. Admin: theatres, managers |
| `/manage/check-in`  | manager, admin  | Where a ticket's QR code leads                      |
| `/manage/movies`    | admin           | The catalogue                                       |

## Entity relationships

`session`, `account`, `verification` and `rate_limit` also exist, and belong to Better Auth.

```mermaid
erDiagram
  user ||--o{ bookings : makes
  user |o--o{ theatres : manages
  theatres ||--o{ screens : has
  screens ||--o{ shows : hosts
  movies ||--o{ shows : "is shown in"
  shows ||--o{ bookings : for
  shows ||--o{ booking_seats : "seats sold in"
  bookings ||--|{ booking_seats : contains

  user {
    int id PK
    text email UK
    text username UK
    text role "user, manager or admin"
  }
  movies {
    int id PK
    text title
    int runtime_minutes
    text scene "built-in artwork"
    text poster_url
    text backdrop_url
    bool is_active
  }
  theatres {
    int id PK
    int manager_id FK
    text name
    text city
  }
  screens {
    int id PK
    int theatre_id FK
    text name
    json layout "metres and rows"
  }
  shows {
    int id PK
    int movie_id FK
    int screen_id FK
    timestamp starts_at
    timestamp ends_at
    int price_standard "paise"
    int price_premium "paise"
    int price_recliner "paise"
  }
  bookings {
    int id PK
    text code UK
    int user_id FK
    int show_id FK
    text status "held, confirmed, cancelled or expired"
    int total_amount "paise"
    timestamp expires_at
    timestamp paid_at
    timestamp checked_in_at
  }
  booking_seats {
    int id PK
    int booking_id FK
    int show_id FK
    text row
    int number
    int price "paise, as sold"
    bool active
  }
```

## Decisions worth knowing

**There is no `seats` table.** A screen's `layout` is the one description of its seats. The
flat map, the 3D room and the server's "does this seat exist" check all read it.

**The database prevents double booking.** `booking_seats` has a unique index on
`(show_id, row, number)` covering active rows only. Two buyers racing for a seat both insert,
and one is refused. `bookings.test.ts` runs that race.

**Holds expire without a scheduled job.** An expired hold stops counting as taken at once.
Its rows are released by the next person to hold seats for that show.

**A layout should be treated as fixed once a screen has sold tickets.** That is why there is no
edit-layout endpoint: removing a row would leave tickets for seats that no longer exist.

## Before launch

- **Payment is simulated.** `POST /bookings/{id}/confirm` marks a hold as paid for anyone who
  holds it. Connect a provider, and let only its verified webhook confirm a booking.
- **Email addresses are not verified** and there is no password reset, because no mail service
  is connected.
- **Cancelling refunds nothing**, since nothing was charged. Add it with the provider.
- **The film list is a snapshot** of Indian cinemas on 30 December 2026, in
  `api/scripts/seed.ts`. Admins update it at `/manage/movies`.
- **Posters are linked from TMDB.** Before going live, get a TMDB API account (its terms require
  attribution, and commercial use needs their agreement) or use the distributors' artwork.
