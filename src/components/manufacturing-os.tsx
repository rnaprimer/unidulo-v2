import Link from "next/link";
import { ManufacturingDiagram } from "./manufacturing-diagram";
import { workflowTranscript } from "./manufacturing-workflow";
import { Arrow, Plus, primaryButton, summaryRow } from "./ui";
import "./manufacturing-os.css";

const workflowSummary = [
  { role: "Buyer", action: "Submit requirements" },
  { role: "AI Agents and Unidulo Ops", action: "Draft and approve the brief" },
  { role: "Manufacturers", action: "Review the brief and submit offers" },
  { role: "Buyer", action: "Compare quotes and choose an option" },
  { role: "Unidulo", action: "Manage production, quality checks, and delivery" },
];

export function ManufacturingOS() {
  const transcript = (
    <ol aria-label="Manufacturing workflow" className="list-decimal space-y-3 py-2 pl-7 text-sm text-page">
      {workflowTranscript.map(({ step, role, text, note }) => (
        <li key={step}>
          {role} — {text}{note && `. ${note}`}
        </li>
      ))}
    </ol>
  );

  return (
    <section
      id="manufacturing-os"
      aria-labelledby="manufacturing-os-heading"
      className="mt-16 scroll-mt-6 border-y border-hair bg-band md:mt-24"
    >
      <div className="mx-auto max-w-6xl px-5 py-16 md:py-20">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
          <div>
            <h2 id="manufacturing-os-heading" className="display text-3xl text-balance sm:text-4xl">
              Manufacturing OS
            </h2>
            <p className="mt-4 max-w-[56ch] text-sm leading-relaxed text-soft sm:text-base">
              Drop your idea on WhatsApp or right here. Our AI agents ask a few questions and turn
              your answers into a spec.
            </p>
          </div>
          <Link href="/quote" className={primaryButton}>
            Request a quote
            <Arrow />
          </Link>
        </div>

        <div className="mt-8 lg:hidden">
          <ol aria-label="Workflow at a glance" role="list" className="manufacturing-os-timeline">
            {workflowSummary.map(({ role, action }) => (
              <li key={action}>
                <p className="text-xs text-soft">{role}</p>
                <p className="mt-0.5 text-sm leading-snug font-medium">{action}</p>
              </li>
            ))}
          </ol>

          <details className="group mt-5 border-y border-hair">
            <summary className={`${summaryRow} text-sm font-medium`}>
              <span className="group-open:hidden">View full workflow</span>
              <span className="hidden group-open:inline">Hide full workflow</span>
              <Plus />
            </summary>
            <div className="pb-4">
              <ManufacturingDiagram zoomable>{transcript}</ManufacturingDiagram>
            </div>
          </details>
        </div>

        <div className="mt-10 hidden lg:block">
          <ManufacturingDiagram>{transcript}</ManufacturingDiagram>
        </div>
      </div>
    </section>
  );
}
