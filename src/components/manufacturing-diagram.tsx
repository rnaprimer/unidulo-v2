import { useId, type ReactNode } from "react";
import { workflowSvg, workflowSvgId } from "./manufacturing-workflow.generated";
import { WorkflowViewer } from "./workflow-viewer";

export function ManufacturingDiagram({
  zoomable = false,
  children,
}: { zoomable?: boolean; children: ReactNode }) {
  const diagramId = `manufacturing-flow-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const svg = workflowSvg.replaceAll(workflowSvgId, diagramId);

  return (
    <div className="manufacturing-os-diagram rounded-[3px]">
      <div className="sr-only">{children}</div>
      {zoomable ? (
        <WorkflowViewer svg={svg} />
      ) : (
        <div className="manufacturing-os-graph" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
      )}
    </div>
  );
}
