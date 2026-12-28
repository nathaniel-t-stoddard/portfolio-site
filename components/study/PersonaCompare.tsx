import { comparison } from "@/lib/rag-personas";

// The answer up to its last complete sentence, so a clipped recording never ends mid-word.
const sentences = (t: string) => t.slice(0, t.lastIndexOf(".") + 1) || t;
const unique = (xs: { title: string; classification: string }[]) =>
  xs.filter((x, i) => xs.findIndex((y) => y.title === x.title) === i);

/** The same question asked by six personas, as the real platform answered it (recorded). */
export function PersonaCompare() {
  return (
    <div className="persona">
      <p className="persona-q">
        <span className="key-label">Question</span>
        <span>“{comparison.question}”</span>
      </p>
      <div className="study-table">
        <table className="data-table persona-table">
          <thead>
            <tr>
              <th scope="col">Persona</th>
              <th scope="col">Clearance</th>
              <th scope="col">What the platform returned</th>
              <th scope="col">Sources it could see</th>
            </tr>
          </thead>
          <tbody>
            {comparison.rows.map((r) => (
              <tr
                key={r.persona}
                className={r.abstained ? undefined : "is-answered"}
              >
                <th scope="row">{r.persona}</th>
                <td>
                  <code>{r.clearance}</code>
                </td>
                <td>
                  <span
                    className={`persona-verdict ${r.abstained ? "no" : "yes"}`}
                  >
                    {r.abstained ? "Refused" : "Answered, with citations"}
                  </span>
                  {!r.abstained && (
                    <span className="persona-answer">
                      “{sentences(r.answer)}”
                    </span>
                  )}
                </td>
                <td>
                  <ul className="persona-sources">
                    {unique(r.sources).map((s) => (
                      <li key={s.title}>
                        <code>{s.classification}</code> {s.title}
                      </li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="study-aside">
        Each refusal is the platform’s standard reply: “
        {comparison.rows[0].answer.split(".")[0]}.” The chief financial officer
        holds RESTRICTED clearance but not the need-to-know tag for this
        incident, so the incident report is never retrieved and the refusal does
        not reveal that it exists. Recorded from the running platform; the same
        responses play back in the demo.
      </p>
    </div>
  );
}
