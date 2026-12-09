"use client";

import { memo, useEffect, useRef } from "react";
import type { ShaderMount } from "@paper-design/shaders";

/** One continuous surface joins the three flavors; CSS supplies the WebGL fallback. */
export default memo(function FlavorLiquid() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const flow = host?.closest<HTMLElement>(".me-flavor-flow");
    if (!host || !flow) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false;
    let attempted = false;
    let shader: ShaderMount | undefined;
    let speed = 0;
    let visible = false;
    const updateMotion = () =>
      shader?.setSpeed(
        visible && !document.hidden && !reduced.matches ? speed : 0,
      );
    const updateColors = () => {
      const rows = flow.querySelectorAll<HTMLElement>(".me-flavor");
      if (rows.length < 2 || !flow.offsetHeight) return;
      const blueEnd =
        (rows[0].offsetTop + rows[0].offsetHeight) / flow.offsetHeight;
      const mintEnd =
        (rows[1].offsetTop + rows[1].offsetHeight) / flow.offsetHeight;
      shader?.setUniforms({ u_blueEnd: blueEnd, u_mintEnd: mintEnd });
      flow.style.setProperty("--blue-end", `${blueEnd * 100}%`);
      flow.style.setProperty("--mint-end", `${mintEnd * 100}%`);
    };
    const resize = new ResizeObserver(updateColors);
    resize.observe(flow);
    const fail = () => {
      host.removeAttribute("data-ready");
      shader?.dispose();
      shader = undefined;
      host.replaceChildren();
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        updateMotion();
        host.parentElement?.setAttribute(
          "data-active",
          String(entry.isIntersecting),
        );
        if (!entry.isIntersecting || attempted) return;
        attempted = true;
        import("@/lib/flavor-liquid")
          .then(({ createFlavorLiquid, HOME_FLAVOR_GRADIENT_SPEED }) => {
            if (disposed) return;
            try {
              speed = HOME_FLAVOR_GRADIENT_SPEED;
              shader = createFlavorLiquid(host, reduced.matches, undefined, speed);
              updateMotion();
              updateColors();
              shader.canvasElement.addEventListener("webglcontextlost", fail, {
                once: true,
              });
              host.dataset.ready = "true";
            } catch {
              fail();
            }
          })
          .catch(fail);
      },
      { rootMargin: "180px" },
    );
    observer.observe(host);
    reduced.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateMotion);
    return () => {
      disposed = true;
      observer.disconnect();
      resize.disconnect();
      reduced.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateMotion);
      shader?.canvasElement.removeEventListener("webglcontextlost", fail);
      shader?.dispose();
    };
  }, []);

  return (
    <div className="me-liquid" aria-hidden="true">
      <div className="me-liquid-surface" ref={hostRef} />
    </div>
  );
});
