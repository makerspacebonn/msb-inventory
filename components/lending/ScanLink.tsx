import { Button } from "@components/ui/button"
import { Link } from "@tanstack/react-router"
import { ScanLineIcon } from "lucide-react"
import type { ReactNode } from "react"

/** To the scanner that gives several items back at once (LEND-011) */
export function ScanLink({
  to,
  children,
}: {
  to: "/lendings/scan" | "/lendings/all/scan"
  children: ReactNode
}) {
  return (
    <Button asChild variant="outline" className="h-11 justify-self-start">
      <Link to={to}>
        <ScanLineIcon />
        {children}
      </Link>
    </Button>
  )
}
