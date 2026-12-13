import { Button } from "@components/ui/button"
import { useSaveAndReload } from "@components/useSaveAndReload"
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { useId, useState } from "react"
import {
  createSynonymGroup,
  deleteSynonymGroup,
  updateSynonymGroup,
} from "@/src/actions/synonymActions"
import type { SearchSynonym } from "@/src/app/types"

// Words that mean the same in a search (UX-062), kept by admins on the
// settings page

const inputClass =
  "h-11 min-w-0 flex-1 basis-48 rounded-md border border-input bg-background px-3 text-base"

export function SynonymGroups({ groups }: { groups: SearchSynonym[] }) {
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        Wörter, die dasselbe meinen. Wer nach einem davon sucht, findet auch
        Items, die nur ein anderes verwenden; Items mit dem gesuchten Wort
        kommen zuerst. So braucht kein Item ein Schlagwort nur für einen anderen
        Namen.
      </p>
      {groups.length === 0 ? (
        <p className="text-muted-foreground">Noch keine Synonyme.</p>
      ) : (
        <ul aria-label="Synonymgruppen" className="divide-y rounded-md border">
          {groups.map((group) => (
            <SynonymRow key={group.id} group={group} />
          ))}
        </ul>
      )}
      <NewSynonymGroup />
    </div>
  )
}

function NewSynonymGroup() {
  const inputId = useId()
  const { saving, save } = useSaveAndReload()
  const [words, setWords] = useState("")
  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const done = await save(
      () => createSynonymGroup({ data: { words } }),
      "Synonyme gespeichert",
      "Die Synonyme konnten nicht gespeichert werden.",
    )
    if (done) setWords("")
  }
  return (
    <form onSubmit={add} className="grid gap-1">
      <label htmlFor={inputId} className="font-medium">
        Neue Gruppe
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={inputId}
          required
          placeholder="Schieblehre, Messschieber"
          value={words}
          onChange={(e) => setWords(e.target.value)}
          className={inputClass}
        />
        <Button type="submit" className="h-11" disabled={saving}>
          <PlusIcon aria-hidden="true" />
          Hinzufügen
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Mindestens zwei Wörter, durch Komma getrennt.
      </p>
    </form>
  )
}

function SynonymRow({ group }: { group: SearchSynonym }) {
  const inputId = useId()
  const { saving, save } = useSaveAndReload()
  const shown = group.words.join(", ")
  const [editing, setEditing] = useState(false)
  const [words, setWords] = useState(shown)

  const change = async (e: React.FormEvent) => {
    e.preventDefault()
    const done = await save(
      () => updateSynonymGroup({ data: { id: group.id, words } }),
      "Synonyme gespeichert",
      "Die Synonyme konnten nicht gespeichert werden.",
    )
    if (done) setEditing(false)
  }
  const remove = () =>
    save(
      () => deleteSynonymGroup({ data: { id: group.id } }),
      "Synonyme gelöscht",
      "Die Synonyme konnten nicht gelöscht werden.",
    )

  if (editing) {
    return (
      <li className="px-3 py-2">
        <form onSubmit={change} className="grid gap-1">
          <label htmlFor={inputId} className="sr-only">
            Wörter
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id={inputId}
              required
              value={words}
              onChange={(e) => setWords(e.target.value)}
              className={inputClass}
            />
            <Button type="submit" className="h-11" disabled={saving}>
              Speichern
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11"
              onClick={() => {
                setWords(shown)
                setEditing(false)
              }}
            >
              Abbrechen
            </Button>
          </div>
        </form>
      </li>
    )
  }

  return (
    <li className="flex items-center gap-1 py-1 pl-3 pr-1">
      <span className="min-w-0 flex-1 wrap-anywhere">{shown}</span>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`${shown} ändern`}
        title="Ändern"
        onClick={() => setEditing(true)}
      >
        <PencilIcon aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`${shown} löschen`}
        title="Löschen"
        disabled={saving}
        onClick={remove}
      >
        <Trash2Icon aria-hidden="true" />
      </Button>
    </li>
  )
}
