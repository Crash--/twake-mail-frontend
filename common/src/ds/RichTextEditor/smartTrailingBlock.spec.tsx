// Cases adapted from Messages (suitenumerique/messages,
// smart-trailing-block.test.ts), MIT License, Copyright (c) 2025 Direction
// Interministérielle du Numérique - Gouvernement Français.
import { Editor, type Extensions } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import StarterKit from '@tiptap/starter-kit'

import { HtmlBlock } from './htmlBlock'
import { QuoteBlock } from './quoteBlock'
import {
  ensureEditableBlock,
  findTrailingBlock,
  isInEditableBlock,
  isMouseClickOnEditable,
  paragraphAfterLastBlock,
  SmartTrailingBlock
} from './smartTrailingBlock'

function isFooter(node: ProseMirrorNode): boolean {
  return node.type.name === 'htmlBlock' && node.attrs.kind !== 'other'
}

const SIGNATURE = '<div data-html-block="signature">-- Me</div>'
const QUOTE = '<div data-html-block="quote"><blockquote>Hi</blockquote></div>'

function makeEditor(content: string, extensions: Extensions = []): Editor {
  return new Editor({
    extensions: [
      StarterKit.configure({ trailingNode: false }),
      HtmlBlock,
      ...extensions,
      SmartTrailingBlock.configure({ isFooter })
    ],
    element: document.createElement('div'),
    content
  })
}

/** An editor where the quote is a quote block the user edits, not a footer */
function makeQuoteEditor(content: string): Editor {
  return makeEditor(content, [QuoteBlock])
}

describe('findTrailingBlock', () => {
  it('ends the editable content before the first footer block', () => {
    const editor = makeEditor(`<p>Hello</p>${SIGNATURE}${QUOTE}`)
    const info = findTrailingBlock(editor.state.doc, isFooter)

    // <p>Hello</p>: 5 characters plus the paragraph's two boundaries
    expect(info).toEqual({ editableEnd: 7, needsParagraph: false })
    editor.destroy()
  })

  it('needs a paragraph when the content ends with something else than text', () => {
    const editor = makeEditor(`<ul><li><p>item</p></li></ul>${QUOTE}`)

    expect(findTrailingBlock(editor.state.doc, isFooter).needsParagraph).toBe(
      true
    )
    editor.destroy()
  })

  it('needs a paragraph when the footer comes first', () => {
    const editor = makeEditor(`${SIGNATURE}<p>after</p>`)

    expect(findTrailingBlock(editor.state.doc, isFooter)).toEqual({
      editableEnd: 0,
      needsParagraph: true
    })
    editor.destroy()
  })

  it('counts every block when there is no footer', () => {
    const editor = makeEditor('<p>One</p><p>Two</p>')

    expect(findTrailingBlock(editor.state.doc, isFooter)).toEqual({
      editableEnd: editor.state.doc.content.size,
      needsParagraph: false
    })
    editor.destroy()
  })
})

describe('SmartTrailingBlock', () => {
  it('gives a paragraph back above the footer once the text is deleted', () => {
    const editor = makeEditor(`<p>Hello</p>${SIGNATURE}`)
    const paragraphEnd = editor.state.doc.child(0).nodeSize

    editor.commands.deleteRange({ from: 0, to: paragraphEnd })

    const doc = editor.state.doc
    expect(doc.childCount).toBe(2)
    expect(doc.child(0).type.name).toBe('paragraph')
    expect(doc.child(1).attrs.kind).toBe('signature')
    editor.destroy()
  })

  it('leaves a document with something to type in alone', () => {
    const editor = makeEditor(
      `<p>Hello</p><div data-html-block="other">x</div>`
    )

    expect(
      ensureEditableBlock(editor.state.doc, editor.state.tr, isFooter)
    ).toBe(null)
    editor.destroy()
  })
})

describe('isInEditableBlock', () => {
  it('tells the editable quote after the signature from the gaps around the signature', () => {
    const editor = makeQuoteEditor(`<p>Hello</p>${SIGNATURE}${QUOTE}`)
    const { doc } = editor.state
    // <p>Hello</p> is 7 long, the signature (an atom) 1
    const inQuote = 7 + 1 + 3

    expect(doc.child(2).type.name).toBe('quoteBlock')
    expect(isInEditableBlock(doc, inQuote, isFooter)).toBe(true)
    // Next to the signature (an atom has no position inside): in no block
    expect(isInEditableBlock(doc, 7, isFooter)).toBe(false)
    expect(isInEditableBlock(doc, 8, isFooter)).toBe(false)
    editor.destroy()
  })
})

describe('isMouseClickOnEditable', () => {
  const endsWithQuote = makeQuoteEditor(`<p>Hello</p>${QUOTE}`).state.doc
  const endsWithSignature = makeEditor(`<p>Hello</p>${SIGNATURE}`).state.doc

  it('is true for a mouse click on a block, or below a last block that is not a footer', () => {
    const onBlock = { inside: 7 }
    expect(
      isMouseClickOnEditable('mouse', onBlock, endsWithSignature, isFooter)
    ).toBe(true)
    expect(
      isMouseClickOnEditable(
        'mouse',
        { inside: 0 },
        endsWithSignature,
        isFooter
      )
    ).toBe(true)
    expect(
      isMouseClickOnEditable('mouse', { inside: -1 }, endsWithQuote, isFooter)
    ).toBe(true)
    expect(isMouseClickOnEditable('mouse', null, endsWithQuote, isFooter)).toBe(
      true
    )
  })

  it('is false below a last footer block, or with touch', () => {
    expect(
      isMouseClickOnEditable(
        'mouse',
        { inside: -1 },
        endsWithSignature,
        isFooter
      )
    ).toBe(false)
    expect(
      isMouseClickOnEditable('mouse', null, endsWithSignature, isFooter)
    ).toBe(false)
    expect(
      isMouseClickOnEditable('touch', { inside: 7 }, endsWithQuote, isFooter)
    ).toBe(false)
  })
})

describe('paragraphAfterLastBlock', () => {
  // jsdom lays nothing out: every block ends at 0
  it('adds a paragraph holding the caret after a last quote, for a click below it', () => {
    const editor = makeQuoteEditor(`<p>Hello</p>${SIGNATURE}${QUOTE}`)
    const end = editor.state.doc.content.size

    const tr = paragraphAfterLastBlock(editor.view, 10, isFooter)

    expect(tr?.doc.lastChild?.type.name).toBe('paragraph')
    expect(tr?.selection.from).toBe(end + 1)
    editor.destroy()
  })

  it('leaves the click alone on the last block, below a footer or a text block', () => {
    const quote = makeQuoteEditor(`<p>Hello</p>${QUOTE}`)
    const signature = makeQuoteEditor(`<p>Hello</p>${SIGNATURE}`)
    const text = makeQuoteEditor(`${QUOTE}<p>Answer</p>`)

    expect(paragraphAfterLastBlock(quote.view, 0, isFooter)).toBe(null)
    expect(paragraphAfterLastBlock(signature.view, 10, isFooter)).toBe(null)
    expect(paragraphAfterLastBlock(text.view, 10, isFooter)).toBe(null)
    for (const editor of [quote, signature, text]) editor.destroy()
  })
})
