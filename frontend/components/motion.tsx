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
  toggle: () => {},
});
export const useMotion = () => useContext(Motion);

const motionKey = "anvyrith-motion-v2";

export function MotionProvider({ children }: { children: ReactNode }) {
  // Motion is on until the visitor turns it off. That choice is remembered,
  // and the control stays on screen so it can always be reversed.
  const [gentle, setGentle] = useState(false);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem(motionKey) === "off") setPlaying(false);
    } catch {}
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => {
      setGentle(query.matches);
    };
    change();
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  return (
    <Motion.Provider
      value={{
        playing,
        gentle,
        toggle: () => {
          setPlaying(!playing);
          try {
            localStorage.setItem(motionKey, playing ? "off" : "on");
          } catch {}
        },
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
