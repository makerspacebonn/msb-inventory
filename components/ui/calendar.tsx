import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import type { ComponentProps } from "react"
import { DayPicker } from "react-day-picker"
import { de } from "react-day-picker/locale"
import { cn } from "@/lib/utils"

/**
 * A month calendar (react-day-picker) in German, styled like the app. Days
 * that can't be chosen are greyed out and can't be selected
 */
export function Calendar({
  className,
  classNames,
  ...props
}: ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      locale={de}
      className={cn("w-fit", className)}
      classNames={{
        months: "relative",
        month: "grid gap-2",
        month_caption: "flex h-11 items-center justify-center",
        caption_label: "font-semibold",
        nav: "absolute inset-x-0 top-0 flex justify-between",
        button_previous:
          "grid size-11 place-items-center rounded-md hover:bg-muted aria-disabled:opacity-30",
        button_next:
          "grid size-11 place-items-center rounded-md hover:bg-muted aria-disabled:opacity-30",
        weekdays: "flex",
        weekday: "w-11 text-center text-xs font-normal text-muted-foreground",
        week: "flex",
        day: "size-11 p-0 text-center",
        day_button:
          "size-11 rounded-md hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:hover:bg-transparent",
        selected:
          "[&>button]:bg-brand [&>button]:font-bold [&>button]:text-brand-foreground",
        // A period: its first and last day keep their colour, also under a
        // finger; the days between are tinted
        range_start: "[&>button]:bg-brand! [&>button]:text-brand-foreground!",
        range_end: "[&>button]:bg-brand! [&>button]:text-brand-foreground!",
        range_middle:
          "[&>button]:bg-brand/20! [&>button]:font-normal! [&>button]:text-foreground!",
        today: "[&>button]:underline [&>button]:underline-offset-4",
        disabled: "text-muted-foreground opacity-40",
        outside: "text-muted-foreground",
        hidden: "invisible",
        ...classNames,
      }}
      components={{ Chevron }}
      {...props}
    />
  )
}

function Chevron({ orientation }: { orientation?: string }) {
  return orientation === "left" ? (
    <ChevronLeftIcon className="size-5" />
  ) : (
    <ChevronRightIcon className="size-5" />
  )
}
