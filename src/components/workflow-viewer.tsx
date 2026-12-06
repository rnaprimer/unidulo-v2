"use client";

import { useCallback, useEffect, useId, useRef, type KeyboardEvent } from "react";

const fit = 1;
const maxZoom = 8;
const zoomStep = Math.SQRT2;

type Point = { x: number; y: number };

export function WorkflowViewer({ svg }: { svg: string }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const currentZoom = useRef(fit);
  const hintId = useId();

  const zoomAt = useCallback((requestedZoom: number, from?: Point, to = from) => {
    const viewport = viewportRef.current;
    const canvas = canvasRef.current;
    const graph = canvas?.querySelector("svg");
    if (!viewport || !canvas || !graph) return;

    const nextZoom = Math.max(fit, Math.min(requestedZoom, maxZoom));
    const bounds = viewport.getBoundingClientRect();
    const anchor = from ?? { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
    const destination = to ?? anchor;
    const before = graph.getBoundingClientRect();
    if (!before.width || !before.height) return;

    const x = (anchor.x - before.left) / before.width;
    const y = (anchor.y - before.top) / before.height;
    // Reposition the scroll area immediately so zoom follows the fingers or the viewport center.
    canvas.style.inlineSize = `${nextZoom * 100}%`;
    const after = graph.getBoundingClientRect();
    viewport.scrollLeft += after.left + after.width * x - destination.x;
    viewport.scrollTop += after.top + after.height * y - destination.y;
    currentZoom.current = nextZoom;
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    let pinch: { center: Point; distance: number; zoom: number } | undefined;

    const handleTouch = (event: TouchEvent) => {
      const [first, second] = Array.from(event.touches).filter(
        (touch) => touch.target instanceof Node && viewport.contains(touch.target),
      );
      if (!first || !second) {
        pinch = undefined;
        return;
      }

      if (event.cancelable) event.preventDefault();
      const center = { x: (first.clientX + second.clientX) / 2, y: (first.clientY + second.clientY) / 2 };
      const distance = Math.max(1, Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY));
      if (pinch && event.type === "touchmove") {
        zoomAt(pinch.zoom * distance / pinch.distance, pinch.center, center);
      }
      pinch = { center, distance, zoom: currentZoom.current };
    };

    function endPinch() {
      pinch = undefined;
    }

    viewport.addEventListener("touchstart", handleTouch, { passive: false });
    viewport.addEventListener("touchmove", handleTouch, { passive: false });
    viewport.addEventListener("touchend", endPinch);
    viewport.addEventListener("touchcancel", endPinch);

    return () => {
      viewport.removeEventListener("touchstart", handleTouch);
      viewport.removeEventListener("touchmove", handleTouch);
      viewport.removeEventListener("touchend", endPinch);
      viewport.removeEventListener("touchcancel", endPinch);
    };
  }, [zoomAt]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    switch (event.key) {
      case "+":
      case "=":
        zoomAt(currentZoom.current * zoomStep);
        break;
      case "-":
        zoomAt(currentZoom.current / zoomStep);
        break;
      case "0":
        zoomAt(fit);
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  return (
    <>
      <p id={hintId} className="sr-only">
        Swipe to pan and pinch to zoom. With a keyboard, use the arrow keys to pan, plus and minus to
        zoom, and zero to fit.
      </p>
      <div
        ref={viewportRef}
        className="manufacturing-os-viewport rounded-[3px] border border-white/15"
        role="region"
        aria-label="Scrollable workflow diagram"
        aria-describedby={hintId}
        tabIndex={0}
        onKeyDown={handleKeyDown}
      >
        <div
          ref={canvasRef}
          className="manufacturing-os-graph manufacturing-os-canvas"
          aria-hidden="true"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
    </>
  );
}
