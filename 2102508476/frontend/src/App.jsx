import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext.jsx';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import HomePage from './pages/HomePage.jsx';
import EstimatorPage from './pages/EstimatorPage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import CataloguePage from './pages/CataloguePage.jsx';
import ApiDocsPage from './pages/ApiDocsPage.jsx';

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <div className="flex min-h-screen flex-col">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/estimator" element={<EstimatorPage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/catalogue" element={<CataloguePage />} />
              <Route path="/api-docs" element={<ApiDocsPage />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </BrowserRouter>
    </ThemeProvider>
  );
}
