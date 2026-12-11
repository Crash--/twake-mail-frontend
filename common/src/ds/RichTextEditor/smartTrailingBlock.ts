// Upstream to twake-ui: with RichTextEditor.
//
// Adapted from Messages (suitenumerique/messages,
// src/frontend/src/features/blocknote/smart-trailing-block.ts), MIT License,
// Copyright (c) 2025 Direction Interministérielle du Numérique - Gouvernement
// Français. Changes: a flat TipTap document (`doc > block*`) instead of
// BlockNote's `blockGroup > blockContainer`, and the footer blocks are told
// by an option instead of fixed block types.
import { Extension } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import {
  Plugin,
  PluginKey,
  Selection,
  TextSelection,
  type Transaction
} from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'

export interface SmartTrailingBlockOptions {
  /** Whether a top-level block belongs to the footer (signature, quote…) */
  isFooter: (node: ProseMirrorNode) => boolean
}

export interface TrailingBlockInfo {
  /** Where the editable content ends: before the first footer block */
  editableEnd: number
  /** The last editable block is not a text block (or there is none) */
  needsParagraph: boolean
}

/**
 * Where the editable content of `doc` ends, and whether typing there needs
 * a new paragraph: the footer blocks (and whatever follows the first one)
 * are not where the user writes.
 */
export function findTrailingBlock(
  doc: ProseMirrorNode,
  isFooter: (node: ProseMirrorNode) => boolean
): TrailingBlockInfo {
  let editableEnd = 0
  let lastEditable: ProseMirrorNode | null = null
  for (let index = 0; index < doc.childCount; index += 1) {
    const block = doc.child(index)
    if (isFooter(block)) break
    editableEnd += block.nodeSize
    lastEditable = block
  }
  return {
    editableEnd,
    needsParagraph: !lastEditable?.isTextblock
  }
}

/** Whether `position` is inside a top-level block that is not a footer */
export function isInEditableBlock(
  doc: ProseMirrorNode,
  position: number,
  isFooter: (node: ProseMirrorNode) => boolean
): boolean {
  const resolved = doc.resolve(position)
  return resolved.depth > 0 && !isFooter(resolved.node(1))
}

/**
 * Whether a mouse click is left to ProseMirror: on a block itself, or below
 * a last block that is not a footer (a quote the user writes after). Below
 * a footer (`inside` is -1 there), the caret goes above it instead
 */
export function isMouseClickOnEditable(
  pointerType: string,
  position: { inside: number } | null,
  doc: ProseMirrorNode,
  isFooter: (node: ProseMirrorNode) => boolean
): boolean {
  const onBlock = (position?.inside ?? -1) >= 0
  const endsWithFooter = doc.lastChild !== null && isFooter(doc.lastChild)
  return pointerType === 'mouse' && (onBlock || !endsWithFooter)
}

/** Whether a click is on the controls of a block (its edit button), which do their own thing */
function isOnBlockControl(target: EventTarget | null): boolean {
  // Not `instanceof`: the editor may be in another document
  const element = target as Element | null
  return (
    element?.nodeType === Node.ELEMENT_NODE &&
    element.closest('button, a, input') !== null
  )
}

/** The last block when it is neither a footer nor a text block (a quote) */
function lastBlockToWriteAfter(
  doc: ProseMirrorNode,
  isFooter: (node: ProseMirrorNode) => boolean
): ProseMirrorNode | null {
  const { lastChild } = doc
  if (lastChild === null || lastChild.isTextblock) return null
  return isFooter(lastChild) ? null : lastChild
}

/** Whether `clientY` is below the last block of the editor */
function isBelowLastBlock(
  view: EditorView,
  lastBlock: ProseMirrorNode,
  clientY: number
): boolean {
  const end = view.state.doc.content.size
  const dom = view.nodeDOM(end - lastBlock.nodeSize) as Element | null
  if (dom?.nodeType !== Node.ELEMENT_NODE) return false
  return clientY > dom.getBoundingClientRect().bottom
}

/**
 * After a click below a last block that is neither a footer nor a text
 * block (a quote), an empty paragraph after it holding the caret, as mail
 * clients write after the quote. Null for any other click
 */
