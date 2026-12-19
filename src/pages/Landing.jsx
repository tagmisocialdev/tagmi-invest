import CallToAction from '../components/landing/CallToAction.jsx'
import DemoVideo from '../components/landing/DemoVideo.jsx'
import EquitySection from '../components/landing/EquitySection.jsx'
import Footer from '../components/landing/Footer.jsx'
import Hero from '../components/landing/Hero.jsx'
import HowItWorks from '../components/landing/HowItWorks.jsx'
import InvestorDoc from '../components/landing/InvestorDoc.jsx'
import MobileApp from '../components/landing/MobileApp.jsx'
import Navbar from '../components/landing/Navbar.jsx'
import ReferralSection from '../components/landing/ReferralSection.jsx'
import Stats from '../components/landing/Stats.jsx'
import TickerBand from '../components/landing/TickerBand.jsx'
import UsdtSection from '../components/landing/UsdtSection.jsx'
import ValueProp from '../components/landing/ValueProp.jsx'
import WhatYouGet from '../components/landing/WhatYouGet.jsx'

export default function Landing() {
  return (
    <div className="app">
      <Navbar />
      <Hero />
      <TickerBand />
      <ValueProp />
      <HowItWorks />
      <Stats />
      <EquitySection />
      <MobileApp />
      <InvestorDoc />
      <WhatYouGet />
      <DemoVideo />
      <UsdtSection />
      <ReferralSection />
      <CallToAction />
      <Footer />
    </div>
  )
}
