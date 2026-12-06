"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { manufacturingFlowchart } from "./manufacturing-workflow";
import { WorkflowViewer } from "./workflow-viewer";

export function ManufacturingDiagram({
  zoomable = false,
  children,
}: { zoomable?: boolean; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const diagramId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [svg, setSvg] = useState("");

  useEffect(() => {
    const element = panel.current;
    if (!element) return;

    const details = element.closest("details");
    const fontFamily = window.getComputedStyle(element).fontFamily;
    let active = true;

    async function draw() {
      try {
        const [{ default: mermaid }, elk] = await Promise.all([
          import("mermaid"),
          import("@mermaid-js/layout-elk"),
          document.fonts.ready,
        ]);
        if (!active) return;

        mermaid.registerLayoutLoaders(elk.default);
        mermaid.initialize({ startOnLoad: false, securityLevel: "strict" });
        const config = {
          layout: "elk",
          theme: "base",
          htmlLabels: false,
          fontFamily,
          themeCSS: `
            .label { font-size: 16px; letter-spacing: normal; text-transform: none; }
            .edgeLabel .background { fill: #263021 !important; opacity: 1 !important; rx: 5px; }
            .edgeLabel text { fill: #E2EBCD; }
            .node rect.basic { rx: 10px; ry: 10px; }
          `,
          themeVariables: {
            darkMode: true,
            fontSize: "16px",
            mainBkg: "#3B3E36",
            nodeBorder: "#737969",
            primaryTextColor: "#F7F8F3",
            titleColor: "#F7F8F3",
            clusterBkg: "#242621",
            clusterBorder: "#4D5147",
            lineColor: "#ADB4A3",
            edgeLabelBackground: "#263021",
          },
          flowchart: {
            curve: "rounded",
            diagramPadding: 4,
            padding: 12,
            nodeSpacing: 24,
            rankSpacing: 30,
          },
        };

        const definition = `---\nconfig: ${JSON.stringify(config)}\n---\n${manufacturingFlowchart()}`;
        const { svg: markup } = await mermaid.render(`manufacturing-flow-${diagramId}`, definition);
        if (active) setSvg(markup);
      } catch {
        // The ordered text remains available if the diagram cannot load.
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || (details && !details.open)) return;
      observer.disconnect();
      details?.removeEventListener("toggle", observe);
      void draw();
    }, { rootMargin: "480px" });

    const observe = () => {
      if (!details || details.open) observer.observe(element);
    };

    details?.addEventListener("toggle", observe);
    observe();

    return () => {
      active = false;
      observer.disconnect();
      details?.removeEventListener("toggle", observe);
    };
  }, [diagramId]);

  return (
    <div ref={panel} className="manufacturing-os-diagram rounded-[3px]">
      <div className={svg ? "sr-only" : undefined}>{children}</div>
      {svg && (zoomable ? (
        <WorkflowViewer svg={svg} />
      ) : (
        <div className="manufacturing-os-graph" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
      ))}
    </div>
  );
}
