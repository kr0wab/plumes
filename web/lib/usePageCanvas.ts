import { useEffect } from "react";
import { useThemeColor } from "./useThemeColor";

/**
 * Sets both `--page-canvas` CSS variable and `<meta name="theme-color">` to
 * the given colour on mount, restoring the previous value on unmount.
 * Pass null to skip (useful for conditional flows).
 */
export function usePageCanvas(color: string | null) {
  useThemeColor(color);
  useEffect(() => {
    if (!color) return;
    const root = document.documentElement;
    const previous = root.style.getPropertyValue("--page-canvas");
    root.style.setProperty("--page-canvas", color);
    return () => {
      if (previous) root.style.setProperty("--page-canvas", previous);
      else root.style.removeProperty("--page-canvas");
    };
  }, [color]);
}
