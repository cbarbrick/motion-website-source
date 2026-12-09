"use client";

import { memo, useEffect, useRef } from "react";
import type { ShaderMount } from "@paper-design/shaders";
import styles from "./ShopPreview.module.css";

export default memo(function ShopLiquid({ color, className }: { color: string; className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let shader: ShaderMount | undefined;
    let speed = 0;
    let disposed = false;
    let started = false;
    let visible = false;
    const update = () =>
      shader?.setSpeed(
        visible && !document.hidden && !reduced.matches ? speed : 0,
      );
    const fail = () => {
      shader?.dispose();
      shader = undefined;
      host.removeAttribute("data-ready");
      host.replaceChildren();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      host.dataset.active = String(visible);
      update();
      if (!visible || started) return;
      started = true;
      import("@/lib/black-friday/flavor-liquid")
        .then(({ createFlavorLiquid, FLAVOR_GRADIENT_SPEED }) => {
          if (disposed) return;
          speed = FLAVOR_GRADIENT_SPEED;
          shader = createFlavorLiquid(host, reduced.matches, color);
          shader.canvasElement.addEventListener("webglcontextlost", fail, {
            once: true,
          });
          host.dataset.ready = "true";
          update();
        })
        .catch(fail);
    });
    observer.observe(host);
    document.addEventListener("visibilitychange", update);
    reduced.addEventListener("change", update);
    return () => {
      disposed = true;
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      reduced.removeEventListener("change", update);
      shader?.canvasElement.removeEventListener("webglcontextlost", fail);
      shader?.dispose();
    };
  }, [color]);
  return <div ref={hostRef} className={className ?? styles.liquid} aria-hidden="true" />;
});
