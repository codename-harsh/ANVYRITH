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

export function MotionProvider({ children }: { children: ReactNode }) {
  // Pause is scoped to this visit, including client-side navigation.
  // Older releases stored "off" indefinitely and could strand the hero on its poster.
  const [gentle, setGentle] = useState(false);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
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
        toggle: () => setPlaying((value) => !value),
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
