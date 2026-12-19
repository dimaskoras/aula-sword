import logoSrc from '../assets/swordry-mark.svg';

export const Wordmark = ({ size = 16, logo = false, className = '' }: { size?: number; logo?: boolean; className?: string }) => (
  <span className={`inline-flex items-center select-none whitespace-nowrap ${className}`} style={{ gap: size * 0.45, fontSize: size, lineHeight: 1 }} aria-label="Swordry">
    {logo && <img src={logoSrc} alt="" draggable={false} style={{ height: size * 1.55, width: size * 1.55 }} />}
    <span>
      <span
        style={{
          fontWeight: 800,
          color: '#60CDFF',
        }}
      >
        Swordry
      </span>
    </span>
  </span>
);
