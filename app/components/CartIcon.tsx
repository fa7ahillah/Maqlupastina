export default function CartIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 21 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      className={`shrink-0 ${className || ""}`}
    >
      <path
        d="M5.5 6.88889V5.61111C5.5 2.78832 7.73858 0.5 10.5 0.5C13.2614 0.5 15.5 2.78832 15.5 5.61111V6.88889M14.25 14.5556V12M6.75 14.5556V12M5.95455 23.5H15.0455C17.6168 23.5 18.9024 23.5 19.7012 22.6834C20.5 21.8669 20.5 20.5527 20.5 17.9242V9.67677C20.5 8.36255 20.5 7.70544 20.1006 7.29716C19.7012 6.88889 19.0584 6.88889 17.7727 6.88889H3.22727C1.94162 6.88889 1.2988 6.88889 0.8994 7.29716C0.5 7.70544 0.5 8.36255 0.5 9.67677V17.9242C0.5 20.5527 0.5 21.8669 1.2988 22.6834C2.0976 23.5 3.38325 23.5 5.95455 23.5Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
