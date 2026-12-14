/**
 * From the editor document to the HTML and the text of an email, and back.
 *
 * Mail clients ignore stylesheets and classes (Gmail drops `<style>` in the
 * body, Outlook renders with Word): everything the reader must see is an
 * inline style. The editor writes `<p>` with no margin; mail clients give
 * `<p>` a 1em margin, so lines become `<div>`, as Gmail, Thunderbird and
 * tmail-flutter (Summernote) write them.
 */

import { compactUrl } from '@common/features/email/sanitizeEmailHtml'

/** tmail-flutter's quote style (html_extension.dart, addBlockQuoteTag) */
export const BLOCKQUOTE_STYLE =
  'margin-left:8px;margin-right:8px;padding-left:12px;padding-right:12px;border-left:5px solid #eee;'

/** tmail-flutter's signature wrapper (html-editor-enhanced, insertSignature) */
export const SIGNATURE_CLASS = 'tmail-signature'
const SIGNATURE_STYLE = 'clear: both; display: block;'
/**
 * The separator before the signature: `---` in the HTML (Figma), the RFC
 * 3676 `-- ` delimiter in the text, where clients cut signatures with it
 */
export const SIGNATURE_PREFIX_CLASS = 'tmail_signature_prefix'

const LIST_STYLE = 'margin:0 0 0 0;padding-left:24px;'
const IMAGE_STYLE = 'max-width:100%;'
const TABLE_STYLE = 'border-collapse:collapse;'
const CELL_STYLE = 'border:1px solid #ccc;padding:4px 8px;vertical-align:top;'

// The quote is edited as the rest of the text (the editor's QuoteBlock): only
// its wrapper sets it apart
const HTML_BLOCK_SELECTOR = '[data-html-block]:not([data-html-block="quote"])'

function parse(html: string): HTMLElement {
  return new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
    .body
}

function rename(element: Element, tagName: string): HTMLElement {
  const renamed = element.ownerDocument.createElement(tagName)
  for (const attribute of Array.from(element.attributes)) {
    renamed.setAttribute(attribute.name, attribute.value)
  }
  renamed.append(...Array.from(element.childNodes))
  element.replaceWith(renamed)
  return renamed
}

function appendStyle(element: Element, style: string): void {
  const current = element.getAttribute('style') ?? ''
  const separator = current === '' || current.trim().endsWith(';') ? '' : ';'
  element.setAttribute('style', `${current}${separator}${style}`)
}

function isInsideHtmlBlock(element: Element): boolean {
  return (element.parentElement?.closest(HTML_BLOCK_SELECTOR) ?? null) !== null
}

/** The editor's elements, not the ones of a kept HTML block */
function editorElements(root: HTMLElement, selector: string): Element[] {
  return Array.from(root.querySelectorAll(selector)).filter(
    element => !isInsideHtmlBlock(element)
  )
}

/**
 * The HTML body of an email, from the editor HTML (`editor.getHTML()`):
 *
 * - `<p>` become `<div>`, empty ones `<div><br></div>`;
 * - list items lose their inner `<p>`, lists and quotes get inline styles;
 * - images with a `data-reference` (a Content-ID) point to `cid:`;
 * - the signature block gets tmail-flutter's `tmail-signature` wrapper, so
 *   that tmail-flutter recognizes it in a draft or a reply;
 * - kept HTML blocks (quoted email, signature) are not touched.
 */
export function toEmailHtml(editorHtml: string): string {
  const root = parse(editorHtml)

  for (const item of editorElements(root, 'li')) {
    const paragraphs = Array.from(item.children).filter(
      child => child.tagName === 'P'
    )
    paragraphs.forEach((paragraph, index) => {
      if (index > 0) paragraph.before(root.ownerDocument.createElement('br'))
      paragraph.replaceWith(...Array.from(paragraph.childNodes))
    })
  }
  for (const paragraph of editorElements(root, 'p')) {
    const line = rename(paragraph, 'div')
    if (line.textContent === '' && line.querySelector('img, br') === null) {
      line.append(root.ownerDocument.createElement('br'))
    }
  }
  for (const list of editorElements(root, 'ul, ol')) {
    appendStyle(list, LIST_STYLE)
  }
  for (const table of editorElements(root, 'table')) {
    appendStyle(table, TABLE_STYLE)
    table.querySelectorAll('colgroup').forEach(group => group.remove())
  }
  for (const cell of editorElements(root, 'td, th')) {
    appendStyle(cell, CELL_STYLE)
    cell.removeAttribute('colspan')
    cell.removeAttribute('rowspan')
  }
  for (const quote of editorElements(root, 'blockquote')) {
    appendStyle(quote, BLOCKQUOTE_STYLE)
  }
  for (const image of editorElements(root, 'img')) {
    const reference = image.getAttribute('data-reference')
    if (reference) image.setAttribute('src', `cid:${reference}`)
    image.removeAttribute('data-reference')
    const blocked = image.getAttribute('data-blocked-src')
    if (blocked) image.setAttribute('src', blocked)
    image.removeAttribute('data-blocked-src')
    appendStyle(image, IMAGE_STYLE)
  }
  for (const signature of Array.from(
    root.querySelectorAll('[data-html-block="signature"]')
  )) {
    signature.classList.add(SIGNATURE_CLASS)
    signature.setAttribute('style', SIGNATURE_STYLE)
  }
  return root.innerHTML
}

