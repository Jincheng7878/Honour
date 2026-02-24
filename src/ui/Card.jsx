export default function Card({ title, subtitle, right, footer, children, hover = true }) {
  return (
    <div className={`card ${hover ? "cardHover" : ""}`}>
      <div className="cardInner">
        {(title || right) && (
          <div className="cardHeader">
            <div>
              {title && <div className="cardTitle">{title}</div>}
              {subtitle && <div className="cardSub">{subtitle}</div>}
            </div>
            {right || null}
          </div>
        )}

        {children}

        {footer && <div className="cardFooter">{footer}</div>}
      </div>
    </div>
  );
}
