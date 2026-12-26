"use client";

// The sign-out button, which shows it is busy once pressed.
import { useFormStatus } from "react-dom";

export function Submit() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-[3px] border border-charcoal px-4 py-2.5 text-sm font-medium hover:bg-band disabled:opacity-60"
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
