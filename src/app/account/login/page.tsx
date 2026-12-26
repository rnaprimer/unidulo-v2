import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { isSignedIn } from "@/lib/server/account";
import { SignInForm } from "./form";

export const metadata: Metadata = { title: "Sign in" };

// Reads the sign-in cookie, so it can't be built ahead of time.
export const instant = false;

// There is no sign-up here on purpose. Accounts exist only for people the owner
// has invited from the console.
export default function AccountLogin(props: PageProps<"/account/login">) {
  return (
    <div className="mx-auto w-full max-w-sm">
      <div className="rounded-[3px] border border-hair bg-white p-6 sm:p-8">
        <p className="label">Buyers and manufacturers</p>
        <h1 className="display mt-2 text-3xl">Sign in</h1>
        <p className="mt-2 text-sm text-soft">
          For people Unidulo has invited. Enter the email address your invitation was sent to, and we&rsquo;ll email you
          a sign-in link. There is no password.
        </p>
        <Suspense fallback={null}>
          <Body {...props} />
        </Suspense>
      </div>
      <p className="mt-6 text-center text-sm text-soft">
        Want to order packaging?{" "}
        <Link href="/quote" className="font-medium text-charcoal underline-offset-4 hover:underline">
          Request a quote
        </Link>
      </p>
    </div>
  );
}

async function Body({ searchParams }: PageProps<"/account/login">) {
  // Already signed in: go straight to the account.
  if (await isSignedIn()) redirect("/account");
  const query = await searchParams;
  const [text, bad] = query.link
    ? ["That sign-in link has expired or was already used. Ask for a new one below.", true]
    : query.expired
      ? ["You've been signed out. Sign in again.", false]
      : query.signedout
        ? ["You're signed out.", false]
        : ["", false];
  return (
    <>
      {text && (
        <p
          role={bad ? "alert" : "status"}
          className={`mt-4 rounded-[3px] px-3 py-2 text-sm font-medium ${bad ? "border border-error text-error" : "bg-sage"}`}
        >
          {text}
        </p>
      )}
      <SignInForm />
    </>
  );
}
