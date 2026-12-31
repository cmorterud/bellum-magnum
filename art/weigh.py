"""python weigh.py <model>: which pieces of a model its triangles go to, dearest first."""
import collections
import importlib
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: F401  Blender itself, before kit asks for its parts
from kit import reset

reset()
for group, parts in importlib.import_module(sys.argv[1]).build().items():
    cost = collections.Counter()
    for p in parts:
        cost[p.name.split(".")[0]] += sum(len(f.vertices) - 2 for f in p.data.polygons)
    print(group, sum(cost.values()), dict(cost.most_common(30)))
