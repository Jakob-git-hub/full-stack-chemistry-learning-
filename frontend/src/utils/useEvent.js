import { useCallback, useLayoutEffect, useRef } from "react";

/** Handler, der immer den neuesten Stand sieht, aber nie seine Identität wechselt. */
export default function useEvent(handler) {
  const latest = useRef(handler);
  useLayoutEffect(() => {
    latest.current = handler;
  });
  return useCallback((...args) => latest.current?.(...args), []);
}
