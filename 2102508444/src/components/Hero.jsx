import React from 'react';

export default function Hero() {
  return (
    <section className="hero-section reveal-on-load">
      <div className="hero-badge">
        <span className="hero-pulse-dot" />
        <span>Instant Code Engine &bull; Ultra-Fast AI</span>
      </div>
      <h1 className="hero-title">
        Say it in English. <br />
        <span className="hero-title-accent">Get it in code.</span>
      </h1>
      <p className="hero-subtitle">
        Type what you want to build in plain English, pick your language, and get production-quality code instantly.
      </p>
    </section>
  );
}
