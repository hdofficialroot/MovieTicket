import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";

import {
  api,
  as,
  clearRateLimit,
  resetDatabase,
  signedInAs,
} from "../../../../test/fixtures";

/**
 * The money path, plus the ownership lines around it. The show, screen and movie are created
 * through the API as an admin, so those routes are exercised by every test here too.
 */

type Account = { id: number; token: string };
type Detail = {
  code: string;
  seats: { number: number; price: number; row: string }[];
  status: string;
  totalAmount: number;
};

let admin: Account;
let ada: Account;
let bob: Account;
let theatreId: number;
let screenId: number;
let movieId: number;
let showId: number;

const layout = {
  screenWidth: 12,
  screenHeight: 5,
  screenBottom: 1,
  firstRow: 5,
  rowPitch: 1.1,
  rowRise: 0.3,
  rows: [
    { label: "A", tier: "standard", blocks: [2, 4, 2] },
    { label: "B", tier: "recliner", blocks: [4] },
  ],
};

const post = async <T>(account: Account, path: string, body?: unknown) => {
  const res = await api(path, as(account.token, "POST", body));
  return { status: res.status, body: (await res.json()) as T };
};

const showBody = (hoursAhead: number) => ({
  movieId,
  screenId,
  startsAt: new Date(Date.now() + hoursAhead * 3_600_000).toISOString(),
  priceStandard: 20_000,
  pricePremium: 30_000,
  priceRecliner: 50_000,
});

const hold = (account: Account, ...seats: [string, number][]) =>
  post<{ id: number }>(account, "/bookings", {
    showId,
    seats: seats.map(([row, number]) => ({ row, number })),
  });

const takenSeats = async () => {
  const res = await api(`/shows/${showId}`);
  const { taken } = (await res.json()) as { taken: { number: number; row: string }[] };
  return taken.map(seat => `${seat.row}${seat.number}`).sort();
};

beforeEach(async () => {
  await resetDatabase();
  admin = await signedInAs({ name: "Root", role: "admin", username: "root" });
  ada = await signedInAs({ name: "Ada", username: "ada" });
  bob = await signedInAs({ name: "Bob", username: "bob" });
  await clearRateLimit();

  movieId = (
    await post<{ id: number }>(admin, "/movies", {
      title: "Test",
      synopsis: "S",
      genre: "Drama",
      language: "English",
      certificate: "U",
      runtimeMinutes: 100,
      scene: "dunes",
    })
  ).body.id;
  theatreId = (
    await post<{ id: number }>(admin, "/theatres", { name: "T", city: "C", address: "A" })
  ).body.id;
  screenId = (
    await post<{ id: number }>(admin, `/theatres/${theatreId}/screens`, {
      name: "1",
      format: "2D",
      layout,
    })
  ).body.id;
  const show = await post<{ id: number }>(admin, "/shows", showBody(24));
  expect(show.status).toBe(201);
  showId = show.body.id;
});

describe("holding seats", () => {
  it("needs an account", async () => {
    const res = await api("/bookings", as(null, "POST", { showId, seats: [] }));
    expect(res.status).toBe(401);
  });

  it("prices on the server, by the seat's row", async () => {
    const { body, status } = await hold(ada, ["A", 1], ["B", 4]);
    expect(status).toBe(201);

    const res = await api(`/bookings/${body.id}`, as(ada.token, "GET"));
    expect(await res.json()).toMatchObject({ status: "held", totalAmount: 70_000 });
  });

  it("rejects seats the auditorium does not have", async () => {
    expect((await hold(ada, ["B", 5])).status).toBe(400);
    expect((await hold(ada, ["Z", 1])).status).toBe(400);
  });

  it("gives a contested seat to exactly one of two simultaneous buyers", async () => {
    const results = await Promise.all([
      hold(ada, ["A", 1], ["A", 2]),
      hold(bob, ["A", 2], ["A", 3]),
    ]);
    expect(results.map(result => result.status).sort()).toEqual([201, 409]);
    // The loser's other seat rolled back too.
    expect(await takenSeats()).toHaveLength(2);
  });

  it("replaces the caller's own earlier hold", async () => {
    await hold(ada, ["A", 1], ["A", 2]);
    expect((await hold(ada, ["A", 2], ["A", 3])).status).toBe(201);
    expect(await takenSeats()).toEqual(["A2", "A3"]);
  });

  it("keeps the earlier hold when the replacement fails", async () => {
    await hold(bob, ["A", 5]);
    await hold(ada, ["A", 1]);
    expect((await hold(ada, ["A", 5])).status).toBe(409);
    expect(await takenSeats()).toEqual(["A1", "A5"]);
  });

  it("frees an expired hold, and refuses to confirm it afterwards", async () => {
    const { body } = await hold(ada, ["A", 1]);
    await env.DB.prepare("UPDATE bookings SET expires_at = 1 WHERE id = ?")
      .bind(body.id)
      .run();

    expect(await takenSeats()).toEqual([]);
    expect((await hold(bob, ["A", 1])).status).toBe(201);
    expect((await post(ada, `/bookings/${body.id}/confirm`)).status).toBe(409);
  });
});

