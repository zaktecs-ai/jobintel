import { ImageResponse } from 'next/og';

export const runtime = 'nodejs';
export const alt = 'JobIntel — live LinkedIn job intelligence';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: '#fbfbfd',
          padding: '72px',
          fontFamily: 'sans-serif',
          position: 'relative',
        }}
      >
        <div style={{ position: 'absolute', top: -120, right: -80, width: 420, height: 420, borderRadius: 999, background: '#dbe7ff', filter: 'blur(70px)' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <div style={{ width: 56, height: 56, borderRadius: 16, background: '#12141a', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 30, fontWeight: 700 }}>
            J
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 30, fontWeight: 700, color: '#12141a' }}>JobIntel</span>
            <span style={{ fontSize: 17, letterSpacing: 4, textTransform: 'uppercase', color: '#adb3c0' }}>live job crawler</span>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2.5, color: '#12141a', maxWidth: 900 }}>
            Every live posting, read in seconds.
          </span>
          <span style={{ fontSize: 26, color: '#616775', marginTop: 26, maxWidth: 820 }}>
            Stream LinkedIn&apos;s public job index · filter by seniority, workplace and recency · export CSV, JSON or PDF
          </span>
        </div>
        <div style={{ display: 'flex', gap: 14 }}>
          {['Streaming', 'Resumable', 'No account'].map((t) => (
            <div key={t} style={{ display: 'flex', padding: '10px 22px', borderRadius: 999, background: '#fff', border: '1px solid #eceef3', fontSize: 20, color: '#333844' }}>
              {t}
            </div>
          ))}
        </div>
      </div>
    ),
    size
  );
}
