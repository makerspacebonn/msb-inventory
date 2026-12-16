import { Button } from "@components/ui/button"
import { Link, useLocation } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { returnTo } from "@/src/lib/loginReturn"

/** Kept at the bottom of the screen while scrolling (UX-044, UX-076) */
export function ActionBarFrame({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        "sticky bottom-0 z-10 -mx-4 mt-auto flex items-center gap-2 border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-6px_16px_rgb(0_0_0/0.06)]",
        className,
      )}
    >
      {children}
    </div>
  )
}

/** Visitors can't act; they learn that logging in lets them (UX-047) */
export function VisitorBar({
  children,
  className,
}: {
  /** What logging in would let them do here */
  children: ReactNode
  className?: string
}) {
  const { href } = useLocation()
  return (
    <ActionBarFrame className={className}>
      <p className="min-w-0 flex-1 text-sm">{children}</p>
      <Button asChild variant="outline" className="h-11">
        <Link to="/login" search={returnTo(href)}>
          Anmelden
        </Link>
      </Button>
    </ActionBarFrame>
  )
}
