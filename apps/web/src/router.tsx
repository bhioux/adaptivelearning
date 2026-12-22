import { useEffect, useState } from "react";

/** Minimal hash router — avoids an extra dependency for Phase 2. */
export function useRoute(): [string, (to: string) => void] {
  const [route, setRoute] = useState(() => normalize(window.location.hash));

  useEffect(() => {
    const onChange = () => setRoute(normalize(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  const navigate = (to: string) => {
    window.location.hash = to;
  };

  return [route, navigate];
}

function normalize(hash: string): string {
  const path = hash.replace(/^#/, "");
  return path.startsWith("/") ? path : "/";
}

export function navigateTo(to: string): void {
  window.location.hash = to;
}