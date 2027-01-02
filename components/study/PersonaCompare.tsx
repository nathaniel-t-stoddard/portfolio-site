import { comparison } from "@/lib/rag-personas";

// The answer up to its last complete sentence, so a clipped recording never ends mid-word.
const sentences = (t: string) => t.slice(0, t.lastIndexOf(".") + 1) || t;

/** The same question asked by six personas, as the real platform answered it (recorded). */
export function PersonaCompare() {
  const { question, rows } = comparison;
  const refused = rows.filter((r) => r.abstained);
  const answered = rows.filter((r) => !r.abstained);
  return (
    <section
      id="explore"
      className="band persona"
      aria-labelledby="explore-title"
    >
      <h2 id="explore-title">Six people ask “{question}”</h2>
      <ol>
        {rows.map((r) => (
          <li key={r.persona} className={r.abstained ? undefined : "answered"}>
            <b>{r.persona}</b>
            <span>{r.clearance}</span>
            <span className="sr-only">
              {r.abstained ? "Refused" : "Answered, with citations"}
            </span>
          </li>
        ))}
      </ol>
      <div className="persona-replies">
        <div>
          <h3>{refused.length} get the same refusal</h3>
          <blockquote>“{refused[0].answer}”</blockquote>
          <p>
            The chief financial officer holds RESTRICTED clearance but not the
            need-to-know tag for this incident, so the report is never retrieved
            and the refusal does not reveal that it exists. All {refused.length}{" "}
            searches saw only the public NIST guide.
          </p>
        </div>
        {answered.map((r) => (
          <div key={r.persona}>
            <h3>{answered.length} gets the answer</h3>
            <blockquote>“{sentences(r.answer)}”</blockquote>
            <p>
              Cited from {r.sources[0].title} ({r.sources[0].classification}).
              Recorded from the running platform; the same replies play back in
              the demo.
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
