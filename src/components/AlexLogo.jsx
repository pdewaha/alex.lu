import React from 'react';

/**
 * Revamped 2026 alex.lu Logo:
 * - Tilted 35mm filmstrip rectangle bleeding partially out of the top-left masthead frame
 * - Signature crimson rounded arrow + bold lowercase "alex" sitting cleanly in the visible frame
 */
export function AlexLogo({ showMeta = true }) {
  return (
    <div className="ax-logo-lockup" aria-label="alex.lu — Luxembourg's online community">
      <div className="ax-logo-film-strip">
        {/* Top sprocket holes (partially cropped at the top masthead edge) */}
        <div className="ax-logo-sprocket-row" aria-hidden="true">
          <span /><span /><span /><span /><span /><span /><span /><span /><span /><span />
        </div>

        {/* Film frames: half-cropped ghost frame on the left + main white logo frame */}
        <div className="ax-logo-frames-row">
          <div className="ax-logo-frame-ghost" aria-hidden="true" />
          <div className="ax-logo-frame">
            <svg
              width="44"
              height="28"
              viewBox="0 0 64 42"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="ax-logo-arrow"
              aria-hidden="true"
            >
              <path
                d="M7.5 6.5 H24.5 C27.8 6.5 29.8 8.3 31.6 11.4 L33.2 14.1 C34.6 16.4 37.8 16.4 38.7 13.8 L39.2 12.2 C40.5 8.1 45.2 6.6 48.6 9.3 L60.3 18.6 C62.1 20.0 62.1 22.0 60.3 23.4 L48.6 32.7 C45.2 35.4 40.5 33.9 39.2 29.8 L38.7 28.2 C37.8 25.6 34.6 25.6 33.2 27.9 L31.6 30.6 C29.8 33.7 27.8 35.5 24.5 35.5 H7.5 C3.4 35.5 1.2 31.2 3.1 27.6 L5.2 23.6 C6.1 22.0 6.1 20.0 5.2 18.4 L3.1 14.4 C1.2 10.8 3.4 6.5 7.5 6.5 Z"
                fill="#E01E24"
              />
            </svg>
            <span className="ax-logo-alex">alex</span>
          </div>
        </div>

        {/* Bottom sprocket holes */}
        <div className="ax-logo-sprocket-row" aria-hidden="true">
          <span /><span /><span /><span /><span /><span /><span /><span /><span /><span />
        </div>
      </div>

      {showMeta && (
        <div className="ax-brand-meta">
          <strong>Luxembourg's online community</strong>
          <span>LËTZEBUERG · EST. 2000</span>
        </div>
      )}
    </div>
  );
}
