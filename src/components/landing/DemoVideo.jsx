import { useState } from 'react'
import SectionLabel from './SectionLabel.jsx'

const DEMO_VIDEO_ID = 'k4QXjT7p-_0'
const VIDEO_THUMB = 'https://images.unsplash.com/photo-1609177336889-4e69aa3b1ff6?auto=format&fit=crop&w=900&h=500&q=80'

export default function DemoVideo() {
  const [playing, setPlaying] = useState(false)

  return (
    <section className="demo-section">
      <SectionLabel number="05" centered dark>DEMO</SectionLabel>
      <h2 className="demo-heading">Watch the TagMi App Demo Video</h2>
      <div className="video-frame">
        {playing ? (
          <iframe
            className="video-iframe"
            src={`https://www.youtube.com/embed/${DEMO_VIDEO_ID}?autoplay=1&rel=0`}
            title="TagMi Product Walkthrough"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <div className="video-thumb-wrap" onClick={() => setPlaying(true)}>
            <img src={VIDEO_THUMB} alt="TagMi demo thumbnail" className="video-thumb" />
            <div className="video-thumb-overlay">
              <button className="video-play-btn" aria-label="Play video">▶</button>
              <p className="video-caption">TagMi — Product Walkthrough</p>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
