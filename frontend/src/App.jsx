import { useState } from 'react';
import Home from './pages/Home';
import Dietician from './pages/Dietician';
import './App.css';

export default function App() {
  const [page, setPage] = useState('home');
  const [dieticianAuth, setDieticianAuth] = useState(false);

  const goToDietician = () => {
    if (!dieticianAuth) {
      const pw = window.prompt('Enter dietician password:');
      if (pw === 'diet@123') {
        setDieticianAuth(true);
        setPage('dietician');
      } else if (pw !== null) {
        alert('Incorrect password.');
      }
    } else {
      setPage('dietician');
    }
  };

  return (
    <div className="app-root">
      <header className="app-header">
        <div className="header-left">
          <span className="logo">🫘</span>
          <div>
            <h1 className="header-title">Kidney Diet Plan</h1>
            <p className="header-sub">Personalized Renal Nutrition Tracker</p>
          </div>
        </div>
        <nav className="header-nav">
          <button
            className={`nav-btn ${page === 'home' ? 'active' : ''}`}
            onClick={() => setPage('home')}
          >
            Patient View
          </button>
          <button
            className={`nav-btn ${page === 'dietician' ? 'active' : ''}`}
            onClick={goToDietician}
          >
            Dietician Panel
          </button>
        </nav>
      </header>

      <main className="app-main">
        {page === 'home' ? <Home /> : <Dietician onBack={() => setPage('home')} />}
      </main>
    </div>
  );
}
