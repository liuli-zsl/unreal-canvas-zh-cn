export type HostFiber<Props> = {
  key: string | null;
  return?: HostFiber<Props> | null;
  alternate?: HostFiber<Props> | null;
  memoizedProps?: Props;
};

// Canvas 0.24 uses React keys for some menu rows without exposing a DOM ID.
// Callers keep the source text when the host no longer exposes this shape.
export function renderedFiber<Props>(element: Element): HostFiber<Props> | undefined {
  const property = Object.keys(element).find(key => key.startsWith('__reactFiber$'));
  return property ? Object.getOwnPropertyDescriptor(element, property)?.value : undefined;
}

// React can reuse a DOM element for a different selection. Only trust owners
// from the branch whose host props were committed to the visible element.
export function currentFiber<Props>(element: Element) {
  const mounted = renderedFiber<Props>(element);
  if (!mounted) return;
  const propKey = Object.keys(element).find(key => key.startsWith('__reactProps$'));
  const live = propKey ? Object.getOwnPropertyDescriptor(element, propKey)?.value : undefined;
  if (!live) return;
  return mounted.memoizedProps === live ? mounted :
    mounted.alternate?.memoizedProps === live ? mounted.alternate : undefined;
}
