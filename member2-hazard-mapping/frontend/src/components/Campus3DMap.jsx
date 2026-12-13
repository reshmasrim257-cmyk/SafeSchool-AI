
import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";

function getRiskColor(severity) {
  if (severity === "High") return "#dc2626";
  if (severity === "Medium") return "#d97706";
  return "#16a34a";
}

function CampusModel({ onSelect }) {
  const { scene } = useGLTF("/models/school-campus.glb");

  return (
    <primitive
      object={scene}
      onPointerDown={(event) => {
        event.stopPropagation();
        onSelect(event.point.toArray());
      }}
    />
  );
}

function HazardMarker({ hazard }) {
  const color = getRiskColor(hazard.severity);
  const verified = hazard.status === "Verified";

  return (
    <group position={hazard.campusPosition}>
      {/* Hazard location marker */}
      <mesh>
        <sphereGeometry args={[0.38, 20, 20]} />
        <meshStandardMaterial
          color={color}
          roughness={0.65}
          metalness={0.05}
        />
      </mesh>

      {/* Status ring */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.28, 0]}
      >
        <ringGeometry args={[0.55, 0.72, 32]} />
        <meshBasicMaterial
          color={verified ? "#1e293b" : color}
          transparent
          opacity={verified ? 0.9 : 0.4}
          side={2}
        />
      </mesh>
    </group>
  );
}

function Campus3DMap({ selectedPoint, onSelect, hazards }) {
  const visibleHazards = hazards.filter(
    (hazard) =>
      Array.isArray(hazard.campusPosition) &&
      hazard.campusPosition.length === 3 &&
      hazard.campusPosition.every(Number.isFinite)
  );

  return (
    <div>
      <div
        style={{
          width: "100%",
          height: "550px",
          background: "#e8eef3",
          borderRadius: "12px",
          overflow: "hidden",
          border: "1px solid #cbd5e1",
        }}
      >
        <Canvas camera={{ position: [15, 15, 20], fov: 45 }}>
          <ambientLight intensity={1.5} />
          <directionalLight
            position={[10, 20, 10]}
            intensity={1.5}
          />

          <Suspense fallback={null}>
            <CampusModel onSelect={onSelect} />

            {selectedPoint && (
              <mesh position={selectedPoint}>
                <sphereGeometry args={[0.32, 20, 20]} />
                <meshStandardMaterial color="#2563eb" />
              </mesh>
            )}

            {visibleHazards.map((hazard) => (
              <HazardMarker key={hazard.id} hazard={hazard} />
            ))}
          </Suspense>

          <OrbitControls makeDefault />
        </Canvas>
      </div>

      <div
        style={{
          display: "flex",
          gap: "18px",
          flexWrap: "wrap",
          marginTop: "16px",
          fontSize: "13px",
          color: "#334155",
        }}
      >
        <span>🟢 Low Risk</span>
        <span>🟠 Medium Risk</span>
        <span>🔴 High Risk</span>
        <span>🔵 Selected Location</span>
      </div>

      <div
        style={{
          marginTop: "10px",
          fontSize: "12px",
          color: "#64748b",
        }}
      >
        <p>Dark ring: Verified hazard</p>
        <p>Colored ring: Reported hazard</p>
        <p>
          Markers show active reports with saved campus coordinates.
          These positions are model coordinates, not GPS coordinates.
        </p>
      </div>
    </div>
  );
}

export default Campus3DMap;
