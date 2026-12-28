import { Link as RouterLink, type LinkProps } from "react-router";

/** A link that animates to the next page. See "Between pages" in app.css. */
export function Link(props: LinkProps) {
  return <RouterLink viewTransition {...props} />;
}
