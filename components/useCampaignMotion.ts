"use client";

import { useEffect, useRef } from "react";

/** Content is visible without JS; optional motion reveals the lower-page sections. */
export default function useCampaignMotion() {
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const revealed = new WeakSet<Element>();
    let dispose = () => {};
    const configure = () => {
      dispose();
      if (reduced.matches) return;
      const animations = new Set<Animation>();
      const observer =
        "IntersectionObserver" in window
          ? new IntersectionObserver(
              (entries) => {
                entries.forEach(({ target, isIntersecting }) => {
                  if (!isIntersecting) return;
                  observer?.unobserve(target);
                  if (revealed.has(target)) return;
                  revealed.add(target);
                  const animation = target.animate(
                    [
                      { opacity: 0, transform: "translateY(24px)" },
                      { opacity: 1, transform: "translateY(0)" },
                    ],
                    {
                      duration: 900,
                      easing: "cubic-bezier(.2,.7,.2,1)",
                      fill: "backwards",
                    },
                  );
                  animations.add(animation);
                  animation.onfinish = () => animations.delete(animation);
                });
              },
              { threshold: 0.1 },
            )
          : null;
      root
        .querySelectorAll("[data-reveal]")
        .forEach((element) => observer?.observe(element));

      dispose = () => {
        observer?.disconnect();
        animations.forEach((animation) => animation.cancel());
        animations.clear();
      };
    };
    configure();
    reduced.addEventListener("change", configure);
    return () => {
      dispose();
      reduced.removeEventListener("change", configure);
    };
  }, []);
  return rootRef;
}
