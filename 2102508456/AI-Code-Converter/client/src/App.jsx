import React, { useState } from 'react';
import Navbar from './components/Navbar';
import HomePage from './pages/HomePage';
import ConverterPage from './pages/ConverterPage';
import DocsPage from './pages/DocsPage';

export default function App() {
  const [page, setPage] = useState('home');

  return (
    <div className="min-h-screen transition-colors duration-200">
      <Navbar page={page} setPage={setPage} />
      <main>
        {page === 'home' && <HomePage setPage={setPage} />}
        {page === 'converter' && <ConverterPage />}
        {page === 'docs' && <DocsPage />}
      </main>
    </div>
  );
}
