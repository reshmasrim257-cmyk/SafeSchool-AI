import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMapEvents,
  useMap,
  Polyline,
  Circle
} from "react-leaflet";

import { useState, useEffect, useMemo } from "react";
import L from "leaflet";

import "./App.css";
import "./EmergencyRouteStyles.css";

const API_URL = "http://127.0.0.1:8000/campus/map";
const CONFIG_URL = "http://127.0.0.1:8000/campus/config";
const HAZARD_API_URL = "http://127.0.0.1:8000/campus/hazards";
const PATHWAY_API_URL = "http://127.0.0.1:8000/campus/pathways";
const EVACUATION_API_URL = "http://127.0.0.1:8000/campus/evacuation/route";

function normalizeLocation(location) {
  const latitude = location.position ? location.position[0] : location.latitude;
  const longitude = location.position ? location.position[1] : location.longitude;
  return {
    ...location,
    position: [Number(latitude), Number(longitude)],
    description: location.description || ""
  };
}

function normalizeHazard(hazard) {
  const latitude = hazard.position ? hazard.position[0] : hazard.latitude;
  const longitude = hazard.position ? hazard.position[1] : hazard.longitude;
  return {
    ...hazard,
    latitude: Number(latitude),
    longitude: Number(longitude),
    radius: Number(hazard.radius),
    description: hazard.description || "",
    severity: hazard.severity || "medium"
  };
}

function normalizePathway(pathway) {
  return {
    ...pathway,
    coordinates: Array.isArray(pathway.coordinates)
      ? pathway.coordinates.map((point) => {
          const latitude = Array.isArray(point) ? point[0] : point.latitude;
          const longitude = Array.isArray(point) ? point[1] : point.longitude;
          return [Number(latitude), Number(longitude)];
        }).filter(([lat, lng]) =>
          Number.isFinite(lat) && Number.isFinite(lng) &&
          lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
        )
      : [],
    description: pathway.description || ""
  };
}

const buildingIcon = L.divIcon({
  html: "🏫", className: "custom-icon", iconSize: [35, 35], iconAnchor: [17, 17]
});
const exitIcon = L.divIcon({
  html: "🚪", className: "custom-icon", iconSize: [35, 35], iconAnchor: [17, 17]
});
const assemblyIcon = L.divIcon({
  html: "🟢", className: "custom-icon", iconSize: [35, 35], iconAnchor: [17, 17]
});

function getLocationIcon(type) {
  if (type === "building") return buildingIcon;
  if (type === "exit") return exitIcon;
  if (type === "assembly") return assemblyIcon;
  return buildingIcon;
}

function getHazardColor(type) {
  switch (type) {
    case "flood": return "#2563eb";
    case "earthquake": return "#d97706";
    case "fire": return "#dc2626";
    default: return "#6b7280";
  }
}

function getHazardIcon(type) {
  switch (type) {
    case "flood": return "🌊";
    case "earthquake": return "🌎";
    case "fire": return "🔥";
    default: return "⚠️";
  }
}

function LocationPicker({ onSelect }) {
  useMapEvents({
    click(event) {
      onSelect({ latitude: event.latlng.lat, longitude: event.latlng.lng });
    }
  });
  return null;
}

function MapNavigator({ selectedLocation }) {
  const map = useMap();
  useEffect(() => {
    if (selectedLocation) map.flyTo(selectedLocation, 19, { duration: 1.5 });
  }, [selectedLocation, map]);
  return null;
}

function CampusCenterUpdater({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center && Number.isFinite(center[0]) && Number.isFinite(center[1])) {
      map.flyTo(center, 17, { duration: 1.5 });
    }
  }, [center, map]);
  return null;
}

