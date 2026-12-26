import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

// Everything under /account: the sign-in pages and the signed-in account of an
// invited buyer or manufacturer. Search engines are told not to list any of it.
// Who may see an account page is decided on the server by requireAccount().
export const metadata: Metadata = {
  title: { default: "Your account", template: "%s | Unidulo" },
  robots: { index: false, follow: false },
};

export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-page">
      <header className="bg-header text-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-4">
          <Link href="/" className="shrink-0">
            <Image src="/logo-light.png" alt="Unidulo" width={614} height={144} priority className="h-7 w-auto" />
          </Link>
          <span className="text-xs tracking-wide text-white/75 uppercase">Your account</span>
        </div>
      </header>
      <main id="main" className="flex flex-1 flex-col px-5 py-10">
        {children}
      </main>
    </div>
  );
}
