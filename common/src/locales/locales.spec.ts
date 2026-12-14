import de from './de.json'
import en from './en.json'
import es from './es.json'
import fr from './fr.json'
import italian from './it.json'
import mn from './mn.json'
import ru from './ru.json'
import vi from './vi.json'

interface Dictionary {
  [key: string]: string | Dictionary
}

function collectKeys(dictionary: Dictionary, prefix = ''): string[] {
  return Object.entries(dictionary).flatMap(([key, value]) =>
    typeof value === 'string'
      ? [`${prefix}${key}`]
      : collectKeys(value, `${prefix}${key}.`)
  )
}

describe('locales', () => {
  const englishKeys = collectKeys(en).sort()

  it.each([
    ['fr', fr],
    ['ru', ru],
    ['vi', vi],
    ['it', italian],
    ['de', de],
    ['mn', mn],
    ['es', es]
  ])('%s has exactly the English keys', (_lang, dictionary) => {
    expect(collectKeys(dictionary).sort()).toEqual(englishKeys)
  })

  // The product name, in the titles and the name of the logo that shows it
  it.each([fr, ru, vi, italian, de, mn, es])(
    'keeps the product name untranslated',
    dictionary => {
      expect(dictionary.app.name).toBe('Twake Mail')
    }
  )

  // A row name says whether the email is starred or marked important by its
  // sender: the two states need two words
  it.each([
    ['en', en],
    ['fr', fr],
    ['ru', ru],
    ['vi', vi],
    ['it', italian],
    ['de', de],
    ['mn', mn],
    ['es', es]
  ])('%s tells starred from important', (_lang, dictionary) => {
    expect(dictionary.email.starred).not.toBe(dictionary.email.important)
    expect(dictionary.mailbox.starred).not.toBe(dictionary.email.important)
  })

  // The Preferences section is listed under, and titled after, the Settings page
  it.each([
    ['en', en],
    ['fr', fr],
    ['ru', ru],
    ['vi', vi],
    ['it', italian],
    ['de', de],
    ['mn', mn],
    ['es', es]
  ])('%s names Preferences apart from Settings', (_lang, dictionary) => {
    expect(dictionary.settings.sections.preferences.title).not.toBe(
      dictionary.settings.title
    )
  })

  // The Outbox folder link and the sign-out action must not share a name
  it.each([
    ['en', en],
    ['fr', fr],
    ['ru', ru],
    ['vi', vi],
    ['it', italian],
    ['de', de],
    ['mn', mn],
    ['es', es]
  ])('%s names the Outbox apart from Sign out', (_lang, dictionary) => {
    expect(dictionary.mailbox.roles.outbox).not.toBe(dictionary.topbar.logout)
  })
})
