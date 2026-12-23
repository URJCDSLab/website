"use client";

import * as React from "react";

interface YearRangeSliderProps {
  minYear: number;
  maxYear: number;
  fromYear: number;
  toYear: number;
  onChange: (from: number, to: number) => void;
}

export function YearRangeSlider({
  minYear,
  maxYear,
  fromYear,
  toYear,
  onChange,
}: YearRangeSliderProps) {
  const span = Math.max(1, maxYear - minYear);
  const leftPercent = ((fromYear - minYear) / span) * 100;
  const rightPercent = ((toYear - minYear) / span) * 100;
  const isAllYears = fromYear === minYear && toYear === maxYear;

  const handleFromChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Math.min(Number(e.target.value), toYear);
    onChange(next, toYear);
  };

  const handleToChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Math.max(Number(e.target.value), fromYear);
    onChange(fromYear, next);
  };

  return (
    <div className="space-y-1 flex-grow lg:max-w-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="block text-[11px] font-semibold leading-none text-slate-500 dark:text-slate-400">
          Publication years
        </span>
        {!isAllYears && (
          <button
            type="button"
            onClick={() => onChange(minYear, maxYear)}
            className="text-[11px] font-semibold leading-none text-[#0086BA] dark:text-[#38bdf8] hover:underline cursor-pointer"
          >
            All years
          </button>
        )}
      </div>

      {/* Dual-thumb range slider with live start & end year labels */}
      <div className="h-7 flex items-center gap-2.5">
        <span className="text-xs font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200 select-none w-9 text-left">
          {fromYear}
        </span>

        <div className="relative flex-grow h-6 flex items-center">
          <div className="absolute inset-x-0 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700" />
          <div
            className="absolute h-1.5 rounded-full bg-[#0086BA] dark:bg-[#38bdf8]"
            style={{
              left: `${leftPercent}%`,
              width: `${Math.max(0, rightPercent - leftPercent)}%`,
            }}
          />

          <input
            type="range"
            min={minYear}
            max={maxYear}
            step={1}
            value={fromYear}
            onChange={handleFromChange}
            aria-label="Start publication year"
            style={{ zIndex: fromYear >= maxYear - 1 ? 4 : 3 }}
            className="dslab-range-input absolute inset-0 w-full h-full m-0"
          />

          <input
            type="range"
            min={minYear}
            max={maxYear}
            step={1}
            value={toYear}
            onChange={handleToChange}
            aria-label="End publication year"
            style={{ zIndex: 3 }}
            className="dslab-range-input absolute inset-0 w-full h-full m-0"
          />
        </div>

        <span className="text-xs font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200 select-none w-9 text-right">
          {toYear}
        </span>
      </div>
    </div>
  );
}
