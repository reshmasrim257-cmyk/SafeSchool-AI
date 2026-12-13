
import { useState } from "react";

function HazardForm({ onAddHazard, selectedLocation }) {
  const [form, setForm] = useState({
    title: "",
    type: "Fire",
    severity: "Low",
    description: "",
  });

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!selectedLocation) {
      alert("Please select a GPS location on the map first.");
      return;
    }

    onAddHazard(form);

    setForm({
      title: "",
      type: "Fire",
      severity: "Low",
      description: "",
    });
  };

  return (
    <form className="hazard-form" onSubmit={handleSubmit}>
      <h2>Report a Hazard</h2>

      <label>Hazard Title</label>
      <input
        name="title"
        value={form.title}
        onChange={handleChange}
        placeholder="e.g. Fire near laboratory"
        required
      />

      <label>Hazard Type</label>
      <select name="type" value={form.type} onChange={handleChange}>
        <option>Fire</option>
        <option>Flood</option>
        <option>Earthquake</option>
        <option>Blocked Road</option>
      </select>

      <label>Severity Level</label>
      <select
        name="severity"
        value={form.severity}
        onChange={handleChange}
      >
        <option>Low</option>
        <option>Medium</option>
        <option>High</option>
      </select>

      <label>Description</label>
      <textarea
        name="description"
        value={form.description}
        onChange={handleChange}
        placeholder="Describe the affected area..."
      />

      {selectedLocation ? (
        <p>
          Selected GPS location: {selectedLocation.latitude},{" "}
          {selectedLocation.longitude}
        </p>
      ) : (
        <p>Please click a location on the GPS map.</p>
      )}

      <button type="submit">Submit Hazard Report</button>
    </form>
  );
}

export default HazardForm;
