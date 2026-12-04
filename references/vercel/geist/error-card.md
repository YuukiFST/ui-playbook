# Error Card

A card used to communicate an error state with a title and message.

---

## Default

```tsx
import { ErrorCard } from '@vercel/geistcn/components';
import type { JSX } from 'react';

export function Component(): JSX.Element {
  return (
    <ErrorCard
      message="Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod"
      title="No credits left"
    />
  );
}
```
