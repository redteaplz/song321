"use client";

interface YearPickerProps {
  value: number;
  onChange: (year: number) => void;
  minYear?: number;
  maxYear?: number;
  disabled?: boolean;
}

const DECADE_PRESETS = [
  { label: "90s", year: 1995 },
  { label: "00s", year: 2005 },
  { label: "10s", year: 2015 },
  { label: "20s", year: 2022 },
];

/**
 * 年份欄位元件：年代快選按鈕（90s / 00s / 10s / 20s）+ 滑桿（Slider）+ 數字微調輸入。
 */
export function YearPicker({
  value,
  onChange,
  minYear = 1980,
  maxYear = new Date().getFullYear(),
  disabled = false,
}: YearPickerProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium text-zinc-300">發行年份</label>
        <div className="flex items-center gap-1.5">
          {DECADE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={disabled}
              onClick={() => onChange(preset.year)}
              className="rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:border-indigo-500 hover:bg-indigo-600/20 disabled:opacity-50"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-4">
        <input
          type="range"
          min={minYear}
          max={maxYear}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          className="h-2 flex-1 cursor-pointer accent-indigo-500 disabled:opacity-50"
        />
        <input
          type="number"
          min={minYear}
          max={maxYear}
          value={value}
          disabled={disabled}
          onChange={(e) => {
            const num = Number(e.target.value);
            if (!Number.isNaN(num)) onChange(num);
          }}
          className="w-24 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-center text-sm font-semibold text-white outline-none focus:border-indigo-500 disabled:opacity-50"
        />
      </div>
    </div>
  );
}
