import Logo from './Logo.jsx';
import { APP_NAME } from './copy.js';

export default function Header({ onLogin, onSignup, onAbout, onTop }) {
  return (
    <header className="home-header">
      <a className="home-brand" href="/" onClick={(event) => { event.preventDefault(); onTop(); }} aria-label={`${APP_NAME} home`}>
        <Logo />
        <span>{APP_NAME}</span>
      </a>
      <nav className="home-header__actions" aria-label="Account and sections">
        <button type="button" className="home-btn home-btn--ghost" onClick={onLogin}>Login</button>
        <button type="button" className="home-btn home-btn--solid" onClick={onSignup}>Signup</button>
        <button type="button" className="home-btn home-btn--ghost" onClick={onAbout}>About Us</button>
      </nav>
    </header>
  );
}
