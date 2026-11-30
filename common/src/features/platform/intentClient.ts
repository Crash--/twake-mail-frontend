import {
  createIntentClient,
  IntentError,
  type IntentClient,
  type IntentErrorCode,
  type Sdk
} from '@linagora/twake-sdk'

interface Entry {
  client: IntentClient
  /** The intents the Workplace serves in V1 only, by `ACTION type` */
  v1Only: Set<string>
}

// One client per platform client: its frames last as long as the page
const entries = new WeakMap<Sdk, Entry>()

function entryOf(sdk: Sdk, title: string): Entry {
  const known = entries.get(sdk)
  if (known) return known
  const entry: Entry = {
    client: createIntentClient({ client: sdk.stackClient, title }),
    v1Only: new Set()
  }
  entries.set(sdk, entry)
  return entry
}

const keyOf = (action: string, type: string): string =>
  `${action.toUpperCase()} ${type}`

/**
 * The intents V2 client of the Workplace (`@linagora/twake-sdk`): one frame
 * per app serving intents, kept for the page, in a `<dialog>` of its own.
 * `title` names the frames for screen readers, given by the first caller.
 */
export function getIntentClient(sdk: Sdk, title: string): IntentClient {
  return entryOf(sdk, title).client
}

/**
 * The intent is served in V1 only on this Workplace: the stack said it
 * once (`no_intents_host`), the page does not ask again
 */
export function isV1Only(sdk: Sdk, action: string, type: string): boolean {
  return entries.get(sdk)?.v1Only.has(keyOf(action, type)) ?? false
}

export function markV1Only(sdk: Sdk, action: string, type: string): void {
  entries.get(sdk)?.v1Only.add(keyOf(action, type))
}

export function isIntentError(
  error: unknown,
  code: IntentErrorCode
): error is IntentError {
  return error instanceof IntentError && error.code === code
}
