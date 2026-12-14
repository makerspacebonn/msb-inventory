import { ItemRowLink } from "@components/item/ItemRowLink"
import { QrScanner } from "@components/lending/QrScanner"
import { Button } from "@components/ui/button"
import { useSaveAndReload } from "@components/useSaveAndReload"
import type { Item } from "@server/app/types"
import { useNavigate } from "@tanstack/react-router"
import { Undo2Icon, XIcon } from "lucide-react"
import { type ReactNode, useState } from "react"
import { fetchItem } from "@/src/actions/itemActions"
import { type ScanOutcome, scanOutcome } from "@/src/lib/scanReturn"

type Scanned = {
  item: Pick<Item, "id" | "name" | "imagePath">
  startedAt: Date
}

/** The words that differ between giving back and taking back */
export type ScanTexts = {
  intro: string
  /** An item none of the lendings has */
  notLent: (name: string) => string
  /** An item announced, not picked up yet */
  announced: (name: string) => string
  /** The step, e.g. "zurückgeben" */
  verb: string
  /** Once it's done, e.g. "zurückgegeben" */
  done: string
}

type Notice = { text: string; warn: boolean }

/** What to say about a scan; none for a label seen before */
async function noticeOf<T extends Scanned>(
  outcome: ScanOutcome<T>,
  texts: ScanTexts,
): Promise<Notice | null> {
  switch (outcome.kind) {
    case "collected":
      return { text: `${outcome.lending.item.name} kommt mit.`, warn: false }
    case "again":
      return null
    case "announced":
      return { text: texts.announced(outcome.name), warn: true }
    case "notMine": {
      const item = await fetchItem({ data: outcome.itemId }).catch(() => null)
      return {
        text: item
          ? texts.notLent(item.name)
          : "Dieses Etikett kennt das Inventar nicht.",
        warn: true,
      }
    }
    case "noLabel":
      return { text: "Das ist kein Etikett aus dem Inventar.", warn: true }
    default:
      return outcome satisfies never
  }
}

/**
 * Items scanned one after the other with the camera, collected and then
 * given back together (LEND-011); a wrong scan can be taken out
 */
export function ScanReturn<T extends Scanned>({
  lendings,
  texts,
  detail,
  giveBack,
  back,
}: {
  /** The lendings that may end: a member's own, or all */
  lendings: T[]
  texts: ScanTexts
  /** More about a collected one, e.g. who has it */
  detail?: (lending: T) => ReactNode
  giveBack: (itemIds: number[]) => Promise<unknown>
  /** Where to go afterwards */
  back: "/lendings" | "/lendings/all"
}) {
  const [collected, setCollected] = useState<T[]>([])
  const [notice, setNotice] = useState<Notice | null>(null)
  const { saving, save } = useSaveAndReload()
  const navigate = useNavigate()
  const count = collected.length
  const only = count === 1 ? collected[0] : undefined

  const onScan = async (text: string) => {
    const outcome = scanOutcome(
      text,
      lendings,
      collected.map(({ item }) => item.id),
      new Date(),
    )
    if (outcome.kind === "collected") {
      setCollected((all) => [...all, outcome.lending])
    }
    const next = await noticeOf(outcome, texts)
    if (next) setNotice(next)
  }

  const submit = async () => {
    const done = await save(
      () => giveBack(collected.map(({ item }) => item.id)),
      count === 1 ? `Danke, ${texts.done}` : `Danke, ${count} ${texts.done}`,
    )
    if (done) navigate({ to: back })
  }

  return (
    <>
      <p>{texts.intro}</p>
      <QrScanner onScan={onScan} />
      <p
        aria-live="polite"
        className={`min-h-6 font-medium wrap-anywhere ${notice?.warn ? "text-warning" : ""}`}
      >
        {notice?.text}
      </p>
      {count > 0 && (
        <section aria-label="Kommt zurück" className="grid gap-2">
          <h2 className="text-lg font-semibold">Kommt zurück: {count}</h2>
          <ul className="grid gap-2">
            {collected.map((lending) => (
              <li
                key={lending.item.id}
                className="flex items-center gap-1 rounded-xl border bg-card pr-2"
              >
                <ItemRowLink item={lending.item} className="p-2">
                  {detail?.(lending)}
                </ItemRowLink>
                <Button
                  variant="outline"
                  className="h-11 min-w-11 shrink-0"
                  aria-label={`${lending.item.name} herausnehmen`}
                  onClick={() =>
                    setCollected((all) =>
                      all.filter(({ item }) => item.id !== lending.item.id),
                    )
                  }
                >
                  <XIcon />
                </Button>
              </li>
            ))}
          </ul>
          <Button
            className="h-auto min-h-11 whitespace-normal wrap-anywhere"
            disabled={saving}
            onClick={submit}
          >
            <Undo2Icon />
            {only
              ? `${only.item.name} ${texts.verb}`
              : `Alle ${count} ${texts.verb}`}
          </Button>
        </section>
      )}
    </>
  )
}
