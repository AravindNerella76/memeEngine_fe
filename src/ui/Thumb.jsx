import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { cn } from './cn';

/**
 * A small picture of a meme or post that never shows the browser's broken-image icon: when the picture cannot be
 * loaded (the meme was deleted, or this server does not have its picture), a quiet placeholder takes its place.
 */
export default function Thumb({ src, alt = '', className, label = 'No picture' }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (failed || !src) {
    return (
      <span className={cn('grid place-items-center gap-1 border-2 border-dashed border-line-strong bg-paper-2 p-1 text-center text-[10px] leading-tight text-muted', className)} role="img" aria-label={label}>
        <ImageOff className="h-4 w-4" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  return <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(true)} className={className} />;
}
