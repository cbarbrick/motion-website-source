// The owner's original PDF, preserved byte-for-byte. This acknowledgment is
// separate from signing the standard affiliate offer or a completed athlete deal.
export const PARTNERSHIP_DOCUMENT = {
  title: 'MOTION Athlete Partnership Agreement',
  url: '/agreements/motion-athlete-agreement-2026-11-19.pdf',
  version: 'motion-athlete-pdf-2026-11-19',
  sha256: '676fb48e047df77fcfa17edd0a867e5272a71408087f59ab2f34fd6e34110d30',
} as const

export const PARTNERSHIP_ACKNOWLEDGMENT_TEXT = 'I have read and acknowledge the MOTION Athlete Partnership Agreement PDF. I understand that an individual athlete partnership requires completed partnership details, Schedule A, and separate signatures.'

export function requirePartnershipAcknowledgment(input: Record<string, unknown>) {
  if (input.partnershipAcknowledged !== true) {
    throw new Error('Read and acknowledge the Athlete Partnership Agreement PDF before continuing.')
  }
  if (input.partnershipDocumentVersion !== PARTNERSHIP_DOCUMENT.version || input.partnershipDocumentHash !== PARTNERSHIP_DOCUMENT.sha256) {
    throw new Error('Reload and review the current Athlete Partnership Agreement PDF before continuing.')
  }
  return {
    kind: 'document_acknowledgment' as const,
    acknowledged: true as const,
    acknowledgedAt: new Date().toISOString(),
    text: PARTNERSHIP_ACKNOWLEDGMENT_TEXT,
    document: PARTNERSHIP_DOCUMENT,
  }
}

export function getPartnershipAcknowledgment(consent: unknown) {
  if (!consent || typeof consent !== 'object') return null
  const record = (consent as Record<string, unknown>).partnershipAcknowledgment
  if (!record || typeof record !== 'object') return null
  const ack = record as ReturnType<typeof requirePartnershipAcknowledgment>
  if (ack.kind !== 'document_acknowledgment' || ack.acknowledged !== true ||
      ack.document?.version !== PARTNERSHIP_DOCUMENT.version || ack.document?.sha256 !== PARTNERSHIP_DOCUMENT.sha256 ||
      ack.document?.url !== PARTNERSHIP_DOCUMENT.url || ack.text !== PARTNERSHIP_ACKNOWLEDGMENT_TEXT ||
      typeof ack.acknowledgedAt !== 'string' || !Number.isFinite(Date.parse(ack.acknowledgedAt))) return null
  return ack
}