/** What ProseMirror's DOM parser reads as blocks (its `blockTags`) */
const PARSER_BLOCK_SELECTOR =
  'address, article, aside, blockquote, canvas, dd, div, dl, fieldset, ' +
  'figcaption, figure, footer, form, h1, h2, h3, h4, h5, h6, header, ' +
  'hgroup, hr, li, noscript, ol, output, p, pre, section, table, tfoot, ul'

/** What the editor's code block cannot hold: blocks (#780), images (#1005) */
const OUT_OF_CODE_BLOCK_SELECTOR = `${PARSER_BLOCK_SELECTOR}, img`

function leavesCodeBlock(node: Node): boolean {
  return (
    node instanceof Element &&
    (node.matches(OUT_OF_CODE_BLOCK_SELECTOR) ||
      node.querySelector(OUT_OF_CODE_BLOCK_SELECTOR) !== null)
  )
}

/** A copy of the `<pre>` holding `nodes`, null when they show nothing */
function preRun(pre: Element, nodes: readonly Node[]): Element | null {
  const showsSomething = nodes.some(
    node =>
      node instanceof Element || (node.textContent ?? '').trim().length > 0
  )
  if (!showsSomething) return null
  const run = pre.cloneNode(false)
  if (!(run instanceof Element)) return null
  run.append(...nodes)
  return run
}

/**
 * Splits a `<pre>` around the blocks and images it holds: the editor's code
 * block only holds text, so it writes them after it, but parses their text
 * with the whitespace of the `<pre>`, which the next load collapses (#780,
 * #1005). Out of the `<pre>`, they are parsed as they are reloaded.
 */
function splitPreAroundBlocks(pre: Element): void {
  if (!Array.from(pre.childNodes).some(leavesCodeBlock)) return
  const parts: Node[] = []
  let run: Node[] = []
  const closeRun = (): void => {
    const element = preRun(pre, run)
    if (element !== null) parts.push(element)
    run = []
  }
  for (const child of Array.from(pre.childNodes)) {
    if (leavesCodeBlock(child)) {
      closeRun()
      parts.push(child)
    } else {
      run.push(child)
    }
  }
  closeRun()
  pre.replaceWith(...parts)
}

/**
 * The editor HTML of an email body: `cid:` images of the editor's own
 * content get their display URL back and keep their Content-ID in
 * `data-reference`; a `<pre>` holding blocks or images is split around
 * them. Kept
 * HTML blocks stay in their `cid:` form (they map Content-IDs to URLs only
 * when displayed).
 *
 * @param urlFor display URL of a Content-ID, null when unknown
 */
export function fromEmailHtml(
  html: string,
  urlFor: (cid: string) => string | null
): string {
  const root = parse(html)
  // Innermost first: a `<pre>` moved out of another one is split as well
  editorElements(root, 'pre').reverse().forEach(splitPreAroundBlocks)
  for (const image of editorElements(root, 'img')) {
    const src = image.getAttribute('src') ?? ''
    const reference =
      image.getAttribute('data-reference') ??
      (src.toLowerCase().startsWith('cid:') ? src.slice(4) : null)
    if (reference === null) continue
    image.setAttribute('data-reference', reference)
    const url = urlFor(reference)
    if (url !== null) image.setAttribute('src', url)
  }
  return root.innerHTML
}

const IMAGE_OPENING = '<img'
const BLOB_SOURCE = 'src="blob:'
const REFERENCE = 'data-reference="'

/** `html.indexOf(search, from)`, the length of `html` when absent */
function indexOrEnd(html: string, search: string, from: number): number {
  const index = html.indexOf(search, from)
  return index === -1 ? html.length : index
}

