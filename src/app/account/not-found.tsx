import Link from "next/link";

// Shown inside the account frame when a page or order doesn't exist, or isn't yours.
export default function AccountNotFound() {
  return (
    <div className="mx-auto w-full max-w-4xl">
      <p className="label">Not found</p>
      <h1 className="display mt-2 text-4xl">There&rsquo;s nothing here</h1>
      <p className="mt-2 text-soft">This page doesn&rsquo;t exist, or it isn&rsquo;t part of your account.</p>
      <p className="mt-6">
        <Link href="/account" className="font-medium underline underline-offset-4">
          Back to your account
        </Link>
      </p>
    </div>
  );
}
