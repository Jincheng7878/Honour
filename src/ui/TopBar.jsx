export default function TopBar({ route, onNavigate, onReset }) {
  const items = [
    { key: "home", label: "Home" },
    { key: "play", label: "Play" },
    { key: "dashboard", label: "Dashboard" }
  ];

  return (
    <div className="topbar">
      <div className="topbarInner">
        <div className="brand">
          <div className="brandMark" />
          <div className="brandText">
            <div className="brandName">Manage-IT</div>
            <div className="brandRoute">{route}</div>
          </div>
        </div>

        <div className="navPills">
          {items.map((it) => (
            <button
              key={it.key}
              className={`pill ${route?.toLowerCase?.() === it.label.toLowerCase() ? "pillActive" : ""}`}
              onClick={() => onNavigate(it.key)}
            >
              {it.label}
            </button>
          ))}
        </div>

        <div className="row" style={{ justifyContent: "flex-end", minWidth: 220 }}>
          <button className="btn" onClick={onReset}>
            Reset Data
          </button>
        </div>
      </div>
    </div>
  );
}
