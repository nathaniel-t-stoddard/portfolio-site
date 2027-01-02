import type { Metadata } from "next";
import { ProductStudy } from "@/components/study/ProductStudy";
import { clip } from "@/lib/clip";
import { bySlug } from "@/lib/work";

// Facts from chainreact.app's public pages only. The stack and architecture are not published there.
const w = bySlug("chainreact");

export const metadata: Metadata = {
  title: "ChainReact",
  description: w ? clip(w.summary) : undefined,
  alternates: { canonical: "/work/chainreact" },
};

const size = { width: 1380, height: 920 };

export default function Page() {
  if (!w) return null;
  return (
    <ProductStudy
      w={w}
      facts={[
        {
          value: "1 sentence",
          label:
            "describes the workflow; the user reviews the draft before it runs",
        },
        {
          value: "4 roles",
          label:
            "per workspace: view, edit, run and manage, checked on the server",
        },
      ]}
      hero={{
        src: "product.jpg",
        caption: "The home page: describe what should happen.",
        ...size,
      }}
      what={[
        "Built for small businesses that already pay for the apps but have no time to wire them together.",
        "The user describes a task, such as following up on overdue invoices; ChainReact drafts the steps, connects the apps involved and runs the workflow in the background.",
        "Workspaces keep accounts, runs and connections separate.",
      ]}
      security={[
        "Each app connection is authorized through that provider’s own OAuth, with the scopes the workflow needs.",
        "Workspace roles (view, edit, run, manage) are enforced server-side, not only hidden in the interface.",
        "A drafted workflow is shown for review before it is allowed to run.",
      ]}
      shots={[
        {
          src: "describe.jpg",
          caption: "Describing a task in plain English",
          ...size,
        },
        {
          src: "examples.jpg",
          caption: "Example workflows for common small-business jobs",
          ...size,
        },
        { src: "apps.jpg", caption: "Apps it connects to", ...size },
        {
          src: "security.jpg",
          caption: "How connections and access are secured",
          ...size,
        },
      ]}
    />
  );
}
