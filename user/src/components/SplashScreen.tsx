import { useLanguage } from '../i18n';
import { translate } from '../i18n';
// src/components/SplashScreen.tsx
import React from 'react';

interface SplashScreenProps {
  onEnter: () => void;
}

const SplashScreen: React.FC<SplashScreenProps> = ({ onEnter }) => {
  useLanguage();
  return (
    <div style={styles.overlay}>
      <div style={styles.card}>
        <div style={styles.icon}>🎲</div>
        <h1 style={styles.title}>{translate("ui_welcome")}</h1>
        <p style={styles.subtitle}>{translate("ui_enter_hint")}</p>
        <button style={styles.button} onClick={onEnter}>
          {translate("ui_enter")}</button>
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position:       'fixed',
    inset:          0,
    background:     'linear-gradient(135deg, #0f0c29, #302b63, #24243e)',
    display:        'flex',
    alignItems:     'center',
    justifyContent: 'center',
    zIndex:         9999,
  },
  card: {
    textAlign:      'center',
    padding:        '48px 40px',
    borderRadius:   '20px',
    background:     'rgba(255,255,255,0.05)',
    border:         '1px solid rgba(255,255,255,0.15)',
    backdropFilter: 'blur(12px)',
    maxWidth:       '320px',
    width:          '90%',
  },
  icon:     { fontSize: '4rem', marginBottom: '12px' },
  title:    { color: '#fff', fontSize: '2rem', margin: '0 0 8px', fontWeight: 700 },
  subtitle: { color: 'rgba(255,255,255,0.6)', fontSize: '1rem', margin: '0 0 32px' },
  button: {
    padding:       '14px 48px',
    fontSize:      '1.1rem',
    fontWeight:    700,
    borderRadius:  '50px',
    border:        'none',
    cursor:        'pointer',
    background:    'linear-gradient(90deg, #f7971e, #ffd200)',
    color:         '#1a1a2e',
    boxShadow:     '0 4px 24px rgba(247,151,30,0.45)',
    letterSpacing: '0.5px',
  },
};

export default SplashScreen;
