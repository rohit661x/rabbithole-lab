export function Rabbit({ asleep }: { asleep?: boolean }) {
  return (
    <svg viewBox="0 0 40 44" className="rabbit" aria-hidden="true">
      <ellipse cx="13.500" cy="12" rx="4" ry="11" transform="rotate(-9 13.500 12)" /><ellipse cx="26.500" cy="12" rx="4" ry="11" transform="rotate(9 26.500 12)" />
      <circle cx="20" cy="30" r="12" />
      {asleep ? <path d="M13 30q2.500 2 5 0M22 30q2.500 2 5 0" className="lid" /> : <><circle cx="15.500" cy="29" r="1.800" className="eye" /><circle cx="24.500" cy="29" r="1.800" className="eye" /></>}
      <ellipse cx="20" cy="34" rx="2" ry="1.400" className="nose" />
    </svg>
  );
}
