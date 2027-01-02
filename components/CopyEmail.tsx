"use client";
import { useRef, useState } from "react";

/** Copies the email address, for readers whose mail client doesn't open from a mailto link. */
export function CopyEmail({ email }: { email: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  async function copy() {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked (insecure context or denied): the address is still on screen to select.
    }
  }
  return (
    <button type="button" className="link-button copy" onClick={copy}>
      <span aria-hidden="true">{copied ? "Copied" : "Copy address"}</span>
      <span className="sr-only" aria-live="polite">
        {copied ? "Email address copied" : "Copy email address"}
      </span>
    </button>
  );
}
