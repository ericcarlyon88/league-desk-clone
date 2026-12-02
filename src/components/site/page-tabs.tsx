/**
 * <PageTabs>: <Tabs> for big pages. The server renders only the open tab (?tab=id, else the first); the others load
 * when opened. Same children as <Tabs>.
 */
import {
  Children,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { Tabs } from "./client";

type TabProps = { id: string; sub?: string[]; children?: ReactNode };

export function PageTabs({
  label,
  tab,
  sticky,
  children,
}: {
  label: string;
  tab?: string;
  sticky?: boolean;
  children: ReactNode;
}) {
  const kids = Children.toArray(children).filter(
    isValidElement,
  ) as ReactElement<TabProps>[];
  const on =
    kids.find(
      (k) => k.props.id === tab || (tab != null && k.props.sub?.includes(tab)),
    )?.props.id ?? kids[0]?.props.id;
  return (
    <Tabs label={label} sticky={sticky} active={on} lazy>
      {kids.map((k) =>
        cloneElement(k, {
          key: k.props.id,
          children: k.props.id === on ? k.props.children : null,
        }),
      )}
    </Tabs>
  );
}
