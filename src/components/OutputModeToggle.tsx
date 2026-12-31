import React from "react";
import { OUTPUT_MODES, type OutputMode } from "../lib/site-output";

export function OutputModeToggle({ value, onChange, disabled = false }: { value: OutputMode; onChange: (value: OutputMode) => void; disabled?: boolean }) {
  return (
    <div className="output-mode-toggle" role="tablist" aria-label="Çıktı türü">
      {OUTPUT_MODES.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={value === item.id}
          disabled={disabled}
          className={value === item.id ? "is-active" : ""}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
