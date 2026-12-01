import HeroParticles from './HeroParticles.jsx';
import { APP_NAME, TAGLINE } from './copy.js';

export default function Hero({ onNext }) {
  return (
    <section className="hero" aria-label={`${APP_NAME}: ${TAGLINE}`}>
      <div className="hero__poster">
        <div className="hero__frame">
          <HeroParticles maskSrc="/hero/poster-particle-mask.png" />
          <p className="hero__tagline"><span>{APP_NAME}</span> {TAGLINE}</p>
        </div>
      </div>
      <button type="button" className="hero__scroll" onClick={onNext} aria-label="Scroll to About Us">
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
    </section>
  );
}
