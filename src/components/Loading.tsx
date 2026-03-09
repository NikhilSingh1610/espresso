type LoadingProps = {
  text?: string;
  variant?: 'spinner' | 'dots' | 'skeleton';
  lines?: number;
  className?: string;
};

export default function Loading({ text = 'Loading...', variant = 'spinner', lines = 3, className = '' }: LoadingProps) {
  if (variant === 'dots') {
    return (
      <div className={`flex flex-col items-center justify-center gap-2 ${className}`}>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 bg-orange-400 rounded-full animate-bounce delay-75"></span>
          <span className="w-2 h-2 bg-orange-400 rounded-full animate-bounce delay-150"></span>
          <span className="w-2 h-2 bg-orange-400 rounded-full animate-bounce delay-200"></span>
        </div>
        <div className="text-xs text-gray-400">{text}</div>
      </div>
    );
  }

  if (variant === 'skeleton') {
    const arr = Array.from({ length: Math.max(1, lines) });
    return (
      <div className={`space-y-2 ${className}`}>
        {arr.map((_, i) => (
          <div key={i} className="h-3 bg-gray-800 rounded-md animate-pulse" style={{ width: `${80 - i * 10}%` }} />
        ))}
      </div>
    );
  }

  // default spinner
  return (
    <div className={`flex flex-col items-center justify-center gap-3 ${className}`}>
      <div className="w-12 h-12 rounded-full border-4 border-transparent border-t-orange-400 animate-spin" />
      <div className="text-sm text-gray-300">{text}</div>
    </div>
  );
}
