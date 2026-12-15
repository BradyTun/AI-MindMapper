'use client';

import { useEffect, useState } from 'react';
import { ArrowUp, Check, Coffee, LoaderCircle, RotateCcw, Sparkles, Workflow } from 'lucide-react';
import styles from './landing-demo.module.css';

const prompt = 'Plan the launch of a mobile coffee cart.';
const branches = [
  { title: 'Menu', detail: 'Signature drinks', color: styles.menu, path: 'M34 44 C26 44 29 28 25 28' },
  { title: 'Marketing', detail: 'Launch campaign', color: styles.marketing, path: 'M66 44 C74 44 71 28 75 28' },
  { title: 'Operations', detail: 'Cart & permits', color: styles.operations, path: 'M34 57 C26 57 29 73 25 73' },
  { title: 'Budget', detail: 'Costs & pricing', color: styles.budget, path: 'M66 57 C74 57 71 73 75 73' },
];

type Phase = 'typing' | 'loading' | 'drawing' | 'ready';

export function LandingDemo() {
  const [run, setRun] = useState(0);
  const [frame, setFrame] = useState<{ phase: Phase; length: number }>({ phase: 'typing', length: 0 });
  const { phase, length } = frame;

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: number;
    let position = 0;

    function finish() {
      setFrame({ phase: 'ready', length: prompt.length });
    }

    function typeNext() {
      position += 1;
      setFrame({ phase: 'typing', length: position });
      if (position < prompt.length) {
        timer = window.setTimeout(typeNext, prompt[position - 1] === ' ' ? 72 : 34);
        return;
      }
      timer = window.setTimeout(() => {
        setFrame({ phase: 'loading', length: prompt.length });
        timer = window.setTimeout(() => {
          setFrame({ phase: 'drawing', length: prompt.length });
          timer = window.setTimeout(finish, 1170);
        }, 820);
      }, 280);
    }

    function syncMotion() {
      window.clearTimeout(timer);
      timer = window.setTimeout(finish, 0);
    }

    timer = motion.matches ? window.setTimeout(finish, 0) : window.setTimeout(typeNext, 380);
    motion.addEventListener('change', syncMotion);
    return () => {
      window.clearTimeout(timer);
      motion.removeEventListener('change', syncMotion);
    };
  }, [run]);

  const reveal = phase === 'drawing' || phase === 'ready';

  return (
    <figure className={styles.demo} aria-label="Prompt-to-map demo" data-phase={phase}>
      <div className={styles.toolbar}>
        <span><Workflow size={16} /> Map canvas</span>
        <button type="button" className={styles.replay} aria-label="Replay map demo" onClick={() => {
          setFrame({ phase: 'typing', length: 0 });
          setRun(run + 1);
        }}><RotateCcw size={14} /> Replay</button>
      </div>
      <figcaption className="sr-only">A demo of generating a coffee cart launch map with branches for menu, marketing, operations, and budget.</figcaption>
      <div aria-hidden="true">
        <div className={styles.composer}>
          <div className={styles.promptIcon}><Sparkles size={17} /></div>
          <div className={styles.prompt}>
            <span className={styles.label}>Your prompt</span>
            <div className={styles.promptText}>
              <span className={styles.fullPrompt}>{prompt}</span>
              <span className={styles.typed}>{prompt.slice(0, length)}{phase === 'typing' && <span className={styles.caret} />}</span>
            </div>
          </div>
          <div className={`${styles.action} ${phase === 'typing' && length === prompt.length ? styles.submit : ''}`}>
            {phase === 'typing' ? <ArrowUp size={17} /> : phase === 'ready' ? <Check size={16} /> : <LoaderCircle size={16} className={styles.spinner} />}
          </div>
        </div>

        <div className={styles.canvas}>
          <div className={styles.waiting}>
            {phase === 'loading' ? <><LoaderCircle size={17} className={styles.spinner} /> Generating your map…</> : <><Sparkles size={17} /> Your map will appear here</>}
          </div>
          <div className={styles.map} data-visible={reveal} key={run}>
            <svg className={styles.connections} viewBox="0 0 100 100" preserveAspectRatio="none">
              {branches.map(branch => <path key={branch.title} className={branch.color} d={branch.path} pathLength={1} vectorEffect="non-scaling-stroke" />)}
            </svg>
            <div className={styles.root}><Coffee size={18} /><strong>Coffee cart<br />launch</strong></div>
            {branches.map(branch => <div key={branch.title} className={`${styles.branch} ${branch.color}`}><strong>{branch.title}</strong><span>{branch.detail}</span></div>)}
          </div>
        </div>
      </div>
    </figure>
  );
}
