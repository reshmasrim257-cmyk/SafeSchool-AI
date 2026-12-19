
import sqlite3
import json
import math
import networkx as nx

from pathlib import Path

# Database location
BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "campus.db"

# Maximum distance allowed when matching pathway endpoints
MATCH_TOLERANCE = 25


def get_db_data():
    """Read campus locations, pathways and hazards from SQLite."""

    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row

    try:
        locations = connection.execute(
            "SELECT id, name, latitude, longitude, type "
            "FROM locations"
        ).fetchall()

        pathways = connection.execute(
            "SELECT id, name, pathway_type, coordinates "
            "FROM pathways"
        ).fetchall()

        hazards = connection.execute(
            "SELECT id, name, latitude, longitude, radius, status "
            "FROM hazards"
        ).fetchall()

        return locations, pathways, hazards

    finally:
        connection.close()


def calculate_distance(lat1, lon1, lat2, lon2):
    """Calculate geographical distance in metres using Haversine."""

    earth_radius = 6371000

    lat1, lon1, lat2, lon2 = map(
        math.radians, [lat1, lon1, lat2, lon2]
    )

    dlat = lat2 - lat1
    dlon = lon2 - lon1

    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(lat1) * math.cos(lat2)
        * math.sin(dlon / 2) ** 2
    )

    return 2 * earth_radius * math.asin(math.sqrt(a))


def point_to_segment_distance(point, start, end):
    """Approximate distance from a hazard to a pathway segment."""

    lat0 = math.radians(point[0])

    def convert(coord):
        x = (
            math.radians(coord[1] - point[1])
            * 6371000 * math.cos(lat0)
        )
        y = math.radians(coord[0] - point[0]) * 6371000
        return x, y

    sx, sy = convert(start)
    ex, ey = convert(end)

    dx = ex - sx
    dy = ey - sy

    if dx == 0 and dy == 0:
        return math.hypot(sx, sy)

    t = -(sx * dx + sy * dy) / (dx * dx + dy * dy)
    t = max(0, min(1, t))

    nearest_x = sx + t * dx
    nearest_y = sy + t * dy

    return math.hypot(nearest_x, nearest_y)


def is_pathway_blocked(coordinates, hazards):
    """Check whether an active hazard affects a pathway."""

    for hazard in hazards:

        if hazard["status"] not in ("Reported", "Verified"):
            continue

        hazard_point = (
            hazard["latitude"],
            hazard["longitude"]
        )

        radius = hazard["radius"]

        for i in range(len(coordinates) - 1):

            distance = point_to_segment_distance(
                hazard_point,
                coordinates[i],
                coordinates[i + 1]
            )

            if distance <= radius:
                return True

    return False


def find_nearest_location(latitude, longitude, locations):
    """Match a pathway endpoint to its campus location."""

    nearest = None
    minimum_distance = float("inf")

    for location in locations:

        distance = calculate_distance(
            latitude,
            longitude,
            location["latitude"],
            location["longitude"]
        )

        if distance < minimum_distance:
            minimum_distance = distance
            nearest = location

    if nearest is None or minimum_distance > MATCH_TOLERANCE:
        return None

    return nearest


def create_campus_graph():
    """Create a graph from database locations and pathways."""

    locations, pathways, hazards = get_db_data()

    graph = nx.Graph()

    for location in locations:
        graph.add_node(
            location["id"],
            name=location["name"],
            type=location["type"],
            latitude=location["latitude"],
            longitude=location["longitude"]
        )

    blocked_pathways = []

    for pathway in pathways:

        coordinates = json.loads(pathway["coordinates"])

        if len(coordinates) < 2:
            continue

        # Ignore pathways affected by active hazards.
        if is_pathway_blocked(coordinates, hazards):
            blocked_pathways.append(pathway["name"])
            continue

        start = find_nearest_location(
            coordinates[0][0],
            coordinates[0][1],
            locations
        )

        end = find_nearest_location(
            coordinates[-1][0],
            coordinates[-1][1],
            locations
        )

        if start is None or end is None:
            continue

        distance = sum(
            calculate_distance(
                coordinates[i][0],
                coordinates[i][1],
                coordinates[i + 1][0],
                coordinates[i + 1][1]
            )
            for i in range(len(coordinates) - 1)
        )

        graph.add_edge(
            start["id"],
            end["id"],
            weight=distance,
            pathway_name=pathway["name"]
        )

    return graph, locations, blocked_pathways


def find_location_id(value, locations):
    """Find a campus location using its ID or name."""

    for location in locations:

        if str(location["id"]) == str(value):
            return location["id"]

        if location["name"].lower() == str(value).lower():
            return location["id"]

    return None


def calculate_shortest_route(start, destination):
    """Calculate the shortest hazard-aware evacuation route."""

    graph, locations, blocked_pathways = create_campus_graph()

    start_id = find_location_id(start, locations)
    destination_id = find_location_id(destination, locations)

    if start_id is None or destination_id is None:
        return {
            "status": "error",
            "message": "Starting location or destination does not exist."
        }

    try:
        route = nx.dijkstra_path(
            graph,
            start_id,
            destination_id,
            weight="weight"
        )

        distance = nx.dijkstra_path_length(
            graph,
            start_id,
            destination_id,
            weight="weight"
        )

        location_names = {
            location["id"]: location["name"]
            for location in locations
        }

        return {
            "status": "success",
            "route": route,
            "route_names": [
                location_names[node] for node in route
            ],
            "distance": round(distance, 2),
            "unit": "metres",
            "blocked_pathways": blocked_pathways
        }

    except nx.NetworkXNoPath:
        return {
            "status": "error",
            "message": "No safe route available.",
            "blocked_pathways": blocked_pathways
        }


def find_nearest_assembly_point(start):
    """Find the nearest reachable assembly point."""

    graph, locations, blocked_pathways = create_campus_graph()

    start_id = find_location_id(start, locations)

    if start_id is None:
        return {
            "status": "error",
            "message": "Starting location does not exist."
        }

    assembly_points = [
        location for location in locations
        if location["type"] == "assembly"
    ]

    available_points = []

    for point in assembly_points:

        try:
            route = nx.dijkstra_path(
                graph,
                start_id,
                point["id"],
                weight="weight"
            )

            distance = nx.dijkstra_path_length(
                graph,
                start_id,
                point["id"],
                weight="weight"
            )

            available_points.append({
                "assembly_point": point["id"],
                "assembly_point_name": point["name"],
                "route": route,
                "route_names": [
                    next(
                        loc["name"] for loc in locations
                        if loc["id"] == node
                    )
                    for node in route
                ],
                "distance": round(distance, 2)
            })

        except nx.NetworkXNoPath:
            continue

    if not available_points:
        return {
            "status": "error",
            "message": "No reachable assembly point available.",
            "blocked_pathways": blocked_pathways
        }

    nearest = min(
        available_points,
        key=lambda item: item["distance"]
    )

    return {
        "status": "success",
        **nearest,
        "unit": "metres",
        "blocked_pathways": blocked_pathways
    }
