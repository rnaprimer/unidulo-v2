import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { signIn } from "../actions";
import { opsInput } from "../styles";
import { SubmitButton } from "../ui";

export const metadata: Metadata = { title: "Sign in" };

// There is no sign-up here on purpose. The one account is created by hand in Supabase.
export default function Login({ searchParams }: PageProps<"/ops/login">) {
  return (
    <main id="main" className="flex flex-1 flex-col items-center justify-center px-5 py-12">
      <Link href="/" className="mb-8">
        <Image src="/logo.png" alt="Unidulo" width={614} height={144} priority className="h-8 w-auto" />
      </Link>
      <div className="w-full max-w-sm rounded-[3px] border border-hair bg-white p-6 sm:p-8">
        <p className="label">Operations console</p>
        <h1 className="display mt-2 text-3xl">Sign in</h1>
        <p className="mt-2 text-sm text-soft">For the owner of Unidulo only.</p>

        <Suspense fallback={null}>
          <Message searchParams={searchParams} />
        </Suspense>

        <form action={signIn} className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="text-sm font-medium">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              required
              className={`${opsInput} mt-1.5`}
            />
          </div>
          <div>
            <label htmlFor="password" className="text-sm font-medium">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className={`${opsInput} mt-1.5`}
            />
          </div>
          <SubmitButton busy="Signing in…">Sign in</SubmitButton>
        </form>
      </div>
      <Link href="/" className="mt-6 text-sm text-soft underline-offset-4 hover:underline">
        Back to the website
      </Link>
    </main>
  );
}

async function Message({ searchParams }: Pick<PageProps<"/ops/login">, "searchParams">) {
  const query = await searchParams;
  // One message for every kind of failed sign-in, so the page gives nothing away.
  const [text, bad] = query.error
    ? ["That email and password didn't work.", true]
    : query.expired
      ? ["Your session ended. Sign in again.", false]
      : query.signedout
        ? ["You're signed out.", false]
        : ["", false];
  if (!text) return null;
  return (
    <p
      role={bad ? "alert" : "status"}
      className={`mt-4 rounded-[3px] px-3 py-2 text-sm font-medium ${bad ? "border border-error text-error" : "bg-sage"}`}
    >
      {text}
    </p>
  );
}
