import { useEffect } from "react";

/** Decorative enhancements only. Content and navigation never depend on them. */
export function useVisualEffects() {
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const controller = new AbortController();
    const frames = new Set<number>();
    const observers: IntersectionObserver[] = [];
    const counted = new WeakSet<HTMLElement>();
    const restorations = new Map<HTMLElement, string>();

    const countUp = (element: HTMLElement) => {
      if (counted.has(element)) return;
      counted.add(element);
      const text = element.textContent || "";
      const target = Number(element.dataset.count);
      const decimals = Number(element.dataset.decimals || 0);
      const started = performance.now();
      restorations.set(element, text);
      element.setAttribute("aria-label", text);
      const visual = document.createElement("span");
      visual.className = "count-value";
      visual.setAttribute("aria-hidden", "true");
      element.replaceChildren(visual);
      let currentFrame = 0;
      const update = (now: number) => {
        frames.delete(currentFrame);
        const progress = Math.min((now - started) / 1100, 1);
        visual.textContent =
          (element.dataset.prefix || "") +
          (target * (1 - Math.pow(1 - progress, 3))).toLocaleString("pt-BR", {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
          }) +
          (element.dataset.suffix || "");
        if (progress < 1 && !motion.matches) {
          currentFrame = requestAnimationFrame(update);
          frames.add(currentFrame);
        } else {
          element.textContent = text;
          element.removeAttribute("aria-label");
          restorations.delete(element);
        }
      };
      currentFrame = requestAnimationFrame(update);
      frames.add(currentFrame);
    };

    if ("IntersectionObserver" in window && !motion.matches) {
      document.body.classList.add("motion-ready");
      const reveal = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("is-visible");
            reveal.unobserve(entry.target);
          });
        },
        { threshold: 0.06 },
      );
      document
        .querySelectorAll(".reveal")
        .forEach((element) => reveal.observe(element));
      const counters = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            countUp(entry.target as HTMLElement);
            counters.unobserve(entry.target);
          });
        },
        { threshold: 0.6 },
      );
      document
        .querySelectorAll("[data-count]")
        .forEach((element) => counters.observe(element));
      observers.push(reveal, counters);
    }

    const stopMotion = () => {
      if (!motion.matches) return;
      document.body.classList.remove("motion-ready");
      observers.forEach((observer) => observer.disconnect());
      frames.forEach(cancelAnimationFrame);
      frames.clear();
      restorations.forEach((text, element) => {
        element.textContent = text;
        element.removeAttribute("aria-label");
      });
      restorations.clear();
    };
    motion.addEventListener("change", stopMotion, {
      signal: controller.signal,
    });
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    document.querySelectorAll<HTMLElement>(".spotlight").forEach((card) => {
      card.addEventListener(
        "pointermove",
        (event) => {
          if (motion.matches || !finePointer.matches) return;
          const box = card.getBoundingClientRect();
          card.style.setProperty(
            "--pointer-x",
            `${event.clientX - box.left}px`,
          );
          card.style.setProperty("--pointer-y", `${event.clientY - box.top}px`);
        },
        { signal: controller.signal },
      );
    });
    return () => {
      controller.abort();
      observers.forEach((observer) => observer.disconnect());
      frames.forEach(cancelAnimationFrame);
      restorations.forEach((text, element) => {
        element.textContent = text;
        element.removeAttribute("aria-label");
      });
      document.body.classList.remove("motion-ready");
    };
  }, []);
}
