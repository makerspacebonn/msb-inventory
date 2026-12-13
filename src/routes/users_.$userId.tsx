import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import { LendingRightSwitch } from "@components/user/LendingRightSwitch"
import { useSaveAndReload } from "@components/useSaveAndReload"
import { createFileRoute, Link, useRouter } from "@tanstack/react-router"
import { Loader2 } from "lucide-react"
import { type ReactNode, useState } from "react"
import { toast } from "sonner"
import {
  deleteUser,
  fetchStoredUserData,
  removeLogin,
} from "@/src/actions/userActions"
import { requireAdmin } from "@/src/lib/access"
import {
  KEEP_BACKUPS_DAYS,
  KEEP_NEWEST_BACKUPS,
} from "@/src/lib/backupRetention"
import { formatMoment } from "@/src/lib/formatMoment"
import { titleHead } from "@/src/lib/pageTitle"
import { isAdmin } from "@/src/lib/roles"
import { KEEP_EXPIRED_SESSIONS_DAYS } from "@/src/lib/sessionRetention"
import { showError } from "@/src/lib/showError"

export const Route = createFileRoute("/users_/$userId")({
  beforeLoad: ({ context }) => requireAdmin(context),
  loader: async ({ params, context }) => ({
    ...(await fetchStoredUserData({ data: params.userId })),
    isSelf: params.userId === context.userId,
  }),
  head: () => titleHead("Konto"),
  component: UserPage,
})

const LOGIN_NAMES: Record<string, string> = {
  kanidm: "Login-Dienst des Vereins (Kanidm)",
  credential: "Passwort",
}

