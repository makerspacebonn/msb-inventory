import { ClaudeCodeSetup } from "@components/aiAccess/ClaudeCodeSetup"
import { NewAccessToken } from "@components/aiAccess/NewAccessToken"
import { ConfirmDialog } from "@components/ConfirmDialog"
import { Button } from "@components/ui/button"
import { useSaveAndReload } from "@components/useSaveAndReload"
import { createFileRoute } from "@tanstack/react-router"
import { KeyRoundIcon } from "lucide-react"
import { useId, useState } from "react"
import {
  createAccessToken,
  fetchMyAccessTokens,
  revokeAccessToken,
} from "@/src/actions/accessTokenActions"
import { requireLogin } from "@/src/lib/access"
import { MAX_TOKEN_NAME_LENGTH } from "@/src/lib/accessTokenLimits"
import { formatMoment } from "@/src/lib/formatMoment"
import { titleHead } from "@/src/lib/pageTitle"
import type { AccessTokenInfo } from "@/src/repositories/AccessTokenRepository"

// Tokens that let an AI assistant such as Claude Code use the inventory as
// the member (AI-006)
export const Route = createFileRoute("/ai-access")({
  beforeLoad: ({ context }) => requireLogin(context),
  loader: () => fetchMyAccessTokens(),
  head: () => titleHead("KI-Zugang"),
  component: AiAccessPage,
})

type Created = { name: string; token: string }

function AiAccessPage() {
  const { tokens, mcpUrl } = Route.useLoaderData()
  const [created, setCreated] = useState<Created | null>(null)
  return (
    <div className="mx-auto grid w-full max-w-160 grid-cols-1 gap-6">
      <h1 className="text-2xl font-bold">KI-Zugang</h1>
      <p>
        Mit einem KI-Zugang kann ein KI-Assistent wie Claude Code das Inventar
        für dich durchsuchen, Items und Orte anlegen und ändern, mit deinen
        Rechten. Jede Änderung steht im Changelog unter deinem Namen und lässt
        sich dort rückgängig machen. Löschen kann er nichts.
      </p>
      <CreateToken onCreated={setCreated} />
      {created && <NewAccessToken {...created} />}
      <ClaudeCodeSetup mcpUrl={mcpUrl} token={created?.token} />
      <TokenList tokens={tokens} />
    </div>
  )
}

function CreateToken({ onCreated }: { onCreated: (c: Created) => void }) {
  const nameId = useId()
  const [name, setName] = useState("")
  const { saving, save } = useSaveAndReload()
  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    const done = await save(
      async () => {
        const { token, created } = await createAccessToken({ data: { name } })
        onCreated({ name: created.name, token })
      },
      "Zugang erstellt",
      "Der Zugang konnte nicht erstellt werden.",
    )
    if (done) setName("")
  }
  return (
    <form
      onSubmit={create}
      className="grid gap-2 rounded-xl border bg-card p-4"
    >
      <label htmlFor={nameId} className="font-semibold">
        Neuen Zugang erstellen
      </label>
      <p className="text-sm text-muted-foreground">
        Ein Name sagt dir später, wo er benutzt wird.
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          id={nameId}
          required
          maxLength={MAX_TOKEN_NAME_LENGTH}
          placeholder="Claude Code am Laptop"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-11 min-w-0 flex-1 basis-48 rounded-md border border-input bg-background px-3 text-base"
        />
        <Button type="submit" className="h-11" disabled={saving}>
          <KeyRoundIcon aria-hidden="true" />
          Zugang erstellen
        </Button>
      </div>
    </form>
  )
}

function TokenList({ tokens }: { tokens: AccessTokenInfo[] }) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="grid gap-2">
      <h2 id={headingId} className="text-lg font-semibold">
        Deine Zugänge
      </h2>
      {tokens.length === 0 ? (
        <p className="text-muted-foreground">Du hast keinen KI-Zugang.</p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {tokens.map((token) => (
            <TokenRow key={token.id} token={token} />
          ))}
        </ul>
      )}
    </section>
  )
}

function TokenRow({ token }: { token: AccessTokenInfo }) {
  const { save } = useSaveAndReload()
  const revoke = () =>
    save(
      () => revokeAccessToken({ data: { id: token.id } }),
      "Zugang entzogen",
      "Der Zugang konnte nicht entzogen werden.",
    )
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="grid min-w-0 flex-1 basis-48">
        <span className="font-semibold wrap-anywhere">{token.name}</span>
        <span className="text-sm text-muted-foreground">
          Erstellt {formatMoment(new Date(token.createdAt))} ·{" "}
          {token.lastUsedAt
            ? `zuletzt benutzt ${formatMoment(new Date(token.lastUsedAt))}`
            : "noch nicht benutzt"}
        </span>
      </div>
      <ConfirmDialog
        title="Zugang entziehen?"
        description={`Ein Assistent mit „${token.name}“ kann das Inventar danach nicht mehr benutzen.`}
        confirmLabel="Entziehen"
        onConfirm={revoke}
        trigger={
          <Button
            variant="outline"
            className="h-11"
            aria-label={`Zugang „${token.name}“ entziehen`}
          >
            Entziehen
          </Button>
        }
      />
    </li>
  )
}
