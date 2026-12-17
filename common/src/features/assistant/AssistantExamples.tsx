import { Button, Stack } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import { useI18n, type TranslationKey } from '@common/i18n/useI18n'

const EXAMPLES: readonly TranslationKey[] = [
  'assistant.examples.newsletters',
  'assistant.examples.unread',
  'assistant.examples.invoices'
]

/**
 * Example prompts of an empty conversation: each fills the field without
 * sending it, so the user can change it first.
 *
 * Used by: AssistantSession
 */
export function AssistantExamples({
  onPick
}: {
  onPick: (prompt: string) => void
}): ReactElement {
  const { t } = useI18n()
  return (
    <Stack direction="row" spacing={1} useFlexGap className="u-flex-wrap">
      {EXAMPLES.map(key => (
        <Button
          key={key}
          size="small"
          variant="outlined"
          onClick={() => {
            onPick(t(key))
          }}
        >
          {t(key)}
        </Button>
      ))}
    </Stack>
  )
}
