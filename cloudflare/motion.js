const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let entrance;

export function revealPage(main) {
  entrance?.cancel();
  entrance = undefined;
  if (reducedMotion.matches || typeof main.animate !== "function") return;
  entrance = globalThis.FionViberMotion.animate(
    main,
    { opacity: [0.65, 1] },
    { duration: 0.15, ease: [0, 0, .2, 1] },
  );
}

reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches) entrance?.cancel();
});
