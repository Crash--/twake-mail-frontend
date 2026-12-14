import {
  Alert,
  Button,
  CircularProgress,
  ConfirmDialog,
  Typography
} from '@linagora/twake-mui'
import type { EmailBodyPart } from '@linagora/jmap-client-ts'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type MouseEvent
} from 'react'

import {
  FilePreviewDialog,
  FilePreviewSurface
} from '@/ds/FilePreviewDialog/FilePreviewDialog'
import { failedChunk } from '@common/app/failedChunk'
import { useComposer } from '@common/features/composer/ComposerProvider'
import { parseMailto } from '@common/features/composer/mailto'
import { useNotify } from '@common/features/notifications/NotificationsProvider'
import { useI18n } from '@common/i18n/useI18n'
import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'
import { saveBlob } from '@common/utils/saveBlob'

import {
  imageBlobType,
  MAX_TEXT_PREVIEW_BYTES,
  type PreviewKind
} from './attachmentPreview'
import { cleanFileName } from './cleanFileName'
import { EmailBodyFrame } from './EmailBodyFrame'
import { buildEmailDocument } from './emailBody'
import { EmlPreview } from './EmlPreview'
import { formatSize } from './formatSize'
import { MAX_PDF_PREVIEW_BYTES, MAX_PRINT_PAGES } from './pdfLimits'
import { printPdf } from './printPdf'
import { sanitizeEmailHtml } from './sanitizeEmailHtml'
import { useEmailTextColor } from './useEmailTextColor'

// pdf.js and its worker load with the first PDF only
const PdfPreview = lazy(async () => {
  const module = await import('./PdfPreview').catch(failedChunk)
  return { default: module.PdfPreview }
})

export interface AttachmentPreviewDialogProps {
  part: EmailBodyPart
  kind: PreviewKind
  onClose: () => void
  /**
   * False for the files of a restricted email (`docs/restricted-distribution.md`):
   * no Print, here nor in the files of an .eml it shows
   */
  isPrintable?: boolean
}

type Loaded =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'tooLarge'; blob: Blob }
  | { status: 'ready'; blob: Blob; bytes: Uint8Array }

function decodeText(bytes: Uint8Array, charset: string | null): string {
  const slice = bytes.subarray(0, MAX_TEXT_PREVIEW_BYTES)
  try {
    return new TextDecoder(charset ?? 'utf-8').decode(slice)
  } catch {
    return new TextDecoder('utf-8').decode(slice)
  }
}

/**
 * A preview of an attachment in a full-screen dialog (tmail-flutter: PDF,
 * HTML, images, text and JSON; .eml opens in a window there and in the same
 * dialog here). The file is downloaded with the session, then shown by a
 * renderer that cannot run what the sender wrote:
 *
 * - HTML and .eml: the sanitizer, the CSP and the sandboxed frame of the
 *   email body, remote content blocked;
 * - images, SVG included: an `<img>`, where nothing runs and nothing else
 *   loads, from a blob of a known image type;
 * - text: escaped by React; PDF: drawn by pdf.js, see `PdfPreview`, and
 *   printed as images of its pages (`printPdf`).
 *
 * No blob is ever navigated to, and each object URL is revoked on close.
 */
