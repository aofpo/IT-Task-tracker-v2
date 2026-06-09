import { useState } from "react";
import { Eye, EyeOff, Lock, User } from "lucide-react";

import "../styles/login.css";

import loginBg from "../assets/login/login-background.png";
import portalArch from "../assets/login/portal-arch.png";
import mascotRed from "../assets/login/mascot-red-main.png";
import mascotWhite from "../assets/login/mascot-white.png";
import mascotDark from "../assets/login/mascot-dark-king.png";

export default function LoginPage({ users = [], onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = () => {
    const foundUser = users.find(
      (user) =>
        user.username.toLowerCase() === username.trim().toLowerCase() &&
        user.password === password &&
        user.status === "active"
    );

    if (!foundUser) {
      setError("Invalid username or password");
      return;
    }

    setError("");
    onLogin(foundUser);
  };

  return (
    <main className="login-page">
      <img className="login-bg" src={loginBg} alt="" />
      <div className="dark-overlay" />

      <section className="login-scene">
        <img className="portal-arch" src={portalArch} alt="" />
        <img className="mascot mascot-white" src={mascotWhite} alt="" />
        <img className="mascot mascot-dark" src={mascotDark} alt="" />
        <img className="mascot mascot-red-main" src={mascotRed} alt="" />
        <img className="mascot mascot-red-bottom" src={mascotRed} alt="" />

        <form className="login-card" onSubmit={(event) => { event.preventDefault(); handleLogin(); }}>
          <div className="brand-row">
            <div className="brand-shield">IT</div>
            <div>
              <h1><span>IT</span> Task Tracker</h1>
              <p>Internal IT Operations</p>
            </div>
          </div>

          <div className="welcome">
            <h2>Welcome <span>Back!</span> ✦</h2>
            <p>Please sign in to continue</p>
          </div>

          <label className="input-box">
            <User size={18} />
            <input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Username" autoComplete="username" />
          </label>

          <label className="input-box">
            <Lock size={18} />
            <input value={password} onChange={(event) => setPassword(event.target.value)} type={showPassword ? "text" : "password"} placeholder="Password" autoComplete="current-password" />
            <button type="button" className="eye-button" onClick={() => setShowPassword(!showPassword)}>
              {showPassword ? <EyeOff size={18} className="eye-icon" /> : <Eye size={18} className="eye-icon" />}
            </button>
          </label>

          {error && <div className="login-error">{error}</div>}

          <div className="login-options">
            <label><input type="checkbox" /><span>Remember me</span></label>
            <button type="button">Forgot password?</button>
          </div>

          <button className="signin-button" type="submit">⚔ <span>Sign In</span> ✦</button>
        </form>

        <div className="status-bar">
          <div><strong>🔒 Secure</strong><span>Encrypted</span></div>
          <div><strong>🛡 Reliable</strong><span>24/7 Monitoring</span></div>
          <div><strong>⚡ Fast</strong><span>High Performance</span></div>
          <div><strong>🎧 Support</strong><span>24/7 Ready</span></div>
        </div>

        <footer>✦ © 2026 IT Operations. All rights reserved. ✦</footer>
      </section>
    </main>
  );
}
