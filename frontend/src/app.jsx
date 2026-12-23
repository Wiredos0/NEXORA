
import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  MessageCircle,
  Sparkles,
  ShieldCheck,
  Globe2,
  Lock,
  Users,
  Orbit,
  RefreshCw
} from "lucide-react";

import { API_BASE_URL } from "./config";

const features = [
  {
    icon: Globe2,
    title: "Meet Beyond Borders",
    description: "Discover interesting people from different places, cultures and backgrounds.",
    color: "purple"
  },
  {
    icon: MessageCircle,
    title: "Conversations That Flow",
    description: "Enjoy smooth, instant messaging and meaningful conversations.",
    color: "blue"
  },
  {
    icon: Sparkles,
    title: "Find Your Connection",
    description: "Meet strangers who share your interests and curiosity.",
    color: "pink"
  },
  {
    icon: ShieldCheck,
    title: "Your Safety Matters",
    description: "Privacy controls, blocking and reporting are part of the experience.",
    color: "green"
  }
];

function App() {
  const [backendStatus, setBackendStatus] = useState("checking");
  const [lastChecked, setLastChecked] = useState("");

  const checkBackend = async () => {
    setBackendStatus("checking");

    try {
      const response = await fetch(`${API_BASE_URL}/api/health`);

      if (!response.ok) {
        throw new Error("Backend unavailable");
      }

      const data = await response.json();

      if (data.success) {
        setBackendStatus("online");
      } else {
        setBackendStatus("offline");
      }
    } catch (error) {
      console.error("NEXORA Backend Error:", error);
      setBackendStatus("offline");
    }

    setLastChecked(new Date().toLocaleTimeString());
  };

  useEffect(() => {
    checkBackend();
  }, []);

  return (
    <div className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <nav className="navbar">
        <a href="#home" className="brand">
          <span className="brand-icon">
            <Orbit size={23} />
          </span>
          <span>NEXORA<span className="brand-dot">.</span></span>
        </a>

        <div className="nav-links">
          <a href="#home">Home</a>
          <a href="#discover">Discover</a>
          <a href="#features">Features</a>
          <a href="#safety">Safety</a>
        </div>

        <a href="#discover" className="nav-button">
          Get Started <ArrowUpRight size={16} />
        </a>
      </nav>

      <main>
        <section className="hero" id="home">
          <div className="hero-content">
            <div className="eyebrow">
              <span className="live-dot" />
              A NEW WORLD OF CONNECTION
            </div>

            <h1>
              Meet beyond
              <span className="gradient-text"> names.</span>
              <br />
              Connect beyond
              <span className="gradient-text"> borders.</span>
            </h1>

            <p className="hero-description">
              Every stranger has a story. Every conversation
              holds a possibility. Step into NEXORA and discover
              the people you haven't met yet.
            </p>

            <div className="hero-actions">
              <a href="#discover" className="primary-button">
                Find Your Stranger <ArrowRight size={18} />
              </a>

              <a href="#features" className="secondary-button">
                Explore NEXORA
              </a>
            </div>

            <div className="hero-note">
              <ShieldCheck size={16} />
              <span>18+ community · Respectful connections</span>
            </div>
          </div>

          <div className="hero-visual">
            <div className="orbit orbit-large" />
            <div className="orbit orbit-small" />

            <div className="floating-card card-top">
              <span className="mini-avatar avatar-one">A</span>

              <div>
                <strong>A new story</strong>
                <small>Waiting to be discovered</small>
              </div>

              <Sparkles size={18} className="card-sparkle" />
            </div>

            <div className="main-orb">
              <div className="orb-inner">
                <Orbit size={78} strokeWidth={1.1} />
              </div>

              <span className="orb-glow" />
            </div>

            <div className="floating-card card-bottom">
              <div className="online-indicator" />

              <div>
                <strong>Someone is out there.</strong>
                <small>Your next conversation awaits.</small>
              </div>

              <MessageCircle size={20} />
            </div>

            <span className="decor decor-one">✦</span>
            <span className="decor decor-two">✧</span>
            <span className="decor decor-three">✦</span>
          </div>
        </section>

        <section className="discover-section" id="discover">
          <div className="section-heading">
            <span className="section-label">
              YOUR NEXT CONNECTION
            </span>

            <h2>
              One click. <span className="gradient-text">A new story.</span>
            </h2>

            <p>
              Something interesting might be just one conversation away.
            </p>
          </div>

          <div className="discover-card">
            <div className="discover-icon">
              <Users size={34} />
            </div>

            <div className="discover-copy">
              <span className="available-label">
                <span className="live-dot" /> DISCOVERY AWAITS
              </span>

              <h3>Ready to meet someone new?</h3>

              <p>
                Start exploring conversations with people around the world.
              </p>
            </div>

            <a href="#get-started" className="discover-button">
              Start Discovering <ArrowRight size={17} />
            </a>

            <div className="discover-decoration">N</div>
          </div>
        </section>

        <section className="features-section" id="features">
          <div className="section-heading">
            <span className="section-label">
              THE NEXORA EXPERIENCE
            </span>

            <h2>
              More than just <span className="gradient-text">a chat.</span>
            </h2>

            <p>Everything begins with a connection.</p>
          </div>

          <div className="feature-grid">
            {features.map((feature) => {
              const Icon = feature.icon;

              return (
                <article className="feature-card" key={feature.title}>
                  <div className={`feature-icon ${feature.color}`}>
                    <Icon size={23} />
                  </div>

                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>

                  <span className="feature-arrow">
                    <ArrowUpRight size={19} />
                  </span>
                </article>
              );
            })}
          </div>
        </section>

        <section className="safety-section" id="safety">
          <div className="safety-icon">
            <Lock size={28} />
          </div>

          <div>
            <span className="section-label">
              CONNECTION WITH CONFIDENCE
            </span>

            <h2>
              Your privacy.{" "}
              <span className="gradient-text">Your boundaries.</span>
            </h2>

            <p>
              NEXORA is designed for adults aged 18 and above.
              Block, report and leave conversations whenever you choose.
            </p>
          </div>

          <ShieldCheck className="safety-decoration" size={90} />
        </section>

        <section className="final-cta" id="get-started">
          <span className="section-label">
            YOUR STORY STARTS HERE
          </span>

          <h2>
            Strangers today.
            <br />
            <span className="gradient-text">
              Connections tomorrow.
            </span>
          </h2>

          <p>Come curious. Leave connected.</p>

          <a href="#discover" className="primary-button">
            Explore NEXORA <ArrowRight size={18} />
          </a>
        </section>

        <section className="backend-panel" id="backend-status">
          <div className="backend-panel-header">
            <div>
              <span className="section-label">
                SYSTEM CONNECTION
              </span>

              <h3>NEXORA Backend</h3>
            </div>

            <button
              className="backend-refresh"
              onClick={checkBackend}
              disabled={backendStatus === "checking"}
              aria-label="Refresh backend status"
            >
              <RefreshCw
                size={17}
                className={
                  backendStatus === "checking" ? "refresh-spin" : ""
                }
              />
            </button>
          </div>

          <div className="backend-status-row">
            <span
              className={`backend-status-dot ${backendStatus}`}
            />

            <strong>
              {backendStatus === "checking"
                ? "Checking connection..."
                : backendStatus === "online"
                ? "Backend Connected"
                : "Connection Unavailable"}
            </strong>
          </div>

          <p>
            {backendStatus === "online"
              ? "NEXORA server is responding successfully."
              : backendStatus === "checking"
              ? "Please wait while we check the server."
              : "Unable to reach the server. Try refreshing the connection."}
          </p>

          {lastChecked && (
            <small className="backend-last-checked">
              Last checked: {lastChecked}
            </small>
          )}
        </section>
      </main>

      <footer className="footer">
        <a href="#home" className="brand">
          <span className="brand-icon">
            <Orbit size={19} />
          </span>

          NEXORA<span className="brand-dot">.</span>
        </a>

        <span>Meet Beyond Names.</span>
        <span>© 2026 NEXORA</span>
      </footer>
    </div>
  );
}

export default App;
