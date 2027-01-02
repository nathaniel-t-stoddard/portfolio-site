import { resumeRequest, site } from "@/lib/site";

/**
 * Downloads the résumé when one is published; otherwise opens an email that asks for it. In the
 * header the label shortens to one word when the row is tight.
 */
export function ResumeLink({ short = false }: { short?: boolean }) {
  const label = site.resume ? "Download my résumé" : "Ask for my résumé";
  return (
    <a
      className="btn"
      href={site.resume || resumeRequest}
      download={site.resume ? "Nathaniel-Stoddard-Resume.pdf" : undefined}
      aria-label={short ? label : undefined}
    >
      {short ? (
        <>
          <span className="resume-long">{label}</span>
          <span className="resume-short">Résumé</span>
        </>
      ) : (
        label
      )}
    </a>
  );
}
