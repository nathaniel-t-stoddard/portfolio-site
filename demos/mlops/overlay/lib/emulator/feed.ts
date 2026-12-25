// The engine telemetry feed, ported from backend/app/simulator.py: streams the rest of each in-service
// engine's recorded history, one cycle per engine per tick, and reports an engine's teardown when its data
// runs out. Scenarios: the fleet as recorded, a sensor calibration fault on 30% of engines, or new routes
// (engines flown at operating conditions the champion never saw).

import type { IngestRow } from "./api.ts";

export type Scenario = "none" | "sensor_bias" | "new_conditions";

export interface StreamData {
  columns: string[];
  fleet: StreamEngine[];
  new_conditions: StreamEngine[];
  /** simulate()'s draw of biased engines for each fleet size (NumPy, seed 5), as indices into the sorted ids */
  bias_choice: Record<string, number[]>;
}
interface StreamEngine {
  engine_id: string;
  source: string;
  unit: number;
  failure: number;
  /** cycle, setting1..3, s1..s21 */
  rows: number[][];
}

// s11 and s4, by position in a reading (settings 0-2, then s1 at 3)
const BIAS: Record<number, number> = { [2 + 11]: 0.8, [2 + 4]: 15.0 };

interface Stream {
  id: string;
  source: string;
  unit: number;
  rows: number[][];
  i: number;
  bias: boolean;
  failure: number;
}

export interface Tick {
  rows: IngestRow[];
  /** the batch as the simulator posts it */
  body: { engines: { engine_id: string; source: string; unit: number; readings: Record<string, unknown>[] }[] };
  outcomes: { engine_id: string; removed_cycle: number; failure_cycle: number }[];
}

export class Feed {
  private streams: Stream[] = [];
  constructor(
    data: StreamData,
    readonly scenario: Scenario,
    engines: { id: string; status: string; last_cycle: number }[],
  ) {
    const known = new Map(engines.map((e) => [e.id, e]));
    const fleet = [...data.fleet].sort((a, b) => a.unit - b.unit);
    for (const s of fleet) {
      const e = known.get(s.engine_id);
      if (!e || (e.status !== "in_service" && e.status !== "maintenance_scheduled")) continue;
      const rest = s.rows.filter((r) => (r[0] as number) > e.last_cycle);
      if (rest.length) this.streams.push({ id: s.engine_id, source: s.source, unit: s.unit, rows: rest, i: 0, bias: false, failure: s.failure });
    }
    if (scenario === "sensor_bias" && this.streams.length) {
      const sorted = this.streams.map((s) => s.id).sort();
      const pick = data.bias_choice[String(sorted.length)] ?? [];
      const chosen = new Set(pick.map((i) => sorted[i]));
      for (const s of this.streams) if (chosen.has(s.id)) s.bias = true;
    }
    if (scenario === "new_conditions") {
      for (const s of [...data.new_conditions].sort((a, b) => a.unit - b.unit)) {
        const done = known.get(s.engine_id)?.last_cycle ?? 0;
        const rest = s.rows.filter((r) => (r[0] as number) > done);
        if (rest.length) this.streams.push({ id: s.engine_id, source: s.source, unit: s.unit, rows: rest, i: 0, bias: false, failure: s.failure });
      }
    }
  }

  get done(): boolean {
    return this.streams.every((s) => s.i >= s.rows.length);
  }
  get biased(): string[] {
    return this.streams.filter((s) => s.bias).map((s) => s.id);
  }
  get remaining(): number {
    return this.streams.filter((s) => s.i < s.rows.length).length;
  }

  /** The next tick's batch and the engines it finishes, or null when every stream has run out */
  next(): Tick | null {
    const tick: Tick = { rows: [], body: { engines: [] }, outcomes: [] };
    for (const s of this.streams) {
      if (s.i >= s.rows.length) continue;
      const rec = s.rows[s.i] as number[];
      s.i += 1;
      const v = Float64Array.from(rec.slice(1), (x, k) => x + (s.bias ? (BIAS[k] ?? 0) : 0));
      const cycle = rec[0] as number;
      tick.rows.push({ engine_id: s.id, source: s.source, unit: s.unit, cycle, v });
      tick.body.engines.push({
        engine_id: s.id,
        source: s.source,
        unit: s.unit,
        readings: [{ cycle, setting1: v[0], setting2: v[1], setting3: v[2], sensors: Array.from(v.slice(3)) }],
      });
      if (s.i === s.rows.length)
        tick.outcomes.push({ engine_id: s.id, removed_cycle: (s.rows.at(-1) as number[])[0] as number, failure_cycle: s.failure });
    }
    return tick.rows.length ? tick : null;
  }
}
