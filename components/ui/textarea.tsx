import type * as React from "react"
import { useImperativeHandle } from "react"

import { cn } from "@/lib/utils"
import { useEarlyInput } from "@/src/hooks/useEarlyInput"

function Textarea({
  className,
  ref,
  ...props
}: React.ComponentProps<"textarea">) {
  const fieldRef = useEarlyInput<HTMLTextAreaElement>(props)
  useImperativeHandle(ref, () => fieldRef.current as HTMLTextAreaElement)
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive bg-field flex field-sizing-content min-h-16 w-full rounded-md border px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        className,
      )}
      {...props}
      ref={fieldRef}
    />
  )
}

export { Textarea }
