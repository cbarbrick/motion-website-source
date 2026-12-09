import { PARTNERSHIP_DOCUMENT } from '@/lib/partnership-acknowledgment'

export default function PartnershipAgreementDocument() {
  return <div className="am-pdf-document">
    <h3>{PARTNERSHIP_DOCUMENT.title}</h3>
    <p className="am-help">Read the complete 8-page PDF before acknowledging it. This is the athlete partnership template. An individual partnership needs completed details and separate signatures. The standard affiliate agreement below governs this signup.</p>
    <div className="am-pdf-actions">
      <a href={PARTNERSHIP_DOCUMENT.url} target="_blank" rel="noreferrer">Open the full PDF</a>
      <a href={PARTNERSHIP_DOCUMENT.url} download="MOTION-Athlete-Partnership-Agreement.pdf">Download a copy</a>
    </div>
    <details className="am-terms am-pdf-preview">
      <summary>Preview the contract here</summary>
      <iframe src={PARTNERSHIP_DOCUMENT.url} title="MOTION Athlete Partnership Agreement, 8-page PDF" loading="lazy" />
      <p>PDF preview unavailable? Use “Open the full PDF” above.</p>
    </details>
  </div>
}
