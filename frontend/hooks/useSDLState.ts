"use client";

import { useCallback, useEffect, useState } from "react";
import { useWebSocket } from "@/hooks/useWebSocket";
import { sdlApi } from "@/lib/sdl";
import type { SDLState } from "@/lib/sdl";

export function useSDLState() {
  const [state, setState] = useState<SDLState | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const next = await sdlApi.getState();
      setState(next);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to reach the SDL server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useWebSocket(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => void refresh(), 1000);
    return () => window.clearInterval(id);
  }, [refresh]);

  return { state, error, loading, refresh };
}
