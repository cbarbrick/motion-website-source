"use client";

import Image from "next/image";
import { memo, useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import type { ProductSpinViewer } from "@/lib/black-friday/product-spin";
import { CAN_BACK_ARTWORK, canFrontArtwork } from "@/lib/black-friday/brand";
import styles from "./ProductSpin.module.css";

type Props = { label: string; theme: string; image: string; view?: "can" | "label"; rotatable?: boolean; frontFacing?: boolean };
type Gesture = { id: number; startX: number; startY: number; lastX: number; horizontal: boolean };

export default memo(function ProductSpin({ label, theme, image, view = "can", rotatable = true, frontFacing = false }: Props) {
  const [ready, setReady] = useState(false);
  const showLabel = view === "label";
  const frontFallback = frontFacing && !showLabel;
  const fallbackImage = frontFallback
    ? canFrontArtwork(theme)
    : showLabel ? CAN_BACK_ARTWORK : image;
  const interactive = ready && rotatable && !showLabel;
  const hostRef = useRef<HTMLDivElement>(null);
  const controlRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<ProductSpinViewer | null>(null);
  const angleRef = useRef(0);
  const hoverX = useRef<number | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const hintId = useId();

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const controller = new AbortController();
    let attempted = false;
    const fail = () => {
      if (controller.signal.aborted) return;
      viewerRef.current?.dispose(); viewerRef.current = null;
      setReady(false);
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || attempted) return;
      attempted = true; observer.disconnect();
      // The 3D renderer is fetched only when a container approaches the viewport.
      import("@/lib/black-friday/product-spin")
        .then(({ createProductSpin }) => createProductSpin(host, label, theme, controller.signal, fail, view, frontFacing))
        .then((viewer) => {
          if (controller.signal.aborted) { viewer?.dispose(); return; }
          viewerRef.current = viewer;
          setReady(!!viewer);
        })
        .catch(fail);
    }, { rootMargin: "250px" });
    observer.observe(host);
    // Reset offscreen so returning to a flavor reveals its original pose,
    // rather than briefly showing the back or animating through a previous turn.
    const control = controlRef.current;
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) return;
      angleRef.current = 0;
      hoverX.current = null;
      const pointerId = gesture.current?.id;
      gesture.current = null;
      if (pointerId !== undefined && control?.hasPointerCapture(pointerId)) control.releasePointerCapture(pointerId);
      control?.removeAttribute("data-dragging");
      viewerRef.current?.reset();
      if (control?.hasAttribute("aria-valuenow")) {
        control.setAttribute("aria-valuenow", "0");
        control.setAttribute("aria-valuetext", "0 degrees");
      }
    });
    if (control) visibilityObserver.observe(control);
    return () => {
      controller.abort(); observer.disconnect(); visibilityObserver.disconnect();
      viewerRef.current?.dispose(); viewerRef.current = null;
    };
  }, [label, theme, view, frontFacing]);

  const turnTo = (angle: number) => {
    if (!viewerRef.current) return;
    angleRef.current = angle;
    viewerRef.current.turnTo(angle);
    const value = Math.round(((angle % 360) + 360) % 360);
    controlRef.current?.setAttribute("aria-valuenow", String(value));
    controlRef.current?.setAttribute("aria-valuetext", `${value} degrees`);
  };
  const rotateByPixels = (pixels: number, width: number) => {
    turnTo(angleRef.current + pixels / Math.max(180, width * 0.75) * 360);
  };
  const finishGesture = (event: PointerEvent<HTMLDivElement>) => {
    gesture.current = null; hoverX.current = null;
    event.currentTarget.removeAttribute("data-dragging");
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!interactive || !event.isPrimary || event.button !== 0) return;
    hoverX.current = null;
    gesture.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, lastX: event.clientX, horizontal: event.pointerType === "mouse" };
    if (event.pointerType === "mouse") {
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.setAttribute("data-dragging", "true");
    }
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!interactive || !event.isPrimary) return;
    const drag = gesture.current;
    if (drag && drag.id === event.pointerId) {
      if (!drag.horizontal) {
        const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
        if (Math.abs(dy) > Math.abs(dx)) { gesture.current = null; return; }
        drag.horizontal = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.setAttribute("data-dragging", "true");
      }
      rotateByPixels(event.clientX - drag.lastX, event.currentTarget.clientWidth);
      drag.lastX = event.clientX;
    } else if (event.pointerType === "mouse" && event.buttons === 0) {
      // Reduced-motion users can still deliberately drag or use the keyboard.
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      if (hoverX.current !== null) rotateByPixels(event.clientX - hoverX.current, event.currentTarget.clientWidth);
      hoverX.current = event.clientX;
    }
  };
  const reset = () => turnTo(Math.round(angleRef.current / 360) * 360);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) return;
    const steps: Record<string, number> = { ArrowLeft: -15, ArrowDown: -15, ArrowRight: 15, ArrowUp: 15, PageDown: -90, PageUp: 90 };
    if (event.key in steps) { event.preventDefault(); turnTo(angleRef.current + steps[event.key]); }
    else if (event.key === "Home" || event.key === "End" || event.key === "Escape") { event.preventDefault(); reset(); }
  };

  return (
    <div className={styles.product} data-spin-ready={ready} data-spin-interactive={interactive} data-product-view={view} data-front-fallback={frontFallback || undefined}>
      <Image className={styles.fallback} src={fallbackImage} alt={showLabel ? `MOTION ${label} back label with supplement facts, ingredients, and directions` : `MOTION ${label} nicotine-free pouch can`} aria-hidden={ready} width={showLabel ? 1536 : 1363} height={showLabel ? 1536 : 1154} sizes="(max-width: 700px) 95vw, 50vw" draggable={false} />
      <div
        ref={controlRef}
        className={styles.control}
        role={ready ? interactive ? "slider" : "img" : undefined}
        tabIndex={interactive ? 0 : -1}
        aria-label={ready ? showLabel ? `MOTION ${label} back label with supplement facts, ingredients, and directions` : interactive ? `Rotate MOTION ${label} container` : `MOTION ${label} pouch can, front view` : undefined}
        aria-describedby={interactive ? hintId : undefined}
        aria-valuemin={interactive ? 0 : undefined}
        aria-valuemax={interactive ? 360 : undefined}
        aria-valuenow={interactive ? 0 : undefined}
        aria-orientation={interactive ? "horizontal" : undefined}
        onPointerDown={interactive ? onPointerDown : undefined}
        onPointerMove={interactive ? onPointerMove : undefined}
        onPointerEnter={interactive ? (event) => { if (event.pointerType === "mouse") hoverX.current = event.clientX; } : undefined}
        onPointerLeave={() => { hoverX.current = null; }}
        onPointerUp={finishGesture}
        onPointerCancel={finishGesture}
        onLostPointerCapture={finishGesture}
        onKeyDown={interactive ? onKeyDown : undefined}
      >
        <div className={styles.canvas} ref={hostRef} />
      </div>
      {interactive && (
        <p id={hintId} className="bf-sr-only">
          Use the arrow keys to rotate the container. Press Home to reset the view.
        </p>
      )}
    </div>
  );
});
