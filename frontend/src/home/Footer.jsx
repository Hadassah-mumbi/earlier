import Logo from './Logo.jsx';
import { APP_NAME, DATA_LINE } from './copy.js';

export default function Footer({ onLogin, onSignup, go }) {
  const link = (label, onClick) => <li><button type="button" onClick={onClick}>{label}</button></li>;
  return (
    <footer className="home-footer">
      <div className="home-footer__brand">
        <span className="home-brand"><Logo size={30} /><span>{APP_NAME}</span></span>
        <p>{DATA_LINE}</p>
      </div>
      <ul className="home-footer__links" aria-label="Footer">
        {link('Login', onLogin)}
        {link('Signup', onSignup)}
        {link('About Us', () => go('about'))}
        {link('Our Data', () => go('data'))}
        {link('Contact', () => go('contact'))}
      </ul>
      <p className="home-footer__copy">© {new Date().getFullYear()} {APP_NAME}</p>
    </footer>
  );
}
