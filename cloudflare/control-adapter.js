export function initLocaleMenu(app, onChange) {
  const select = app.querySelector("#language");
  const sync = window.ASQLocale.attach(select, () => select.getAttribute("aria-label"));
  const wrap = select.closest(".language-control");
  const trigger = () => wrap.querySelector('[role="combobox"]:not(select), .asq-picker-trigger') || select;
  const change = () => onChange(select.value);
  select.addEventListener("change", change);
  return {
    focus() { trigger().focus({preventScroll:true}); },
    close() {
      if (trigger().getAttribute("aria-expanded") === "true") trigger().click();
    },
    destroy() {
      select.removeEventListener("change", change);
      sync?.destroy?.();
    },
  };
}
