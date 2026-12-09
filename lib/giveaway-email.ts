/** Identity matching only. Keep the original address for verification and delivery. */
export function giveawayEmailIdentity(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 254) return null
  const email = value.trim().toLowerCase()
  if (/[\u0000-\u001f\u007f]/.test(email) || !/^[^\s@<>"\\]+@[^\s@<>"\\]+\.[^\s@<>"\\]+$/.test(email)) return null
  const [mailbox, domain] = email.split('@')
  // Consumer Gmail dots and plus tags share an inbox. Other providers and
  // Workspace domains can assign those addresses to different people.
  // https://support.google.com/mail/answer/7436150
  if (domain !== 'gmail.com') return email
  const gmailMailbox = mailbox.split('+', 1)[0].replace(/\./g, '')
  return /^[a-z0-9]+$/.test(gmailMailbox) ? `${gmailMailbox}@gmail.com` : null
}
