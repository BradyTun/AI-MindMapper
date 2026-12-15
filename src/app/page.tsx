import Link from 'next/link';
import { ArrowRight, Sparkles, Shield, FolderTree, Wand2 } from 'lucide-react';

export default function Landing() {
  return <main className="landing">
    <header className="landing-header">
      <div className="landing-brand"><span className="logo-symbol"><Sparkles size={18} /></span><span>Kyawko Maps</span></div>
      <nav className="landing-nav">
        <a href="#features">Features</a>
        <a href="#pricing">Pricing</a>
        <Link href="/login" className="secondary-button">Sign in</Link>
        <Link href="/signup" className="primary-button">Get started free</Link>
      </nav>
    </header>

    <section className="landing-hero">
      <p className="eyebrow">AI MIND MAPPING FOR THINKERS</p>
      <h1>Turn ideas into clear mind maps.</h1>
      <p className="landing-sub">Kyawko Maps helps you brainstorm, plan, and organize with a fast visual canvas and AI that can generate or refine your map from a prompt.</p>
      <div className="landing-cta">
        <Link href="/signup" className="primary-button">Create free account <ArrowRight size={16} /></Link>
        <Link href="/login" className="secondary-button">Sign in</Link>
      </div>
      <div className="landing-preview">
        <div className="landing-preview-card">
          <div className="landing-preview-top"><span /><span /><span /></div>
          <div className="landing-preview-body">
            <div className="preview-node root">Your idea</div>
            <div className="preview-cols">
              <div className="preview-node">Plan</div>
              <div className="preview-node">Research</div>
              <div className="preview-node">Execute</div>
            </div>
            <p className="landing-preview-note"><Wand2 size={14} /> Prompt: &quot;Create a launch plan for a coffee cart&quot;</p>
          </div>
        </div>
      </div>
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
        <div>
          <p className="pricing-name">Free</p>
          <p className="pricing-price">$0 <span>/ forever</span></p>
          <p className="pricing-desc">For individuals getting ideas out of their head.</p>
        </div>
        <ul className="pricing-list">
          <li>Unlimited mind maps</li>
          <li>AI prompt-to-map generation</li>
          <li>AI edit current map</li>
          <li>Folders, import/export</li>
          <li>Cloud autosave</li>
        </ul>
        <Link href="/signup" className="primary-button">Start free <ArrowRight size={16} /></Link>
      </div>
    </section>

    <footer className="landing-footer">
      <span>© {new Date().getFullYear()} Kyawko Maps</span>
      <div className="landing-footer-links"><Link href="/login">Sign in</Link><Link href="/signup">Create account</Link></div>
    </footer>
  </main>;
}
