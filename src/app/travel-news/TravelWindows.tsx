import type { WindowCard } from '@/services/travelWindows';
import './travel-windows.scss';

function Item({ item }: { item: WindowCard }) {
  return (
    <li>
      <strong>{item.status}</strong>
      <a href={item.href}>{item.title}</a>
      <span>{item.range}</span>
      <small>{item.publisher} · Checked <time dateTime={item.checkedAt}>{item.checked}</time></small>
    </li>
  );
}

export default function TravelWindows({ items }: { items: WindowCard[] }) {
  if (!items.length) return null;
  return (
    <section className="travel-windows" aria-labelledby="trip-changes-heading">
      <h2 id="trip-changes-heading">Changes that may affect your trip</h2>
      <p>Times are local. Check the original notice before you leave.</p>
      <ul>{items.slice(0, 3).map(item => <Item key={item.key} item={item} />)}</ul>
      {items.length > 3 && (
        <details>
          <summary>Show {items.length - 3} more</summary>
          <ul>{items.slice(3).map(item => <Item key={item.key} item={item} />)}</ul>
        </details>
      )}
    </section>
  );
}
