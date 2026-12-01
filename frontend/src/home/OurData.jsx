import { DATA_SECTION } from './copy.js';
import OurDataMap from './map/OurDataMap.jsx';

export default function OurData() {
  return (
    <section className="data" id="data" aria-labelledby="data-title">
      <header className="data__head">
        <h2 id="data-title">{DATA_SECTION.title}</h2>
        <p>{DATA_SECTION.sub}</p>
      </header>
      <OurDataMap />
    </section>
  );
}