describe("tickets", () => {
  it("confirms, survives a repeat confirm, cancels and resells", async () => {
    const { body } = await hold(ada, ["A", 1]);
    const first = await post<Detail>(ada, `/bookings/${body.id}/confirm`);
    expect(first).toMatchObject({ status: 200, body: { status: "confirmed" } });
    expect((await post(ada, `/bookings/${body.id}/confirm`)).status).toBe(200);
    expect((await hold(bob, ["A", 1])).status).toBe(409);

    const cancelled = await post<Detail>(ada, `/bookings/${body.id}/cancel`);
    expect(cancelled.body.seats).toHaveLength(1);
    expect((await hold(bob, ["A", 1])).status).toBe(201);
  });

  it("keeps other people out", async () => {
    const { body } = await hold(ada, ["A", 1]);
    expect((await api(`/bookings/${body.id}`, as(bob.token, "GET"))).status).toBe(403);
    expect((await post(bob, `/bookings/${body.id}/confirm`)).status).toBe(403);
    expect((await post(bob, `/bookings/${body.id}/cancel`)).status).toBe(403);
  });

  it("admits a paid ticket once, and only at the manager's own theatre", async () => {
    const { body } = await hold(ada, ["A", 1]);
    const unpaid = (await (
      await api(`/bookings/${body.id}`, as(ada.token, "GET"))
    ).json()) as Detail;
    const checkIn = (account: Account) =>
      post(account, "/bookings/check-in", { code: unpaid.code.toLowerCase() });

    expect((await checkIn(admin)).status).toBe(409);
    await post(ada, `/bookings/${body.id}/confirm`);
    expect((await checkIn(ada)).status).toBe(403);

    // Bob manages a different theatre: the role alone must not be enough.
    const other = await post<{ id: number }>(admin, "/theatres", {
      name: "Other",
      city: "C",
      address: "A",
    });
    await post(admin, `/theatres/${other.body.id}/manager`, { email: "bob@app.local" });
    expect((await checkIn(bob)).status).toBe(403);

    await post(admin, `/theatres/${theatreId}/manager`, { email: "bob@app.local" });
    expect((await checkIn(bob)).status).toBe(200);
    expect((await checkIn(bob)).status).toBe(409);
    expect((await post(ada, `/bookings/${body.id}/cancel`)).status).toBe(409);
  });
});

describe("running a theatre", () => {
  it("shuts customers out of management", async () => {
    expect((await api("/shows", as(ada.token, "GET"))).status).toBe(403);
    expect((await post(ada, "/movies", {})).status).toBe(403);
    expect((await post(ada, "/shows", showBody(48))).status).toBe(403);
    expect(
      (await post(ada, `/theatres/${theatreId}/manager`, { email: "ada@app.local" })).status,
    ).toBe(403);
  });

  it("refuses overlapping and past shows", async () => {
    expect((await post(admin, "/shows", showBody(25))).status).toBe(409);
    expect((await post(admin, "/shows", showBody(-1))).status).toBe(400);
    expect((await post(admin, "/shows", showBody(27))).status).toBe(201);
  });

  it("reports sales for the manager's own theatres only", async () => {
    const { body } = await hold(ada, ["A", 1], ["A", 2]);
    await post(ada, `/bookings/${body.id}/confirm`);
    await hold(bob, ["A", 3]);

    const list = async (account: Account) =>
      ((await (await api("/shows", as(account.token, "GET"))).json()) as { items: unknown[] })
        .items;

    expect(await list(admin)).toMatchObject([
      { capacity: 12, seatsSold: 2, revenue: 40_000 },
    ]);

    const other = await post<{ id: number }>(admin, "/theatres", {
      name: "Other",
      city: "C",
      address: "A",
    });
    await post(admin, `/theatres/${other.body.id}/manager`, { email: "bob@app.local" });
    expect(await list(bob)).toEqual([]);
  });

  it("removes an unbooked show but never one with tickets", async () => {
    const { body } = await hold(ada, ["A", 1]);
    const remove = async () =>
      (await api(`/shows/${showId}`, as(admin.token, "DELETE"))).status;

    expect(await remove()).toBe(409);
    await post(ada, `/bookings/${body.id}/cancel`);
    expect(await remove()).toBe(204);
    expect((await api(`/shows/${showId}`)).status).toBe(404);
  });

  it("keeps a show whose paid ticket was cancelled", async () => {
    const { body } = await hold(ada, ["A", 1]);
    await post(ada, `/bookings/${body.id}/confirm`);
    await post(ada, `/bookings/${body.id}/cancel`);
    expect((await api(`/shows/${showId}`, as(admin.token, "DELETE"))).status).toBe(409);
  });

  it("does not reveal who manages a theatre on the public seat map", async () => {
    const body = await (await api(`/shows/${showId}`)).text();
    expect(body).not.toContain("managerId");
  });
});
