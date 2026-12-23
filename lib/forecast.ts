// The live Citi Bike forecast: a GitHub Actions job in nathaniel-t-stoddard/citibike-forecast
// publishes these files to its `data` branch every 10 minutes. Nothing here is computed on the
// site; the page only reads and draws what the job published.

export const forecastRepo =
  "https://github.com/nathaniel-t-stoddard/citibike-forecast";
export const forecastData =
  process.env.NEXT_PUBLIC_FORECAST_DATA ??
  "https://raw.githubusercontent.com/nathaniel-t-stoddard/citibike-forecast/data";

export type Score = {
  n: number;
  model: number;
  no_change: number;
  moved_n: number;
  moved_model: number | null;
  moved_no_change: number | null;
  in_range: number;
} | null;

export type Featured = {
  id: string;
  name: string;
  bikes: number;
  docks: number;
  p30: number;
  p60: number;
  p60_lo: number;
  p60_hi: number;
};

export type Summary = {
  updated_at: string;
  feed_at: string;
  model: string;
  trained_on: string;
  stations: number;
  featured: Featured[];
  score: {
    day: Record<"30" | "60", Score>;
    week: Record<"30" | "60", Score>;
    hourly_60: { hour: string; model: number; no_change: number; n: number }[];
  };
};

/** live.json stores stations as rows to stay small; this is one row, named. */
export type Station = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  bikes: number;
  docks: number;
  p30: number;
  p30_lo: number;
  p30_hi: number;
  p60: number;
  p60_lo: number;
  p60_hi: number;
};

export type Live = {
  updated_at: string;
  feed_at: string;
  columns: (keyof Station)[];
  stations: (string | number)[][];
};

export function rows(live: Live): Station[] {
  return live.stations.map(
    (r) => Object.fromEntries(live.columns.map((c, i) => [c, r[i]])) as Station,
  );
}

/** "10:40 PM" in New York time, where the bikes are. */
export function nyTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
  });
}

export async function load<T>(file: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${forecastData}/${file}`, {
    signal,
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  return res.json() as Promise<T>;
}

/** How much better (positive) or worse the model did than "no change", as a percentage. */
export function gain(s: NonNullable<Score>): number {
  return s.no_change ? ((s.no_change - s.model) / s.no_change) * 100 : 0;
}
