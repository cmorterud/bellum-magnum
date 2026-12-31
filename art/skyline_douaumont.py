"""A skyline of its own, so that a battle fetches only the one it shows. See far_skyline.py."""
from far_kit import finish  # noqa: F401
from far_skyline import douaumont


def build():
    return {"skyline": douaumont()}
