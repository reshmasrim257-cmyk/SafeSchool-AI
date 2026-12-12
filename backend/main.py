
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Literal
from datetime import datetime, timezone
import sqlite3
import json
import math


app = FastAPI(title="SafeSchool AI Campus API")


# ==========================================
# REACT CORS CONFIGURATION
# ==========================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ==========================================
# SURVEY OF INDIA CORS CONFIGURATION
# ==========================================

CORS_HOST = "103.206.29.4"
CORS_PORT = 2105
CORS_MOUNTPOINT = "IFKP"

cors_telemetry = {
    "status": "not_connected",
    "bytes_received": 0,
    "last_data_at": None,
    "last_updated": None,
    "message": "Waiting for BNC monitoring bridge"
}


# ==========================================
# DATABASE CONNECTION
# ==========================================

def get_db():
    conn = sqlite3.connect("campus.db")
    conn.row_factory = sqlite3.Row
    return conn


# ==========================================
# REQUEST MODELS
# ==========================================

class Location(BaseModel):
    name: str
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    type: Literal["building", "exit", "assembly"]
    description: str = ""


class CampusConfig(BaseModel):
    name: str
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


class CORSTelemetry(BaseModel):
    status: Literal["connected", "disconnected"]
    bytes_received: int = Field(ge=0)
    message: str = ""


