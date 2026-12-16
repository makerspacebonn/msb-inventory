import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import { EllipsisIcon } from "lucide-react"
import { type ReactNode, useId } from "react"
import { cn } from "@/lib/utils"

/** The "Mehr" button and its list of rare actions (UX-044, UX-076) */
export function MoreMenu({
  description,
  open,
  onOpenChange,
  buttonClassName = "h-12 w-12",
  children,
}: {
  /** For screen readers, e.g. "Weitere Aktionen für dieses Item" */
  description: string
  open: boolean
  onOpenChange: (open: boolean) => void
  buttonClassName?: string
  /** `MenuEntry`s */
  children: ReactNode
}) {
  return (
    <>
      <Button
        variant="outline"
        className={buttonClassName}
        aria-label="Mehr"
        onClick={() => onOpenChange(true)}
      >
        <EllipsisIcon />
      </Button>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mehr</DialogTitle>
            <DialogDescription className="sr-only">
              {description}
            </DialogDescription>
          </DialogHeader>
          <ul className="grid gap-2">{children}</ul>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** One action in "Mehr"; a blocked one says why below it */
export function MenuEntry({
  icon,
  destructive = false,
  blockedBecause,
  onClick,
  children,
}: {
  icon: ReactNode
  destructive?: boolean
  /** Shown, but can't be chosen now, and why (UX-076) */
  blockedBecause?: string | null
  onClick: () => void
  children: ReactNode
}) {
  const reasonId = useId()
  return (
    <li>
      <Button
        variant="outline"
        className={cn(
          "h-12 w-full justify-start",
          destructive && "text-destructive",
        )}
        disabled={Boolean(blockedBecause)}
        aria-describedby={blockedBecause ? reasonId : undefined}
        onClick={onClick}
      >
        {icon}
        {children}
      </Button>
      {blockedBecause && (
        <p id={reasonId} className="mt-1 px-1 text-sm text-muted-foreground">
          {blockedBecause}
        </p>
      )}
    </li>
  )
}
