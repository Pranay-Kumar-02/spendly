const PATHS = {
  home: "M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z",
  out: "M7 17 17 7M9 7h8v8", in: "M17 7 7 17M15 17H7V9",
  plus: "M12 5v14M5 12h14", more: "M4.5 12a.8.8 0 1 0 1.6 0a.8.8 0 1 0-1.6 0M11.2 12a.8.8 0 1 0 1.6 0a.8.8 0 1 0-1.6 0M17.9 12a.8.8 0 1 0 1.6 0a.8.8 0 1 0-1.6 0", close: "M6 6l12 12M18 6 6 18", back: "M15 5l-7 7 7 7",
  chart: "M4 20h16M7 16v-5M12 16V6M17 16v-8", budget: "M12 3a9 9 0 1 0 9 9h-9z M15 3.5A9 9 0 0 1 20.5 9H15z",
  goal: "M6 21V4M6 5h11l-2.5 4L17 13H6", bill: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  repeat: "M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5", card: "M3 6h18v12H3zM3 10h18M7 15h3",
  shield: "M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z", scale: "M12 4v16M8 20h8M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z",
  loan: "M4 9 12 4l8 5zM6 9v8M10 9v8M14 9v8M18 9v8M4 20h16", sip: "M4 19c6 0 7-4 9-8s4-6 7-6M20 5v5M20 5h-5",
  percent: "M6 18 18 6M7.5 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM16.5 18a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z",
  tax: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6", talk: "M4 5h16v11H9l-5 4z", import: "M12 4v11M7.5 10.5 12 15l4.5-4.5M4 20h16",
  phone: "M7 3h10v18H7zM11 18h2", settings: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4", person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.5-6 8-6s8 2 8 6",
  bell: "M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4", edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4", trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  check: "M5 12.5 10 17 19 7", search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4 4", send: "M4 12 20 4l-5 16-3-7z",
  mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3", wait: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2", exit: "M14 4H5v16h9M10 12h10M17 8.5 20.5 12 17 15.5",
  print: "M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z", sheet: "M5 4h14v16H5zM5 9h14M5 14.5h14M11 9v11",
};
export const Icon = ({ name }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;

/** The app icon: a speech bubble with a rupee sign, on purple to pink. The same shape as in public/icons/icon.svg. */
export const Mark = () => (
  <svg viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="mark" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#7C3AED" /><stop offset="1" stopColor="#EC4899" /></linearGradient></defs><rect width="32" height="32" rx="7" fill="url(#mark)" /><path transform="translate(5.39 5.39) scale(0.68)" fill="#fff" fillRule="evenodd" d="M27.5,21.05L29.75,28.67Q30.2,30.2 28.76,29.5L21.87,26.14A14.2,13.3 0,1 1 27.5,21.05ZM8.46,5L21.34,5A1.38,1.38 0,0 1 21.34,7.76L17.88,7.76A6.44,6.44 0,0 1 18.89,10.06L21.34,10.06A1.38,1.38 0,0 1 21.34,12.82L18.89,12.82A6.44,6.44 0,0 1 12.6,17.88L13.02,17.88L19.99,22.53A1.38,1.38 0,0 1 18.46,24.82L7.69,17.65A1.38,1.38 0,0 1 8.46,15.12L12.6,15.12A3.68,3.68 0,0 0 16.01,12.82L8.46,12.82A1.38,1.38 0,0 1 8.46,10.06L16.01,10.06A3.68,3.68 0,0 0 12.6,7.76L8.46,7.76A1.38,1.38 0,0 1 8.46,5Z" /></svg>
);
