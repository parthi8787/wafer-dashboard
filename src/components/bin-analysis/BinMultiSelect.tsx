'use client'

import { useEffect, useRef, useState } from 'react'

type BinOpt = { bin: number; count: number }

export function BinMultiSelect({
  options,
  selected,
  onChange,
}: {
  options: BinOpt[]
  selected: number[]
  onChange: (next: number[]) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const label =
    selected.length === 0
      ? 'Top fails (auto)'
      : selected.length === 1
        ? `Bin ${selected[0]}`
        : `${selected.length} bins`

  function toggle(bin: number) {
    if (selected.includes(bin)) {
      onChange(selected.filter((x) => x !== bin))
    } else {
      onChange([...selected, bin].sort((a, b) => a - b))
    }
  }

  function clear() {
    onChange([])
  }

  return (
    <div className="lot-multi probe-field" ref={rootRef}>
      <span>Fallout bins</span>
      <button
        type="button"
        className="lot-multi-trigger"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        {label}
        <span className="lot-multi-caret">▾</span>
      </button>
      {open && (
        <div className="lot-multi-menu">
          <label className="lot-multi-item lot-multi-all">
            <input
              type="checkbox"
              checked={selected.length === 0}
              onChange={clear}
            />
            <span>Top fails (auto)</span>
          </label>
          <div className="lot-multi-list">
            {options.map((b) => (
              <label key={b.bin} className="lot-multi-item">
                <input
                  type="checkbox"
                  checked={selected.includes(b.bin)}
                  onChange={() => toggle(b.bin)}
                />
                <span>
                  Bin {b.bin}
                  <span className="muted" style={{ marginLeft: 6 }}>
                    {b.count.toLocaleString()}
                  </span>
                </span>
              </label>
            ))}
            {!options.length && (
              <div className="lot-multi-item muted">No fail bins</div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
