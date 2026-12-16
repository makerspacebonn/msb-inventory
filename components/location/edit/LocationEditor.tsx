import { ActionBarFrame } from "@components/ActionBar"
import { ConfirmDialog } from "@components/ConfirmDialog"
import { MyCropper } from "@components/form/MyCropper"
import { ReplaceImageSteps } from "@components/location/ReplaceImageSteps"
import { Button } from "@components/ui/button"
import type { Location } from "@server/app/types"
import { hasImage } from "@server/app/types"
import { useBlocker, useNavigate } from "@tanstack/react-router"
import { ChevronLeftIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { createLocation, updateLocation } from "@/src/actions/locationActions"
import { useStepHistory } from "@/src/hooks/useStepHistory"
import { hasChanges, type LocationDraft } from "@/src/lib/locationDraft"
import type { ReviewSource } from "@/src/lib/markerReview"
import type { MarkerUpdate } from "@/src/lib/markerUpdates"
import { showError } from "@/src/lib/showError"
import {
  DescriptionField,
  EditorForm,
  NameField,
  PhotoSection,
  PlacementSection,
} from "./LocationFormParts"
import { PickParentStep } from "./PickParentStep"
import { PlaceMarkerStep } from "./PlaceMarkerStep"
import { type MoveStep, markerTarget, useMoveLocation } from "./useMoveLocation"

/** What the page works on: a place to edit, or a new one in a parent */
export type EditorSubject =
  | {
      kind: "edit"
      location: Location
      /** root → the location itself */
      locationPath: Location[]
      /** Markers on its photo, which a new photo has to carry over */
      markers: ReviewSource[]
    }
  | { kind: "create"; parentPath: Location[] }

type EditorStep = MoveStep | { step: "photo" }

/** A new photo, with where the markers go on it when there were some */
type NewImage = { data: string; markers?: MarkerUpdate[] }

/**
 * Editing or creating a place on one page (UX-080): name, description,
 * photo and where it is, saved together. Each step (choosing the parent,
 * marking, the photo) is an entry in the browser history, and leaving with
 * unsaved changes asks first
 */
export function LocationEditor({
  subject,
  openPhoto = false,
}: {
  subject: EditorSubject
  /** Starts with the photo, e.g. from "Bild ersetzen" in the place's menu */
  openPhoto?: boolean
}) {
  const navigate = useNavigate()
  const steps = useStepHistory<EditorStep>()
  const edited = subject.kind === "edit" ? subject.location : null
  const [before] = useState(() => startingDraft(subject))
  const [name, setName] = useState(before.name)
  const [description, setDescription] = useState(before.description)
  const [image, setImage] = useState<NewImage | null>(null)
  const move = useMoveLocation(
    edited?.id,
    {
      parentPath:
        subject.kind === "edit"
          ? subject.locationPath.slice(0, -1)
          : subject.parentPath,
      marker: before.marker,
    },
    steps,
  )
  const { placement, parent } = move
  const [saving, setSaving] = useState(false)

  const changed = hasChanges(before, {
    name,
    description,
    parentPath: placement.parentPath,
    marker: placement.marker,
    image: image?.data ?? null,
  })
  // Set once saved, so going to the place isn't asked about
  const done = useRef(false)
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) =>
      changed && !done.current && current.pathname !== next.pathname,
    enableBeforeUnload: () => changed && !done.current,
    withResolver: true,
  })

  // biome-ignore lint/correctness/useExhaustiveDependencies: only on opening
  useEffect(() => {
    if (openPhoto) steps.push({ step: "photo" })
  }, [])

  const leave = (id: number | undefined) =>
    navigate({ to: "/locations", search: id === undefined ? {} : { id } })

  const save = async () => {
    setSaving(true)
    try {
      const where = {
        name,
        description,
        parentId: parent?.id ?? null,
        parentLocationMarker: placement.marker,
      }
      const id = edited
        ? (
            await updateLocation({
              data: {
                id: edited.id,
                ...where,
                image: image?.data,
                markers: image?.markers,
              },
            })
          ).id
        : (await createLocation({ data: { ...where, image: image?.data } })).id
      done.current = true
      toast.success(edited ? "Ort gespeichert" : "Ort angelegt")
      await leave(id)
    } catch (error) {
      showError(
        error,
        edited
          ? "Der Ort konnte nicht gespeichert werden."
          : "Der Ort konnte nicht angelegt werden.",
      )
    } finally {
      setSaving(false)
    }
  }

  const step = steps.current
  const marking = markerTarget(step)
  const placed = {
    id: edited?.id,
    name: name.trim() || edited?.name || "Neuer Ort",
  }

  const view = (() => {
    if (marking) {
      const { view, target } = marking
      return (
        <PlaceMarkerStep
          view={view}
          target={target}
          editedId={edited?.id}
          name={placed.name}
          initialPosition={target.id === parent?.id ? placement.marker : null}
          onConfirm={(marker) => move.confirmMarker(view, marker)}
          onCancel={steps.back}
        />
      )
    }
    if (step?.step === "pick") {
      return (
        <PickParentStep
          view={step.view}
          edited={placed}
          isOpening={move.isOpening}
          onOpen={move.openPicker}
          onChoose={() => move.chooseParent(step.view)}
          onBack={move.cancelPick}
        />
      )
    }
    if (step?.step === "photo") {
      return (
        <PhotoStep
          subject={subject}
          chosen={image?.data ?? null}
          onChosen={(chosen) => {
            setImage(chosen)
            steps.back()
          }}
          onCancel={steps.back}
        />
      )
    }
    return (
      <EditorForm
        title={edited ? "Ort bearbeiten" : "Neuer Ort"}
        saveLabel={edited ? "Speichern" : "Anlegen"}
        canSave={name.trim() !== "" && !saving}
        onSave={save}
        onCancel={() => leave(edited?.id ?? parent?.id)}
      >
        <NameField value={name} onChange={setName} />
        <DescriptionField value={description} onChange={setDescription} />
        <PhotoSection
          imagePath={edited?.imagePath ?? null}
          chosen={image?.data ?? null}
          onChange={() => steps.push({ step: "photo" })}
        />
        <PlacementSection
          placement={placement}
          parent={parent}
          moveLabel={edited ? "Verschieben" : "Anderen Ort wählen"}
          onMove={() => move.openPicker(parent?.id)}
          onChangeMarker={move.changeMarker}
        />
      </EditorForm>
    )
  })()

  return (
    <>
      {view}
      <ConfirmDialog
        title="Änderungen verwerfen?"
        description="Was du hier eingegeben hast, ist noch nicht gespeichert."
        confirmLabel="Verwerfen"
        cancelLabel="Weiter bearbeiten"
        open={blocker.status === "blocked"}
        onOpenChange={(open) => {
          if (!open && blocker.status === "blocked") blocker.reset()
        }}
        onConfirm={() => {
          if (blocker.status === "blocked") blocker.proceed()
        }}
      />
    </>
  )
}

