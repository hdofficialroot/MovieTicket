import { useCallback, useEffect, useState } from "react";

import { api } from "./api";

type State<T> = { data: null | T; error: null | string; path: string };

/** Loads `path` and reloads on demand. A slow response for an old path is dropped. */
export function useApi<T>(path: string) {
  const [state, setState] = useState<State<T>>({ data: null, error: null, path });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;

    api<T>(path).then(
      data => current && setState({ data, error: null, path }),
      (cause: Error) =>
        // Keep what is already on screen if a refresh fails.
        current && setState(previous => ({
          data: previous.path === path ? previous.data : null,
          error: cause.message,
          path,
        })),
    );

    return () => {
      current = false;
    };
  }, [path, version]);

  const reload = useCallback(() => setVersion(value => value + 1), []);
  const fresh = state.path === path;

  return { data: fresh ? state.data : null, error: fresh ? state.error : null, reload };
}
