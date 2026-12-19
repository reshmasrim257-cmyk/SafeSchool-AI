
from route_planner import (
    calculate_shortest_route,
    find_nearest_assembly_point
)

print("\n========== EVACUATION ROUTE TEST ==========")

# Test 1: Main Building to Assembly Point
result = calculate_shortest_route(1, 4)

print("\nTEST 1: Main Building to Assembly Point")

if result["status"] == "success":
    print("Recommended Route:", " -> ".join(result["route_names"]))
    print("Total Distance:", result["distance"], "metres")
else:
    print("Error:", result["message"])


# Test 2: Find nearest assembly point
assembly = find_nearest_assembly_point(1)

print("\nTEST 2: Nearest Assembly Point")

if assembly["status"] == "success":
    print("Assembly Point:", assembly["assembly_point_name"])
    print("Safe Route:", " -> ".join(assembly["route_names"]))
    print("Total Distance:", assembly["distance"], "metres")
else:
    print("Error:", assembly["message"])

print("\n===========================================")