function CampusMap({ onHazardLocationSelect }) {
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedType, setSelectedType] = useState("all");
  const [selectedLocation, setSelectedLocation] = useState(null);

  const [campusConfig, setCampusConfig] = useState({
    name: "My Campus", latitude: "", longitude: ""
  });
  const [configLoading, setConfigLoading] = useState(true);
  const [configSaving, setConfigSaving] = useState(false);

  const [name, setName] = useState("");
  const [type, setType] = useState("building");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [selectedPosition, setSelectedPosition] = useState(null);
  const [error, setError] = useState("");

  // Member 3 evacuation route state
  const [startLocation, setStartLocation] = useState("");
  const [exitLocation, setExitLocation] = useState("");
  const [showRoute, setShowRoute] = useState(false);
  const [routePath, setRoutePath] = useState([]);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeInfo, setRouteInfo] = useState(null);
  const [routeSteps, setRouteSteps] = useState([]);

  // Hazard state
  const [hazards, setHazards] = useState([]);
  const [disasterType, setDisasterType] = useState("flood");
  const [hazardFilter, setHazardFilter] = useState("all");
  const [hazardName, setHazardName] = useState("");
  const [hazardDescription, setHazardDescription] = useState("");
  const [hazardSeverity, setHazardSeverity] = useState("medium");
  const [hazardRadius, setHazardRadius] = useState("30");
  const [hazardLatitude, setHazardLatitude] = useState("");
  const [hazardLongitude, setHazardLongitude] = useState("");
  const [editingHazardId, setEditingHazardId] = useState(null);
  const [hazardLoading, setHazardLoading] = useState(false);
  const [hazardError, setHazardError] = useState("");

  // Pathway state
  const [pathways, setPathways] = useState([]);
  const [pathwayName, setPathwayName] = useState("");
  const [pathwayType, setPathwayType] = useState("walking_path");
  const [pathwayDescription, setPathwayDescription] = useState("");
  const [drawingCoordinates, setDrawingCoordinates] = useState([]);
  const [editingPathwayId, setEditingPathwayId] = useState(null);
  const [pathwayLoading, setPathwayLoading] = useState(false);
  const [pathwayError, setPathwayError] = useState("");
  const [mapPickMode, setMapPickMode] = useState("location");

  useEffect(() => {
    async function loadLocations() {
      try {
        const response = await fetch(API_URL);
        if (!response.ok) throw new Error("Unable to load campus locations.");
        const data = await response.json();
        setLocations(Array.isArray(data) ? data.map(normalizeLocation) : []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    loadLocations();
  }, []);

  useEffect(() => {
    async function loadCampusConfig() {
      try {
        const response = await fetch(CONFIG_URL);
        if (!response.ok) throw new Error("Unable to load campus configuration.");
        const data = await response.json();
        setCampusConfig({
          name: data.name || "My Campus",
          latitude: data.latitude ?? "",
          longitude: data.longitude ?? ""
        });
      } catch (err) {
        setError(err.message);
      } finally {
        setConfigLoading(false);
      }
    }
    loadCampusConfig();
  }, []);

  useEffect(() => {
    async function loadHazards() {
      try {
        setHazardError("");
        const response = await fetch(HAZARD_API_URL);
        if (!response.ok) throw new Error("Unable to load saved hazards.");
        const data = await response.json();
        setHazards(Array.isArray(data) ? data.map(normalizeHazard) : []);
      } catch (err) {
        setHazardError(err.message);
      }
    }
    loadHazards();
  }, []);

  useEffect(() => {
    async function loadPathways() {
      try {
        setPathwayError("");
        const response = await fetch(PATHWAY_API_URL);
        if (!response.ok) throw new Error("Unable to load campus pathways.");
        const data = await response.json();
        setPathways(Array.isArray(data) ? data.map(normalizePathway) : []);
      } catch (err) {
        setPathwayError(err.message);
      }
    }
    loadPathways();
  }, []);

  const campusCenter = useMemo(() => {
    const lat = campusConfig.latitude === "" ? null : Number(campusConfig.latitude);
    const lng = campusConfig.longitude === "" ? null : Number(campusConfig.longitude);
    if (lat !== null && lng !== null &&
        Number.isFinite(lat) && Number.isFinite(lng) &&
        lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return [lat, lng];
    }
    if (locations.length > 0) return locations[0].position;
    return [20, 0];
  }, [campusConfig.latitude, campusConfig.longitude, locations]);

  const initialZoom =
    campusConfig.latitude !== "" && campusConfig.longitude !== ""
      ? 17 : locations.length > 0 ? 18 : 2;

  async function handleCampusConfigSave(event) {
    event.preventDefault();
    const lat = campusConfig.latitude === "" ? null : Number(campusConfig.latitude);
    const lng = campusConfig.longitude === "" ? null : Number(campusConfig.longitude);

    if (!campusConfig.name.trim()) {
      setError("Please enter a campus name.");
      return;
    }
    if ((lat === null) !== (lng === null)) {
      setError("Please enter both latitude and longitude.");
      return;
    }
    if (lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) {
      setError("Please enter a valid campus latitude.");
      return;
    }
    if (lng !== null && (!Number.isFinite(lng) || lng < -180 || lng > 180)) {
      setError("Please enter a valid campus longitude.");
      return;
    }

    try {
      setConfigSaving(true);
      setError("");
      const response = await fetch(CONFIG_URL, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: campusConfig.name.trim(), latitude: lat, longitude: lng })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to save campus configuration.");
      setCampusConfig({
        name: data.name, latitude: data.latitude ?? "", longitude: data.longitude ?? ""
      });
      alert("Campus configuration saved successfully!");
    } catch (err) {
      setError(err.message);
    } finally {
      setConfigSaving(false);
    }
  }

  function resetForm() {
    setName("");
    setType("building");
    setLatitude("");
    setLongitude("");
    setDescription("");
    setEditingId(null);
    setSelectedPosition(null);
    setMapPickMode("location");
  }

  function resetHazardForm() {
    setHazardName("");
    setDisasterType("flood");
    setHazardDescription("");
    setHazardSeverity("medium");
    setHazardRadius("30");
    setHazardLatitude("");
    setHazardLongitude("");
    setEditingHazardId(null);
    setMapPickMode("location");
  }

  function handleMapClick(position) {
    if (mapPickMode === "pathway") {
      setDrawingCoordinates((previous) => [
        ...previous, [position.latitude, position.longitude]
      ]);
      return;
    }
    if (mapPickMode === "hazard") {
      const lat = Number(position.latitude.toFixed(7));
      const lng = Number(position.longitude.toFixed(7));
      setHazardLatitude(lat.toFixed(7));
      setHazardLongitude(lng.toFixed(7));
      if (onHazardLocationSelect) onHazardLocationSelect({ latitude: lat, longitude: lng });
      setHazardError("Hazard coordinates selected successfully.");
      return;
    }
    setLatitude(position.latitude.toFixed(7));
    setLongitude(position.longitude.toFixed(7));
    setSelectedPosition([position.latitude, position.longitude]);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!name.trim() || latitude.trim() === "" || longitude.trim() === "" ||
        !Number.isFinite(lat) || !Number.isFinite(lng) ||
        lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setError("Please enter a valid name, latitude and longitude.");
      return;
    }

    const payload = {
      name: name.trim(), latitude: lat, longitude: lng,
      type, description: description.trim()
    };
    const isEditing = editingId !== null;
    const url = isEditing ? `${API_URL}/${editingId}` : API_URL;

    try {
      setError("");
      const response = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Unable to save the location.");
      const savedLocation = normalizeLocation(result);
      if (isEditing) {
        setLocations((previous) => previous.map((item) =>
          item.id === editingId ? savedLocation : item
        ));
      } else {
        setLocations((previous) => [...previous, savedLocation]);
      }
      resetForm();
      alert(isEditing ? "Location updated successfully!" : "Location added successfully!");
    } catch (err) {
      setError(err.message);
    }
  }

  function handleEdit(location) {
    setEditingId(location.id);
    setName(location.name);
    setType(location.type);
    setLatitude(String(location.position[0]));
    setLongitude(String(location.position[1]));
    setDescription(location.description || "");
    setSelectedPosition(location.position);
    setMapPickMode("location");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDelete(id) {
    if (!window.confirm("Are you sure you want to delete this location?")) return;
    try {
      setError("");
      const response = await fetch(`${API_URL}/${id}`, { method: "DELETE" });
      if (!response.ok) {
        let message = "Unable to delete the location.";
        try {
          const result = await response.json();
          message = result.detail || message;
        } catch { /* Empty response is allowed. */ }
        throw new Error(message);
      }
      setLocations((previous) => previous.filter((item) => item.id !== id));
      if (editingId === id) resetForm();
      if (startLocation === String(id)) setStartLocation("");
      if (exitLocation === String(id)) setExitLocation("");
      setShowRoute(false);
      setRoutePath([]);
      setRouteInfo(null);
      setRouteSteps([]);
    } catch (err) {
      setError(err.message);
    }
  }

  function validateHazard() {
    const lat = Number(hazardLatitude);
    const lng = Number(hazardLongitude);
    const radius = Number(hazardRadius);
    if (!hazardName.trim()) {
      setHazardError("Please enter a hazard name.");
      return false;
    }
    if (hazardLatitude.trim() === "" || hazardLongitude.trim() === "" ||
        !Number.isFinite(lat) || !Number.isFinite(lng) ||
        lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setHazardError("Please enter valid hazard coordinates.");
      return false;
    }
    if (hazardRadius.trim() === "" || !Number.isFinite(radius) ||
        radius <= 0 || radius > 10000) {
      setHazardError("Hazard radius must be between 1 and 10000 metres.");
      return false;
    }
    return true;
  }

  async function handleHazardSubmit(event) {
    event.preventDefault();
    setHazardError("");
    if (!validateHazard()) return;

    const payload = {
      name: hazardName.trim(), disaster_type: disasterType,
      latitude: Number(hazardLatitude), longitude: Number(hazardLongitude),
      radius: Number(hazardRadius), description: hazardDescription.trim(),
      severity: hazardSeverity
    };
    const isEditing = editingHazardId !== null;
    const url = isEditing ? `${HAZARD_API_URL}/${editingHazardId}` : HAZARD_API_URL;

    try {
      setHazardLoading(true);
      const response = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Unable to save hazard.");
      const savedHazard = normalizeHazard(result);
      if (isEditing) {
        setHazards((previous) => previous.map((item) =>
          item.id === editingHazardId ? savedHazard : item
        ));
      } else {
        setHazards((previous) => [...previous, savedHazard]);
      }
      resetHazardForm();
      alert(isEditing ? "Hazard updated successfully!" : "Hazard added successfully!");
    } catch (err) {
      setHazardError(err.message);
    } finally {
      setHazardLoading(false);
    }
  }

  function handleEditHazard(hazard) {
    setEditingHazardId(hazard.id);
    setHazardName(hazard.name);
    setDisasterType(hazard.disaster_type);
    setHazardDescription(hazard.description || "");
    setHazardSeverity(hazard.severity || "medium");
    setHazardRadius(String(hazard.radius));
    setHazardLatitude(String(hazard.latitude));
    setHazardLongitude(String(hazard.longitude));
    setMapPickMode("hazard");
    setHazardError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDeleteHazard(id) {
    if (!window.confirm("Are you sure you want to delete this hazard?")) return;
    try {
      setHazardError("");
      const response = await fetch(`${HAZARD_API_URL}/${id}`, { method: "DELETE" });
      if (!response.ok) {
        let message = "Unable to delete hazard.";
        try {
          const result = await response.json();
          message = result.detail || message;
        } catch { /* Empty response is allowed. */ }
        throw new Error(message);
      }
      setHazards((previous) => previous.filter((item) => item.id !== id));
      if (editingHazardId === id) resetHazardForm();
    } catch (err) {
      setHazardError(err.message);
    }
  }

  const filteredHazards = hazards.filter((hazard) => {
    const validCoordinates = Number.isFinite(hazard.latitude) &&
      Number.isFinite(hazard.longitude) && hazard.latitude >= -90 &&
      hazard.latitude <= 90 && hazard.longitude >= -180 && hazard.longitude <= 180;
    const validRadius = Number.isFinite(hazard.radius) &&
      hazard.radius > 0 && hazard.radius <= 10000;
    const matchesFilter = hazardFilter === "all" || hazard.disaster_type === hazardFilter;
    return validCoordinates && validRadius && matchesFilter;
  });

  const buildings = locations.filter((item) => item.type === "building").length;
  const exits = locations.filter((item) => item.type === "exit").length;
  const assemblyPoints = locations.filter((item) => item.type === "assembly").length;

  const filteredLocations = locations.filter((location) => {
    const searchText = search.trim().toLowerCase();
    const matchesSearch = location.name.toLowerCase().includes(searchText) ||
      location.type.toLowerCase().includes(searchText) ||
      (location.description || "").toLowerCase().includes(searchText);
    const matchesType = selectedType === "all" || location.type === selectedType;
    return matchesSearch && matchesType;
  });

  // Route helper: calculate distance between two [latitude, longitude] points.
  function getDistanceMeters(point1, point2) {
    const toRadians = (value) => value * Math.PI / 180;
    const earthRadius = 6371000;
    const lat1 = toRadians(point1[0]);
    const lat2 = toRadians(point2[0]);
    const deltaLat = toRadians(point2[0] - point1[0]);
    const deltaLng = toRadians(point2[1] - point1[1]);
    const a = Math.sin(deltaLat / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
    return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // Join each backend route edge to its saved campus pathway geometry.
  function buildRouteCoordinates(routeIds) {
    const coordinates = [];
    for (let i = 0; i < routeIds.length - 1; i++) {
      const firstLocation = locations.find((item) =>
        Number(item.id) === Number(routeIds[i])
      );
      const secondLocation = locations.find((item) =>
        Number(item.id) === Number(routeIds[i + 1])
      );
      if (!firstLocation || !secondLocation) {
        throw new Error("A location in the calculated route could not be found.");
      }

      const pathway = pathways.find((item) => {
        if (!Array.isArray(item.coordinates) || item.coordinates.length < 2) return false;
        const firstPoint = item.coordinates[0];
        const lastPoint = item.coordinates[item.coordinates.length - 1];
        const forward = getDistanceMeters(firstPoint, firstLocation.position) <= 25 &&
          getDistanceMeters(lastPoint, secondLocation.position) <= 25;
        const reverse = getDistanceMeters(firstPoint, secondLocation.position) <= 25 &&
          getDistanceMeters(lastPoint, firstLocation.position) <= 25;
        return forward || reverse;
      });

      if (!pathway) {
        throw new Error(
          `No saved campus pathway connects ${firstLocation.name} and ${secondLocation.name}.`
        );
      }

      const isForward = getDistanceMeters(
        pathway.coordinates[0], firstLocation.position
      ) <= 25;
      const segment = isForward
        ? pathway.coordinates
        : [...pathway.coordinates].reverse();

      coordinates.push(...segment.slice(coordinates.length === 0 ? 0 : 1));
    }
    return coordinates;
  }

  const startLocationData = locations.find((item) => String(item.id) === startLocation);
  const exitLocationData = locations.find((item) => String(item.id) === exitLocation);

  async function handleFindRoute() {
    if (!startLocationData || !exitLocationData) {
      setError("Please select a starting location and an assembly point.");
      return;
    }
    if (startLocation === exitLocation) {
      setError("Starting location and assembly point must be different.");
      return;
    }

    setRouteLoading(true);
    setShowRoute(false);
    setRoutePath([]);
    setRouteInfo(null);
    setRouteSteps([]);
    setError("");

    try {
      const response = await fetch(EVACUATION_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          start: String(startLocation),
          destination: String(exitLocation)
        })
      });

      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error("The backend returned an invalid response.");
      }

      if (!response.ok) {
        const detail = result.detail;
        throw new Error(
          typeof detail === "string"
            ? detail
            : detail?.message || "Unable to calculate the evacuation route."
        );
      }

      if (result.status !== "success" || !Array.isArray(result.route) ||
          result.route.length < 2) {
        throw new Error(result.message || "No valid evacuation route was found.");
      }

      const coordinates = buildRouteCoordinates(result.route);
      if (coordinates.length < 2) {
        throw new Error("The route was calculated, but its map geometry is incomplete.");
      }

      setRoutePath(coordinates);
      setRouteInfo({
        distance: Number(result.distance),
        unit: result.unit || "metres",
        routeNames: Array.isArray(result.route_names) ? result.route_names : [],
        blockedPathways: Array.isArray(result.blocked_pathways)
          ? result.blocked_pathways : []
      });
      setRouteSteps(Array.isArray(result.route_names) ? result.route_names : []);
      setShowRoute(true);
    } catch (err) {
      console.error("EVACUATION ROUTE ERROR:", err);
      setError(err.message || "An unexpected error occurred while calculating the evacuation route.");
    } finally {
      setRouteLoading(false);
    }
  }

  // CLEAR ROUTE — kept as in your original component.
  function clearRoute() {
    setShowRoute(false);
    setStartLocation("");
    setExitLocation("");
    setRoutePath([]);
    setRouteInfo(null);
    setRouteSteps([]);
    setError("");
  }

  function startDrawingPathway() {
    setPathwayName("");
    setPathwayType("walking_path");
    setPathwayDescription("");
    setDrawingCoordinates([]);
    setEditingPathwayId(null);
    setPathwayError("");
    setMapPickMode("pathway");
  }

  function resetPathwayForm() {
    setPathwayName("");
    setPathwayType("walking_path");
    setPathwayDescription("");
    setDrawingCoordinates([]);
    setEditingPathwayId(null);
    setPathwayError("");
    setMapPickMode("location");
  }

  function undoPathwayPoint() {
    setDrawingCoordinates((previous) => previous.slice(0, -1));
  }

  async function handlePathwaySubmit(event) {
    event.preventDefault();
    setPathwayError("");
    if (!pathwayName.trim()) {
      setPathwayError("Please enter a pathway name.");
      return;
    }
    if (drawingCoordinates.length < 2) {
      setPathwayError("A pathway must contain at least two map points.");
      return;
    }

    const payload = {
      name: pathwayName.trim(),
      pathway_type: pathwayType,
      coordinates: drawingCoordinates.map(([lat, lng]) => ({
        latitude: lat, longitude: lng
      })),
      description: pathwayDescription.trim()
    };
    const isEditing = editingPathwayId !== null;
    const url = isEditing ? `${PATHWAY_API_URL}/${editingPathwayId}` : PATHWAY_API_URL;

    try {
      setPathwayLoading(true);
      const response = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Unable to save pathway.");
      const savedPathway = normalizePathway(result);
      if (isEditing) {
        setPathways((previous) => previous.map((item) =>
          item.id === editingPathwayId ? savedPathway : item
        ));
      } else {
        setPathways((previous) => [...previous, savedPathway]);
      }
      resetPathwayForm();
      alert(isEditing ? "Pathway updated successfully!" : "Pathway saved successfully!");
    } catch (err) {
      setPathwayError(err.message);
    } finally {
      setPathwayLoading(false);
    }
  }

  function handleEditPathway(pathway) {
    setEditingPathwayId(pathway.id);
    setPathwayName(pathway.name);
    setPathwayType(pathway.pathway_type);
    setPathwayDescription(pathway.description || "");
    setDrawingCoordinates(pathway.coordinates.map((point) => [...point]));
    setPathwayError("");
    setMapPickMode("pathway");
    if (pathway.coordinates.length > 0) setSelectedLocation(pathway.coordinates[0]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDeletePathway(id) {
    if (!window.confirm("Are you sure you want to delete this pathway?")) return;
    try {
      setPathwayError("");
      const response = await fetch(`${PATHWAY_API_URL}/${id}`, { method: "DELETE" });
      if (!response.ok) {
        let message = "Unable to delete pathway.";
        try {
          const result = await response.json();
          message = result.detail || message;
        } catch { /* Empty response is allowed. */ }
        throw new Error(message);
      }
      setPathways((previous) => previous.filter((item) => item.id !== id));
      if (editingPathwayId === id) resetPathwayForm();
      // A displayed route may depend on the deleted pathway; clear it.
      setShowRoute(false);
      setRoutePath([]);
      setRouteInfo(null);
      setRouteSteps([]);
    } catch (err) {
      setPathwayError(err.message);
    }
  }

  function showPathwayOnMap(pathway) {
    if (pathway.coordinates.length) setSelectedLocation(pathway.coordinates[0]);
  }

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <h1>SafeSchool AI</h1>
        <p>Smart Campus Mapping and Emergency Management</p>
        <h3>{campusConfig.name}</h3>
      </header>

      {error && (
        <div className="error-message">
          {error}
          <button type="button" onClick={() => setError("")} style={{ marginLeft: "12px" }}>
            Dismiss
          </button>
        </div>
      )}

      <div className="summary-container">
        <div className="summary-card"><h3>🏫 Buildings</h3><h2>{buildings}</h2></div>
        <div className="summary-card"><h3>🚪 Emergency Exits</h3><h2>{exits}</h2></div>
        <div className="summary-card"><h3>🟢 Assembly Points</h3><h2>{assemblyPoints}</h2></div>
        <div className="summary-card"><h3>⚠️ Hazards</h3><h2>{hazards.length}</h2></div>
      </div>

      {/* CAMPUS CONFIGURATION */}
      <div className="form-section">
        <h2>🏫 Campus Configuration</h2>
        {configLoading ? <p>Loading campus configuration...</p> : (
          <form onSubmit={handleCampusConfigSave}>
            <input type="text" placeholder="Campus Name" value={campusConfig.name}
              onChange={(event) => setCampusConfig((previous) => ({
                ...previous, name: event.target.value
              }))} required />
            <input type="number" step="any" placeholder="Campus Latitude"
              value={campusConfig.latitude}
              onChange={(event) => setCampusConfig((previous) => ({
                ...previous, latitude: event.target.value
              }))} />
            <input type="number" step="any" placeholder="Campus Longitude"
              value={campusConfig.longitude}
              onChange={(event) => setCampusConfig((previous) => ({
                ...previous, longitude: event.target.value
              }))} />
            <button type="submit" disabled={configSaving}>
              {configSaving ? "Saving..." : "Save Campus Configuration"}
            </button>
          </form>
        )}
        <small>
          Enter both coordinates to set the campus map center. Leave both blank to use the first saved campus location.
        </small>
      </div>

      {/* ADD / EDIT LOCATION */}
      <div className="form-section">
        <h2>{editingId !== null ? "Edit Campus Location" : "Add Campus Location"}</h2>
        <form onSubmit={handleSubmit}>
          <input type="text" placeholder="Location name" value={name}
            onChange={(event) => setName(event.target.value)} required />
          <select value={type} onChange={(event) => setType(event.target.value)}>
            <option value="building">Building</option>
            <option value="exit">Emergency Exit</option>
            <option value="assembly">Assembly Point</option>
          </select>
          <input type="number" placeholder="Latitude" step="any" value={latitude}
            onChange={(event) => setLatitude(event.target.value)} required />
          <input type="number" placeholder="Longitude" step="any" value={longitude}
            onChange={(event) => setLongitude(event.target.value)} required />
          <textarea placeholder="Enter location description..." value={description}
            onChange={(event) => setDescription(event.target.value)} rows={4} />
          <button type="submit">
            {editingId !== null ? "Update Location" : "+ Add Location"}
          </button>
          {editingId !== null && (
            <button type="button" className="cancel-button" onClick={resetForm}>
              Cancel Editing
            </button>
          )}
        </form>
      </div>

      {/* DISASTER HAZARD MANAGEMENT */}
      <div className="form-section hazard-section">
        <h2>⚠️ Disaster Hazard Management</h2>
        <p>Mark hazard locations on the campus map and define their affected radius.</p>
        {hazardError && (
          <div className="error-message">
            {hazardError}
            <button type="button" onClick={() => setHazardError("")} style={{ marginLeft: "12px" }}>
              Dismiss
            </button>
          </div>
        )}
        <form onSubmit={handleHazardSubmit}>
          <input type="text" placeholder="Hazard name (e.g. Flooded Campus Road)"
            value={hazardName} onChange={(event) => setHazardName(event.target.value)} required />
          <label>Disaster Type</label>
          <select value={disasterType} onChange={(event) => setDisasterType(event.target.value)}>
            <option value="flood">🌊 Flood</option>
            <option value="earthquake">🌎 Earthquake</option>
            <option value="fire">🔥 Fire</option>
          </select>
          <label>Severity</label>
          <select value={hazardSeverity} onChange={(event) => setHazardSeverity(event.target.value)}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
          <label>Hazard Radius (metres)</label>
          <input type="number" min="1" max="10000" step="1" placeholder="Radius in metres"
            value={hazardRadius} onChange={(event) => setHazardRadius(event.target.value)} required />
          <label>Hazard Latitude</label>
          <input type="number" step="any" placeholder="Latitude" value={hazardLatitude}
            onChange={(event) => setHazardLatitude(event.target.value)} required />
          <label>Hazard Longitude</label>
          <input type="number" step="any" placeholder="Longitude" value={hazardLongitude}
            onChange={(event) => setHazardLongitude(event.target.value)} required />
          <button type="button" onClick={() => {
            setMapPickMode("hazard");
            setHazardError("Click the map to select the hazard coordinates.");
          }}>
            📍 Select Hazard Position on Map
          </button>
          <textarea placeholder="Describe the hazard and its impact..." value={hazardDescription}
            onChange={(event) => setHazardDescription(event.target.value)} rows={3} />
          <button type="submit" disabled={hazardLoading}>
            {hazardLoading ? "Saving Hazard..." :
              editingHazardId !== null ? "Update Hazard" : "+ Add Hazard"}
          </button>
          {editingHazardId !== null && (
            <button type="button" className="cancel-button" onClick={resetHazardForm}>
              Cancel Hazard Editing
            </button>
          )}
        </form>
        <small>
          The circle represents the manually entered affected radius. It is not an automatically verified disaster boundary.
        </small>
      </div>

      {/* CAMPUS PATHWAY MAPPING */}
      <div className="form-section pathway-section">
        <h2>🛣️ Campus Pathway Mapping</h2>
        <p>Draw internal campus roads and walking paths by selecting multiple points on the map.</p>
        {pathwayError && (
          <div className="error-message">
            {pathwayError}
            <button type="button" onClick={() => setPathwayError("")} style={{ marginLeft: "12px" }}>
              Dismiss
            </button>
          </div>
        )}
        <form onSubmit={handlePathwaySubmit}>
          <label>Pathway Name</label>
          <input type="text" placeholder="Example: Main Campus Walking Path" value={pathwayName}
            onChange={(event) => setPathwayName(event.target.value)} required />
          <label>Pathway Type</label>
          <select value={pathwayType} onChange={(event) => setPathwayType(event.target.value)}>
            <option value="walking_path">🚶 Walking Path</option>
            <option value="road">🛣️ Internal Road</option>
          </select>
          <label>Description</label>
          <textarea placeholder="Describe this campus pathway..." value={pathwayDescription}
            onChange={(event) => setPathwayDescription(event.target.value)} rows={3} />
          <div style={{ margin: "12px 0" }}>
            <strong>Selected map points: {drawingCoordinates.length}</strong>
            <p>{drawingCoordinates.length < 2
              ? "Select at least two points on the map."
              : "Pathway geometry is ready to save."}</p>
          </div>
          <button type="button" onClick={() => {
            setMapPickMode("pathway");
            setPathwayError("Drawing mode active. Click multiple points on the map.");
          }}>
            🖊️ {editingPathwayId !== null ? "Continue Editing on Map" : "Start Drawing on Map"}
          </button>
          <button type="button" onClick={undoPathwayPoint} disabled={drawingCoordinates.length === 0}>
            ↩ Undo Last Point
          </button>
          <button type="button" onClick={() => setDrawingCoordinates([])}
            disabled={drawingCoordinates.length === 0}>
            Clear Points and Redraw
          </button>
          <button type="submit" disabled={pathwayLoading || drawingCoordinates.length < 2}>
            {pathwayLoading ? "Saving Pathway..." :
              editingPathwayId !== null ? "Update Pathway" : "+ Save Pathway"}
          </button>
          {(editingPathwayId !== null || drawingCoordinates.length > 0) && (
            <button type="button" className="cancel-button" onClick={resetPathwayForm}>
              Cancel
            </button>
          )}
        </form>
        <small>Click successive map points to create a line. You need at least two points to save a pathway.</small>
      </div>

      {/* CAMPUS MAP */}
      <div className="map-section">
        <h2>Campus Map</h2>

        {/* MEMBER 3: EVACUATION ROUTE CONTROLS */}
        <div className="route-controls">
          <h3>🚨 Emergency Route Finder</h3>
          <div className="route-fields">
            <div className="route-field">
              <label>Starting Location</label>
              <select value={startLocation} onChange={(event) => {
                setStartLocation(event.target.value);
                setShowRoute(false);
                setRoutePath([]);
                setRouteInfo(null);
                setRouteSteps([]);
                setError("");
              }}>
                <option value="">Select Starting Location</option>
                {locations.map((location) => (
                  <option key={location.id} value={String(location.id)}>{location.name}</option>
                ))}
              </select>
            </div>
            <div className="route-field">
              <label>Assembly Point</label>
              <select value={exitLocation} onChange={(event) => {
                setExitLocation(event.target.value);
                setShowRoute(false);
                setRoutePath([]);
                setRouteInfo(null);
                setRouteSteps([]);
                setError("");
              }}>
                <option value="">Select Assembly Point</option>
                {locations.filter((location) => location.type === "assembly").map((location) => (
                  <option key={location.id} value={String(location.id)}>{location.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="route-buttons">
            <button type="button"
              disabled={routeLoading || !startLocation || !exitLocation || startLocation === exitLocation}
              onClick={handleFindRoute}>
              {routeLoading ? "Calculating Route..." : "🚨 Find Evacuation Route"}
            </button>
            <button type="button" className="clear-route-button" disabled={routeLoading}
              onClick={clearRoute}>
              Clear Route
            </button>
          </div>
          <small>
            The route is calculated by the Member 3 backend using saved campus pathways.
            Hazard avoidance depends on the hazards and pathway-blocking logic recorded by the backend.
            Use verified campus paths and follow staff instructions during an emergency.
          </small>
        </div>

        {/* MEMBER 3: ROUTE RESULT */}
        {routeInfo && showRoute && (
          <div className="route-info">
            <h4>🚨 Recommended Evacuation Route</h4>
            <p><strong>Total distance:</strong> {Number.isFinite(routeInfo.distance)
              ? `${routeInfo.distance.toFixed(2)} ${routeInfo.unit}` : "Not provided"}</p>
            <p><strong>Starting point:</strong> {routeInfo.routeNames[0] || startLocationData?.name}</p>
            <p><strong>Assembly point:</strong> {routeInfo.routeNames[routeInfo.routeNames.length - 1] || exitLocationData?.name}</p>
            <small>
              This is an algorithmically calculated route based on the saved campus pathway data.
              Confirm that the mapped path is physically accessible and safe before relying on it.
            </small>
          </div>
        )}

        {routeInfo && showRoute && (
          <div className="turn-by-turn-panel" style={{
            margin: "16px 0", padding: "16px", border: "1px solid #d1d5db",
            borderRadius: "10px", background: "#ffffff"
          }}>
            <h4 style={{ marginTop: 0 }}>🧭 Evacuation Route Locations</h4>
            {routeSteps.length > 0 ? (
              <ol style={{ paddingLeft: "24px", marginBottom: 0 }}>
                {routeSteps.map((step, index) => (
                  <li key={`${index}-${step}`} style={{
                    padding: "8px 4px", borderBottom: "1px solid #e5e7eb"
                  }}>
                    <strong>{step}</strong>
                  </li>
                ))}
              </ol>
            ) : <p>Route location names were not provided by the backend.</p>}
            <p style={{ marginTop: "12px" }}>
              <strong>Blocked pathways reported:</strong> {routeInfo.blockedPathways.length}
            </p>
            {routeInfo.blockedPathways.length > 0 && (
              <ul>
                {routeInfo.blockedPathways.map((item, index) => (
                  <li key={index}>{typeof item === "string" ? item : JSON.stringify(item)}</li>
                ))}
              </ul>
            )}
            <small style={{ display: "block", marginTop: "12px", color: "#92400e" }}>
              This is a planning aid, not a certified evacuation instruction. Follow official campus emergency procedures and staff directions.
            </small>
          </div>
        )}

        {/* HAZARD FILTER */}
        <div className="hazard-map-filter">
          <h3>⚠️ Display Hazards</h3>
          <select value={hazardFilter} onChange={(event) => setHazardFilter(event.target.value)}>
            <option value="all">All Hazards</option>
            <option value="flood">🌊 Floods</option>
            <option value="earthquake">🌎 Earthquakes</option>
            <option value="fire">🔥 Fires</option>
          </select>
        </div>

        <p className="map-instruction">
          {mapPickMode === "pathway"
            ? "🛣️ Pathway drawing mode: Click successive points on the map to draw a pathway."
            : mapPickMode === "hazard"
              ? "⚠️ Hazard selection mode: Click the map to select hazard coordinates."
              : "📍 Location selection mode: Click the map to select campus coordinates."}
        </p>

        {loading ? <p>Loading campus locations...</p> : (
          <MapContainer center={campusCenter} zoom={initialZoom}
            style={{ height: "500px", width: "100%" }}>
            <TileLayer attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <CampusCenterUpdater center={campusCenter} />
            <MapNavigator selectedLocation={selectedLocation} />

            {/* SAVED PATHWAYS */}
            {pathways.map((pathway) => pathway.coordinates.length >= 2 && (
              <Polyline key={`pathway-${pathway.id}`} positions={pathway.coordinates}
                pathOptions={{
                  color: pathway.pathway_type === "road" ? "#7c3aed" : "#16a34a",
                  weight: pathway.pathway_type === "road" ? 6 : 4,
                  opacity: 0.85
                }}>
                <Popup>
                  <div>
                    <h3>🛣️ {pathway.name}</h3>
                    <p><strong>Type:</strong> {pathway.pathway_type === "road" ? "Internal Road" : "Walking Path"}</p>
                    <p><strong>Map points:</strong> {pathway.coordinates.length}</p>
                    <p><strong>Description:</strong> {pathway.description || "No description"}</p>
                  </div>
                </Popup>
              </Polyline>
            ))}

            {/* PATHWAY BEING DRAWN */}
            {drawingCoordinates.length >= 2 && (
              <Polyline positions={drawingCoordinates}
                pathOptions={{ color: "#f59e0b", weight: 6, opacity: 1, dashArray: "8, 8" }} />
            )}

            {/* MEMBER 3 EVACUATION ROUTE */}
            {showRoute && routePath.length > 1 && (
              <Polyline positions={routePath}
                pathOptions={{ color: "#dc2626", weight: 7, opacity: 0.95 }} />
            )}

            <LocationPicker onSelect={handleMapClick} />

            {selectedPosition && mapPickMode === "location" && (
              <Marker position={selectedPosition}>
                <Popup>
                  Selected Location<br />
                  Latitude: {selectedPosition[0].toFixed(7)}<br />
                  Longitude: {selectedPosition[1].toFixed(7)}
                </Popup>
              </Marker>
            )}

            {/* HAZARD CIRCLES */}
            {filteredHazards.map((hazard) => (
              <Circle key={hazard.id}
                center={[hazard.latitude, hazard.longitude]}
                radius={hazard.radius}
                pathOptions={{
                  color: getHazardColor(hazard.disaster_type),
                  fillColor: getHazardColor(hazard.disaster_type),
                  fillOpacity: 0.30,
                  weight: 2
                }}>
                <Popup>
                  <div>
                    <h3>{getHazardIcon(hazard.disaster_type)} {hazard.name}</h3>
                    <p><strong>Disaster:</strong> {hazard.disaster_type}</p>
                    <p><strong>Severity:</strong> {hazard.severity}</p>
                    <p><strong>Affected radius:</strong> {hazard.radius} metres</p>
                    <p><strong>Description:</strong> {hazard.description || "No description available"}</p>
                    <p><strong>Coordinates:</strong> {hazard.latitude}, {hazard.longitude}</p>
                  </div>
                </Popup>
              </Circle>
            ))}

            {/* CAMPUS LOCATIONS */}
            {locations.map((location) => (
              <Marker key={location.id} position={location.position} icon={getLocationIcon(location.type)}>
                <Popup>
                  <div>
                    <h3>{location.name}</h3>
                    <p><strong>Category:</strong> {location.type}</p>
                    <p><strong>Latitude:</strong> {location.position[0].toFixed(6)}</p>
                    <p><strong>Longitude:</strong> {location.position[1].toFixed(6)}</p>
                    <p><strong>Description:</strong> {location.description || "No description available"}</p>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        )}
      </div>

      {/* SEARCHABLE LOCATION LIST */}
      <div className="location-list">
        <h2>Search Campus Locations</h2>
        <div className="filter-buttons">
          <button type="button" onClick={() => setSelectedType("all")}
            className={selectedType === "all" ? "active-filter" : ""}>All Locations</button>
          <button type="button" onClick={() => setSelectedType("building")}
            className={selectedType === "building" ? "active-filter" : ""}>🏫 Buildings</button>
          <button type="button" onClick={() => setSelectedType("exit")}
            className={selectedType === "exit" ? "active-filter" : ""}>🚪 Emergency Exits</button>
          <button type="button" onClick={() => setSelectedType("assembly")}
            className={selectedType === "assembly" ? "active-filter" : ""}>🟢 Assembly Points</button>
        </div>
        <input type="text" placeholder="Search by name, type or description..."
          value={search} onChange={(event) => setSearch(event.target.value)} />
        {loading ? <p>Loading locations...</p> :
          filteredLocations.length === 0 ? <p>No matching locations found.</p> :
          filteredLocations.map((location) => (
            <div className="location-item" key={location.id}>
              <div className="location-info">
                <strong>{location.name}</strong>
                <p>Type: {location.type}</p>
                <p>Description: {location.description || "No description available"}</p>
                <small>{location.position[0]}, {location.position[1]}</small>
              </div>
              <div className="location-actions">
                <button type="button" onClick={() => {
                  setMapPickMode("location");
                  setSelectedLocation(location.position);
                }}>Show on Map</button>
                <button type="button" className="edit-button" onClick={() => handleEdit(location)}>Edit</button>
                <button type="button" className="delete-button" onClick={() => handleDelete(location.id)}>Delete</button>
              </div>
            </div>
          ))}
      </div>

      {/* SAVED CAMPUS PATHWAYS */}
      <div className="location-list pathway-list">
        <h2>🛣️ Saved Campus Pathways</h2>
        <p>Total saved pathways: {pathways.length}</p>
        {pathwayError && <p className="error-message">{pathwayError}</p>}
        {pathways.length === 0 ? <p>No campus pathways have been saved yet.</p> :
          pathways.map((pathway) => (
            <div className="location-item" key={pathway.id}>
              <div className="location-info">
                <strong>{pathway.pathway_type === "road" ? "🛣️" : "🚶"} {pathway.name}</strong>
                <p>Type: {pathway.pathway_type}</p>
                <p>Map points: {pathway.coordinates.length}</p>
                <p>Description: {pathway.description || "No description available"}</p>
              </div>
              <div className="location-actions">
                <button type="button" onClick={() => showPathwayOnMap(pathway)}>Show on Map</button>
                <button type="button" className="edit-button" onClick={() => handleEditPathway(pathway)}>Edit</button>
                <button type="button" className="delete-button" onClick={() => handleDeletePathway(pathway.id)}>Delete</button>
              </div>
            </div>
          ))}
      </div>

      {/* SAVED HAZARDS */}
      <div className="location-list hazard-list">
        <h2>⚠️ Saved Disaster Hazards</h2>
        {hazardError && <p className="error-message">{hazardError}</p>}
        {hazardLoading && <p>Saving hazard...</p>}
        {filteredHazards.length === 0 ? <p>No hazards found for the selected filter.</p> :
          filteredHazards.map((hazard) => (
            <div className="location-item" key={hazard.id}>
              <div className="location-info">
                <strong>{getHazardIcon(hazard.disaster_type)} {hazard.name}</strong>
                <p>Disaster: {hazard.disaster_type}</p>
                <p>Severity: {hazard.severity}</p>
                <p>Affected radius: {hazard.radius} metres</p>
                <p>Description: {hazard.description || "No description available"}</p>
                <small>Latitude: {hazard.latitude}, Longitude: {hazard.longitude}</small>
              </div>
              <div className="location-actions">
                <button type="button" onClick={() => {
                  setSelectedLocation([hazard.latitude, hazard.longitude]);
                }}>Show on Map</button>
                <button type="button" className="edit-button" onClick={() => handleEditHazard(hazard)}>Edit</button>
                <button type="button" className="delete-button" onClick={() => handleDeleteHazard(hazard.id)}>Delete</button>
              </div>
            </div>
          ))}
      </div>

      {/* MAP LEGEND */}
      <div className="legend">
        <h3>Map Legend</h3>
        <p>🏫 School Buildings</p>
        <p>🚪 Emergency Exits</p>
        <hr />
        <p><span style={{ color: "#16a34a" }}>━━━</span> Walking Path</p>
        <p><span style={{ color: "#7c3aed" }}>━━━</span> Internal Campus Road</p>
        <p><span style={{ color: "#f59e0b" }}>┅┅┅</span> Pathway Being Drawn</p>
        <p><span style={{ color: "#dc2626" }}>━━━</span> Calculated Evacuation Route</p>
        <p>🟢 Assembly Points</p>
        <hr />
        <p>🌊 <span style={{ color: "#2563eb" }}>Blue circle:</span> Flood hazard</p>
        <p>🌎 <span style={{ color: "#d97706" }}>Orange circle:</span> Earthquake hazard</p>
        <p>🔥 <span style={{ color: "#dc2626" }}>Red circle:</span> Fire hazard</p>
      </div>
    </div>
  );
}

export default CampusMap;