/**
 * The replacement of the match, at `start`, of
 * `/<img([^>]*?)src="blob:[^"]*"([^>]*?)data-reference="([^"]+)"/`, and its
 * end, or null. Each `src="blob:` before the end of the tag is tried in
 * order, then each `data-reference="` before the next `>`: once those of a
 * stretch failed, a later source ending in the same stretch is not tried
 * again (the pattern did, which made it quadratic, ReDoS).
 */
function blobImageAt(
  html: string,
  start: number
): { replacement: string; end: number } | null {
  const tagEnd = indexOrEnd(html, '>', start + IMAGE_OPENING.length)
  let failedUntil = -1
  for (
    let source = html.indexOf(BLOB_SOURCE, start + IMAGE_OPENING.length);
    source !== -1 && source < tagEnd;
    source = html.indexOf(BLOB_SOURCE, source + 1)
  ) {
    const urlEnd = html.indexOf('"', source + BLOB_SOURCE.length)
    // No later source has a closing quote either
    if (urlEnd === -1) return null
    if (urlEnd < failedUntil) continue
    const stretchEnd = indexOrEnd(html, '>', urlEnd + 1)
    for (
      let reference = html.indexOf(REFERENCE, urlEnd + 1);
      reference !== -1 && reference < stretchEnd;
      reference = html.indexOf(REFERENCE, reference + 1)
    ) {
      const valueStart = reference + REFERENCE.length
      const valueEnd = html.indexOf('"', valueStart)
      if (valueEnd === -1) return null
      if (valueEnd > valueStart) {
        const id = html.slice(valueStart, valueEnd)
        const before = html.slice(start + IMAGE_OPENING.length, source)
        const between = html.slice(urlEnd + 1, reference)
        return {
          replacement: `<img${before}src="cid:${id}"${between}data-reference="${id}"`,
          end: valueEnd + 1
        }
      }
    }
    failedUntil = stretchEnd
  }
  return null
}

/**
 * Editor HTML with its image URLs swapped for their Content-IDs: what
 * `html.replace(/<img([^>]*?)src="blob:[^"]*"([^>]*?)data-reference="([^"]+)"/g,
 * '<img$1src="cid:$3"$2data-reference="$3"')` gives, in a linear time. When
 * no match starts at an `<img`, none starts at the next ones before its `>`.
 */
export function toStorageHtml(editorHtml: string): string {
  let result = ''
  let copied = 0
  let start = editorHtml.indexOf(IMAGE_OPENING)
  while (start !== -1) {
    const image = blobImageAt(editorHtml, start)
    if (image === null) {
      const tagEnd = editorHtml.indexOf('>', start + IMAGE_OPENING.length)
      if (tagEnd === -1) break
      start = editorHtml.indexOf(IMAGE_OPENING, tagEnd)
    } else {
      result += editorHtml.slice(copied, start) + image.replacement
      copied = image.end
      start = editorHtml.indexOf(IMAGE_OPENING, image.end)
    }
  }
  return result + editorHtml.slice(copied)
}

