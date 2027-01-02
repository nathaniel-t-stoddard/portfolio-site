// What each project measured, drawn in squares: the opening picture of its case study (and its row on
// the home page), then the pictures in its results section. Every figure is copied from the project's
// committed reports: docs/benchmarks.md and docs/eval/ in its repository, or RollCall's README.
import type { Drawing } from "@/lib/squares";

export type Result = {
  /** The name used in the home page's list, where space is short. */
  short: string;
  /** The result in a few words. */
  line: string;
  drawing: Drawing;
  /** The line on its share image, where the usual one would leave the figures misread. */
  card?: string;
  /** More pictures for the results section of the case study. */
  more: (Drawing & { title: string })[];
};

export const results: Record<string, Result> = {
  "foundry-aml-investigations": {
    short: "AML Investigations",
    line: "42 alerts, not 223",
    drawing: {
      bars: [
        { n: 42, big: "42", small: "with my model" },
        { n: 223, big: "223", small: "with rules alone", them: true },
      ],
      note: "How many alerts an investigator opens to find 80% of the cases worth reporting, in a backtest on a made-up bank. One square is one alert.",
      alt: "42 squares for my model next to 223 for rules alone.",
    },
    more: [
      {
        title: "Matching customers across four systems",
        bars: [
          {
            n: 100,
            out: 87,
            big: "0.132",
            small: "old tax ID rule",
            them: true,
          },
          { n: 100, out: 42, big: "0.576", small: "exact match", them: true },
          { n: 100, out: 7, big: "0.934", small: "my matcher" },
        ],
        note: "F1 score on 2,585 records with known answers, where 1 is perfect. One square is a hundredth of a point, hollow where it falls short. My matcher’s precision is 0.900 and its recall 0.970.",
        alt: "F1 scores: 0.132 for the old tax ID rule, 0.576 for exact match and 0.934 for my matcher.",
      },
    ],
  },
  "secure-rag-platform": {
    short: "Secure RAG Platform",
    line: "87 of 89, up from 78",
    drawing: {
      bars: [
        {
          n: 89,
          out: 2,
          big: "87 of 89",
          small: "hybrid search, then a reranker",
        },
        {
          n: 89,
          out: 11,
          big: "78 of 89",
          small: "vector search alone",
          them: true,
        },
      ],
      note: "Questions where the right passage came back first. A hollow square is a miss. In 21 probes and 61 sweeps, nobody got a restricted passage out of it.",
      alt: "Two blocks of 89 squares. 2 are hollow in mine and 11 are hollow for vector search alone.",
    },
    more: [
      {
        title: "Each way of searching, on the same 89 questions",
        bars: [
          { n: 89, out: 36, big: "53", small: "keywords", them: true },
          { n: 89, out: 21, big: "68", small: "both, fused", them: true },
          { n: 89, out: 11, big: "78", small: "vectors", them: true },
          { n: 89, out: 2, big: "87", small: "both, reranked" },
        ],
        note: "Fusing the two searches did worse than vectors alone here. The reranker is what lifts them above both, and it costs 274 ms of the 376 ms that 95% of searches finish within.",
        alt: "Right passage first out of 89: 53 for keywords, 68 for both fused, 78 for vectors and 87 for both reranked.",
      },
    ],
  },
  "agentic-procure-to-pay": {
    short: "Agentic Procure-to-Pay",
    line: "0 of 249 got past it",
    drawing: {
      bars: [
        { n: 249, big: "0 of 249", small: "invoices wrongly let through" },
      ],
      note: "Invoices approved that shouldn’t have been, in a seeded test on made-up invoices. A mistake would be a hollow square. A person decides every exception.",
      alt: "249 solid squares and no hollow ones.",
    },
    more: [
      {
        title: "Paid without anyone touching them",
        bars: [
          {
            n: 249,
            out: 144,
            big: "105 of 249",
            small: "matched, in policy and paid",
          },
        ],
        note: "42.2% of invoices go straight through when they are read correctly. Every hollow square goes to a person, with the agent’s suggestion attached.",
        alt: "249 squares, 105 of them solid.",
      },
    ],
  },
  "mlops-predictive-maintenance": {
    short: "Predictive Maintenance",
    line: "13.18, not 41.57",
    drawing: {
      bars: [
        { n: 13.18 * 4, big: "13.18", small: "my model" },
        {
          n: 12.61 * 4,
          big: "12.61",
          small: "a published neural network",
          them: true,
        },
        {
          n: 41.57 * 4,
          big: "41.57",
          small: "guessing the average",
          them: true,
        },
      ],
      note: "Typical miss when predicting how many flights an engine has left (RMSE, NASA’s simulated engines). Lower is better, and a published network is still half a flight ahead. Four squares are one flight.",
      alt: "Three columns of squares: 13.18 for my model, 12.61 for a published neural network and 41.57 for guessing the average.",
    },
    more: [
      {
        title: "How small a sensor fault the monitor can catch",
        bars: [
          { n: 100, out: 3, big: "97%", small: "a large fault, 3 SD" },
          { n: 100, out: 33, big: "67%", small: "a medium one, 2 SD" },
          { n: 100, out: 98, big: "2%", small: "a small one, 1 SD" },
        ],
        note: "Sensor faults noticed out of every hundred, with a false alarm on 5% of healthy windows. Small faults mostly get past it, and that trade-off is written down.",
        alt: "Faults noticed: 97% of large ones, 67% of medium ones and 2% of small ones.",
      },
    ],
  },
  "foundry-fleet-readiness": {
    short: "Fleet Readiness",
    line: "38 repaired, not 36",
    drawing: {
      bars: [
        { n: 38, big: "38", small: "planned by my optimizer" },
        { n: 36, big: "36", small: "planned one at a time", them: true },
      ],
      note: "Vehicles and aircraft working again after 48 hours with the same spare parts. At 24 and 72 hours it’s a tie. Over 300 simulations the optimizer came out 2.4% ahead.",
      alt: "38 squares for my optimizer next to 36 for planning one at a time.",
    },
    more: [
      {
        title: "When spare parts are scarce",
        bars: [
          {
            n: 300,
            out: 231,
            big: "69 of 300",
            small: "simulations where the optimizer did better",
          },
        ],
        note: "It is never worse than planning one at a time, and every hollow square is a tie. The average gain is 2.4%, the median is 0% and the best single run is 28.9%.",
        alt: "300 squares, 69 of them solid. The rest are ties.",
      },
    ],
  },
  rollcall: {
    short: "RollCall",
    line: "13 of 32 flagged",
    drawing: {
      bars: [
        {
          n: 32,
          out: 13,
          big: "13 of 32",
          small: "students whose records don’t agree",
        },
      ],
      note: "Three school systems compared, one square per made-up student. Hollow means admissions, the registrar or finance is missing something or disagrees.",
      alt: "32 squares, 13 of them hollow.",
    },
    more: [
      {
        title: "Two updates later",
        bars: [
          { n: 32, out: 13, big: "13", small: "open at the first import" },
          { n: 32, out: 11, big: "11", small: "open after both updates" },
        ],
        note: "The updates bring one missing registration and one missing deposit, so two students clear. Nobody else’s review changes.",
        alt: "Two blocks of 32 squares, with 13 hollow at first and 11 hollow after both updates.",
      },
    ],
  },
  "citibike-forecast": {
    short: "Citi Bike Forecast",
    // Replaced in the browser by the live score (components/home/Results.tsx).
    line: "graded every 5 minutes",
    card: "Bikes off on average in a two-week test at busy stations. The live score is on the page.",
    drawing: {
      bars: [
        { n: 244, big: "2.44", small: "my forecast" },
        {
          n: 267,
          big: "2.67",
          small: "assuming nothing changes",
          them: true,
        },
      ],
      note: "Bikes off on average, an hour ahead, in a two-week test at busy stations. Lower is better, so my model wins by 8.8% there. One square is a hundredth of a bike.",
      alt: "244 squares for my forecast next to 267 for assuming nothing changes. Lower is better.",
    },
    more: [],
  },
};

/** The order of the home page's list. */
export const resultOrder = [
  "foundry-aml-investigations",
  "secure-rag-platform",
  "agentic-procure-to-pay",
  "mlops-predictive-maintenance",
  "foundry-fleet-readiness",
  "rollcall",
  "citibike-forecast",
];
