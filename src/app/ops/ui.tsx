"use client";

// Browser-side piece of the console: a submit button that shows it is busy.
// (The sidebar links are in (console)/nav.tsx; the shared styles in styles.ts.)
import { useFormStatus } from "react-dom";
import { opsButton, opsQuietButton } from "./styles";

/** A submit button that disables itself and changes its label while the form is being saved. */
export function SubmitButton({
  children,
  busy = "Saving…",
  quiet = false,
}: {
  children: React.ReactNode;
  busy?: string;
  quiet?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={quiet ? opsQuietButton : opsButton}>
      {pending ? busy : children}
    </button>
  );
}
