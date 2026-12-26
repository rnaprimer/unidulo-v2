"use server";

// Server Actions for buyer and manufacturer accounts. The browser can call any
// of these directly, so each one checks what it is sent and trusts nothing else.
import { redirect } from "next/navigation";
import { signInCodeSchema, signInEmailSchema } from "@/lib/records";
import {
  ACCOUNT_LOGIN,
  requestSignIn,
  signInWithCode,
  signInWithLink,
  signOutAccount,
} from "@/lib/server/account";

const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** What the sign-in form shows after each step. The email stays in the page, never in the address bar. */
export type SignInState =
  | { step: "email"; error?: string; email?: string }
  | { step: "code"; email: string; error?: string };

/** Step 1: email me a sign-in link. */
export async function askForLink(_previous: SignInState, form: FormData): Promise<SignInState> {
  // A filled honeypot means a bot: pretend it worked and send nothing.
  if (field(form, "website")) return { step: "code", email: "" };
  const parsed = signInEmailSchema.safeParse(field(form, "email"));
  if (!parsed.success) return { step: "email", error: parsed.error.issues[0].message, email: field(form, "email") };
  const result = await requestSignIn(parsed.data);
  if (!result.ok) return { step: "email", error: result.message, email: parsed.data };
  return { step: "code", email: parsed.data };
}

/** Step 2, if they type the code instead of clicking the link. */
export async function enterCode(_previous: SignInState, form: FormData): Promise<SignInState> {
  const email = signInEmailSchema.safeParse(field(form, "email"));
  if (!email.success) return { step: "email", error: "Enter your email address again." };
  const code = signInCodeSchema.safeParse(field(form, "code"));
  if (!code.success) return { step: "code", email: email.data, error: code.error.issues[0].message };
  if (!(await signInWithCode(email.data, code.data))) {
    return {
      step: "code",
      email: email.data,
      error: "That code didn't work. It may be mistyped, used already or more than an hour old.",
    };
  }
  redirect("/account");
}

/** The button on the page the emailed link opens. */
export async function signInFromLink(form: FormData): Promise<void> {
  const ok = await signInWithLink(field(form, "token"));
  redirect(ok ? "/account" : `${ACCOUNT_LOGIN}?link=bad`);
}

export async function signOut(): Promise<void> {
  await signOutAccount();
  redirect(`${ACCOUNT_LOGIN}?signedout=1`);
}
