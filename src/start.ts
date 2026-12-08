import { createSerializationAdapter } from "@tanstack/react-router"
import { createStart } from "@tanstack/react-start"
import { AppError, type AppErrorData } from "./lib/errors"
import { fetchWithinLimit } from "./lib/requestSize"
import { authMiddleware } from "./middleware/authMiddleware"
import { errorMiddleware } from "./middleware/errorMiddleware"

// By default, a thrown error reaches the client as a plain Error with only
// its message. This keeps AppError's class and code, so the client can
// react to the kind of failure
const appErrorAdapter = createSerializationAdapter({
  key: "app-error",
  test: (value): value is AppError => value instanceof AppError,
  toSerializable: (error): AppErrorData => error.toJSON(),
  fromSerializable: (data: AppErrorData) => AppError.fromJSON(data),
})

export const startInstance = createStart(() => {
  return {
    // errorMiddleware first: it must also catch errors of the others
    functionMiddleware: [errorMiddleware, authMiddleware],
    serializationAdapters: [appErrorAdapter],
    serverFns: { fetch: fetchWithinLimit },
  }
})
