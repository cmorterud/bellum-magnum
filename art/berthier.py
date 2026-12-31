"""France's Berthier of 1916, with five rounds in a deep box."""
import french

B = french.B
VIEWS = {"right": ((0.36, 0.10, 0.30), (0, 0.03, 0.04), 44)}
build = lambda: french.berthier(-0.79, -0.665, -0.42, -0.405)
