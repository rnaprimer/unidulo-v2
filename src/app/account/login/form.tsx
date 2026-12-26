"use client";

// The two steps of signing in: type your email, then either click the link in
// the email or type its code here. Browser code only so the page can move to the
// second step without putting the email address in the address bar.
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { askForLink, enterCode, type SignInState } from "../actions";

const input =
  "mt-1.5 block w-full rounded-[3px] border border-edge bg-white px-3 py-2.5 text-base text-charcoal aria-[invalid=true]:border-error";
const button =
  "w-full rounded-[3px] bg-charcoal px-4 py-2.5 text-sm font-medium text-white hover:bg-charcoal-hover disabled:cursor-not-allowed disabled:opacity-60";

function Submit({ children, busy }: { children: React.ReactNode; busy: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={button}>
      {pending ? busy : children}
    </button>
  );
}

function Problem({ id, text }: { id: string; text?: string }) {
  if (!text) return null;
  return (
    <p id={id} role="alert" className="mt-2 text-sm font-medium text-error">
      {text}
    </p>
  );
}

export function SignInForm() {
  const [emailState, sendLink] = useActionState<SignInState, FormData>(askForLink, { step: "email" });
  const [codeState, sendCode] = useActionState<SignInState, FormData>(enterCode, { step: "email" });

  // The code form has its own answer once it has been used; until then, follow the email form.
  const state = codeState.step === "code" || codeState.error ? codeState : emailState;

  if (state.step === "code") {
    return (
      <div className="mt-6">
        <div role="status" className="rounded-[3px] bg-sage px-4 py-3 text-sm">
          <p className="font-medium">Check your email.</p>
          <p className="mt-1">
            If <strong className="font-medium break-all">{state.email || "that address"}</strong> has a Unidulo account, a
            sign-in link is on its way. It works once, within the next hour.
          </p>
        </div>
        <form action={sendCode} className="mt-5 space-y-4">
          <input type="hidden" name="email" value={state.email} />
          <div>
            <label htmlFor="code" className="text-sm font-medium">
              Or type the six-digit code from the email
            </label>
            <input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={9}
              required
              aria-invalid={state.error ? true : undefined}
              aria-describedby={state.error ? "code-error" : undefined}
              className={`${input} tracking-[0.3em]`}
            />
            <Problem id="code-error" text={state.error} />
          </div>
          <Submit busy="Signing in…">Sign in</Submit>
        </form>
        <p className="mt-4 text-sm text-soft">
          Nothing arrived after a few minutes? Check the spam folder, and that this is the address Unidulo invited.{" "}
          <a href="/account/login" className="font-medium text-charcoal underline underline-offset-4">
            Try another email
          </a>
        </p>
      </div>
    );
  }

  return (
    <form action={sendLink} className="mt-6 space-y-4">
      {/* A field real people never see or fill in. Bots that fill it get nothing. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div>
        <label htmlFor="email" className="text-sm font-medium">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "email-error" : undefined}
          className={input}
        />
        <Problem id="email-error" text={state.error} />
      </div>
      <Submit busy="Sending…">Email me a sign-in link</Submit>
    </form>
  );
}
