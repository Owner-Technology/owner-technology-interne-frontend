import { useEffect, useState } from "react";

// Le mode sombre est porté par `body.dark-mode` (posé par la vue CEO ou par le menu) : on le suit, sans le poser.
export function useBodyDark() {
  const read = () => typeof document !== "undefined" && document.body.classList.contains("dark-mode");
  const [dark, setDark] = useState(read);
  useEffect(() => {
    const sync = () => setDark(read());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return dark;
}
