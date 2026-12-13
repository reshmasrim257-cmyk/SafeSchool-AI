
import axios from "axios";

const API = axios.create({
  baseURL: "http://127.0.0.1:8000",
});

function normalizeHazard(hazard) {
  return {
    ...hazard,
    createdAt: hazard.created_at,
    campusPosition:
      hazard.campus_x !== null &&
      hazard.campus_y !== null &&
      hazard.campus_z !== null
        ? [hazard.campus_x, hazard.campus_y, hazard.campus_z]
        : null,
  };
}

export async function fetchHazards() {
  const response = await API.get("/hazards");
  return response.data.map(normalizeHazard);
}

export async function createHazard(hazard) {
  const response = await API.post("/hazards", {
    title: hazard.title,
    type: hazard.type,
    severity: hazard.severity,
    latitude: hazard.latitude,
    longitude: hazard.longitude,
    description: hazard.description,
    campus_x: hazard.campusPosition?.[0] ?? null,
    campus_y: hazard.campusPosition?.[1] ?? null,
    campus_z: hazard.campusPosition?.[2] ?? null,
  });

  return normalizeHazard(response.data);
}

export async function updateHazardStatus(id, status) {
  const response = await API.patch(`/hazards/${id}/status`, {
    status,
  });

  return normalizeHazard(response.data);
}

export async function deleteHazard(id) {
  await API.delete(`/hazards/${id}`);
}
