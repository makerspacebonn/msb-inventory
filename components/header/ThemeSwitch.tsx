import { Button } from "@components/ui/button"
import { ButtonGroup } from "@components/ui/button-group"
import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react"
import { useThemeChoice } from "@/src/hooks/useThemeChoice"
import type { ThemeChoice } from "@/src/lib/theme"

const OPTIONS: { choice: ThemeChoice; label: string; icon: typeof SunIcon }[] =
  [
    { choice: "system", label: "Auto", icon: MonitorIcon },
    { choice: "light", label: "Hell", icon: SunIcon },
    { choice: "dark", label: "Dunkel", icon: MoonIcon },
  ]

// Light, dark, or as set on the device ("Auto"); remembered on this device
export function ThemeSwitch() {
  const [current, setChoice] = useThemeChoice()
  return (
    <div className="flex flex-col gap-2">
      <span id="theme-switch-label" className="text-sm text-muted-foreground">
        Darstellung
      </span>
      <ButtonGroup aria-labelledby="theme-switch-label">
        {OPTIONS.map(({ choice, label, icon: Icon }) => (
          <Button
            key={choice}
            variant={choice === current ? "default" : "outline"}
            size="sm"
            aria-pressed={choice === current}
            title={
              choice === "system" ? "Wie auf dem Gerät eingestellt" : undefined
            }
            onClick={() => setChoice(choice)}
          >
            <Icon aria-hidden />
            {label}
          </Button>
        ))}
      </ButtonGroup>
    </div>
  )
}
