import { LendingActionButton } from "@components/lending/LendingActionButton"
import { Undo2Icon, XIcon } from "lucide-react"
import { cancelTogether, returnTogether } from "@/src/actions/lendingActions"

/**
 * Gives back or calls off everything lent together in one step (LEND-008).
 * A group starts at one time, so it is either under way or announced
 */
export function EndTogetherButton({
  together,
  announced,
  takeBack = false,
}: {
  together: string
  announced: boolean
  /** A lending admin takes back someone else's items */
  takeBack?: boolean
}) {
  const data = { together }
  return announced ? (
    <LendingActionButton
      run={() => cancelTogether({ data })}
      done="Abgesagt"
      icon={<XIcon />}
      className="h-11"
    >
      Alle absagen
    </LendingActionButton>
  ) : (
    <LendingActionButton
      run={() => returnTogether({ data })}
      done={takeBack ? "Zurückgenommen" : "Danke, zurückgegeben"}
      icon={<Undo2Icon />}
      className="h-11"
    >
      {takeBack ? "Alle zurückgenommen" : "Alle zurückgeben"}
    </LendingActionButton>
  )
}
