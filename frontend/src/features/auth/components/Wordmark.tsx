export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={['wordmark', className ?? ''].filter(Boolean).join(' ')}>
      Lookout<span className="wordmark__dot" aria-hidden="true">.</span>
    </span>
  );
}
