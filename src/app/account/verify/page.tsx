import type { Metadata } from "next";
import { Suspense } from "react";
import { signInFromLink } from "../actions";
import { Submit } from "./submit";

export const metadata: Metadata = { title: "Sign in" };

// Reads the address, so it can't be built ahead of time.
export const instant = false;

// The page the link in a sign-in email opens. It signs in only when the button
// is pressed, not on opening: some email systems open every link in an email
// to check it for viruses, and that must not use up the link.
export default function Verify(props: PageProps<"/account/verify">) {
  return (
    <div className="mx-auto w-full max-w-sm rounded-[3px] border border-hair bg-white p-6 sm:p-8">
      <p className="label">Buyers and manufacturers</p>
      <h1 className="display mt-2 text-3xl">Sign in to Unidulo</h1>
      <Suspense fallback={null}>
        <Body {...props} />
      </Suspense>
    </div>
  );
}

async function Body({ searchParams }: PageProps<"/account/verify">) {
  const { token } = await searchParams;
  const value = typeof token === "string" ? token : "";
  if (!value) {
    return (
      <p className="mt-3 text-sm text-soft">
        This link is incomplete. Open the link from your sign-in email again, or{" "}
        <a href="/account/login" className="font-medium text-charcoal underline underline-offset-4">
          ask for a new one
        </a>
        .
      </p>
    );
  }
  return (
    <form action={signInFromLink} className="mt-5 space-y-3">
      <input type="hidden" name="token" value={value} />
      <p className="text-sm text-soft">Press the button to finish signing in on this device.</p>
      <Submit />
    </form>
  );
}
