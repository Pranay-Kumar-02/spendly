// The moving background of the 3D Live themes, drawn on a canvas behind the page on GSAP's clock.
// Someone who asked for less motion sees one still picture of it.
import { useEffect, useRef } from "react";
import { isLive, useLook } from "../look.js";
import { onFrame } from "./motion.js";

const SCENES = {
  cosmos: { bg: ["#0F0C29", "#302B63", "#24243e"], colour: "167,139,250", moves: "network", count: 60, speed: 0.3, size: 2.5, near: 110 },
  ocean: { bg: ["#0F2027", "#203A43", "#2C5364"], colour: "56,189,248", moves: "network", count: 50, speed: 0.25, size: 2, near: 100 },
  snow: { bg: ["#0f172a", "#1e293b", "#0f172a"], colour: "224,242,254", moves: "snow", count: 55, speed: 0.8, size: 2.5 },
  galaxy: { bg: ["#170524", "#2B0B3F", "#170524"], colour: "251,146,60", moves: "orbit", count: 70, speed: 0.5, size: 2 },
  sakura: { bg: ["#2D0B2D", "#1A0A1A", "#2D0B2D"], colour: "252,231,243", moves: "sakura", count: 40, speed: 0.6, size: 4 },
  matrix: { bg: ["#022c16", "#064e3b", "#022c16"], colour: "52,211,153", moves: "matrix", count: 80, speed: 3.5, size: 1.5 },
  fire: { bg: ["#2a0800", "#450a0a", "#2a0800"], colour: "254,226,226", moves: "fire", count: 65, speed: 1.2, size: 2.5 },
  aurora: { bg: ["#0F172A", "#1E1B4B", "#0F172A"], colour: "165,180,252", moves: "network", count: 55, speed: 0.2, size: 3, near: 130 },
  gold: { bg: ["#2E1005", "#451A03", "#2E1005"], colour: "254,240,138", moves: "twinkle", count: 60, speed: 0.4, size: 2.5 },
  neon: { bg: ["#020617", "#0F172A", "#020617"], colour: "204,251,241", moves: "neon", count: 50, speed: 0.5, size: 2.5, near: 90 },
};

