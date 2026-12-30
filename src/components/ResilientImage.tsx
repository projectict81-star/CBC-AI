import { useState } from 'react';
import { BookOpen } from 'lucide-react';

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0b1d36] via-[#0d3b38] to-[#0d6a45] text-white p-6 ${className}`}
      >
        <BookOpen className="h-8 w-8 opacity-80 mb-2" />
        <span className="text-sm font-medium text-center opacity-90">{fallbackTitle || alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
