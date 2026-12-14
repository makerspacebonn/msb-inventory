import { BarcodeDialog } from "@components/form/BarcodeDialog"
import { FieldMessage } from "@components/form/fieldErrors"
import { ItemPicturesField } from "@components/form/ItemPicturesField"
import { itemFormShape, withItemForm } from "@components/form/itemForm"
import { Button } from "@components/ui/button"
import { Loader2Icon, SparklesIcon } from "lucide-react"
import type { ItemSuggestion } from "@/src/lib/aiItemPrompt"

/**
 * The item's pictures, with the AI analysis and the barcode lookup when
 * the AI is available
 */
export const ItemPhotosField = withItemForm({
  defaultValues: itemFormShape,
  props: {} as {
    aiAvailable: boolean
    analysing: boolean
    onAnalyse: () => void
    /** The barcode's product data as suggestions (UX-050) */
    onBarcodeFound: (suggestion: ItemSuggestion) => void
    /** After the pictures changed: the old suggestions no longer fit */
    onPicturesChanged: () => void
  },
  render: function ItemPhotosField({
    form,
    aiAvailable,
    analysing,
    onAnalyse,
    onBarcodeFound,
    onPicturesChanged,
  }) {
    return (
      <form.Field name="pictures">
        {(field) => (
          <>
            <ItemPicturesField
              value={field.state.value ?? []}
              onChange={(pictures) => {
                field.handleChange(pictures)
                onPicturesChanged()
              }}
            />
            <FieldMessage field={field} />
            {aiAvailable && (
              <div className="flex flex-wrap justify-center gap-2">
                {(field.state.value ?? []).length > 0 && (
                  <Button
                    type="button"
                    onClick={onAnalyse}
                    disabled={analysing}
                  >
                    {analysing ? (
                      <>
                        <Loader2Icon className="w-4 h-4 mr-2 animate-spin" />
                        Analysiere...
                      </>
                    ) : (
                      <>
                        <SparklesIcon className="w-4 h-4 mr-2" />
                        KI-Analyse starten
                      </>
                    )}
                  </Button>
                )}
                <BarcodeDialog
                  pictures={field.state.value ?? []}
                  onFound={onBarcodeFound}
                />
              </div>
            )}
          </>
        )}
      </form.Field>
    )
  },
})
