"use client";

import { useEffect, useRef, useState } from "react";
import { animate, utils } from "animejs";

// Tween a number from 0 → target on mount using anime.js.
// Respects prefers-reduced-motion (snaps to final value).
export function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(0);
  const obj = useRef({ v: 0 });

  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !Number.isFinite(target)) {
      obj.current.v = target;
      // snap to final value without animation
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setValue(target);
      return;
    }
    obj.current.v = 0;
    const anim = animate(obj.current, {
      v: target,
      duration,
      ease: "out(3)",
      onUpdate: () => setValue(obj.current.v),
    });
    return () => {
      utils.remove(anim);
    };
  }, [target, duration]);

  return value;
}
