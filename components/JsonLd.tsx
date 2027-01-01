import { site } from "@/lib/site";
import type { Work } from "@/lib/work";

// Structured data for search engines. Only facts already shown on the page.
function Script({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: static JSON from our own data, with "<" escaped.
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}

export function PersonLd() {
  return (
    <Script
      data={{
        "@context": "https://schema.org",
        "@type": "Person",
        name: site.name,
        jobTitle: site.role,
        url: site.url,
        address: {
          "@type": "PostalAddress",
          addressLocality: "Tampa",
          addressRegion: "FL",
          addressCountry: "US",
        },
        sameAs: [site.github, site.linkedin].filter(Boolean),
        knowsAbout: [
          "Data engineering",
          "Palantir Foundry",
          "Applied AI",
          "Machine learning",
          "Full-stack development",
        ],
      }}
    />
  );
}

export function WorkLd({ w }: { w: Work }) {
  return (
    <>
      <Script
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: site.url },
            {
              "@type": "ListItem",
              position: 2,
              name: "Work",
              item: `${site.url}/work`,
            },
            {
              "@type": "ListItem",
              position: 3,
              name: w.name,
              item: `${site.url}${w.caseStudy}`,
            },
          ],
        }}
      />
      <WorkItemLd w={w} />
    </>
  );
}

function WorkItemLd({ w }: { w: Work }) {
  return (
    <Script
      data={{
        "@context": "https://schema.org",
        "@type": w.github ? "SoftwareSourceCode" : "SoftwareApplication",
        name: w.name,
        description: w.summary,
        url: `${site.url}${w.caseStudy}`,
        author: { "@type": "Person", name: site.name, url: site.url },
        ...(w.github
          ? {
              codeRepository: w.github,
              programmingLanguage: w.tech.slice(0, 4),
            }
          : {}),
        ...(w.product
          ? { applicationCategory: "BusinessApplication", sameAs: w.product }
          : {}),
      }}
    />
  );
}
