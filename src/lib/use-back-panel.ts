import { useRouter } from "@tanstack/react-router";
import { useEffect, useId, useRef } from "react";

const panelsKey = "cfaBackPanels";
function panels(state: object): string[] {
  const list = (state as { [panelsKey]?: unknown })[panelsKey];
  return Array.isArray(list) ? list.filter((item): item is string => typeof item === "string") : [];
}

export function hasBackPanel(state: object) {
  return panels(state).length > 0;
}

/** Register an in-page panel only from the user's own navigation action. */
export function useBackPanel(open: boolean, change: (open: boolean) => void, enabled = true) {
  const router = useRouter({ warn: false });
  const history = enabled ? router?.history : undefined;
  const key = useId();
  const latest = useRef(change);
  latest.current = change;

  useEffect(() => {
    if (!history) return;
    let wasInHistory = panels(history.location.state).includes(key);
    return history.subscribe(({ location, action }) => {
      const inHistory = panels(location.state).includes(key);
      if (action.type !== "PUSH" && action.type !== "REPLACE" && wasInHistory !== inHistory) {
        latest.current(inHistory);
      }
      wasInHistory = inHistory;
    });
  }, [history, key]);

  function show() {
    if (open) return;
    if (history) {
      const { href, state } = history.location;
      if (!panels(state).includes(key)) {
        history.push(href, { ...state, [panelsKey]: [...panels(state), key] });
        history.flush();
      }
    }
    latest.current(true);
  }

  function hide() {
    if (!open) return;
    if (history && panels(history.location.state).at(-1) === key) history.back();
    else latest.current(false);
  }

  return { show, hide };
}
