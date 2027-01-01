// Personal details shown on the site. Leave a field empty to hide it; nothing is invented to fill a gap.
export const site = {
  name: "Nathaniel Stoddard",
  role: "Senior Data Scientist & Applied AI Engineer",
  url: "https://nathaniel-stoddard.com",
  github: "https://github.com/nathaniel-t-stoddard",
  linkedin: "https://www.linkedin.com/in/nathaniel-stoddard/",
  email: "nathaniel.t.stoddard@gmail.com",
  // A public résumé PDF. Empty by choice: the résumé is sent on request, so the buttons open an email.
  resume: "",
  availability: "Open to fully remote senior opportunities",
  location: "Tampa, FL",
  /** First professional role in intelligence, data and technology (U.S. Air Force, Aug 2017). */
  careerStart: new Date("2017-08-01"),
};

/** A mailto link that asks for the résumé, used wherever a download would otherwise sit. */
export const resumeRequest = `mailto:${site.email}?subject=${encodeURIComponent(
  "Résumé request",
)}&body=${encodeURIComponent(
  "Hi Nathaniel,\n\nI'd like to see your résumé for this role:\n\nCompany:\nRole:\nJob posting link:\n\nThanks,\n",
)}`;

/** Whole years since the first role, so "9+ years" stays true as time passes. */
export function yearsOfExperience(now = new Date()): number {
  const ms = now.getTime() - site.careerStart.getTime();
  return Math.floor(ms / (365.25 * 24 * 3600 * 1000));
}
