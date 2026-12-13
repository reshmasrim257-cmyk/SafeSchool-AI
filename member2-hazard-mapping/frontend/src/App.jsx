
import { useEffect, useState } from "react";

import HazardForm from "./components/HazardForm";
import HazardList from "./components/HazardList";
import Campus3DMap from "./components/Campus3DMap";
import GpsLocationPicker from "./components/GpsLocationPicker";

import {
  fetchHazards,
  createHazard,
  updateHazardStatus,
  deleteHazard,
} from "./services/hazardApi";

import "./App.css";

function App() {
  const [hazards, setHazards] = useState([]);
  const [selectedPoint, setSelectedPoint] = useState(null);
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadHazards() {
      try {
        const data = await fetchHazards();
        setHazards(data);
      } catch (err) {
        setError("Could not load hazard reports. Check the backend.");
        console.error(err);
      } finally {
        setLoading(false);
      }
    }

    loadHazards();
  }, []);

  const addHazard = async (newHazard) => {
    if (!selectedLocation) {
      setError("Please select a GPS location first.");
      return;
    }

    try {
      setError("");

      const savedHazard = await createHazard({
        ...newHazard,
        latitude: selectedLocation.latitude,
        longitude: selectedLocation.longitude,
        campusPosition: selectedPoint,
      });

      setHazards((previous) => [savedHazard, ...previous]);

      setSelectedLocation(null);
      setSelectedPoint(null);
    } catch (err) {
      setError("Could not save the hazard report.");
      console.error(err);
    }
  };

  const updateStatus = async (id, newStatus) => {
    try {
      setError("");

      const updatedHazard = await updateHazardStatus(id, newStatus);

      setHazards((previous) =>
        previous.map((hazard) =>
          hazard.id === id ? updatedHazard : hazard
        )
      );
    } catch (err) {
      setError("Could not update the hazard status.");
      console.error(err);
    }
  };

  const deleteHazard = async (id) => {
    if (!window.confirm("Are you sure you want to delete this report?")) {
      return;
    }

    try {
      setError("");
      await deleteHazard(id);

      setHazards((previous) =>
        previous.filter((hazard) => hazard.id !== id)
      );
    } catch (err) {
      setError("Could not delete the hazard report.");
      console.error(err);
    }
  };

  const activeHazards = hazards.filter(
    (hazard) =>
      hazard.status !== "Resolved" &&
      hazard.status !== "False Alarm"
  );

  const highRiskCount = activeHazards.filter(
    (hazard) => hazard.severity === "High"
  ).length;

  return (
    <div className="app">
      <header className="header">
        <h1>SafeSchool AI</h1>
        <p>Hazard Detection and Risk Mapping System</p>
      </header>

      <main className="dashboard">
        <section className="stats">
          <div className="stat-card">
            <h3>Total Reports</h3>
            <p>{hazards.length}</p>
          </div>

          <div className="stat-card">
            <h3>Active Hazards</h3>
            <p>{activeHazards.length}</p>
          </div>

          <div className="stat-card">
            <h3>High Risk</h3>
            <p>{highRiskCount}</p>
          </div>
        </section>

        {error && (
          <p style={{ color: "#dc2626", marginBottom: "18px" }}>
            {error}
          </p>
        )}

        {loading ? (
          <p>Loading hazard reports...</p>
        ) : (
          <>
            <section className="content">
              <HazardForm
                onAddHazard={addHazard}
                selectedLocation={selectedLocation}
              />

              <div>
                <h2>Interactive 3D Campus</h2>

                <Campus3DMap
                  selectedPoint={selectedPoint}
                  onSelect={setSelectedPoint}
                  hazards={activeHazards}
                />
              </div>
            </section>

            <section style={{ marginTop: "25px" }}>
              <GpsLocationPicker
                selectedLocation={selectedLocation}
                onLocationSelect={setSelectedLocation}
              />
            </section>

            <HazardList
              hazards={hazards}
              onUpdateStatus={updateStatus}
              onDeleteHazard={deleteHazard}
            />
          </>
        )}
      </main>
    </div>
  );
}

export default App;
