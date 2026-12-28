"use client";
import { useEffect } from "react";

export function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const currentUrl = location.href;
    const currentState: unknown = history.state;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    const click = (event: MouseEvent) => {
      const anchor = (event.target as Element).closest("a");
      if (
        !anchor ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        anchor.target === "_blank"
      )
        return;
      const destination = new URL(anchor.href);
      if (
        destination.origin === location.origin &&
        destination.pathname === location.pathname &&
        destination.search === location.search
      )
        return;
      if (!window.confirm("You have unsaved changes. Leave without saving?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const popstate = (event: PopStateEvent) => {
      if (location.href === currentUrl) return;
      if (!window.confirm("You have unsaved changes. Leave without saving?")) {
        event.stopImmediatePropagation();
        // Restore this route before Next's history listener can discard the form.
        history.pushState(currentState, "", currentUrl);
      }
    };
    const navigation = window.navigation;
    const navigate = (event: NavigateEvent) => {
      if (
        event.navigationType !== "traverse" ||
        !event.destination.sameDocument ||
        event.destination.url === currentUrl ||
        !event.cancelable
      )
        return;
      if (!window.confirm("You have unsaved changes. Leave without saving?"))
        event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    if (navigation) navigation.addEventListener("navigate", navigate);
    else window.addEventListener("popstate", popstate, true);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      navigation?.removeEventListener("navigate", navigate);
      window.removeEventListener("popstate", popstate, true);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);
}
