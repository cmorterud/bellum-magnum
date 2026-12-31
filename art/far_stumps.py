"""What the shells have left of the woods round Fort Vaux: hundreds are seen at
once from its roof, so each is as cheap as a broken tree can be. One metre
tall, to be stretched in the game."""
import math

from far_kit import Far, finish, rough  # noqa: F401


def snag(i):
    f = Far(150 + i)
    sides, n = 5, 3
    lean, split = f.r.random() * 6.28, f.r.random() * 6.28
    v, faces, s = [], [], []
    for k, (t, w) in enumerate(((-0.08, 0.052), (0.1, 0.034), (0.55, 0.026), (1, 0.017))):
        bend = 0.05 * math.sin(t * 3)
        for j in range(sides):
            a = 6.2832 * j / sides
            q = w * (1 + 0.25 * rough(j * 1.7, t * 5, i))
            y = t if k < n else 0.8 + 0.2 * max(0, math.cos(a - split)) + 0.05 * (j % 2)
            v.append((math.cos(lean) * bend + math.cos(a) * q, y, math.sin(lean) * bend + math.sin(a) * q))
    for k in range(n):
        for j in range(sides):
            a, b = k * sides + j, k * sides + (j + 1) % sides
            faces.append((a, a + sides, b + sides, b))
            s.append((0.7, 0.85, 1.0)[k] + 0.15 * rough(j * 2.1, k, i))
    f.emit("wood", v, faces, s)
    f.flat("heart", [v[n * sides + j] for j in reversed(range(sides))])
    for k in range((2, 1, 3, 0)[i]):
        a, y = k * 2.4 + i, 0.42 + 0.17 * k
        long = 0.1 + 0.12 * f.r.random()
        f.beam("wood", (0, y, 0), (math.cos(a) * long, y + long * 0.8, math.sin(a) * long), 0.018, ends=False, shade=0.9)
    return f.parts


def build():
    return {f"snag_{i}": snag(i) for i in range(4)}
