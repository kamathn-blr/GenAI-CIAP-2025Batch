import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { FitnessProvider } from './context/FitnessContext';
import { ThemeProvider, applyThemeToDom, getInitialTheme } from './context/ThemeContext';
import App from './App';
import './index.css';

applyThemeToDom(getInitialTheme());

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <FitnessProvider>
          <App />
        </FitnessProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>
);
