import { useState, useEffect, useRef, useCallback } from 'react';
import { apiUrl } from '../api';
import './Home.css';

const MEAL_ICONS = {
  'Early Morning': '🌅',
  'Breakfast': '🍳',
  'Mid-Morning Snack': '🍎',
  'Lunch': '🍱',
  'Evening Snack': '🫖',
  'Dinner': '🍽️',
  'Bedtime': '🌙',
};

function playAlarmSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const beep = (freq, start, dur) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = freq;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.3, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + dur);
    };
    beep(880, 0, 0.3);
    beep(1100, 0.35, 0.3);
    beep(880, 0.7, 0.3);
    beep(1100, 1.05, 0.5);
  } catch (_) {}
}

function fmt12(time24) {
  if (!time24) return '';
  const [h, m] = time24.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

function getNextMeal(meals) {
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const active = meals.filter(m => m.enabled && m.time);
  const upcoming = active.filter(m => {
    const [h, mi] = m.time.split(':').map(Number);
    return h * 60 + mi > nowMin;
  });
  return upcoming[0] || null;
}

function timeUntil(time24) {
  if (!time24) return null;
  const now = new Date();
  const [h, m] = time24.split(':').map(Number);
  const target = new Date(now);
  target.setHours(h, m, 0, 0);
  if (target <= now) return null;
  const diff = Math.round((target - now) / 60000);
  if (diff < 60) return `${diff} min`;
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  return `${hrs}h ${mins}m`;
}

export default function Home() {
  const [dietPlan, setDietPlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(new Date());
  const [activeAlarm, setActiveAlarm] = useState(null);
  const [dismissed, setDismissed] = useState(new Set());
  const [tab, setTab] = useState('meals');
  const [alarmsEnabled, setAlarmsEnabled] = useState(true);
  const notifPermRef = useRef(false);

  const fetchPlan = useCallback(async () => {
    try {
      const r = await fetch(apiUrl('/api/diet-plan'));
      const data = await r.json();
      setDietPlan(data);
    } catch (_) {}
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchPlan();
    const id = setInterval(fetchPlan, 30000); // re-fetch every 30s
    return () => clearInterval(id);
  }, [fetchPlan]);

  // Request notification permission
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().then(p => {
        notifPermRef.current = p === 'granted';
      });
    } else if (Notification.permission === 'granted') {
      notifPermRef.current = true;
    }
  }, []);

  // Clock tick
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // Alarm checker — runs every 30s
  useEffect(() => {
    if (!alarmsEnabled || !dietPlan?.meals?.length) return;

    const check = () => {
      const h = now.getHours();
      const m = now.getMinutes();
      const nowStr = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;

      for (const meal of dietPlan.meals) {
        if (!meal.enabled || !meal.time) continue;
        const key = `${meal.name}-${meal.time}-${now.toDateString()}`;
        if (meal.time === nowStr && !dismissed.has(key) && !activeAlarm) {
          setActiveAlarm({ ...meal, key });
          playAlarmSound();
          if (notifPermRef.current) {
            new Notification(`🍽️ Meal Time: ${meal.name}`, {
              body: meal.foods.slice(0, 3).join(', ') || 'Time to eat!',
              icon: '/favicon.ico',
            });
          }
        }
      }
    };

    check();
    const id = setInterval(check, 30000);
    return () => clearInterval(id);
  }, [now, dietPlan, alarmsEnabled, dismissed, activeAlarm]);

  const dismissAlarm = () => {
    if (activeAlarm) {
      setDismissed(prev => new Set([...prev, activeAlarm.key]));
      setActiveAlarm(null);
    }
  };

  if (loading) {
    return (
      <div className="loading-state">
        <div className="spinner" />
        <p>Loading diet plan…</p>
      </div>
    );
  }

  const hasPlan = dietPlan?.meals?.length > 0;
  const nextMeal = hasPlan ? getNextMeal(dietPlan.meals) : null;

  const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const dateStr = now.toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  return (
    <div className="home">
      {/* Alarm Popup */}
      {activeAlarm && (
        <div className="alarm-overlay">
          <div className="alarm-box">
            <div className="alarm-icon">🔔</div>
            <div className="alarm-title">Meal Reminder!</div>
            <div className="alarm-meal">{MEAL_ICONS[activeAlarm.name] || '🍽️'} {activeAlarm.name}</div>
            <div className="alarm-time">{fmt12(activeAlarm.time)}</div>
            {activeAlarm.foods.length > 0 && (
              <div className="alarm-foods">
                <p style={{ fontWeight: 600, marginBottom: '0.5rem', fontSize: '0.85rem', color: '#475569' }}>WHAT TO EAT:</p>
                <ul>
                  {activeAlarm.foods.slice(0, 5).map((f, i) => <li key={i}>{f}</li>)}
                </ul>
              </div>
            )}
            <button className="btn-primary" style={{ width: '100%' }} onClick={dismissAlarm}>
              Got it! ✓
            </button>
          </div>
        </div>
      )}

      {/* Top Strip */}
      <div className="top-strip">
        <div className="clock-section">
          <div className="clock-time">{timeStr}</div>
          <div className="clock-date">{dateStr}</div>
        </div>
        {hasPlan && (
          <div className="patient-badge">
            <span className="patient-icon">👩</span>
            <div>
              <div className="patient-name">{dietPlan.patientName}</div>
              <div className="patient-label">Kidney Disease Diet</div>
            </div>
          </div>
        )}
      </div>

      {/* Next Meal Banner */}
      {nextMeal && (
        <div className="next-meal-banner">
          <div className="next-meal-left">
            <span style={{ fontSize: '1.8rem' }}>{MEAL_ICONS[nextMeal.name] || '🍽️'}</span>
            <div>
              <div className="next-meal-label">Next Meal</div>
              <div className="next-meal-name">{nextMeal.name}</div>
            </div>
          </div>
          <div className="next-meal-right">
            <div className="next-meal-time">{fmt12(nextMeal.time)}</div>
            <div className="next-meal-countdown">in {timeUntil(nextMeal.time)}</div>
          </div>
        </div>
      )}

      {/* Alarm Toggle */}
      {hasPlan && (
        <div className="alarm-toggle-bar">
          <span style={{ fontSize: '0.9rem', color: '#475569', fontWeight: 500 }}>
            🔔 Meal Alarms
          </span>
          <button
            className={`toggle-btn ${alarmsEnabled ? 'on' : 'off'}`}
            onClick={() => setAlarmsEnabled(v => !v)}
          >
            {alarmsEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="tabs">
        <button className={`tab ${tab === 'meals' ? 'active' : ''}`} onClick={() => setTab('meals')}>
          Today's Meals
        </button>
        <button className={`tab ${tab === 'pdf' ? 'active' : ''}`} onClick={() => setTab('pdf')}>
          Diet PDF
        </button>
      </div>

      {/* No Plan State */}
      {!hasPlan && (
        <div className="empty-state card">
          <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>📋</div>
          <h2>No Diet Plan Yet</h2>
          <p>Ask your dietician to upload a PDF diet plan from the <strong>Dietician Panel</strong>.</p>
        </div>
      )}

      {/* Meals Tab */}
      {hasPlan && tab === 'meals' && (
        <div className="meals-grid">
          {dietPlan.meals.map((meal, i) => {
            const now2 = new Date();
            const nowMin = now2.getHours() * 60 + now2.getMinutes();
            const [mh, mm] = meal.time ? meal.time.split(':').map(Number) : [0, 0];
            const mealMin = mh * 60 + mm;
            const isPast = mealMin < nowMin;
            const isCurrent = Math.abs(mealMin - nowMin) <= 15;

            return (
              <div key={i} className={`meal-card card ${isCurrent ? 'current' : ''} ${isPast ? 'past' : ''}`}>
                <div className="meal-card-header">
                  <div className="meal-icon-name">
                    <span className="meal-emoji">{MEAL_ICONS[meal.name] || '🍽️'}</span>
                    <div>
                      <div className="meal-name">{meal.name}</div>
                      <div className="meal-time-badge">{fmt12(meal.time)}</div>
                    </div>
                  </div>
                  {isCurrent && <span className="now-badge">Now!</span>}
                  {isPast && !isCurrent && <span className="done-badge">Done</span>}
                </div>
                {meal.foods.length > 0 && (
                  <ul className="meal-foods">
                    {meal.foods.map((f, j) => (
                      <li key={j}>{f}</li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* PDF Tab */}
      {hasPlan && tab === 'pdf' && (
        <div className="pdf-section card">
          <div style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontWeight: 600 }}>Diet Plan PDF</h3>
            <a href={apiUrl('/api/pdf')} target="_blank" rel="noreferrer" className="btn-ghost" style={{ textDecoration: 'none', padding: '8px 16px', border: '1px solid #e2e8f0', borderRadius: '10px', fontSize: '0.85rem', color: '#64748b' }}>
              Open Full Screen ↗
            </a>
          </div>
          <iframe
            src={apiUrl('/api/pdf')}
            title="Diet Plan PDF"
            className="pdf-iframe"
          />
          {dietPlan.updatedAt && (
            <p className="pdf-updated">
              Last updated: {new Date(dietPlan.updatedAt).toLocaleString('en-IN')}
            </p>
          )}
        </div>
      )}

      {/* Dietician Notes */}
      {hasPlan && dietPlan.dieticianNotes && (
        <div className="notes-section card">
          <h3 style={{ fontWeight: 600, marginBottom: '0.75rem', color: '#1e293b' }}>
            📝 Dietician Notes
          </h3>
          <p style={{ color: '#475569', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
            {dietPlan.dieticianNotes}
          </p>
        </div>
      )}
    </div>
  );
}
