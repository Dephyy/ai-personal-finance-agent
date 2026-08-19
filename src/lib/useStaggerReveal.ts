"use client";

import { useEffect, useRef } from "react";
import { animate, utils, stagger } from "animejs";

// Staggered reveal for sections marked with [data-reveal].
// On mount, fades + lifts them in sequence. Reduced-motion → instant.
export function useStaggerReveal<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const els = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (els.length === 0) return;

    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      els.forEach((el) => utils.set(el, { opacity: 1, translateY: 0 }));
      return;
    }

    utils.set(els, { opacity: 0, translateY: 8 });
    const anim = animate(els, {
      opacity: [0, 1],
      translateY: [8, 0],
      duration: 520,
      delay: stagger(90),
      ease: "out(2)",
    });
    return () => {
      utils.remove(anim);
    };
  }, []);

  return ref;
}
