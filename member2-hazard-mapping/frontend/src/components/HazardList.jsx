
import { useState } from "react";
import RiskBadge from "./RiskBadge";

function HazardList({ hazards, onUpdateStatus, onDeleteHazard }) {
  const [typeFilter, setTypeFilter] = useState("All");
  const [severityFilter, setSeverityFilter] = useState("All");

  const filteredHazards = hazards.filter((hazard) => {
    return (
      (typeFilter === "All" || hazard.type === typeFilter) &&
      (severityFilter === "All" || hazard.severity === severityFilter)
    );
  });

  return (
    <div className="hazard-list">
      <h2>Hazard Reports</h2>

      <div style={{ display: "flex", gap: "12px", marginBottom: "20px" }}>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="All">All Types</option>
          <option value="Fire">Fire</option>
          <option value="Flood">Flood</option>
          <option value="Earthquake">Earthquake</option>
          <option value="Blocked Road">Blocked Road</option>
        </select>

        <select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)}>
          <option value="All">All Severities</option>
          <option value="Low">Low</option>
          <option value="Medium">Medium</option>
          <option value="High">High</option>
        </select>
      </div>

      {filteredHazards.length === 0 && (
        <p>No matching hazard reports found.</p>
      )}

      {filteredHazards.map((hazard) => (
        <div className="hazard-card" key={hazard.id}>
          <h3>{hazard.title}</h3>

          <p><strong>Type:</strong> {hazard.type}</p>
          <p><strong>Location:</strong> {hazard.latitude}, {hazard.longitude}</p>
          <p>{hazard.description}</p>

          <RiskBadge severity={hazard.severity} />

          <p><strong>Status:</strong> {hazard.status}</p>

          <p>
            <strong>Reported:</strong>{" "}
            {hazard.createdAt
              ? new Date(hazard.createdAt).toLocaleString()
              : "Date unavailable"}
          </p>

          <label>Update Status</label>
          <select
            value={hazard.status}
            onChange={(e) => onUpdateStatus(hazard.id, e.target.value)}
          >
            <option value="Reported">Reported</option>
            <option value="Verified">Verified</option>
            <option value="Resolved">Resolved</option>
            <option value="False Alarm">False Alarm</option>
          </select>

          <button
            type="button"
            onClick={() => onDeleteHazard(hazard.id)}
            style={{
              marginTop: "12px",
              padding: "9px 14px",
              background: "#dc2626",
              color: "white",
              border: "none",
              borderRadius: "6px",
              cursor: "pointer"
            }}
          >
            Delete Report
          </button>
        </div>
      ))}
    </div>
  );
}

export default HazardList;
