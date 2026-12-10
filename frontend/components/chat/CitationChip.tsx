"use client";

interface CitationChipProps {
  index: number;
  onSelect: (index: number) => void;
}

export function CitationChip({ index, onSelect }: CitationChipProps) {
  return (
    <button
      type="button"
      aria-label={`Source ${index}`}
      onClick={() => onSelect(index)}
      className="mx-0.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-[6px] bg-[var(--accent-tint)] px-1.5 align-baseline text-[12px] font-semibold text-[var(--accent-ink)] transition-colors hover:bg-[var(--accent)] hover:text-white"
    >
      {index}
    </button>
  );
}