export function AttachmentPreviewDialog({
  part,
  kind,
  onClose,
  isPrintable = true
}: AttachmentPreviewDialogProps): ReactElement {
  const { t, lang } = useI18n()
  const client = useJmapClient()
  const { accountId } = useJmapSession()
  const { openComposer } = useComposer()
  const { notify } = useNotify()
  const name = cleanFileName(part.name) ?? t('email.attachment')
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' })
  const [failed, setFailed] = useState(false)
  const errorMessageId = useId()
  const [openedPdf, setOpenedPdf] = useState<PDFDocumentProxy | null>(null)
  // The printing in progress, stopped when the preview closes
  const printingRef = useRef<AbortController | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(
    () => () => {
      printingRef.current?.abort()
    },
    []
  )

  // A big PDF is neither fetched nor handed to pdf.js: the dialog offers the
  // download (the size of the part is declared by the server)
  const isDeclaredTooLarge = kind === 'pdf' && part.size > MAX_PDF_PREVIEW_BYTES

  useEffect(() => {
    if (!part.blobId || isDeclaredTooLarge) return
    const controller = new AbortController()
    client
      .download(
        { accountId, blobId: part.blobId, name, type: part.type },
        { signal: controller.signal }
      )
      .then(async blob => {
        if (kind === 'pdf' && blob.size > MAX_PDF_PREVIEW_BYTES) {
          setLoaded({ status: 'tooLarge', blob })
          return
        }
        const bytes = new Uint8Array(await blob.arrayBuffer())
        setLoaded({ status: 'ready', blob, bytes })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        console.error('[email] Attachment preview failed', error)
        setLoaded({ status: 'error' })
      })
    return () => {
      controller.abort()
    }
  }, [
    client,
    accountId,
    part.blobId,
    part.type,
    name,
    kind,
    isDeclaredTooLarge
  ])

  const imageUrl = useMemo(() => {
    if (loaded.status !== 'ready' || kind !== 'image') return null
    return URL.createObjectURL(
      loaded.blob.slice(0, loaded.blob.size, imageBlobType(part))
    )
  }, [loaded, kind, part])
  useEffect(
    () => () => {
      if (imageUrl !== null) URL.revokeObjectURL(imageUrl)
    },
    [imageUrl]
  )

  const textColor = useEmailTextColor()
  const htmlDocument = useMemo(() => {
    if (loaded.status !== 'ready' || kind !== 'html') return null
    const { html } = sanitizeEmailHtml(decodeText(loaded.bytes, part.charset), {
      autolink: true
    })
    return buildEmailDocument(html, { textColor })
  }, [loaded, kind, part.charset, textColor])

  const handleDownload = (event: MouseEvent<HTMLElement>): void => {
    // The dialog may be on the overlay of TwakeSpace, not in this document
    const page = event.currentTarget.ownerDocument
    if (loaded.status === 'ready' || loaded.status === 'tooLarge') {
      saveBlob(loaded.blob, name, page)
      return
    }
    if (!part.blobId) return
    client
      .download({ accountId, blobId: part.blobId, name, type: part.type })
      .then(blob => {
        saveBlob(blob, name, page)
      })
      .catch((error: unknown) => {
        console.error('[email] Attachment download failed', error)
        notify({ message: t('email.downloadFailed'), severity: 'error' })
      })
  }
  const handleMailtoLink = (href: string): void => {
    const mailto = parseMailto(href)
    if (mailto === null) return
    onClose()
    openComposer({ mailto })
  }
  const handleFailed = (): void => {
    setFailed(true)
  }
  const handlePrint = (): void => {
    if (!isPrintable || openedPdf === null || printingRef.current !== null) {
      return
    }
    if (openedPdf.numPages > MAX_PRINT_PAGES) {
      notify({
        message: t('email.preview.printTooLong', { count: MAX_PRINT_PAGES })
      })
      return
    }
    const controller = new AbortController()
    printingRef.current = controller
    notify({ message: t('print.inProgress') })
    printPdf(openedPdf, {
      lang,
      title: name,
      pageLabel: (page, count) => t('email.preview.page', { page, count }),
      signal: controller.signal
    })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        console.error('[email] PDF printing failed', error)
        notify({ message: t('print.failed'), severity: 'error' })
      })
      .finally(() => {
        if (printingRef.current === controller) printingRef.current = null
      })
  }

  const renderContent = (): ReactElement => {
    if (isDeclaredTooLarge || loaded.status === 'tooLarge') {
      return (
        <Alert severity="info" data-testid="attachment-preview-too-large">
          {t('email.preview.tooLarge', {
            size: formatSize(MAX_PDF_PREVIEW_BYTES, lang)
          })}
        </Alert>
      )
    }
    if (loaded.status === 'loading') {
      return <CircularProgress aria-label={t('email.preview.loading')} />
    }
    if (loaded.status === 'error' || failed) {
      // As tmail-flutter: a dialog over the viewer says it, Close leaves
      return (
        <ConfirmDialog
          open
          onClose={onClose}
          title={
            kind === 'pdf'
              ? t('email.preview.cannotPreviewPdf')
              : kind === 'html'
                ? t('email.preview.cannotPreviewHtml')
                : t('email.preview.noPreview')
          }
          content={
            <Typography id={errorMessageId} component="p">
              {t('email.preview.failed')}
            </Typography>
          }
          actions={
            <Button fullWidth autoFocus onClick={onClose}>
              {t('common.close')}
            </Button>
          }
          aria-describedby={errorMessageId}
          data-testid="attachment-preview-error"
        />
      )
    }
    switch (kind) {
      case 'image':
        return imageUrl === null ? (
          <></>
        ) : (
          <img
            src={imageUrl}
            alt={name}
            referrerPolicy="no-referrer"
            className="u-maw-100"
            onError={handleFailed}
            data-testid="attachment-preview-image"
          />
        )
      case 'text':
        return (
          <FilePreviewSurface kind="text" data-testid="attachment-preview-text">
            {decodeText(loaded.bytes, part.charset)}
            {loaded.bytes.length > MAX_TEXT_PREVIEW_BYTES
              ? `\n\n${t('email.preview.truncated')}`
              : ''}
          </FilePreviewSurface>
        )
      case 'pdf':
        return (
          <Suspense
            fallback={
              <CircularProgress aria-label={t('email.preview.loading')} />
            }
          >
            <PdfPreview
              bytes={loaded.bytes}
              onError={handleFailed}
              onMailtoLink={handleMailtoLink}
              onOpened={setOpenedPdf}
              onPasswordSubmitted={() => {
                closeButtonRef.current?.focus()
              }}
            />
          </Suspense>
        )
      case 'html':
        return htmlDocument === null ? (
          <></>
        ) : (
          <FilePreviewSurface
            kind="document"
            data-testid="attachment-preview-html"
          >
            <EmailBodyFrame
              document={htmlDocument}
              onMailtoLink={handleMailtoLink}
            />
          </FilePreviewSurface>
        )
      case 'eml':
        return part.blobId ? (
          <EmlPreview
            isPrintable={isPrintable}
            blobId={part.blobId}
            onMailtoLink={handleMailtoLink}
            onError={handleFailed}
          />
        ) : (
          <></>
        )
    }
  }

  return (
    <FilePreviewDialog
      open
      title={name}
      closeLabel={t('common.close')}
      closeButtonRef={closeButtonRef}
      downloadLabel={
        loaded.status === 'ready' ||
        loaded.status === 'tooLarge' ||
        isDeclaredTooLarge
          ? t('email.download')
          : undefined
      }
      printLabel={
        isPrintable && openedPdf !== null && !failed
          ? t('email.preview.print')
          : undefined
      }
      onClose={onClose}
      onDownload={handleDownload}
      onPrint={handlePrint}
      data-testid="attachment-preview"
    >
      {renderContent()}
    </FilePreviewDialog>
  )
}
