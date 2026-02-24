export default function Toast({ items }) {
  if (!items || items.length === 0) return null;

  return (
    <div className="toastWrap">
      {items.map((t) => (
        <div key={t.id} className="toast">
          <div className="toastTitle">{t.title}</div>
          <div className="toastText">{t.text}</div>
        </div>
      ))}
    </div>
  );
}