class Hazard(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    disaster_type: Literal["flood", "earthquake", "fire"]
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    radius: float = Field(gt=0, le=10000)
    description: str = Field(default="", max_length=500)
    severity: Literal["low", "medium", "high"] = "medium"


class RoutePoint(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class RouteCheckRequest(BaseModel):
    route: list[RoutePoint] = Field(min_length=2)


# ==========================================
# CAMPUS PATHWAY MODELS
# ==========================================

class PathwayPoint(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class Pathway(BaseModel):
    name: str = Field(min_length=1, max_length=100)

    pathway_type: Literal["road", "walking_path"]

    coordinates: list[PathwayPoint] = Field(min_length=2)

    description: str = Field(default="", max_length=500)


# ==========================================
# DATABASE INITIALIZATION
# ==========================================

def initialize_database():

    with get_db() as conn:

        # CAMPUS LOCATIONS

        conn.execute("""
            CREATE TABLE IF NOT EXISTS locations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                type TEXT NOT NULL,
                description TEXT
            )
        """)

        # CAMPUS CONFIGURATION

        conn.execute("""
            CREATE TABLE IF NOT EXISTS campus_config (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                name TEXT NOT NULL,
                latitude REAL,
                longitude REAL
            )
        """)

        conn.execute("""
            INSERT OR IGNORE INTO campus_config
            (id, name, latitude, longitude)
            VALUES (1, 'My Campus', NULL, NULL)
        """)

        # DISASTER HAZARDS

        conn.execute("""
            CREATE TABLE IF NOT EXISTS hazards (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                disaster_type TEXT NOT NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                radius REAL NOT NULL,
                description TEXT DEFAULT '',
                severity TEXT NOT NULL DEFAULT 'medium',
                created_at TEXT NOT NULL
            )
        """)

        # CAMPUS PATHWAYS

        conn.execute("""
            CREATE TABLE IF NOT EXISTS pathways (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                pathway_type TEXT NOT NULL,
                coordinates TEXT NOT NULL,
                description TEXT DEFAULT '',
                created_at TEXT NOT NULL
            )
        """)


initialize_database()


# ==========================================
# FORMAT LOCATION RESPONSE
# ==========================================

def format_location(row):

    return {
        "id": row["id"],
        "name": row["name"],
        "position": [
            row["latitude"],
            row["longitude"]
        ],
        "type": row["type"],
        "description": row["description"]
    }


# ==========================================
# FORMAT HAZARD RESPONSE
# ==========================================

def format_hazard(row):

    return {
        "id": row["id"],
        "name": row["name"],
        "disaster_type": row["disaster_type"],
        "position": [
            row["latitude"],
            row["longitude"]
        ],
        "latitude": row["latitude"],
        "longitude": row["longitude"],
        "radius": row["radius"],
        "description": row["description"],
        "severity": row["severity"],
        "created_at": row["created_at"]
    }


# ==========================================
# FORMAT PATHWAY RESPONSE
# ==========================================

def format_pathway(row):

    return {
        "id": row["id"],
        "name": row["name"],
        "pathway_type": row["pathway_type"],
        "coordinates": json.loads(row["coordinates"]),
        "description": row["description"],
        "created_at": row["created_at"]
    }


# ==========================================
# HAZARD DISTANCE CALCULATION
# ==========================================

EARTH_RADIUS = 6371000


def distance_from_hazard_to_segment(
    hazard_lat,
    hazard_lon,
    point1,
    point2
):
    """
    Calculate approximate shortest distance
    from a hazard centre to a route segment.

    Result is in metres.
    """

    lat0 = math.radians(hazard_lat)

    def project(lat, lon):

        x = (
            math.radians(lon - hazard_lon)
            * EARTH_RADIUS
            * math.cos(lat0)
        )

        y = (
            math.radians(lat - hazard_lat)
            * EARTH_RADIUS
        )

        return x, y

    x1, y1 = project(
        point1.latitude,
        point1.longitude
    )

    x2, y2 = project(
        point2.latitude,
        point2.longitude
    )

    dx = x2 - x1
    dy = y2 - y1

    segment_length_squared = dx * dx + dy * dy

    if segment_length_squared == 0:

        return math.sqrt(
            x1 * x1 + y1 * y1
        )

    t = -(
        x1 * dx + y1 * dy
    ) / segment_length_squared

    t = max(0, min(1, t))

    closest_x = x1 + t * dx
    closest_y = y1 + t * dy

    return math.sqrt(
        closest_x * closest_x +
        closest_y * closest_y
    )


# ==========================================
# CAMPUS CONFIGURATION APIs
# ==========================================

@app.get("/campus/config")
def get_campus_config():

    with get_db() as conn:

        row = conn.execute(
            "SELECT * FROM campus_config WHERE id = 1"
        ).fetchone()

    return dict(row)


@app.put("/campus/config")
def update_campus_config(config: CampusConfig):

    if (config.latitude is None) != (config.longitude is None):

        raise HTTPException(
            status_code=400,
            detail="Enter both latitude and longitude."
        )

    if not config.name.strip():

        raise HTTPException(
            status_code=400,
            detail="Campus name cannot be empty."
        )

    with get_db() as conn:

        conn.execute("""
            UPDATE campus_config
            SET name = ?, latitude = ?, longitude = ?
            WHERE id = 1
        """, (
            config.name.strip(),
            config.latitude,
            config.longitude
        ))

        row = conn.execute(
            "SELECT * FROM campus_config WHERE id = 1"
        ).fetchone()

    return dict(row)


# ==========================================
# CAMPUS LOCATION APIs
# ==========================================

@app.get("/campus/map")
def get_locations():

    with get_db() as conn:

        rows = conn.execute(
            "SELECT * FROM locations ORDER BY id"
        ).fetchall()

    return [
        format_location(row)
        for row in rows
    ]


@app.post("/campus/map")
def add_location(location: Location):

    if not location.name.strip():

        raise HTTPException(
            status_code=400,
            detail="Location name cannot be empty."
        )

    with get_db() as conn:

        cursor = conn.execute("""
            INSERT INTO locations
            (name, latitude, longitude, type, description)
            VALUES (?, ?, ?, ?, ?)
        """, (
            location.name.strip(),
            location.latitude,
            location.longitude,
            location.type,
            location.description
        ))

        row = conn.execute(
            "SELECT * FROM locations WHERE id = ?",
            (cursor.lastrowid,)
        ).fetchone()

    return format_location(row)


@app.put("/campus/map/{location_id}")
def update_location(location_id: int, location: Location):

    if not location.name.strip():

        raise HTTPException(
            status_code=400,
            detail="Location name cannot be empty."
        )

    with get_db() as conn:

        cursor = conn.execute("""
            UPDATE locations
            SET name = ?, latitude = ?, longitude = ?,
                type = ?, description = ?
            WHERE id = ?
        """, (
            location.name.strip(),
            location.latitude,
            location.longitude,
            location.type,
            location.description,
            location_id
        ))

        if cursor.rowcount == 0:

            raise HTTPException(
                status_code=404,
                detail="Location not found"
            )

        row = conn.execute(
            "SELECT * FROM locations WHERE id = ?",
            (location_id,)
        ).fetchone()

    return format_location(row)


@app.delete("/campus/map/{location_id}")
def delete_location(location_id: int):

    with get_db() as conn:

        cursor = conn.execute(
            "DELETE FROM locations WHERE id = ?",
            (location_id,)
        )

        if cursor.rowcount == 0:

            raise HTTPException(
                status_code=404,
                detail="Location not found"
            )

    return {
        "message": "Location deleted successfully"
    }


# ==========================================
# DISASTER HAZARD APIs
# ==========================================

@app.post("/campus/hazards")
def add_hazard(hazard: Hazard):

    if not hazard.name.strip():

        raise HTTPException(
            status_code=400,
            detail="Hazard name cannot be empty."
        )

    now = datetime.now(timezone.utc).isoformat()

    with get_db() as conn:

        cursor = conn.execute("""
            INSERT INTO hazards
            (
                name, disaster_type, latitude, longitude,
                radius, description, severity, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            hazard.name.strip(),
            hazard.disaster_type,
            hazard.latitude,
            hazard.longitude,
            hazard.radius,
            hazard.description.strip(),
            hazard.severity,
            now
        ))

        row = conn.execute(
            "SELECT * FROM hazards WHERE id = ?",
            (cursor.lastrowid,)
        ).fetchone()

    return format_hazard(row)


@app.get("/campus/hazards")
def get_hazards(
    disaster_type: Literal["flood", "earthquake", "fire"] | None = Query(default=None)
):

    with get_db() as conn:

        if disaster_type:

            rows = conn.execute("""
                SELECT * FROM hazards
                WHERE disaster_type = ?
                ORDER BY id
            """, (disaster_type,)).fetchall()

        else:

            rows = conn.execute("""
                SELECT * FROM hazards
                ORDER BY id
            """).fetchall()

    return [
        format_hazard(row)
        for row in rows
    ]


@app.put("/campus/hazards/{hazard_id}")
def update_hazard(hazard_id: int, hazard: Hazard):

    if not hazard.name.strip():

        raise HTTPException(
            status_code=400,
            detail="Hazard name cannot be empty."
        )

    with get_db() as conn:

        cursor = conn.execute("""
            UPDATE hazards
            SET name = ?, disaster_type = ?,
                latitude = ?, longitude = ?,
                radius = ?, description = ?, severity = ?
            WHERE id = ?
        """, (
            hazard.name.strip(),
            hazard.disaster_type,
            hazard.latitude,
            hazard.longitude,
            hazard.radius,
            hazard.description.strip(),
            hazard.severity,
            hazard_id
        ))

        if cursor.rowcount == 0:

            raise HTTPException(
                status_code=404,
                detail="Hazard not found"
            )

        row = conn.execute(
            "SELECT * FROM hazards WHERE id = ?",
            (hazard_id,)
        ).fetchone()

    return format_hazard(row)


@app.delete("/campus/hazards/{hazard_id}")
def delete_hazard(hazard_id: int):

    with get_db() as conn:

        cursor = conn.execute(
            "DELETE FROM hazards WHERE id = ?",
            (hazard_id,)
        )

        if cursor.rowcount == 0:

            raise HTTPException(
                status_code=404,
                detail="Hazard not found"
            )

    return {
        "message": "Hazard deleted successfully",
        "hazard_id": hazard_id
    }


# ==========================================
# CAMPUS PATHWAY APIs
# ==========================================

@app.get("/campus/pathways")
def get_pathways():

    with get_db() as conn:

        rows = conn.execute("""
            SELECT * FROM pathways
            ORDER BY id
        """).fetchall()

    return [
        format_pathway(row)
        for row in rows
    ]


@app.post("/campus/pathways")
def add_pathway(pathway: Pathway):

    if not pathway.name.strip():

        raise HTTPException(
            status_code=400,
            detail="Pathway name cannot be empty."
        )

    coordinates = [
        [
            point.latitude,
            point.longitude
        ]
        for point in pathway.coordinates
    ]

    now = datetime.now(timezone.utc).isoformat()

    with get_db() as conn:

        cursor = conn.execute("""
            INSERT INTO pathways (
                name,
                pathway_type,
                coordinates,
                description,
                created_at
            )
            VALUES (?, ?, ?, ?, ?)
        """, (
            pathway.name.strip(),
            pathway.pathway_type,
            json.dumps(coordinates),
            pathway.description.strip(),
            now
        ))

        row = conn.execute(
            "SELECT * FROM pathways WHERE id = ?",
            (cursor.lastrowid,)
        ).fetchone()

    return format_pathway(row)


@app.put("/campus/pathways/{pathway_id}")
def update_pathway(pathway_id: int, pathway: Pathway):

    if not pathway.name.strip():

        raise HTTPException(
            status_code=400,
            detail="Pathway name cannot be empty."
        )

    coordinates = [
        [
            point.latitude,
            point.longitude
        ]
        for point in pathway.coordinates
    ]

    with get_db() as conn:

        cursor = conn.execute("""
            UPDATE pathways
            SET name = ?,
                pathway_type = ?,
                coordinates = ?,
                description = ?
            WHERE id = ?
        """, (
            pathway.name.strip(),
            pathway.pathway_type,
            json.dumps(coordinates),
            pathway.description.strip(),
            pathway_id
        ))

        if cursor.rowcount == 0:

            raise HTTPException(
                status_code=404,
                detail="Pathway not found."
            )

        row = conn.execute(
            "SELECT * FROM pathways WHERE id = ?",
            (pathway_id,)
        ).fetchone()

    return format_pathway(row)


@app.delete("/campus/pathways/{pathway_id}")
def delete_pathway(pathway_id: int):

    with get_db() as conn:

        cursor = conn.execute(
            "DELETE FROM pathways WHERE id = ?",
            (pathway_id,)
        )

        if cursor.rowcount == 0:

            raise HTTPException(
                status_code=404,
                detail="Pathway not found."
            )

    return {
        "message": "Pathway deleted successfully.",
        "pathway_id": pathway_id
    }


# ==========================================
# SURVEY OF INDIA CORS APIs
# ==========================================

@app.get("/cors/config")
def get_cors_config():

    return {
        "provider": "Survey of India",
        "caster_host": CORS_HOST,
        "caster_port": CORS_PORT,
        "mountpoint": CORS_MOUNTPOINT,
        "protocol": "NTRIP",
        "correction_format": "RTCM 3.x"
    }


@app.post("/cors/telemetry")
def update_cors_telemetry(data: CORSTelemetry):

    now = datetime.now(timezone.utc).isoformat()

    previous_bytes = cors_telemetry["bytes_received"]

    cors_telemetry["status"] = data.status
    cors_telemetry["bytes_received"] = data.bytes_received
    cors_telemetry["last_updated"] = now
    cors_telemetry["message"] = data.message

    if (
        data.bytes_received > previous_bytes
        and data.status == "connected"
    ):

        cors_telemetry["last_data_at"] = now

    return {
        "message": "CORS telemetry updated successfully",
        "telemetry": cors_telemetry
    }


@app.get("/cors/status")
def get_cors_status():

    return {
        "provider": "Survey of India",
        "caster": f"{CORS_HOST}:{CORS_PORT}",
        "mountpoint": CORS_MOUNTPOINT,
        "status": cors_telemetry["status"],
        "bytes_received": cors_telemetry["bytes_received"],
        "last_data_at": cors_telemetry["last_data_at"],
        "last_updated": cors_telemetry["last_updated"],
        "message": cors_telemetry["message"],
        "monitoring_source": "BNC monitoring bridge",
        "positioning_available": False
    }


# ==========================================
# HAZARD-AWARE EVACUATION ROUTE CHECK
# ==========================================

@app.post("/campus/evacuation/check-route")
def check_evacuation_route(request: RouteCheckRequest):

    # Retrieve saved hazards

    with get_db() as conn:

        hazards = conn.execute("""
            SELECT * FROM hazards
            ORDER BY id
        """).fetchall()

    affected_hazards = []

    # Check every saved hazard

    for hazard in hazards:

        minimum_distance = float("inf")

        # Check every route segment

        for i in range(len(request.route) - 1):

            point1 = request.route[i]
            point2 = request.route[i + 1]

            distance = distance_from_hazard_to_segment(
                hazard["latitude"],
                hazard["longitude"],
                point1,
                point2
            )

            minimum_distance = min(
                minimum_distance,
                distance
            )

        # Check whether route intersects hazard radius

        if minimum_distance <= hazard["radius"]:

            affected_hazards.append({
                "id": hazard["id"],
                "name": hazard["name"],
                "disaster_type": hazard["disaster_type"],
                "severity": hazard["severity"],
                "radius": hazard["radius"],
                "distance_from_route": round(
                    minimum_distance, 2
                ),
                "description": hazard["description"]
            })

    route_is_safe = len(affected_hazards) == 0

    return {
        "route_status": (
            "potentially_safe"
            if route_is_safe
            else "unsafe"
        ),

        "route_is_safe": route_is_safe,

        "hazards_detected": len(affected_hazards),

        "checked_route_points": len(request.route),

        "affected_hazards": affected_hazards,

        "message": (
            "No saved hazard circles intersect the supplied route."
            if route_is_safe
            else "The supplied route intersects one or more saved hazard zones. Do not use it without further assessment."
        ),

        "safety_note": (
            "This is a geometric check against manually entered hazard circles. "
            "It does not establish real-world safety or detect unrecorded hazards."
        )
    }
