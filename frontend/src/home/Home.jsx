import { useCallback, useEffect, useRef, useState } from 'react';
import AuthModal from '../AuthModal.jsx';
import { navigate } from '../router.js';
import About from './About.jsx';
import Contact from './Contact.jsx';
import Footer from './Footer.jsx';
import Header from './Header.jsx';
import Hero from './Hero.jsx';
import OurData from './OurData.jsx';
import { useReducedMotion } from './useReducedMotion.js';
import { getToken, setToken } from '../api.js';
import '../theme/tokens.css';
import './home.css';
import './map/map.css';

// Parallax scroll adapted from Keith Clark's pure-CSS technique: a perspective scroll container, groups that slide over / under
// each other (z-index 5, 3, 4, 2), and layers at different depths (back layers drift slower than the base layer).
export default function Home() {
  const scroller = useRef(null);
  const reduced = useReducedMotion();
  const [auth, setAuth] = useState('');
  const [solid, setSolid] = useState(false);

  useEffect(() => {
    document.body.classList.add('home-active');
    document.title = 'EARLIER: Anticipate displacement. Act earlier.';
    return () => document.body.classList.remove('home-active');
  }, []);

  useEffect(() => {
    const el = scroller.current;
    const onScroll = () => setSolid(el.scrollTop > 24);
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const go = useCallback((name) => {
    const el = scroller.current;
    const group = el.querySelector(`[data-group="${name}"]`);
    if (!group) return;
    el.scrollTo({ top: group.offsetTop, behavior: reduced ? 'auto' : 'smooth' });
  }, [reduced]);

  const open = (mode) => (getToken() ? navigate('/app') : setAuth(mode));

  return (
    <div className={`home-root${solid ? ' is-scrolled' : ''}`}>
      <Header onLogin={() => open('Log in')} onSignup={() => open('Sign up')} onAbout={() => go('about')} onTop={() => go('top')} />
      <main className="parallax" ref={scroller} id="home-scroller">
        <div className="parallax__group group-hero" data-group="top">
          <div className="parallax__layer parallax__layer--base"><Hero onNext={() => go('about')} /></div>
        </div>
        <div className="parallax__group group-about" data-group="about">
          <div className="parallax__layer parallax__layer--back about-bg" aria-hidden="true">
            <div className="about-bg__top"><i /><i /></div>
            <div className="about-bg__row"><i /><i /><i /></div>
          </div>
          <div className="parallax__layer parallax__layer--base"><About /></div>
        </div>
        <div className="parallax__group group-data" data-group="data">
          <div className="parallax__layer parallax__layer--base"><OurData /></div>
        </div>
        <div className="parallax__group group-contact" data-group="contact">
          <div className="parallax__layer parallax__layer--back contact-bg" aria-hidden="true" />
          <div className="parallax__layer parallax__layer--base">
            <Contact />
            <Footer onLogin={() => open('Log in')} onSignup={() => open('Sign up')} go={go} />
          </div>
        </div>
      </main>
      {auth && (
        <AuthModal
          mode={auth === 'Sign up' ? 'signup' : 'login'}
          onClose={() => setAuth('')}
          onSwitch={(m) => setAuth(m === 'signup' ? 'Sign up' : 'Log in')}
          onSession={(session) => { setToken(session.token); navigate('/app'); }}
        />
      )}
    </div>
  );
}
