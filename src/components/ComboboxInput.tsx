"use client";

import { useMemo, useState } from "react";

interface ComboboxInputProps {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  disabled?: boolean;
}

/**
 * 可自由輸入 + 自動補全下拉選單（Combobox）。
 * 玩家可直接點選下拉建議，也可自由輸入任意文字交由後端模糊比對。
 */
export function ComboboxInput({
  label,
  placeholder,
  value,
  onChange,
  options,
  disabled = false,
}: ComboboxInputProps) {
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return options.slice(0, 8);
    return options.filter((item) => item.toLowerCase().includes(q)).slice(0, 8);
  }, [options, value]);

  return (
    <div className="relative">
      <label className="mb-1.5 block text-sm font-medium text-zinc-300">
        {label}
      </label>
      <input
        type="text"
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 disabled:opacity-50"
      />
      {open && filtered.length > 0 && !disabled && (
        <ul className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-zinc-700 bg-zinc-900 py-1 shadow-xl">
          {filtered.map((item) => (
            <li key={item}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(item);
                  setOpen(false);
                }}
                className="w-full px-3.5 py-2 text-left text-sm text-zinc-200 transition hover:bg-indigo-600/30 hover:text-white"
              >
                {item}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
