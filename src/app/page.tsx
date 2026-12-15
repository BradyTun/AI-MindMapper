import Link from 'next/link';
import { ArrowRight, Sparkles, Shield, FolderTree, Wand2, Check } from 'lucide-react';
import { LandingDemo } from '@/components/landing-demo';

export default function Landing() {
  return <main className="landing">
    <header className="landing-header">
      <div className="landing-brand"><span className="logo-symbol"><Sparkles size={18} /></span><span>Brady Maps</span></div>
      <nav className="landing-nav">
        <a href="#features">Features</a>
        <a href="#pricing">Pricing</a>
        <Link href="/login" className="secondary-button">Sign in</Link>
        <Link href="/signup" className="primary-button">Get started free</Link>
      </nav>
    </header>

    <section className="landing-hero">
      <div className="landing-hero-copy">
        <p className="eyebrow">AI MIND MAPPING FOR THINKERS</p>
        <h1>Turn ideas into clear mind maps.</h1>
        <p className="landing-sub">Brainstorm on a visual canvas. Give AI a prompt to build your first map.</p>
        <div className="landing-cta">
          <Link href="/signup" className="primary-button">Create free account <ArrowRight size={16} /></Link>
          <Link href="/login" className="secondary-button">Sign in</Link>
        </div>
      </div>
      <LandingDemo />
    </section>

    <section id="features" className="landing-section">
      <div className="landing-section-head">
        <p className="eyebrow">FEATURES</p>
        <h2>Everything you need to think visually.</h2>
      </div>
      <div className="landing-grid">
        <article className="landing-feature"><div className="landing-feature-icon"><Wand2 size={20} /></div><h3>Prompt to mind map</h3><p>Generate a new map from a prompt, or ask AI to edit your current map with full context.</p></article>
        <article className="landing-feature"><div className="landing-feature-icon"><FolderTree size={20} /></div><h3>Organized workspace</h3><p>Keep maps in folders, search, duplicate, import/export, and pick up where you left off.</p></article>
        <article className="landing-feature"><div className="landing-feature-icon"><Shield size={20} /></div><h3>Private by account</h3><p>Your maps are saved to your account. Sign in from anywhere and access your workspace.</p></article>
      </div>
    </section>

    <section id="pricing" className="landing-section">
      <div className="landing-section-head">
        <p className="eyebrow">PRICING</p>
        <h2>Simple pricing. Start free.</h2>
      </div>
      <div className="pricing-card">
        <div className="pricing-card-main">
          <div className="pricing-badge">Personal</div>
          <p className="pricing-name">Free</p>
          <div className="pricing-price-row"><span className="pricing-price">$0</span><span className="pricing-price-note">/ forever</span></div>
          <p className="pricing-desc">Everything you need to turn messy ideas into clear mind maps.</p>
          <Link href="/signup" className="primary-button pricing-cta">Start free <ArrowRight size={16} /></Link>
          <p className="pricing-small">No credit card required</p>
        </div>
        <div className="pricing-card-features">
          <p className="pricing-features-title">What&apos;s included</p>
          <ul className="pricing-list">
            <li><Check size={16} /> Unlimited mind maps</li>
            <li><Check size={16} /> AI prompt-to-map generation</li>
            <li><Check size={16} /> AI edit current map</li>
            <li><Check size={16} /> Folders, import &amp; export</li>
            <li><Check size={16} /> Cloud autosave</li>
            <li><Check size={16} /> Private account workspace</li>
          </ul>
        </div>
      </div>
    </section>

    <footer className="landing-footer">
      <span>? {new Date().getFullYear()} Brady Maps</span>
      <div className="landing-footer-links"><Link href="/login">Sign in</Link><Link href="/signup">Create account</Link></div>
    </footer>
  </main>;
}