/** Draws one scene and returns what moves it on by one step. */
function scene(canvas, { colour, moves, count, speed, size, near }) {
  const pen = canvas.getContext("2d");
  const touch = matchMedia("(hover: none)").matches;
  let [w, h] = [innerWidth, innerHeight];
  const fit = () => {
    const sharp = Math.min(devicePixelRatio || 1, touch ? 1.5 : 2);
    [w, h] = [innerWidth, innerHeight];
    [canvas.width, canvas.height] = [w * sharp, h * sharp];
    pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  };
  fit();
  const rgba = (a) => `rgba(${colour},${a})`;
  const spots = Array.from({ length: Math.floor(w < 768 ? count * 0.6 : count) }, () => ({
    x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * speed,
    vy: moves === "fire" ? -(Math.random() * speed + 0.5) : (Math.random() - 0.5) * speed,
    size: Math.random() * size + 1, light: Math.random() * 0.7 + 0.3, pulse: Math.random() * Math.PI * 2,
    turn: Math.random() * 360, spin: (Math.random() - 0.5) * 2, angle: Math.random() * Math.PI * 2, far: Math.random() * (w / 2),
  }));
  // One soft light, drawn once and used for every spot
  const glow = Object.assign(document.createElement("canvas"), { width: 64, height: 64 });
  const g = glow.getContext("2d");
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, rgba(1)); fade.addColorStop(0.4, rgba(0.5)); fade.addColorStop(1, rgba(0));
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  // One petal, drawn once too
  const petal = Object.assign(document.createElement("canvas"), { width: 96, height: 96 });
  if (moves === "sakura") {
    const q = petal.getContext("2d");
    q.setTransform(48, 0, 0, 48, 48, 48);
    q.moveTo(0, -1);
    q.bezierCurveTo(0.5, -0.5, 0.8, 0.3, 0, 1);
    q.bezierCurveTo(-0.8, 0.3, -0.5, -0.5, 0, -1);
    const inside = q.createRadialGradient(0, 0, 0, 0, 0, 1);
    inside.addColorStop(0, rgba(1)); inside.addColorStop(1, rgba(0.2));
    q.fillStyle = inside;
    q.fill();
  }

  const move = (p, k) => {
    p.pulse += 0.03 * k; p.turn += p.spin * k;
    const again = (y) => { p.y = y; p.x = Math.random() * w; };
    if (moves === "matrix") { p.y += (speed + p.size * 0.5) * k; p.x += Math.sin(p.pulse) * 0.2 * k; if (p.y > h + 10) again(-10); }
    else if (moves === "snow" || moves === "sakura") { p.y += (speed + p.size * 0.2) * k; p.x += Math.sin(p.pulse) * 1.5 * k; if (p.y > h + 20) again(-20); }
    else if (moves === "fire") { p.y += p.vy * k; p.x += Math.sin(p.pulse) * 0.8 * k; if (p.y < -20) again(h + 20); }
    else if (moves === "orbit") { p.angle += ((0.002 * speed) / (p.size * 0.5)) * k; p.x = w / 2 + Math.cos(p.angle) * p.far; p.y = h / 2 + Math.sin(p.angle) * p.far * 0.8; }
    else {
      p.x += p.vx * k; p.y += p.vy * k;
      if (p.x < -20) p.x = w + 20; else if (p.x > w + 20) p.x = -20;
      if (p.y < -20) p.y = h + 20; else if (p.y > h + 20) p.y = -20;
    }
  };
  const shape = (p, light) => {
    pen.save();
    pen.translate(p.x, p.y);
    pen.rotate((p.turn * Math.PI) / 180);
    if (moves === "sakura") {
      pen.globalAlpha = light;
      const s = p.size * 3;
      pen.drawImage(petal, -s, -s, s * 2, s * 2);
    } else {
      const s = p.size * 2;
      pen.globalAlpha = light * light;
      pen.strokeStyle = rgba(1);
      pen.lineWidth = 1.5;
      pen.beginPath();
      for (let i = 0; i < 6; i++) {
        const [a, b] = [Math.cos((i * Math.PI) / 3) * s, Math.sin((i * Math.PI) / 3) * s];
        pen.moveTo(0, 0); pen.lineTo(-b, a);
        for (const side of [0.3, -0.3]) { pen.moveTo(-b * 0.4, a * 0.4); pen.lineTo(a * side - b * 0.7, b * side + a * 0.7); }
      }
      pen.stroke();
    }
    pen.restore();
  };
  const draw = (k) => {
    pen.clearRect(0, 0, w, h);
    if (near) {
      // Lines of nearly the same strength are drawn together, in eight strokes instead of hundreds
      const lines = Array.from({ length: 8 }, () => []);
      for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
        const away = Math.hypot(spots[i].x - spots[j].x, spots[i].y - spots[j].y);
        if (away < near) lines[Math.floor((1 - away / near) * 7.99)].push(spots[i], spots[j]);
      }
      pen.lineWidth = 0.8;
      lines.forEach((ends, step) => {
        if (!ends.length) return;
        pen.beginPath();
        pen.strokeStyle = rgba(((step + 0.5) / 8) * (moves === "neon" ? 0.6 : 0.25));
        for (let i = 0; i < ends.length; i += 2) { pen.moveTo(ends[i].x, ends[i].y); pen.lineTo(ends[i + 1].x, ends[i + 1].y); }
        pen.stroke();
      });
    }
    for (const p of spots) {
      move(p, k);
      let light = p.light * (0.6 + Math.sin(p.pulse) * 0.4);
      if (moves === "twinkle" || moves === "neon") light = 0.2 + Math.abs(Math.sin(p.pulse * 2)) * 0.8;
      if (moves === "fire") light *= Math.max(0, p.y / h);
      if (moves === "sakura" || moves === "snow") shape(p, light);
      else if (moves === "matrix") { pen.fillStyle = rgba(light); pen.fillRect(p.x, p.y, p.size, p.size * 6); }
      else {
        const r = p.size * 3;
        pen.globalAlpha = light;
        pen.drawImage(glow, p.x - r, p.y - r, r * 2, r * 2);
        pen.globalAlpha = Math.min(light * 1.5, 1);
        pen.fillStyle = rgba(1);
        pen.beginPath(); pen.arc(p.x, p.y, p.size * 0.8, 0, Math.PI * 2); pen.fill();
        pen.globalAlpha = 1;
      }
    }
  };
  return { fit, draw };
}

export function Background() {
  const { accent } = useLook();
  const canvas = useRef(null);
  const live = isLive(accent) && SCENES[accent.slice(9)];
  useEffect(() => {
    if (!live) return undefined;
    const { fit, draw } = scene(canvas.current, live);
    draw(1);
    const again = () => { fit(); draw(0); };
    addEventListener("resize", again);
    const stop = onFrame(draw);
    return () => { stop(); removeEventListener("resize", again); };
  }, [live]);
  if (!live) return null;
  return <div className="live" aria-hidden="true" style={{ background: `linear-gradient(135deg, ${live.bg[0]} 0%, ${live.bg[1]} 50%, ${live.bg[2]} 100%)` }}><canvas ref={canvas} /></div>;
}
