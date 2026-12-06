const roles = {
  buyer: "Buyer",
  ops: "Unidulo Ops",
  manufacturers: "Manufacturers",
} as const;

type Role = keyof typeof roles;

const workflow = {
  request: { role: "buyer", lines: ["Submit requirements"] },
  draft: { role: "ops", lines: ["AI Agents draft", "the specification"] },
  bucket: { role: "ops", lines: ["Ops approves the brief", "and opens the Quote Bucket"] },
  review: { role: "manufacturers", lines: ["Review the same brief"] },
  offers: { role: "manufacturers", lines: ["Submit offers"] },
  decline: { role: "manufacturers", lines: ["Decline"] },
  compare: { role: "ops", lines: ["AI Agents compare price,", "lead time and quality evidence"] },
  publish: { role: "ops", lines: ["Ops reviews terms and", "publishes Options A and B"] },
  choose: { role: "buyer", lines: ["Compare anonymous quotes", "and choose an option"] },
  order: { role: "ops", lines: ["Create order with the", "selected manufacturer"] },
  track: { role: "ops", lines: ["Track production, quality", "checks and delivery"] },
} satisfies Record<string, { role: Role; lines: string[] }>;

type Step = keyof typeof workflow;
const steps = Object.keys(workflow) as Step[];

const invitations = "Private invitations";
const selection = "Buyer selects Option B";
const transcriptNotes: Partial<Record<Step, string>> = {
  bucket: `${invitations} go to manufacturers.`,
  review: "Manufacturers can submit an offer or decline. Only submitted offers continue.",
  choose: `${selection} in this example.`,
};

export const workflowTranscript = steps.filter((step) => step !== "decline").map((step) => ({
  step,
  role: roles[workflow[step].role],
  text: workflow[step].lines.join(" "),
  note: transcriptNotes[step],
}));

export function manufacturingFlowchart() {
  const nodes = (Object.keys(roles) as Role[]).map((role) => [
    `subgraph ${role}["${roles[role]}"]`,
    ...steps.filter((step) => workflow[step].role === role).map(
      (step) => `${step}("${workflow[step].lines.join("<br/>")}")`,
    ),
    "end",
  ].join("\n")).join("\n");

  return `flowchart LR
${nodes}
request --> draft --> bucket
bucket -->|${invitations}| review
review --> offers
review -.-> decline
offers --> compare --> publish --> choose
choose -->|${selection}| order
order --> track
classDef default fill:#3B3E36,stroke:#737969,color:#F7F8F3
classDef accent fill:#3D4529,stroke:#83914C,color:#F7F8F3
classDef exit fill:#282B24,stroke:#737969,color:#E1E4D9
class bucket,choose,order accent
class decline exit`;
}
