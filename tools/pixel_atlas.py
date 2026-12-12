"""Rasterize the atlas polygons without antialiasing."""
from math import ceil
from fractions import Fraction


def fill_polygon(pen, color, coords, left, top):
    """Fill each scanline between intersections, with right/bottom edges excluded."""
    points = list(zip(coords[::2], coords[1::2]))
    edges = list(zip(points, points[1:] + points[:1]))
    for row in range(min(coords[1::2]), max(coords[1::2])):
        intersections = sorted(
            x1 + Fraction((row - y1) * (x2 - x1), y2 - y1)
            for (x1, y1), (x2, y2) in edges
            if min(y1, y2) <= row < max(y1, y2)
        )
        for start, end in zip(intersections[::2], intersections[1::2]):
            first, last = ceil(start), ceil(end) - 1
            if first <= last:
                pen.line((left + first, top + row, left + last, top + row), fill=color)
