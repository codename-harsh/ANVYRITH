"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Pause, Play } from "lucide-react";

const Motion = createContext({
  playing: true,
  gentle: false,
  explicitlyPlaying: false,
  toggle: () => {},
});
export const useMotion = () => useContext(Motion);

export function MotionProvider({ children }: { children: ReactNode }) {
  const [playing, setPlaying] = useState(true);
  const [gentle, setGentle] = useState(false);
  const [explicitlyPlaying, optIn] = useState(false);
  const [allowTrail, setAllowTrail] = useState(false);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    // Honor reduced motion on load. Play can enable the artwork for this visit.
    const change = () => {
      setGentle(query.matches);
      setAllowTrail(false);
      optIn(false);
    };
    change();
    try {
      setAllowTrail(localStorage.getItem("anvyrith-motion") === "trail");
      setPlaying(localStorage.getItem("anvyrith-motion") !== "off");
    } catch {
      /* Private browsing may restrict storage. */
    }
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  function toggle() {
    const next = !playing || (gentle && !allowTrail);
    optIn(next && gentle);
    setAllowTrail(next);
    setPlaying(next);
    try {
      localStorage.setItem(
        "anvyrith-motion",
        next ? (gentle ? "trail" : "on") : "off",
      );
    } catch {
      /* Session only. */
    }
  }
  return (
    <Motion.Provider
      value={{
        playing: playing && (!gentle || allowTrail),
        gentle,
        explicitlyPlaying,
        toggle,
      }}
    >
      {children}
    </Motion.Provider>
  );
}

export function MotionButton({ label = false }: { label?: boolean }) {
  const { playing, toggle } = useMotion();
  const title = playing
    ? "Pause background animations"
    : "Play background animations";
  return (
    <button
      className="motion-av"
      onClick={toggle}
      aria-label={title}
      title={title}
    >
      {playing ? <Pause size={14} /> : <Play size={14} />}
      {label && <span>{playing ? "Pause artwork" : "Resume artwork"}</span>}
    </button>
  );
}
