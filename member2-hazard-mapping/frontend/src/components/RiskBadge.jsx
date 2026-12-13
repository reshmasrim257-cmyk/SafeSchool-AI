
function RiskBadge({ severity }) {
  return (
    <span className={`risk-badge ${severity.toLowerCase()}`}>
      {severity} Risk
    </span>
  );
}

export default RiskBadge;
