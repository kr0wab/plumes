/**
 * Subscribe function for useSyncExternalStore when reading a browser-only
 * value that doesn't change while the page is open (location, feature
 * support). Lets a component read it after hydration without an effect.
 */
export function noopSubscribe(): () => void {
  return () => {};
}
