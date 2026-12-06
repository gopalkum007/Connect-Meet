import React, { useState } from 'react';
import { Globe, ArrowRight } from 'lucide-react';

/**
 * Component that displays a message dynamically translating its contents
 * based on recipient settings, with a quick per-message original/translated toggle.
 */
const TranslatedMessage = ({
  text,
  translation,
  isMe,
  style = {},
  displayMode: propDisplayMode,
  autoTranslate: propAutoTranslate
}) => {
  const [localViewOverride, setLocalViewOverride] = useState(null); // null | 'original' | 'translated' | 'both'

  if (!translation) {
    return <span style={{ fontSize: '0.92rem', ...style }}>{text}</span>;
  }

  const hasTranslation = Boolean(
    translation.translatedMessage &&
    translation.translatedMessage.trim() !== '' &&
    translation.translatedMessage.toLowerCase() !== text.toLowerCase() &&
    translation.translatedMessage !== 'Translation unavailable' &&
    !translation.translationFailed
  );

  const autoTranslate = propAutoTranslate !== undefined
    ? propAutoTranslate
    : localStorage.getItem('setting_auto_translate') !== 'false';
  const baseDisplayMode = propDisplayMode || localStorage.getItem('setting_translation_display') || 'both';
  const displayMode = localViewOverride || baseDisplayMode;

  const showBoth = autoTranslate && displayMode === 'both' && hasTranslation;
  const showTransOnly = autoTranslate && displayMode === 'translated' && hasTranslation;
  const showOriginalOnly = !autoTranslate || displayMode === 'original' || !hasTranslation;

  const handleCycleView = () => {
    setLocalViewOverride((prev) => {
      const current = prev || baseDisplayMode;
      if (current === 'both') return 'translated';
      if (current === 'translated') return 'original';
      return 'both';
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%', ...style }}>
      {showOriginalOnly && <span style={{ fontSize: '0.92rem', lineHeight: 1.4 }}>{text}</span>}
      {showTransOnly && (
        <span style={{ color: isMe ? '#E0F2FE' : 'var(--secondary)', fontStyle: 'italic', fontWeight: 500, fontSize: '0.92rem', lineHeight: 1.4 }}>
          {translation.translatedMessage}
        </span>
      )}
      {showBoth && (
        <>
          <span style={{ fontSize: '0.92rem', opacity: 0.95, lineHeight: 1.4 }}>{text}</span>
          <div style={{
            fontSize: '0.88rem',
            lineHeight: 1.4,
            fontWeight: 500,
            color: isMe ? '#E0F2FE' : 'var(--secondary)',
            borderTop: '1px solid rgba(255,255,255,0.1)',
            paddingTop: '6px',
            marginTop: '2px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '6px'
          }}>
            <Globe size={13} style={{ marginTop: '3px', flexShrink: 0, opacity: 0.7 }} />
            <span style={{ fontStyle: 'italic' }}>{translation.translatedMessage}</span>
          </div>
        </>
      )}

      {autoTranslate && hasTranslation && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '2px', flexWrap: 'wrap' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '0.68rem',
            fontWeight: 700,
            background: isMe ? 'rgba(255, 255, 255, 0.14)' : 'rgba(16, 185, 129, 0.1)',
            border: isMe ? '1px solid rgba(255, 255, 255, 0.22)' : '1px solid rgba(16, 185, 129, 0.15)',
            color: isMe ? '#FFFFFF' : 'var(--secondary)',
            padding: '2px 8px',
            borderRadius: '20px',
            textTransform: 'uppercase',
            letterSpacing: '0.02em'
          }}>
            <span>{translation.fromLang?.toUpperCase()}</span>
            <ArrowRight size={10} style={{ opacity: 0.7 }} />
            <span>{translation.toLang?.toUpperCase()}</span>
          </div>

          <button
            type="button"
            onClick={handleCycleView}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              fontSize: '0.68rem',
              fontWeight: 600,
              color: isMe ? 'rgba(255,255,255,0.85)' : '#9CA3AF',
              cursor: 'pointer',
              textDecoration: 'underline'
            }}
            title="Switch between Both, Translated only, and Original only"
          >
            {displayMode === 'both' ? 'Both' : displayMode === 'translated' ? 'Translated' : 'Original'}
          </button>
        </div>
      )}
    </div>
  );
};

export default TranslatedMessage;