function UserPage() {
  const { user, sessions, logins, collectedLabels, changes, isSelf } =
    Route.useLoaderData()
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [removingLogin, setRemovingLogin] = useState<string | null>(null)
  const { save } = useSaveAndReload()
  const name = user.name || user.email || "Ohne Namen"

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await deleteUser({ data: user.id })
      toast.success("Konto gelöscht")
      // Other pages may still show the name
      router.clearCache()
      await router.navigate({ to: "/users", replace: true })
    } catch (error) {
      showError(error, "Das Konto konnte nicht gelöscht werden.")
      setDeleting(false)
      setConfirming(false)
    }
  }

  const handleRemoveLogin = async (loginId: string) => {
    setRemovingLogin(loginId)
    await save(
      () => removeLogin({ data: { userId: user.id, loginId } }),
      "Verknüpfung gelöst",
      "Die Verknüpfung konnte nicht gelöst werden.",
    )
    setRemovingLogin(null)
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div>
        <Link
          to="/users"
          className="inline-flex min-h-11 items-center text-brand-text hover:underline"
        >
          Alle Konten
        </Link>
        <h1 className="text-2xl font-bold break-words">{name}</h1>
        <p className="text-muted-foreground">
          Was die App über diese Person speichert
        </p>
      </div>

      <Section title="Konto">
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
          <Detail label="Name">{user.name}</Detail>
          <Detail label="E-Mail-Adresse">{user.email}</Detail>
          <Detail label="Profilbild">{user.image}</Detail>
          <Detail label="Rolle">{isAdmin(user) ? "Admin" : "Benutzer"}</Detail>
          <Detail label="Angelegt">{formatMoment(user.createdAt)}</Detail>
          <Detail label="Zuletzt geändert">
            {formatMoment(user.updatedAt)}
          </Detail>
          <Detail label="Kennung">{user.id}</Detail>
          {user.banned && (
            <Detail label="Gesperrt">{user.banReason || "Ja"}</Detail>
          )}
        </dl>
        <LendingRightSwitch
          userId={user.id}
          allowed={user.canManageLendings}
          isAdmin={isAdmin(user)}
        />
      </Section>

      <Section title={`Anmeldesitzungen (${sessions.length})`}>
        <p className="text-muted-foreground">
          Abgelaufene werden nach {KEEP_EXPIRED_SESSIONS_DAYS} Tagen automatisch
          gelöscht.
        </p>
        <ul className="divide-y">
          {sessions.map((session) => (
            <li key={session.id} className="py-2">
              <p>
                {formatMoment(session.createdAt)}, gültig bis{" "}
                {formatMoment(session.expiresAt)}
              </p>
              <p className="text-sm break-words text-muted-foreground">
                IP-Adresse: {session.ipAddress || "keine"} · Browser:{" "}
                {session.userAgent || "unbekannt"}
              </p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={`Login-Verknüpfungen (${logins.length})`}>
        <ul className="divide-y">
          {logins.map((login) => (
            <li
              key={login.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <div className="min-w-0">
                <p>{LOGIN_NAMES[login.providerId] ?? login.providerId}</p>
                <p className="text-sm break-all text-muted-foreground">
                  Kennung: {login.accountId} · seit{" "}
                  {formatMoment(login.createdAt)}
                </p>
              </div>
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => handleRemoveLogin(login.id)}
                disabled={removingLogin !== null}
                aria-label={`Verknüpfung ${login.accountId} lösen`}
              >
                {removingLogin === login.id && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Lösen
              </Button>
            </li>
          ))}
        </ul>
        {logins.length > 0 ? (
          <p className="text-muted-foreground">
            Dazu gehören Zugangsdaten für die Anmeldung, die hier nicht gezeigt
            werden.
          </p>
        ) : (
          <p>Keine Verknüpfungen</p>
        )}
        <p className="text-muted-foreground">
          Meldet sich die Person mit einem anderen Kanidm-Zugang an als dem
          verknüpften, wird die Anmeldung abgelehnt. Ist der Zugang neu, löse
          die alte Verknüpfung: Bei der nächsten Anmeldung wird der neue über
          die E-Mail-Adresse verknüpft.
        </p>
      </Section>

      <Section title={`Etikettenbogen (${collectedLabels.length})`}>
        <p className="break-words">
          {collectedLabels.join(", ") || "Keine Etiketten gesammelt"}
        </p>
      </Section>

      <Section title={`Änderungen am Inventar (${changes.count})`}>
        <p>
          {changes.first && changes.last ? (
            <>
              Vom {formatMoment(changes.first)} bis {formatMoment(changes.last)}
              , einzeln im{" "}
              <Link
                to="/changelog"
                search={{ page: 1 }}
                className="touch-area text-brand-text hover:underline"
              >
                Changelog
              </Link>
            </>
          ) : (
            "Keine Änderungen"
          )}
        </p>
      </Section>

      <Section title="Konto löschen">
        {isSelf ? (
          <p className="text-muted-foreground">
            Dein eigenes Konto kann nur ein anderer Admin löschen.
          </p>
        ) : (
          <>
            <DeletionEffects />
            <Button
              variant="destructive"
              className="mt-2"
              onClick={() => setConfirming(true)}
            >
              Konto löschen
            </Button>
          </>
        )}
      </Section>

      <Dialog
        open={confirming}
        onOpenChange={(open) => {
          if (!deleting) setConfirming(open)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Konto löschen</DialogTitle>
            <DialogDescription className="break-words">
              Möchtest du das Konto von {name}
              {user.name && user.email && ` (${user.email})`} wirklich löschen?
              Das kann nicht rückgängig gemacht werden.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirming(false)}
              disabled={deleting}
            >
              Abbrechen
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Löschen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function DeletionEffects() {
  return (
    <ul className="list-disc space-y-1 pl-5">
      <li>
        Konto, Anmeldesitzungen, Login-Verknüpfungen und Etikettenbogen werden
        gelöscht. Offene Browser sind spätestens nach 5 Minuten abgemeldet.
      </li>
      <li>
        Änderungen am Inventar bleiben im Changelog, ohne Namen: als „Gelöschter
        Benutzer“.
      </li>
      <li>
        Vorhandene Backups enthalten das Konto weiterhin, bis sie nach{" "}
        {KEEP_BACKUPS_DAYS} Tagen gelöscht werden; die neuesten{" "}
        {KEEP_NEWEST_BACKUPS} bleiben länger. Wird eines wiederhergestellt,
        bleibt das Konto gelöscht.
      </li>
      <li>
        Der Zugang beim Login-Dienst des Vereins bleibt bestehen. Meldet sich
        die Person damit wieder an, entsteht ein neues Konto.
      </li>
    </ul>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-2">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="sm:contents">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-all">{children || "–"}</dd>
    </div>
  )
}
