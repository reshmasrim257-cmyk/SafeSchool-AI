
import { MapContainer, TileLayer, CircleMarker, Popup } from "react-leaflet";
import "leaflet/dist/leaflet.css";

function HazardMap({ hazards }) {
  const getColor = (severity) => {
    if (severity === "High") return "red";
    if (severity === "Medium") return "orange";
    return "green";
  };

  const visibleHazards = hazards.filter(
    (hazard) =>
      hazard.status !== "Resolved" &&
      hazard.status !== "False Alarm"
  );

  return (
    <div className="hazard-map">
      <h2>Hazard Risk Map</h2>

      <MapContainer
        center={[20.5937, 78.9629]}
        zoom={5}
        style={{ height: "450px", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; OpenStreetMap contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {visibleHazards.map((hazard) => (
          <CircleMarker
            key={hazard.id}
            center={[hazard.latitude, hazard.longitude]}
            radius={10}
            pathOptions={{
              color: getColor(hazard.severity),
              fillColor: getColor(hazard.severity),
              fillOpacity: 0.6,
            }}
          >
            <Popup>
              <strong>{hazard.title}</strong>
              <br />
              Type: {hazard.type}
              <br />
              Severity: {hazard.severity}
              <br />
              Status: {hazard.status}
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}

export default HazardMap;
