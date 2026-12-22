"use client";

import { useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Folder01Icon,
  Book02Icon,
  Chat01Icon,
  CloudUploadIcon,
  Note01Icon,
  Clock01Icon,
} from "@hugeicons/core-free-icons";
import {
  ArrowUpRight,
  BookOpenText,
  Network,
  ListChecks,
  Layers3,
} from "lucide-react";
import MagicBento from "./react-bits/MagicBento";
import GlassIcons from "./react-bits/GlassIcons";
import { useMotion } from "./motion";
import "./study-shortcuts.css";

const links = (
  [
    [Folder01Icon, "blue", "Library", "/docs"],
    [Book02Icon, "purple", "Discover", "/discover"],
    [Chat01Icon, "red", "Studio", "/chat"],
    [CloudUploadIcon, "indigo", "Upload", "/upload"],
    [Note01Icon, "orange", "Notes", "/chat?tool=notes"],
    [Clock01Icon, "green", "History", "/history"],
  ] as const
).map(([icon, color, label, href]) => ({
  icon: <HugeiconsIcon icon={icon} />,
  color,
  label,
  href,
}));

function DeskIcons({ paused }: { paused: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(400);
  useEffect(() => {
    const size = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    size.observe(ref.current!);
    return () => size.disconnect();
  }, []);
  const scale = Math.min(1, Math.max(0.5, (width - 24) / 378));
  return (
    <div className="desk-icons" ref={ref}>
      <GlassIcons
        items={links}
        size={Math.floor(82 * scale)}
        gap={Math.floor(66 * scale)}
        columns={3}
        roundness={0.6}
        refraction={0.8}
        bevel={0.6}
        dispersion={0}
        frost={0.2}
        shine={0.85}
        tint="#dfdfdf"
        tintOpacity={0.2}
        iconColor="#ffffff"
        plate="tilt"
        tilt={30}
        spread={0.5}
        hover={paused ? "none" : "press"}
        parallax={paused ? 0 : 1}
        labels="hover"
        intro={!paused}
        theme="dark"
        paused={paused}
      />
    </div>
  );
}

function shortcut(
  title: string,
  description: string,
  href: string,
  Icon: typeof Network,
  color: string,
) {
  return {
    title,
    description,
    href,
    visual: (
      <div className={"desk-art " + color}>
        <span>
          <Icon size={33} strokeWidth={1.5} />
        </span>
        <ArrowUpRight size={18} />
      </div>
    ),
  };
}

export default function StudyShortcuts() {
  const { playing, gentle } = useMotion();
  const paused = !playing || gentle;
  const items = [
    shortcut(
      "Ask a sample PDF",
      "Check an answer against the original page.",
      "#preview",
      BookOpenText,
      "mint",
    ),
    { colSpan: 2, rowSpan: 2, content: <DeskIcons paused={paused} /> },
    shortcut(
      "Concept map",
      "See how the main ideas in a paper connect.",
      "/chat?tool=map",
      Network,
      "lilac",
    ),
    shortcut(
      "Quick quiz",
      "Test yourself on the sample paper.",
      "#quiz",
      ListChecks,
      "amber",
    ),
    shortcut(
      "Spaced review",
      "Revisit the cards due for your next study session.",
      "/chat?tool=revision",
      Layers3,
      "sky",
    ),
  ];
  return (
    <MagicBento
      key={String(paused)}
      items={items}
      columns={4}
      rowHeight={200}
      gap={12}
      radius={20}
      enableBorderGlow
      enableSpotlight
      spotlightRadius={300}
      glowColor="#71ffe1"
      clickEffect
      enableStars={false}
      particleCount={24}
      enableTilt={false}
      enableMagnetism={false}
      textAutoHide
      intro
      disableAnimations={paused}
    />
  );
}