/** Keeps the remote sources of images without loading them; how many */
function blockRemoteSources(images: readonly Element[]): number {
  let count = 0
  for (const image of images) {
    const src = image.getAttribute('src') ?? ''
    // As the sanitizer and the browser read it: `h\tttps://` is remote
    if (!/^(https?:)?\/\//i.test(compactUrl(src))) continue
    image.setAttribute('data-blocked-src', src)
    image.setAttribute('src', '')
    image.removeAttribute('srcset')
    count += 1
  }
  return count
}

/**
 * Editor HTML whose remote images (outside kept HTML blocks, which their
 * frame blocks) are kept but not loaded, as the reader blocks them
 * (`data-blocked-src`, given back by `toEmailHtml`)
 */
export function blockRemoteImages(editorHtml: string): string {
  const root = parse(editorHtml)
  blockRemoteSources(editorElements(root, 'img'))
  return root.innerHTML
}

/** Whether editor HTML holds images blocked by `blockRemoteImages` */
export function hasBlockedImages(editorHtml: string): boolean {
  return editorElements(parse(editorHtml), 'img[data-blocked-src]').length > 0
}

// --- text alternative -------------------------------------------------------

const BLOCK_TAGS = new Set([
  'ADDRESS',
  'ARTICLE',
  'ASIDE',
  'BLOCKQUOTE',
  'CITE',
  'DIV',
  'DL',
  'FIELDSET',
  'FIGURE',
  'FOOTER',
  'FORM',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'HEADER',
  'HR',
  'LI',
  'MAIN',
  'NAV',
  'OL',
  'P',
  'PRE',
  'SECTION',
  'TABLE',
  'TR',
  'UL'
])

const SKIPPED_TAGS = new Set(['STYLE', 'SCRIPT', 'HEAD', 'TITLE', 'META'])

/** HTML white space, which `&nbsp;` is not */
const COLLAPSIBLE_SPACES = /[ \t\n\r\f]+/g
const LEADING_COLLAPSIBLE_SPACE = /^[ \t\n\r\f]+/
const NO_BREAK_SPACE = ' '

interface TextContext {
  listCounters: (number | null)[]
}

/** Lines of text, without the quote prefix */
function collectLines(node: Node, context: TextContext, out: string[]): void {
  const pushText = (text: string): void => {
    const last = out.length - 1
    const current = out[last] ?? ''
    const kept =
      current.trim() === '' ? text.replace(LEADING_COLLAPSIBLE_SPACE, '') : text
    out[last] = `${current}${kept.replaceAll(NO_BREAK_SPACE, ' ')}`
  }
  const newLine = (): void => {
    if ((out[out.length - 1] ?? '') !== '') out.push('')
  }

  if (node.nodeType === Node.TEXT_NODE) {
    // HTML collapses these, not `&nbsp;` (a quoted plain-text email's spaces)
    pushText((node.textContent ?? '').replace(COLLAPSIBLE_SPACES, ' '))
    return
  }
  if (!(node instanceof Element) || SKIPPED_TAGS.has(node.tagName)) return

  const tag = node.tagName
  if (node.classList.contains(SIGNATURE_PREFIX_CLASS)) {
    pushText('-- ')
    return
  }
  if (tag === 'BR') {
    out.push('')
    return
  }
  if (tag === 'IMG') {
    const alt = node.getAttribute('alt')
    if (alt) pushText(`[${alt}]`)
    return
  }
  if (tag === 'BLOCKQUOTE') {
    newLine()
    const inner: string[] = ['']
    for (const child of Array.from(node.childNodes)) {
      collectLines(child, { listCounters: [] }, inner)
    }
    const lines = trimEmptyLines(inner).map(line =>
      line === '' ? '>' : `> ${line}`
    )
    out.push(...lines, '')
    return
  }

  const isBlock = BLOCK_TAGS.has(tag)
  if (isBlock) newLine()
  if (tag === 'LI') {
    const counters = context.listCounters
    const depth = Math.max(counters.length - 1, 0)
    const counter = counters[counters.length - 1]
    const marker =
      counter === null || counter === undefined ? '-' : `${counter}.`
    if (typeof counter === 'number') counters[counters.length - 1] = counter + 1
    out[out.length - 1] = `${'  '.repeat(depth)}${marker} `
  }
  const childContext: TextContext =
    tag === 'UL' || tag === 'OL'
      ? {
          ...context,
          listCounters: [...context.listCounters, tag === 'OL' ? 1 : null]
        }
      : context
  for (const child of Array.from(node.childNodes)) {
    collectLines(child, childContext, out)
  }
  if (tag === 'A') {
    const href = node.getAttribute('href') ?? ''
    if (
      href !== '' &&
      href !== node.textContent &&
      !href.startsWith('mailto:')
    ) {
      pushText(` <${href}>`)
    }
  }
  if (tag === 'TD' || tag === 'TH') pushText(' ')
  if (isBlock) newLine()
}

/** `-- ` (quoted or not) with its trailing space: the RFC 3676 delimiter */
const SIGNATURE_DELIMITER = /^((?:> ?)*--)[ \t]+$/

function trimTrailingSpaces(line: string): string {
  return SIGNATURE_DELIMITER.test(line)
    ? line.replace(SIGNATURE_DELIMITER, '$1 ')
    : // (?<!…): a run is tried from its first character only (ReDoS)
      line.replace(/(?<![ \t])[ \t]+$/g, '')
}

function trimEmptyLines(lines: string[]): string[] {
  const trimmed = lines.map(trimTrailingSpaces)
  while (trimmed[0] === '') trimmed.shift()
  while (trimmed[trimmed.length - 1] === '') trimmed.pop()
  return trimmed.filter(
    (line, index) => !(line === '' && trimmed[index - 1] === '')
  )
}

/**
 * The `text/plain` alternative of an HTML body: paragraphs, `-` and `1.`
 * lists, `>` quotes, links as `text <url>`, images as `[alt]`.
 */
export function htmlToText(html: string): string {
  const root = parse(html)
  const lines: string[] = ['']
  collectLines(root, { listCounters: [] }, lines)
  return trimEmptyLines(lines).join('\n')
}
