// Employment history and estimated impact from Nathaniel's supplied résumé. Months are written
// YYYY-MM; a job without an end is the current one.
export type Job = {
  title: string;
  company: string;
  location: string;
  start: string;
  end?: string;
  work: string[];
};

export const experience: Job[] = [
  {
    title: "Senior Data Scientist",
    company: "GDIT",
    location: "MacDill AFB, Florida",
    start: "2026-07",
    work: [
      "I lead analytics delivery for USCENTCOM’s J6 Digital Transformation Team. I turn operational requirements into applications, brief senior leaders and mentor developers.",
      "I built a workflow that automated an estimated 95% of manual tracking for vulnerability findings, compliance checks and security advisories.",
      "I connect APIs to an on-premises data lake and Palantir Foundry using Python. I also build Foundry pipelines, Workshop apps, Quiver dashboards and AI agents that retrieve information from command data.",
    ],
  },
  {
    title: "Data Scientist",
    company: "U.S. Air Force",
    location: "U.S. Strategic Command",
    start: "2022-01",
    end: "2026-07",
    work: [
      "I founded and led the Data Integration Team, coordinating engineers and data scientists to deliver intelligence solutions.",
      "I built Palantir Foundry pipelines in Python, Apache Spark and SQL, modeled operational entities in the Ontology, and developed Workshop apps and Quiver dashboards for intelligence analysis.",
      "I developed Esri ArcGIS applications, built predictive models in Python and R, and led a sprint to prototype AI and workflow automation tools.",
    ],
  },
  {
    title: "Intelligence Analyst",
    company: "U.S. Air Force",
    location: "Langley AFB, Virginia",
    start: "2017-08",
    end: "2022-01",
    work: [
      "I combined intelligence reports and geospatial data to assess threats and help mission planners and military leaders make decisions.",
    ],
  },
];

const index = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return y * 12 + m - 1;
};

/** The whole months spent in a job, newest year first, as the columns each year's row fills. */
export function calendar(job: Job, now: Date) {
  const start = index(job.start);
  const end = job.end
    ? index(job.end)
    : now.getUTCFullYear() * 12 + now.getUTCMonth();
  const years: { year: number; from: number; to: number }[] = [];
  for (let y = Math.floor((end - 1) / 12); y >= Math.floor(start / 12); y--)
    years.push({
      year: y,
      from: Math.max(start, y * 12) - y * 12,
      to: Math.min(end, y * 12 + 12) - y * 12,
    });
  return { months: Math.max(0, end - start), years };
}

const named = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

/** "January 2022 to July 2026", or "Since July 2026" for the current job. */
export const span = (job: Job) =>
  job.end
    ? `${named(job.start)} to ${named(job.end)}`
    : `Since ${named(job.start)}`;
