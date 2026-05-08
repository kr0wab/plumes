"use client";

import { useCallback, useEffect, useState } from "react";

const KEY = "plumes_dev_mode";

export function useDevMode(): [boolean, (v: boolean) => void] {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    setEnabled(localStorage.getItem(KEY) === "1");
  }, []);

  const set = useCallback((v: boolean) => {
    setEnabled(v);
    if (v) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  }, []);

  return [enabled, set];
}
