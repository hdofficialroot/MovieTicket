const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

export const money = (paise: number) => rupees.format(paise / 100);

// ponytail: shown in the viewer's own time zone. Store a zone per theatre before selling
// across zones.
export function time(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function day(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export function runtime(minutes: number) {
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
