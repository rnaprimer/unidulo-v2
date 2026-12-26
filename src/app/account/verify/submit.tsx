"use client";

// The sign-in button, which shows it is busy once pressed.
import { useFormStatus } from "react-dom";

export function Submit() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-[3px] bg-charcoal px-4 py-2.5 text-sm font-medium text-white hover:bg-charcoal-hover disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? "Signing in…" : "Sign in"}
    </button>
  );
}
