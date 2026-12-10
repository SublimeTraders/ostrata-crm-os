type FlagProps = {
  className?: string;
};

export function UkFlagIcon({ className }: FlagProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 60 40"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="60" height="40" fill="#012169" />
      <path d="M0 0 60 40M60 0 0 40" stroke="#fff" strokeWidth="8" />
      <path d="M0 0 60 40M60 0 0 40" stroke="#C8102E" strokeWidth="4" />
      <path d="M30 0V40M0 20H60" stroke="#fff" strokeWidth="12" />
      <path d="M30 0V40M0 20H60" stroke="#C8102E" strokeWidth="6" />
    </svg>
  );
}

export function FrFlagIcon({ className }: FlagProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 3 2"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="1" height="2" fill="#002395" />
      <rect x="1" width="1" height="2" fill="#fff" />
      <rect x="2" width="1" height="2" fill="#ED2939" />
    </svg>
  );
}
