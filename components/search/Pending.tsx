import { useRouterState } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * The earlier results while a changed search loads (UX-072): they stay,
 * faded, and are marked busy for screen readers
 */
export function Pending({ children }: { children: ReactNode }) {
  const pending = useRouterState({
    select: (state) => state.status === "pending",
  })
  return (
    <div
      aria-busy={pending}
      className={cn("transition-opacity", pending && "opacity-50")}
    >
      {children}
    </div>
  )
}
