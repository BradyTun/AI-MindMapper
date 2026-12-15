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
          <div className="landing-preview-top"><span /><span /><span /><span className="demo-pill"><Wand2 size={12} /> AI generating...</span></div>
          <div className="landing-preview-body">
            <svg className="demo-map" viewBox="0 0 860 340" role="img" aria-label="Animated mind map demo">
              <defs>
                <filter id="glow"><feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#000" floodOpacity=".35"/></filter>
              </defs>
              <path className="demo-line l1" d="M350 170 C300 170 250 95 210 95" />
              <path className="demo-line l2" d="M510 170 C560 170 610 95 650 95" />
              <path className="demo-line l3" d="M350 170 C300 170 250 255 210 255" />
              <path className="demo-line l4" d="M510 170 C560 170 610 255 650 255" />
              <g className="demo-node n0">
                <rect x="330" y="136" rx="12" ry="12" width="200" height="68" fill="#25245b" stroke="#818cf8" />
                <text x="430" y="176" textAnchor="middle" fill="#f4f5ff" fontSize="22" fontFamily="Georgia,serif">Coffee cart launch</text>
              </g>
              <g className="demo-node n1">
                <rect x="70" y="68" rx="10" ry="10" width="140" height="54" fill="#28234a" stroke="#a5b4fc" />
                <text x="140" y="101" textAnchor="middle" fill="#ede9fe" fontSize="16" fontFamily="Arial,sans-serif">Product</text>
              </g>
              <g className="demo-node n2">
                <rect x="650" y="68" rx="10" ry="10" width="150" height="54" fill="#162e29" stroke="#6ee7b7" />
                <text x="725" y="101" textAnchor="middle" fill="#d1fae5" fontSize="16" fontFamily="Arial,sans-serif">Marketing</text>
              </g>
              <g className="demo-node n3">
                <rect x="60" y="228" rx="10" ry="10" width="150" height="54" fill="#342116" stroke="#fdba74" />
                <text x="135" y="261" textAnchor="middle" fill="#ffedd5" fontSize="16" fontFamily="Arial,sans-serif">Operations</text>
              </g>
              <g className="demo-node n4">
                <rect x="650" y="228" rx="10" ry="10" width="140" height="54" fill="#172c44" stroke="#7dd3fc" />
                <text x="720" y="261" textAnchor="middle" fill="#e0f2fe" fontSize="16" fontFamily="Arial,sans-serif">Finances</text>
              </g>
            </svg>
            <p className="landing-preview-note"><Wand2 size={14} /> <span className="demo-typed">Prompt: &quot;Create a launch plan for a mobile coffee cart&quot;<span className="demo-cursor">|</span></span></p>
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
