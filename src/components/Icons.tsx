export function CheckIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 12.5l5.2 5.2L20 6.8" />
    </svg>
  );
}

export function WarningIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 3.5l9.3 16.2H2.7L12 3.5z" />
      <path d="M12 9.5v5" />
      <circle cx="12" cy="17.2" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SpeakerIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" />
      <path d="M15.5 9a4.2 4.2 0 010 6" />
      <path d="M18.2 6.5a8 8 0 010 11" />
    </svg>
  );
}

export function LockIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.2" />
      <path d="M8 10.5V7.8a4 4 0 018 0v2.7" />
    </svg>
  );
}

export function ArrowRightIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M5 12h13" />
      <path d="M12.5 6l6 6-6 6" />
    </svg>
  );
}

export function QuestionIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 5.5h16v11.5h-8.2L7 20.5V17H4z" />
      <path d="M9.5 9.6a2.5 2.5 0 114.2 1.8c-.8.7-1.7 1-1.7 2.1" />
      <circle cx="12" cy="15" r="0.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function BowlMark({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#1b6b45" />
      <path d="M6.5 15.5h19a9.5 9.5 0 01-19 0z" fill="#fff" />
      <path d="M10 15.5c0-3.7 2.7-6.4 6-6.4s6 2.7 6 6.4" stroke="#bfe0ce" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12.5 18.8c1.5 1.6 5.5 1.6 7 0" stroke="#1b6b45" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
