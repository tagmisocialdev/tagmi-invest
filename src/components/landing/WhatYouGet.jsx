const FEATURES = [
  {
    icon: '◷', iconBg: '#bef264', iconColor: '#3f6212',
    title: 'Equity Ownership',
    desc: 'Equity ownership proportional to the units you hold.',
  },
  {
    icon: '↗', iconBg: '#fde047', iconColor: '#713f12',
    title: 'Profit Sharing',
    desc: 'Profit sharing based on the company distribution policy.',
  },
  {
    icon: '◎', iconBg: '#7c3aed', iconColor: '#fff',
    title: 'Digital Certificate of Ownership',
    desc: 'A digital Certificate of Ownership provided for your stake.',
  },
]

export default function WhatYouGet() {
  return (
    <section className="wyg-section">
      <h2 className="wyg-heading">
        <span className="wyg-head-icon">◎</span>
        What You Get
      </h2>
      <div className="wyg-grid">
        {FEATURES.map(f => (
          <div key={f.title} className="wyg-card">
            <div className="wyg-icon" style={{ background: f.iconBg, color: f.iconColor }}>{f.icon}</div>
            <h3 className="wyg-title">{f.title}</h3>
            <p className="wyg-desc">{f.desc}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
