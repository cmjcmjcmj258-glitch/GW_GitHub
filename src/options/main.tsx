import React from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/tokens.css';
import './options.css';
import { OptionsApp } from './OptionsApp';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <OptionsApp />
  </React.StrictMode>
);
