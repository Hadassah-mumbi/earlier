import { ABOUT } from './copy.js';

// Layout follows Attachment B: a welcome panel with a photo on top, then a three-column "About us" row.
export default function About() {
  return (
    <section className="about" id="about" aria-labelledby="about-title">
      <div className="about__top">
        <div className="about__welcome"><p>{ABOUT.welcome}</p></div>
        <figure className="about__photo">
          <img src="/img/about-camp.jpg" alt="Rows of tents in a displacement camp under a cloudy sky" loading="lazy" />
        </figure>
      </div>
      <div className="about__row">
        <div className="about__label"><h2 id="about-title">{ABOUT.title}</h2></div>
        <div className="about__copy">{ABOUT.lines.map((line) => <p key={line}>{line}</p>)}</div>
        <div className="about__band" aria-hidden="true" />
      </div>
    </section>
  );
}
