export default function Loader() {
  return (
    <div className="loader" role="status">
      <svg viewBox="0 0 120 130" width="140" aria-hidden="true">
        <defs>
          <clipPath id="cup">
            <path d="M22 60h64v24c0 20-12 34-32 34S22 104 22 84z" />
          </clipPath>
        </defs>
        <rect className="stream" x="51" y="0" width="6" height="112" rx="3" />
        <g clipPath="url(#cup)">
          <rect className="fill" x="20" y="60" width="70" height="60" />
        </g>
        <path className="outline" d="M22 60h64v24c0 20-12 34-32 34S22 104 22 84zM86 68h6a12 12 0 0 1 0 24h-8" />
        <path className="outline" d="M14 124h80" />
      </svg>
      <p>Brewing your menu</p>
    </div>
  )
}
