// Charts for the case studies. Every value is copied from a figure already in lib/projects.ts,
// which in turn comes from each repository's committed benchmark report. Nothing here is new data.
export type Bar = {
  label: string;
  value: number;
  display: string;
  emph?: boolean;
};
export type Chart = {
  title: string;
  /** What the bars measure, read as "Bars show …". */
  measure: string;
  bars: Bar[];
  better: "higher" | "lower";
  note: string;
};

export const charts: Record<string, Chart[]> = {
  "foundry-fleet-readiness": [
    {
      title: "Seeded scenario: assets restored within 48 hours",
      measure: "assets back to mission capable within 48 hours of the plan",
      better: "higher",
      bars: [
        { label: "One-at-a-time greedy", value: 36, display: "36" },
        {
          label: "Transfer optimizer (MILP)",
          value: 38,
          display: "38",
          emph: true,
        },
      ],
      note: "One seeded world. Greedy serves the highest mission weight first from the nearest stock and commits only complete kits; the exact MILP plans every waiting asset together and restores two more at 48 hours. The two tie at 24 and 72 hours, because stock in this world is fairly plentiful.",
    },
    {
      title: "300 scarce-stock simulations: gain over greedy",
      measure: "mission-weighted value gained over greedy, percent",
      better: "higher",
      bars: [
        { label: "Mean", value: 2.4, display: "+2.4%", emph: true },
        { label: "90th percentile", value: 9.1, display: "+9.1%" },
        { label: "Best single run", value: 28.9, display: "+28.9%" },
      ],
      note: "The mean is the headline. The MILP is exact, so it is never worse than greedy; it is strictly better in 23% of runs and ties in the rest, so the median gain is 0%. The +28.9% is a single run, shown only for range.",
    },
  ],
  "secure-rag-platform": [
    {
      title: "Retrieval ablation: hit@1 on 89 answerable questions",
      measure: "share of questions where the first result is the right passage",
      better: "higher",
      bars: [
        { label: "Keyword only", value: 0.596, display: "0.596" },
        { label: "Hybrid, rank fusion", value: 0.764, display: "0.764" },
        { label: "Vector only", value: 0.876, display: "0.876" },
        {
          label: "Hybrid + local reranker",
          value: 0.978,
          display: "0.978",
          emph: true,
        },
      ],
      note: "Rank fusion alone was worse than vector search on this corpus; the cross-encoder reranker is what lifts hybrid above both. It costs 274 ms of the 376 ms p95.",
    },
  ],
  "foundry-aml-investigations": [
    {
      title: "Reviews needed to reach 80% of SARs",
      measure:
        "alerts an investigator works through, rolling backtest of 232 alerts and 46 SARs",
      better: "lower",
      bars: [
        { label: "Rules alone", value: 223, display: "223" },
        { label: "Model ranking", value: 42, display: "42", emph: true },
      ],
      note: "About 81% fewer reviews for the same SAR coverage, on synthetic data. PR-AUC 0.882 vs 0.349.",
    },
    {
      title: "Entity resolution across four systems: F1",
      measure: "F1 on 2,585 records with known true matches",
      better: "higher",
      bars: [
        { label: "Legacy tax-ID rule", value: 0.132, display: "0.132" },
        { label: "Exact match", value: 0.576, display: "0.576" },
        {
          label: "Splink probabilistic",
          value: 0.934,
          display: "0.934",
          emph: true,
        },
      ],
      note: "Precision 0.900, recall 0.970 for Splink.",
    },
  ],
  "mlops-predictive-maintenance": [
    {
      title: "Remaining-life error on NASA FD001 (test RMSE, cycles)",
      measure: "root-mean-square error in flight cycles; lower is better",
      better: "lower",
      bars: [
        { label: "Naive mean", value: 41.57, display: "41.57" },
        { label: "LSTM (published)", value: 16.14, display: "16.14" },
        {
          label: "LightGBM champion (this project)",
          value: 13.18,
          display: "13.18",
          emph: true,
        },
        { label: "Deep CNN (published)", value: 12.61, display: "12.61" },
      ],
      note: "Published figures are Peng et al. 2021 on the same test set. A gradient-boosted model lands within 0.6 cycles of the deep CNN and serves in 3.5 ms.",
    },
  ],
};
