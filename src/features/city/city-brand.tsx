export function CityBrand({
  status,
  sessions,
  connected,
}: {
  status: string;
  sessions?: number;
  connected: boolean;
}) {
  return (
    <div className="city-brand">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path fill="var(--leaf-shadow)" d="M2 42v6l30 15 30-15v-6Z" />
        <path fill="var(--leaf-light)" d="m2 42 30-15 30 15-30 15Z" />
        <path fill="var(--primary)" d="m24 8 13-6 13 6v32l-13 6-13-6Z" />
        <path fill="var(--materials)" d="m24 8 13 6v32l-13-6Z" />
        <path fill="var(--surface)" d="m24 8 13-6 13 6-13 6Z" />
        <path fill="var(--production)" d="m8 26 12-6 12 6v20l-12 5-12-6Z" />
        <path fill="var(--sun)" d="m8 26 12 6v19L8 45Z" />
        <path fill="var(--peach)" d="m8 26 12-6 12 6-12 6Z" />
        <path
          stroke="var(--card)"
          strokeWidth="3"
          d="m41 18 5-2m-5 8 5-2m-5 8 5-2m-5 8 5-2M24 35l5-2m-5 8 5-2"
        />
        <path stroke="var(--trunk)" strokeWidth="3" d="M50 46v-8" />
        <circle cx="50" cy="36" r="6" fill="var(--leaf-light)" />
      </svg>
      <div>
        <h1>Induskorve</h1>
        <p
          role="status"
          title={
            sessions === undefined
              ? undefined
              : 'Connected tabs, including spectators'
          }
        >
          <span
            style={connected ? undefined : { background: 'var(--amber)' }}
          />
          {status}
          {sessions !== undefined
            ? ` · ${sessions} active session${sessions === 1 ? '' : 's'}`
            : connected
              ? ' · Founding district'
              : ''}
        </p>
      </div>
    </div>
  );
}
