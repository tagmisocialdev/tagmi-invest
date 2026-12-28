const PATHS = {
  menu: <path d="M4 8h16M4 16h16" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  check: <><circle cx="12" cy="12" r="9" /><path d="M8 12.3l2.7 2.7L16 9.5" /></>,
  pie: <><path d="M12 3a9 9 0 1 0 9 9h-9z" /><path d="M16 3.6A9 9 0 0 1 20.4 8H16z" /></>,
  share: <><circle cx="8" cy="9" r="3.2" /><path d="M2.5 19c.6-3 2.7-4.6 5.5-4.6s4.9 1.6 5.5 4.6" /><path d="M16 6.2a3 3 0 0 1 0 5.7M17.5 14.8c2.2.5 3.6 1.9 4 4.2" /></>,
  profit: <path d="M4 17l5.5-5.5 3.5 3.5L20 8M14.5 8H20v5.5" />,
  certificate: <><path d="M6 3h12a1 1 0 0 1 1 1v16l-3.5-2-3.5 2-3.5-2L5 20V4a1 1 0 0 1 1-1z" /><path d="M9 8h6M9 12h6" /></>,
  home: <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" />,
  add: <><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></>,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  play: <path d="M8 5.5v13l11-6.5z" fill="currentColor" />,
}

/** A decorative line icon. Always pair it with text or an aria-label. */
export default function Icon({ name }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  )
}
