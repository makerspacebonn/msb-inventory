import { useId } from "react"
import { CopyField } from "./CopyField"

// Setting up Claude Code with a token (AI-006), the same on Linux, macOS
// and Windows, in any shell. The token goes into Claude Code's own settings
// file with an editor, never into a command, so no shell history keeps it.
// The server is registered with the variable's name, which Claude Code
// fills in from the settings' `env` when it connects (checked 2026-12-13)

export const TOKEN_VARIABLE = "MSB_INVENTORY_TOKEN"
const PLACEHOLDER = "HIER-DEN-ZUGANG-EINFÜGEN"

/** The settings with the token, for a new settings file */
export const settingsSnippet = (token = PLACEHOLDER) =>
  `{ "env": { "${TOKEN_VARIABLE}": "${token}" } }`

/** Registers the inventory in Claude Code; the token stays a variable */
export const addServerCommand = (mcpUrl: string, quote: "'" | '"') =>
  `claude mcp add --transport http --scope user msb-inventar ${mcpUrl} --header ${quote}Authorization: Bearer \${${TOKEN_VARIABLE}}${quote}`

/** How to connect Claude Code; with a token just created, it is filled in */
export function ClaudeCodeSetup({
  mcpUrl,
  token,
}: {
  mcpUrl: string
  token?: string
}) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="grid grid-cols-1 gap-3 rounded-xl border bg-card p-4"
    >
      <h2 id={headingId} className="text-lg font-semibold">
        So richtest du Claude Code ein
      </h2>
      <p className="text-sm text-muted-foreground">
        Für Linux, macOS und Windows. Der Zugang steht in keinem Befehl, also
        auch in keinem Verlauf.
      </p>
      <ol className="grid grid-cols-1 gap-4">
        <li className="grid grid-cols-1 gap-2">
          <p className="text-sm">
            <strong>1. Zugang in die Einstellungen von Claude Code.</strong>{" "}
            Öffne mit einem Texteditor die Datei <code>settings.json</code> im
            Ordner <code>.claude</code> deines Benutzerordners (Linux und macOS:{" "}
            <code>~/.claude/settings.json</code>, Windows:{" "}
            <code>%USERPROFILE%\.claude\settings.json</code>). Gibt es sie noch
            nicht, lege sie mit diesem Inhalt an. Gibt es sie schon, trag die
            Zeile <code>"{TOKEN_VARIABLE}": "…"</code> in ihren Abschnitt{" "}
            <code>"env"</code> ein oder lege ihn an.
            {!token && " Setze statt des Platzhalters deinen Zugang ein."} Für
            einen neuen Zugang reicht dieser Schritt.
          </p>
          <CopyField
            label="Schritt 1: Einstellungen"
            value={settingsSnippet(token)}
          />
          <p className="text-sm text-muted-foreground">
            Die Datei gehört nur dir: nicht weitergeben und nicht in ein
            Git-Repository einchecken.
          </p>
        </li>
        <li className="grid grid-cols-1 gap-2">
          <p className="text-sm">
            <strong>2. Inventar in Claude Code eintragen</strong>, einmal, in
            einem Terminal. Der Befehl enthält nur den Namen{" "}
            <code>{TOKEN_VARIABLE}</code>; Claude Code setzt den Zugang beim
            Verbinden ein.
          </p>
          <CopyField
            label="Schritt 2: Für bash, zsh, fish und PowerShell"
            value={addServerCommand(mcpUrl, "'")}
          />
          <CopyField
            label="Schritt 2: Für die Windows-Eingabeaufforderung (cmd)"
            value={addServerCommand(mcpUrl, '"')}
          />
        </li>
        <li className="grid grid-cols-1 gap-2">
          <p className="text-sm">
            <strong>3. Prüfen:</strong> <code>claude mcp list</code> zeigt
            „msb-inventar … Connected“. In einer laufenden Sitzung von Claude
            Code erst nach einem Neustart.
          </p>
        </li>
      </ol>
    </section>
  )
}
