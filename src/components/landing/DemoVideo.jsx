import { useState } from 'react'
import Icon from '../Icon.jsx'

const DEMO_VIDEO_ID = 'k4QXjT7p-_0'
const VIDEO_THUMB = 'https://images.unsplash.com/photo-1609177336889-4e69aa3b1ff6?auto=format&fit=crop&w=900&h=500&q=80'

export default function DemoVideo() {
  const [playing, setPlaying] = useState(false)

  return (
    <section className="section">
      <h2>Watch the TagMi app demo</h2>
      <div className="video-frame">
        {playing ? (
          <iframe
            src={`https://www.youtube.com/embed/${DEMO_VIDEO_ID}?autoplay=1&playsinline=1&rel=0`}
            title="TagMi Product Walkthrough"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <button type="button" aria-label="Play the TagMi product walkthrough" onClick={() => setPlaying(true)}>
            <img src={VIDEO_THUMB} alt="" width="900" height="500" loading="lazy" />
            <span className="video-play"><Icon name="play" /></span>
          </button>
        )}
      </div>
    </section>
  )
}
