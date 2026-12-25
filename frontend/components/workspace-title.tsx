import type { ReactNode } from "react";
import { Optics } from "./optics";
import { Search, X } from "lucide-react";

const sections = {
  Studio: ["01", "Document research"],
  Library: ["02", "Document collection"],
  Discover: ["03", "Academic search"],
  History: ["04", "Research archive"],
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
  const [index, label] = sections[section];
  return (
    <div className="workspace-title" data-section={section}>
      <div
        className="workspace-lens"
        aria-hidden="true"
        style={
          {
            "--poster": "url(/glass-" + Number(index) + ".webp)",
            "--poster-dusk": "url(/glass-" + Number(index) + "-dusk.webp)",
          } as React.CSSProperties
        }
      >
        <Optics section={Number(index)} />
      </div>
      <div>
        <div className="section-index">
          <span>{index}</span>
          {label}
        </div>
        <h1>
          {upload ? "Upload" : section}
          <span aria-hidden="true">.</span>
        </h1>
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
