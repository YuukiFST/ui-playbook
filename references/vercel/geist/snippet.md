# Snippet

Display a snippet of copyable code for the command line.

---

## Default

```tsx
import { Snippet } from '@vercel/geistcn/components';
import type { JSX } from 'react';

export function Component(): JSX.Element {
  return <Snippet text="npm init next-app" width="300px" />;
}
```

## Inverted

```tsx
import { Snippet } from '@vercel/geistcn/components';
import type { JSX } from 'react';

export function Component(): JSX.Element {
  return <Snippet dark text="npm init next-app" width="300px" />;
}
```

## Multi line

```tsx
import { Snippet } from '@vercel/geistcn/components';
import type { JSX } from 'react';

export function Component(): JSX.Element {
  return <Snippet text={['cd project', 'now']} width="100%" />;
}
```

## No prompt

```tsx
import { Snippet } from '@vercel/geistcn/components';
import type { JSX } from 'react';

export function Component(): JSX.Element {
  return <Snippet prompt={false} text="npm init next-app" width="300px" />;
}
```

## Callback

```tsx
import { Snippet } from '@vercel/geistcn/components';
import type { JSX } from 'react';

export function Component(): JSX.Element {
  return (
    <Snippet
      onCopy={() => alert('You copied the text!')}
      text="npm init next-app"
      width="300px"
    />
  );
}
```

## Variants

```tsx
import { Snippet } from '@vercel/geistcn/components';
import type { JSX } from 'react';

export function Component(): JSX.Element {
  return (
    <div className="flex flex-col items-stretch justify-start gap-3 flex-initial">
      <Snippet text="npm init next-app" type="success" width="300px" />
      <Snippet text="npm init next-app" type="error" width="300px" />
      <Snippet text="npm init next-app" type="warning" width="300px" />
    </div>
  );
}
```

## Controlled Copied State

Use the `copied` prop to control the copy button animation externally. This lets you copy different text (e.g. from a context card) while reusing the snippet's checkmark feedback.

```tsx
'use client';

import { useCallback, useRef, useState } from 'react';
import { Snippet, ContextCardTrigger } from '@vercel/geistcn/components';
import type { JSX } from 'react';

const COPY_TEXT = `# About
Template for a full-featured Next.js AI chatbot

# Requirements
This template uses the Vercel AI Gateway to access multiple AI models through a unified interface. The default model is OpenAI GPT-4.1 Mini, with support for Anthropic, Google, and xAI models.`;

export function Component(): JSX.Element {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>(null);

  const handleCopy = useCallback(() => {
    void navigator.clipboard.writeText(COPY_TEXT);
    setCopied(true);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setCopied(false), 1000);
  }, []);

  return (
    <ContextCardTrigger
      content={
        <div className="text-copy-13-mono w-96 whitespace-pre-line">
          {COPY_TEXT}
        </div>
      }
      side="top"
    >
      {/* <div> since we don't want to wrap a button around a button */}
      <div
        role="button"
        tabIndex={0}
        aria-label="copy content"
        onClick={handleCopy}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleCopy();
          }
        }}
        className="cursor-pointer"
      >
        <Snippet
          copied={copied}
          text="Copy install prompt"
          prompt={false}
          width="300px"
        />
      </div>
    </ContextCardTrigger>
  );
}
```

## Secret Value Exploration

Use `SecretValue` for a retrievable secret that should stay masked until the
user deliberately reveals it. These examples use the production component to
show its masked, revealed, short-value, and overflow states.

```tsx
'use client';

import { SecretValue } from '@vercel/geistcn/components';
import type { JSX, ReactNode } from 'react';

const API_KEY = 'vck_8n9kedHaNEJxqDW26Hrfr0laQy8Qs5JTWMY199wEKN6J6I6hxR37QY6e';
const LONG_SECRET =
  'example_secret_YWNjXzEyMzQ1Njc4OTBhYmNkZWZnaGlqa2xtbm9wcXJzdHV2d3h5ejAxMjM0NTY3ODkw';

function Example({
  children,
  description,
  title,
}: {
  children: ReactNode;
  description: string;
  title: string;
}): JSX.Element {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 className="text-label-14 text-gray-1000">{title}</h3>
        <p className="text-copy-13 text-gray-900">{description}</p>
      </div>
      {children}
    </section>
  );
}

export function Component(): JSX.Element {
  return (
    <div className="grid w-full grid-cols-1 gap-8 lg:grid-cols-2">
      <Example
        description="Masked by default. Copy keeps the full value off screen."
        title="Default"
      >
        <SecretValue label="API Key" value={API_KEY} />
      </Example>

      <Example
        description="The full value remains selectable until hidden or unmounted."
        title="Revealed"
      >
        <SecretValue defaultRevealed label="API Key" value={API_KEY} />
      </Example>

      <Example
        description="Short values remain fully masked instead of exposing a partial fingerprint."
        title="Short Value"
      >
        <SecretValue label="API Key" value="short-key" />
      </Example>

      <Example
        description="Long values scroll with a soft fade while actions remain available."
        title="Constrained Width"
      >
        <div className="max-w-72">
          <SecretValue defaultRevealed label="API Key" value={LONG_SECRET} />
        </div>
      </Example>
    </div>
  );
}
```

## Best Practices

* Use Snippet for a runnable shell command the user is meant to copy. For inline tokens (env var names, paths) use `InlineCode`, and for multi-line source use `CodeBlock`.
* Pass the command as `text`. Authors never type a leading `$`; the component renders the prompt, so `text="$ vercel deploy"` displays as `$ $ vercel deploy`.
* Set `prompt={false}` for non-shell content (URLs, JSON, output you want copied verbatim) so the rendered string matches what gets copied.
* Pair `placeholder` with `text=""` for an empty state. Sentence case, no trailing period, no `Please`: `Run vercel link to fetch env vars`. The placeholder is informational, not copied.
* Use `copyText` only when `text` contains rich nodes (`<span>` highlights, conditional fragments) and the clipboard payload should be plain text. For a string `text`, `copyText` is redundant.
* Keep one command per Snippet. Pass an array to `text` for a short multi-line block; for longer scripts, switch to `CodeBlock` so users can read before they copy.
* Use `copied` plus an `onCopy` callback when a parent surface (a card, a tooltip) needs to show the same checkmark feedback while copying different text.
