import { Link } from "react-router";
import { ComingSoon, Page } from "./Page";

// Placeholder items until the list comes from the bucket_list_items table.
const samples = [
  { title: "A little trip", when: "next visit", importance: 3 },
  { title: "A new restaurant", when: "this month", importance: 2 },
  { title: "Something we've never tried", when: "someday", importance: 3 },
];

function Items() {
  return (
    <ul className="bucket-items">
      {samples.map(({ title, when, importance }) => (
        <li key={title}>
          <span className="box" />
          <span>{title}</span>
          <small>
            <span aria-label={`Importance ${importance} of 3`}>{"♥".repeat(importance)}</span> {when}
          </small>
        </li>
      ))}
    </ul>
  );
}

/** The top few items, on the home screen. */
export function BucketWidget() {
  return (
    <Link to="/bucket-list" className="bucket-widget paper">
      <h2>Bucket list</h2>
      <Items />
      <ComingSoon />
    </Link>
  );
}

export function BucketList() {
  return (
    <Page title="Bucket list" name="bucket" soon>
      <div className="notepad paper">
        <Items />
        <ul className="bucket-items blank" aria-hidden="true">
          {[1, 2, 3, 4].map((n) => <li key={n}><span className="box" /></li>)}
        </ul>
      </div>
    </Page>
  );
}
