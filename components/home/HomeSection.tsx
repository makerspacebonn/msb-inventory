import { createLink } from "@tanstack/react-router"
import { type ComponentProps, forwardRef, type ReactNode } from "react"
import { cn } from "@/lib/utils"

/** A section of the home page: heading, a link to more, content (UX-058) */
export function HomeSection({
  id,
  title,
  more,
  className,
  children,
}: {
  id: string
  title: string
  more?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className={cn("grid gap-3", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {more}
      </div>
      {children}
    </section>
  )
}

/** A text link to a fuller page, large enough to tap; typed like `Link` */
export const MoreLink = createLink(
  forwardRef<HTMLAnchorElement, ComponentProps<"a">>((props, ref) => (
    <a
      ref={ref}
      {...props}
      className="touch-area inline-flex min-h-11 items-center text-sm font-medium text-brand-text underline-offset-4 hover:underline"
    />
  )),
)
