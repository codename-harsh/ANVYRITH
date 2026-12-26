import type { ReactNode } from "react";
import { Search, X } from "lucide-react";

const sections = {
  Studio: ["01", "Document research", 3],
  Library: ["02", "Document collection", 0],
  Discover: ["03", "Academic search", 2],
  History: ["04", "Research archive", 4],
};
type Section = keyof typeof sections;

export function WorkspaceTitle({
  section,
  children,
  upload = false,
}: {
  section: Section;
  children: ReactNode;
  upload?: boolean;
}) {
  const [index, label, still] = sections[section];
  return (
    <div className="workspace-title" data-section={section}>
      {/* Stills from the landing film: same paper, no WebGL on working pages. */}
      <picture className="title-art">
        <source
          media="(max-width: 760px)"
          srcSet={"/pile-" + still + "-tall.webp"}
        />
        <img src={"/pile-" + still + ".webp"} alt="" />
      </picture>
      <div>
        <div className="section-index">
          <span>{index}</span>
          {label}
        </div>
        <h1>{upload ? "Upload" : section}</h1>
        <p>{children}</p>
      </div>
    </div>
  );
}

export function FindInWorkspace({
  value,
  change,
  placeholder,
}: {
  value: string;
  change: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="index-filter">
      <Search size={18} aria-hidden />
      <input
        aria-keyshortcuts="/"
        aria-label={placeholder}
        value={value}
        onChange={(e) => change(e.target.value)}
        placeholder={placeholder}
      />
      {!value && (
        <kbd className="jump-hint" title="Press / to focus">
          /
        </kbd>
      )}
      {value && (
        <button
          className="icon"
          aria-label="Clear filter"
          onClick={() => change("")}
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
