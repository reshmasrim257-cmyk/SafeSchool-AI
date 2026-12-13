
import { useState, useEffect } from "react";

import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
  useMapEvents,
} from "react-leaflet";

import L from "leaflet";

import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

import "leaflet/dist/leaflet.css";

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

function MapClickHandler({ onLocationSelect }) {
  useMapEvents({
    click(event) {
      onLocationSelect({
        latitude: Number(event.latlng.lat.toFixed(6)),
        longitude: Number(event.latlng.lng.toFixed(6)),
      });
    },
  });

  return null;
}

function MapController({ searchResult }) {
  const map = useMap();

  useEffect(() => {
    if (searchResult) {
      map.flyTo(
        [searchResult.latitude, searchResult.longitude],
        17
      );
    }
  }, [searchResult, map]);

  return null;
}

function GpsLocationPicker({
  selectedLocation,
  onLocationSelect,
}) {
  const [search, setSearch] = useState("");
  const [searchResult, setSearchResult] = useState(null);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState("");

  const searchPlace = async (e) => {
    e.preventDefault();

    if (!search.trim()) {
      setMessage("Please enter a place or school name.");
      return;
    }

    try {
      setSearching(true);
      setMessage("");
      setSearchResult(null);

      const url =
        "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=" +
        encodeURIComponent(search);

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error("Search service unavailable");
      }

      const results = await response.json();

      if (results.length === 0) {
        setMessage("Location not found. Try another search.");
        return;
      }

      setSearchResult({
        latitude: Number(results[0].lat),
        longitude: Number(results[0].lon),
      });

      setMessage("Location found! Now click the exact affected area.");
    } catch (error) {
      console.error(error);
      setMessage("Could not search right now. Please try again.");
    } finally {
      setSearching(false);
    }
  };

  return (
    <div style={{ marginTop: "25px" }}>
      <h2>GPS Hazard Location Map</h2>

      <p>
        Search for a school, city, or place. Then click the
        exact affected location on the map.
      </p>

      <form
        onSubmit={searchPlace}
        style={{
          display: "flex",
          gap: "10px",
          marginBottom: "15px",
          flexWrap: "wrap",
        }}
      >
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search school, city or location..."
          style={{
            flex: 1,
            minWidth: "200px",
            padding: "12px",
            border: "1px solid #cbd5e1",
            borderRadius: "7px",
          }}
        />

        <button
          type="submit"
          disabled={searching}
          style={{
            padding: "12px 20px",
            background: "#176b87",
            color: "white",
            border: "none",
            borderRadius: "7px",
            cursor: "pointer",
          }}
        >
          {searching ? "Searching..." : "Search"}
        </button>
      </form>

      {message && (
        <p style={{ color: "#176b87" }}>{message}</p>
      )}

      <MapContainer
        center={[20.5937, 78.9629]}
        zoom={5}
        style={{
          height: "420px",
          width: "100%",
          borderRadius: "12px",
        }}
      >
        <TileLayer
          attribution='&copy; OpenStreetMap contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapController searchResult={searchResult} />

        <MapClickHandler
          onLocationSelect={onLocationSelect}
        />

        {selectedLocation && (
          <Marker
            position={[
              selectedLocation.latitude,
              selectedLocation.longitude,
            ]}
          >
            <Popup>
              Selected Hazard Location
              <br />
              Latitude: {selectedLocation.latitude}
              <br />
              Longitude: {selectedLocation.longitude}
            </Popup>
          </Marker>
        )}
      </MapContainer>

      <div style={{ marginTop: "15px" }}>
        {selectedLocation ? (
          <p>
            <strong>Selected GPS coordinates:</strong>
            <br />
            Latitude: {selectedLocation.latitude}
            <br />
            Longitude: {selectedLocation.longitude}
          </p>
        ) : (
          <p>Select a point on the map to capture GPS coordinates.</p>
        )}
      </div>
    </div>
  );
}

export default GpsLocationPicker;
