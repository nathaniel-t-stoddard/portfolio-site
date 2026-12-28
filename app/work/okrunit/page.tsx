import type { Metadata } from "next";
import { ProductStudy } from "@/components/study/ProductStudy";
import { bySlug } from "@/lib/work";

// Facts from okrunit.com's public pages and documentation only. The stack is not published there.
const w = bySlug("okrunit");

export const metadata: Metadata = {
  title: "OKrunit",
  description: w?.summary,
  alternates: { canonical: "/work/okrunit" },
  openGraph: { images: ["/work/okrunit/hero-overview.webp"] },
};

const app = { width: 1280, height: 800 };

export default function Page() {
  if (!w) return null;
  return (
    <ProductStudy
      w={w}
      figures={[
        {
          value: "18",
          label:
            "integrations listed, including Zapier, Make, n8n and GitHub Actions",
        },
        { value: "HMAC-SHA256", label: "signature on every decision callback" },
      ]}
      hero={{
        file: "hero-overview.webp",
        caption:
          "Dashboard: pending requests, recent decisions and approval rate.",
        ...app,
      }}
      what={[
        "Automations and AI agents send an approval request before a sensitive action; the workflow waits.",
        "Routing rules decide who approves and where they are asked: Slack, Teams, email or the dashboard.",
        "An emergency stop is available for halting approvals.",
      ]}
      flow={{
        title: "One approval, end to end",
        steps: [
          "A workflow step or API call creates a request with an idempotency key, so a retry never creates a duplicate.",
          "Rules route it to the right approvers in the channel they use.",
          "A person approves or rejects.",
          "OKrunit calls the waiting workflow back with the decision, signed with HMAC-SHA256 so the receiver can verify it.",
          "The request, the decision and who made it are written to the audit trail.",
        ],
      }}
      security={[
        "API keys carry an ok_ prefix and are stored only as SHA-256 hashes.",
        "Platform connections use OAuth 2.0 with PKCE.",
        "Callbacks are HMAC-SHA256 signed; requests are idempotent by key.",
        "Every approval, rejection and configuration change is recorded in an audit log.",
      ]}
      shots={[
        {
          file: "requests-list.webp",
          caption: "Requests waiting for a decision",
          ...app,
        },
        { file: "routes-list.webp", caption: "Routing rules", ...app },
        { file: "audit-log.webp", caption: "Audit log", ...app },
        {
          file: "n8n-node.webp",
          caption: "The n8n node in a workflow",
          ...app,
        },
      ]}
      next={{
        href: "/work/foundry-fleet-readiness",
        title: "Fleet Readiness Command Center",
      }}
    />
  );
}
