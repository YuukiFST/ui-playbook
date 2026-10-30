import { useEffect, useState, type ComponentProps } from "react"

const FOCUS_RING = "outline-offset-2 focus-visible:outline-2 focus-visible:outline-blue-600"

const buttonTones = {
  primary: "bg-zinc-900 text-white hover:bg-zinc-800",
  secondary: "bg-white text-zinc-900 shadow-[0_0_0_1px_var(--color-zinc-200)] hover:bg-zinc-50",
}

type ButtonProps = ComponentProps<"button"> & { tone?: keyof typeof buttonTones }

export function Button({ tone = "secondary", className = "", ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-colors ${buttonTones[tone]} ${FOCUS_RING} ${className}`}
      {...props}
    />
  )
}

type ToggleOption<T extends string> = { value: T; label: string }

/** A row of mutually exclusive buttons; `aria-pressed` marks the chosen one. */
export function ToggleRow<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: ToggleOption<T>[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg bg-zinc-100 p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`h-8 rounded-md px-3 text-sm font-medium text-zinc-600 hover:text-zinc-900 aria-pressed:bg-white aria-pressed:text-zinc-900 aria-pressed:shadow-sm ${FOCUS_RING}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

type CopyState = "idle" | "copied" | "failed"

const copyLabels: Record<Exclude<CopyState, "idle">, string> = { copied: "Copiado", failed: "Não foi possível copiar" }

export function CopyButton({ text, label, tone }: { text: string; label: string; tone?: ButtonProps["tone"] }) {
  const [state, setState] = useState<CopyState>("idle")

  useEffect(() => {
    if (state === "idle") return
    const timer = setTimeout(() => setState("idle"), 2000)
    return () => clearTimeout(timer)
  }, [state])

  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setState("copied"),
      () => setState("failed"),
    )

  return (
    <>
      <Button tone={tone} onClick={copy}>
        {state === "idle" ? label : copyLabels[state]}
      </Button>
      <span role="status" className="sr-only">
        {state === "idle" ? "" : copyLabels[state]}
      </span>
    </>
  )
}
