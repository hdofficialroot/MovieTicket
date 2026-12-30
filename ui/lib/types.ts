/** Response shapes, hand-written to match `docs/API.md`. Prices are in paise. */

export type FilmScene = "dunes" | "forest" | "highway" | "monsoon" | "ocean" | "orbit";

export type SeatTier = "premium" | "recliner" | "standard";

export type Movie = {
  backdropUrl: null | string;
  certificate: string;
  genre: string;
  id: number;
  isActive: boolean;
  language: string;
  posterUrl: null | string;
  runtimeMinutes: number;
  scene: FilmScene;
  synopsis: string;
  title: string;
};

export type MovieShow = {
  city: string;
  format: string;
  id: number;
  pricePremium: number;
  priceRecliner: number;
  priceStandard: number;
  screenName: string;
  startsAt: string;
  theatreId: number;
  theatreName: string;
};

/** Metres. Rows run front to back; `blocks` are seat counts between aisles. */
export type ScreenLayout = {
  firstRow: number;
  rowPitch: number;
  rowRise: number;
  rows: { blocks: number[]; label: string; tier: SeatTier }[];
  screenBottom: number;
  screenHeight: number;
  screenWidth: number;
};

export type SeatRef = { number: number; row: string };

export type SeatMapData = {
  movie: Movie;
  screen: { format: string; id: number; layout: ScreenLayout; name: string };
  show: {
    id: number;
    pricePremium: number;
    priceRecliner: number;
    priceStandard: number;
    startsAt: string;
  };
  taken: SeatRef[];
  theatre: { address: string; city: string; id: number; name: string };
};

export type Booking = {
  checkedInAt: null | string;
  code: string;
  expiresAt: string;
  id: number;
  movie: Pick<Movie, "certificate" | "id" | "posterUrl" | "runtimeMinutes" | "scene" | "title">;
  screen: { format: string; name: string };
  seats: (SeatRef & { price: number })[];
  show: { id: number; startsAt: string };
  status: "cancelled" | "confirmed" | "expired" | "held";
  theatre: { address: string; city: string; id: number; name: string };
  totalAmount: number;
};

export type ManagedShow = {
  capacity: number;
  endsAt: string;
  id: number;
  movieTitle: string;
  revenue: number;
  screenName: string;
  seatsSold: number;
  startsAt: string;
  theatreName: string;
};

export type ManagedTheatre = {
  address: string;
  city: string;
  id: number;
  managerEmail: null | string;
  name: string;
  screens: { format: string; id: number; layout: ScreenLayout; name: string }[];
};
