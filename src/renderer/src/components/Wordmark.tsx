import logoSrc from '../assets/logo.svg';

export const Wordmark = ({ size = 16, logo = false, className = '' }: { size?: number; logo?: boolean; className?: string }) => (
  <span className={`inline-flex items-center select-none whitespace-nowrap ${className}`} style={{ gap: size * 0.45, fontSize: size, lineHeight: 1 }} aria-label="Aula Sword">
    {logo && <img src={logoSrc} alt="" draggable={false} style={{ height: size * 1.55, width: size * 1.55 }} />}
    <span>
      <span style={{ fontWeight: 800, letterSpacing: '0.02em' }}>Aula</span>
      <span
        style={{
          fontWeight: 600,
          marginLeft: '0.24em',
          color: '#60CDFF',
        }}
      >
        Sword
      </span>
    </span>
  </span>
);