export function paragraphAfterLastBlock(
  view: EditorView,
  clientY: number,
  isFooter: (node: ProseMirrorNode) => boolean
): Transaction | null {
  const { doc, tr, schema } = view.state
  const lastBlock = lastBlockToWriteAfter(doc, isFooter)
  const paragraph = schema.nodes.paragraph
  if (!lastBlock || !paragraph) return null
  if (!isBelowLastBlock(view, lastBlock, clientY)) return null
  const end = doc.content.size
  tr.insert(end, paragraph.create())
  return tr.setSelection(TextSelection.create(tr.doc, end + 1))
}

/**
 * A paragraph at the start of a document made of footer blocks only, null
 * when the document has something to type in.
 */
export function ensureEditableBlock(
  doc: ProseMirrorNode,
  tr: Transaction,
  isFooter: (node: ProseMirrorNode) => boolean
): Transaction | null {
  const paragraph = doc.type.schema.nodes.paragraph
  if (!paragraph || doc.childCount === 0) return null
  for (let index = 0; index < doc.childCount; index += 1) {
    if (!isFooter(doc.child(index))) return null
  }
  return tr.insert(0, paragraph.create())
}

/**
 * Keeps somewhere to type above the footer blocks (signature, quoted
 * message) without an empty paragraph always trailing the document:
 *
 * - a click below the editable content (on the footer, or in the padding
 *   under it) puts the caret at the end of that content, creating an empty
 *   paragraph there when the content does not end with one (a table, an
 *   image block);
 * - after a tap there (touch, pen), the caret goes to the end of the
 *   editable content: the footer cannot hold it;
 * - a document left with footer blocks only gets a paragraph back above
 *   them.
 */
export const SmartTrailingBlock = Extension.create<SmartTrailingBlockOptions>({
  name: 'smartTrailingBlock',

  addOptions() {
    return { isFooter: () => false }
  },

  addProseMirrorPlugins() {
    const { isFooter } = this.options
    // Pointer type of the ongoing click, recorded outside ProseMirror: the
    // footer blocks' node views swallow the events raised inside them
    let lastPointerType = 'mouse'

    return [
      new Plugin({
        key: new PluginKey('smartTrailingBlock'),
        view: editorView => {
          const container = editorView.dom.parentElement
          const handlePointerDown = (event: PointerEvent): void => {
            lastPointerType = event.pointerType
          }
          container?.addEventListener('pointerdown', handlePointerDown, true)
          return {
            destroy: () => {
              container?.removeEventListener(
                'pointerdown',
                handlePointerDown,
                true
              )
            }
          }
        },
        props: {
          handleDOMEvents: {
            click: (view, event) => {
              if (isOnBlockControl(event.target)) return false
              const afterLast = paragraphAfterLastBlock(
                view,
                event.clientY,
                isFooter
              )
              if (afterLast) {
                view.dispatch(afterLast.scrollIntoView())
                view.focus()
                return true
              }
              const info = findTrailingBlock(view.state.doc, isFooter)
              const position = view.posAtCoords({
                left: event.clientX,
                top: event.clientY
              })
              // A click in the editable content, or in a block after the
              // footer that is not one (a quote the user edits):
              // ProseMirror's business
              if (position && position.pos < info.editableEnd) return false
              if (
                position &&
                isInEditableBlock(view.state.doc, position.pos, isFooter)
              ) {
                return false
              }
              // A click on a footer when the content ends with a text
              // block: the mouse selects that block (Delete removes it)
              if (
                !info.needsParagraph &&
                isMouseClickOnEditable(
                  lastPointerType,
                  position,
                  view.state.doc,
                  isFooter
                )
              ) {
                return false
              }
              const { tr, schema } = view.state
              const paragraph = schema.nodes.paragraph
              if (info.needsParagraph && paragraph) {
                tr.insert(info.editableEnd, paragraph.create())
                tr.setSelection(
                  TextSelection.create(tr.doc, info.editableEnd + 1)
                )
              } else {
                tr.setSelection(
                  Selection.near(tr.doc.resolve(info.editableEnd), -1)
                )
              }
              view.dispatch(tr.scrollIntoView())
              view.focus()
              return true
            }
          }
        },
        appendTransaction: (transactions, _oldState, newState) => {
          if (!transactions.some(transaction => transaction.docChanged)) {
            return null
          }
          return ensureEditableBlock(newState.doc, newState.tr, isFooter)
        }
      })
    ]
  }
})
