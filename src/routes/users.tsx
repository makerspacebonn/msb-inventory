import { Badge } from "@components/ui/badge"
import { createFileRoute, Link } from "@tanstack/react-router"
import { fetchUsers } from "@/src/actions/userActions"
import { requireAdmin } from "@/src/lib/access"
import { titleHead } from "@/src/lib/pageTitle"
import { isAdmin } from "@/src/lib/roles"

export const Route = createFileRoute("/users")({
  beforeLoad: ({ context }) => requireAdmin(context),
  loader: () => fetchUsers(),
  head: () => titleHead("Konten"),
  component: UsersPage,
})

function UsersPage() {
  const users = Route.useLoaderData()

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-2xl font-bold">Konten</h1>
      <p className="text-muted-foreground">
        Alle, die sich schon einmal angemeldet haben. Auf der Seite eines Kontos
        steht, was die App über die Person speichert; dort lässt es sich auch
        löschen.
      </p>
      <ul className="divide-y rounded-lg border">
        {users.map((user) => (
          <li key={user.id}>
            <Link
              to="/users/$userId"
              params={{ userId: user.id }}
              className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 hover:bg-muted"
            >
              <span className="min-w-0">
                <span className="block font-medium break-words">
                  {user.name || "Ohne Namen"}
                </span>
                <span className="block text-sm break-all text-muted-foreground">
                  {user.email}
                </span>
              </span>
              {isAdmin(user) ? (
                <Badge variant="secondary">Admin</Badge>
              ) : (
                user.canManageLendings && (
                  <Badge variant="secondary">Ausleihen</Badge>
                )
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
