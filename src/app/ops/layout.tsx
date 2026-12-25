import type { Metadata } from "next";

// Everything under /ops: the console and its sign-in page. Search engines are
// told not to list any of it. Who may see the console is decided on the server
// by requireOwner(), not here.
export const metadata: Metadata = {
  title: "Operations",
  robots: { index: false, follow: false },
};

export default function OpsLayout({ children }: LayoutProps<"/ops">) {
  return <div className="flex min-h-full flex-1 flex-col bg-page">{children}</div>;
}
