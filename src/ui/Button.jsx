export default function Button({ className = "", onClick, disabled, children, title }) {
  return (
    <button className={`btn ${className}`} onClick={onClick} disabled={disabled} title={title}>
      {children}
    </button>
  );
}
