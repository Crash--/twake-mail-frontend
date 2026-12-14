// Texts of this deployment, in place of the ones of Twake Mail.
// Copy this file to `public/i18n-overrides.js` (development) or mount it as
// `/usr/share/nginx/html/i18n-overrides.js` (Docker image), next to .env.js.
// Without it, the product texts show.
//
// Per language code (en, fr, ru, vi, it, de, mn, es): the dotted path of a
// text in common/src/locales/<lang>.json, and the text to show instead. A
// text keeps the %{placeholders} of the one it replaces, and its plural forms
// separated by ||||. A key the product does not have changes nothing.
// Here, team mailboxes are named after units.
var I18N_OVERRIDES = {
  fr: {
    'sidebar.teamMailboxes': "Boîtes d'unité",
    'folders.visibility.team': "Boîtes d'unité",
    'delegation.switcher.team': "Boîtes d'unité",
    'delegation.teams.listTitle':
      "Boîte d'unité (%{smart_count}) |||| Boîtes d'unité (%{smart_count})",
    'delegation.remove.teamTitle': "Quitter cette boîte d'unité ?",
    'delegation.remove.teamOf': "Quitter la boîte d'unité %{name}",
    'delegation.toasts.leftTeam': "Vous avez quitté la boîte d'unité %{name}",
    'delegation.banner.team':
      "Vous êtes dans la boîte d'unité %{name} (%{email}). Les e-mails envoyés d'ici partent de cette adresse."
  },
  en: {
    'sidebar.teamMailboxes': 'Unit mailboxes',
    'folders.visibility.team': 'Unit mailboxes',
    'delegation.switcher.team': 'Unit mailboxes',
    'delegation.teams.listTitle':
      'Unit mailbox (%{smart_count}) |||| Unit mailboxes (%{smart_count})',
    'delegation.remove.teamTitle': 'Leave this unit mailbox?',
    'delegation.remove.teamOf': 'Leave the unit mailbox %{name}',
    'delegation.toasts.leftTeam': 'You left the unit mailbox %{name}',
    'delegation.banner.team':
      'You are in the unit mailbox %{name} (%{email}). Emails you send from here go out from this address.'
  }
}
