import { Button, Stack } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import { useI18n } from '@common/i18n/useI18n'

export interface AssistantTurnActionsProps {
  /** An action waits for the user: Allow and Refuse */
  isAsking: boolean
  /** The last call failed and can be sent again: Retry */
  canRetry: boolean
  isBusy: boolean
  onDecide: (decision: 'approve' | 'refuse') => void
  onRetry: () => void
}

/**
 * The buttons that end an assistant turn: Allow / Refuse for an action to
 * approve, Retry for a failed call.
 *
 * Used by: AssistantTurns
 */
export function AssistantTurnActions({
  isAsking,
  canRetry,
  isBusy,
  onDecide,
  onRetry
}: AssistantTurnActionsProps): ReactElement | null {
  const { t } = useI18n()
  if (!isAsking && !canRetry) return null
  return (
    <Stack direction="row" spacing={1}>
      {isAsking ? (
        <>
          <Button
            variant="contained"
            disabled={isBusy}
            onClick={() => {
              onDecide('approve')
            }}
            data-testid="assistant-allow"
          >
            {t('assistant.allow')}
          </Button>
          <Button
            variant="outlined"
            disabled={isBusy}
            onClick={() => {
              onDecide('refuse')
            }}
            data-testid="assistant-refuse"
          >
            {t('assistant.refuse')}
          </Button>
        </>
      ) : null}
      {canRetry ? (
        <Button
          variant="outlined"
          disabled={isBusy}
          onClick={onRetry}
          data-testid="assistant-retry"
        >
          {t('assistant.retry')}
        </Button>
      ) : null}
    </Stack>
  )
}
