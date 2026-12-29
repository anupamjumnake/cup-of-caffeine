import { useEffect, useRef, useState } from 'react'
import { photoUrl } from '../lib/photos.js'

export default function OfferSlider({ offers, describe, quantity, onOrder }) {
  const track = useRef(null)
  const [index, setIndex] = useState(0)
  const [touching, setTouching] = useState(false)
  const count = offers.length

  const go = (n) => track.current.scrollTo({ left: n * track.current.clientWidth, behavior: 'smooth' })

  // Autoplay; the timer restarts after every slide, including a manual swipe
  useEffect(() => {
    if (count < 2 || touching || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setTimeout(() => go((index + 1) % count), 3500)
    return () => clearTimeout(timer)
  }, [index, touching, count])

  return (
    <div className="carousel" aria-roledescription="carousel" aria-label="Offers of the day">
      <div
        className="slides"
        ref={track}
        onScroll={(e) => setIndex(Math.round(e.target.scrollLeft / e.target.clientWidth))}
        onTouchStart={() => setTouching(true)}
        onTouchEnd={() => setTouching(false)}
        onTouchCancel={() => setTouching(false)}
      >
        {offers.map((o) => (
          <div key={o.id} className="slide" style={o.image_path ? { backgroundImage: `linear-gradient(rgb(39 14 6 / .5), rgb(39 14 6 / .8)), url(${photoUrl(o.image_path)})` } : undefined}>
            <a href="#offers">
              <b>{o.title}</b>
              <span>{describe(o)}</span>
            </a>
            <div className="offer-foot">
              <span className="deal">
                {o.old_price > 0 && <s>₹{Number(o.old_price)}</s>}
                <strong>₹{Number(o.price)}{o.show_only && ' Only'}</strong>
              </span>
            {quantity[`o${o.id}`] ? (
              <span className="offer-stepper">
                <button aria-label={`Remove one ${o.title}`} onClick={() => onOrder(o, -1)}>−</button>
                <b>{quantity[`o${o.id}`]}</b>
                <button aria-label={`Add one ${o.title}`} onClick={() => onOrder(o, 1)}>+</button>
              </span>
            ) : (
              <button onClick={() => onOrder(o, 1)}>Order now</button>
            )}
            </div>
          </div>
        ))}
      </div>
      {count > 1 && (
        <div className="dots">
          {offers.map((o, n) => (
            <button key={o.id} aria-label={`Show offer ${n + 1}`} aria-current={n === index} onClick={() => go(n)} />
          ))}
        </div>
      )}
    </div>
  )
}