/** What the page starts with */
function startingDraft(subject: EditorSubject): LocationDraft {
  if (subject.kind === "create")
    return {
      name: "",
      description: "",
      parentPath: subject.parentPath,
      marker: null,
      image: null,
    }
  const { location, locationPath } = subject
  return {
    name: location.name,
    description: location.description ?? "",
    parentPath: locationPath.slice(0, -1),
    marker: location.parentLocationMarker ?? null,
    image: null,
  }
}

/**
 * Choosing a new photo. Over markers it goes on with the steps that carry
 * them over to the new photo
 */
function PhotoStep({
  subject,
  chosen,
  onChosen,
  onCancel,
}: {
  subject: EditorSubject
  chosen: string | null
  onChosen: (image: NewImage) => void
  onCancel: () => void
}) {
  const [picked, setPicked] = useState(chosen ?? "")
  if (
    subject.kind === "edit" &&
    hasImage(subject.location) &&
    subject.markers.length > 0
  ) {
    return (
      <ReplaceImageSteps
        location={subject.location}
        markers={subject.markers}
        confirmLabel="Übernehmen"
        onSave={(data, markers) => onChosen({ data, markers })}
        onCancel={onCancel}
      />
    )
  }
  return (
    <div className="mx-auto -mb-4 flex min-h-[calc(100dvh-var(--app-bar-height)-1rem)] max-w-128 flex-col">
      <div className="flex items-center gap-2 mb-4">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          <ChevronLeftIcon className="w-4 h-4 mr-1" />
          Zurück
        </Button>
      </div>
      <h1 className="text-2xl font-bold mb-6">Foto wählen</h1>
      <div className="pb-6">
        <MyCropper initialImage={chosen ?? undefined} onChange={setPicked} />
      </div>
      <ActionBarFrame>
        <Button variant="outline" className="h-12 flex-1" onClick={onCancel}>
          Abbrechen
        </Button>
        <Button
          className="h-12 flex-1"
          disabled={!picked}
          onClick={() => onChosen({ data: picked })}
        >
          Übernehmen
        </Button>
      </ActionBarFrame>
    </div>
  )
}
