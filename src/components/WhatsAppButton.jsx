// Customer care's WhatsApp number: country code first, digits only, without the leading 0.
const WHATSAPP_NUMBER = '2349075307756'
const GREETING = 'Hello TagMi, I need help with my investment.'

export default function WhatsAppButton() {
  return (
    <a
      className="whatsapp-button"
      href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(GREETING)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with customer care on WhatsApp"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 21l1.65-4.8A9 9 0 1 1 8.1 19.6L3 21z" />
        <path d="M9 8.5c0 3.6 2.9 6.5 6.5 6.5l1-1.8-2.2-1.2-1 1a5 5 0 0 1-2.3-2.3l1-1L10.8 7.5 9 8.5z" fill="currentColor" stroke="none" />
      </svg>
      <span>Customer care</span>
    </a>
  )
}
