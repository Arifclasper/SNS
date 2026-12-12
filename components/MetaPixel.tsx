"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { flushMetaQueue, trackMeta } from "@/lib/meta-client";

/** Only digits are ever interpolated into the snippet below. */
function pixelSnippet(pixelId: string): string {
  return `!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window,document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${pixelId}');`;
}

/**
 * Loads the Meta Pixel on the storefront only and reports one PageView per
 * pathname. The admin console never renders this component.
 */
export function MetaPixel({
  pixelId,
  enabled,
}: {
  pixelId: string;
  enabled: boolean;
}) {
  const pathname = usePathname();
  const valid = enabled && /^\d{15,16}$/.test(pixelId);
  const [loaded, setLoaded] = useState(false);
  const lastPath = useRef<string | null>(null);

  // Wait for the `fbq` stub itself, not just the script element. `onReady`
  // can fire before the inline snippet has run, so a separate poll keeps the
  // first PageView (and anything queued before the pixel loaded) from being
  // stranded in the queue.
  useEffect(() => {
    if (!valid) return;

    let cancelled = false;
    let attempts = 0;

    const check = () => {
      if (cancelled) return;
      if (typeof window.fbq === "function") {
        setLoaded(true);
        flushMetaQueue();
        return;
      }
      attempts += 1;
      if (attempts < 100) window.setTimeout(check, 100);
    };

    check();
    return () => {
      cancelled = true;
    };
  }, [valid]);

  // One PageView per pathname, including the first load. Waits for the pixel
  // script so the event is not lost.
  useEffect(() => {
    if (!valid || !loaded) return;
    if (lastPath.current === pathname) return;

    lastPath.current = pathname;
    trackMeta("PageView");
    flushMetaQueue();
  }, [pathname, valid, loaded]);

  if (!valid) return null;

  return (
    <Script
      id={`meta-pixel-${pixelId}`}
      strategy="afterInteractive"
      onReady={() => {
        setLoaded(true);
        // `onReady` runs just before Next appends the inline snippet; defer the
        // flush so events queued earlier are delivered after it executes.
        window.setTimeout(() => flushMetaQueue(), 0);
      }}
      dangerouslySetInnerHTML={{ __html: pixelSnippet(pixelId) }}
    />
  );
}
