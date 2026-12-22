/** True for links that leave this site; they show ↗ and announce "(separate site)". */
export const external = (href: string) => href.startsWith("http");
