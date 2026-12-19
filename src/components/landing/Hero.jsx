import { Link } from 'react-router-dom'
import { formatMoney, priceAt } from '../../../shared/offering.js'
import heroImg from '../../assets/hero.png'

export default function Hero() {
  return (
    <section className="hero" id="home">
      <div className="hero-left">
        <div className="hero-badge">INVESTOR BACKED RAISE</div>
        <h1 className="hero-heading">
          OWN A STAKE IN<br />
          THE FUTURE OF<br />
          <span className="lime-text">CREATOR TECH</span>
        </h1>
        <p className="hero-sub">
          Buy units online from {formatMoney(priceAt(), 'USD')} and get your share certificate as soon as your payment is confirmed.
        </p>
        <div className="hero-actions">
          <Link to="/invest" className="btn-primary lg">Buy units</Link>
          <a href="#calculator" className="btn-ghost lg">Calculate your stake</a>
        </div>
        <a href="#investor-doc" className="hero-doc">Read the investor document first</a>
      </div>
      <div className="hero-right">
        <img src={heroImg} alt="TagMi creators" className="hero-img" />
      </div>
    </section>
  )
}
