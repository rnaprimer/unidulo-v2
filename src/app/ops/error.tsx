"use client";

// Shown when a console page fails to load, for example if the database can't be reached.
import { opsButton } from "./styles";

export default function OpsError({ error, retry }: { error: unknown; retry: () => void }) {
  const detail = error instanceof Error ? error.message : "";
  return (
    <div role="alert" className="m-5 rounded-[3px] border border-error bg-white p-5 sm:m-8">
      <h1 className="text-lg font-medium text-error">This page couldn&rsquo;t load</h1>
      <p className="mt-2 text-soft">
        Nothing was changed. Try again, and if it keeps happening check that Supabase is running.
      </p>
      {detail && <p className="mt-2 text-sm text-soft">{detail}</p>}
      <button type="button" onClick={() => retry()} className={`${opsButton} mt-4`}>
        Try again
      </button>
    </div>
  );
}
