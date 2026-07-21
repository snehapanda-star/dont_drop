import importlib.util
from pathlib import Path
import unittest

module_path = Path(__file__).resolve().parents[1] / "dont_drop.py"
spec = importlib.util.spec_from_file_location("dont_drop", module_path)
dont_drop = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dont_drop)


class DontDropTests(unittest.TestCase):
    def test_ball_bounces_when_it_hits_slider(self):
        state = {
            "ball": {"x": 250, "y": 540, "vx": 1, "vy": 8},
            "slider": {"x": 200, "y": 550, "width": 100, "height": 20},
            "score": 0,
            "game_over": False,
        }

        updated = dont_drop.update_state(state, width=500, height=600, gravity=0.25, dt=1 / 60)

        self.assertLess(updated["ball"]["vy"], 0)
        self.assertFalse(updated["game_over"])

    def test_ball_ends_game_when_it_hits_floor(self):
        state = {
            "ball": {"x": 250, "y": 590, "vx": 0, "vy": 8},
            "slider": {"x": 200, "y": 550, "width": 100, "height": 20},
            "score": 0,
            "game_over": False,
        }

        updated = dont_drop.update_state(state, width=500, height=600, gravity=0.25, dt=1 / 60)

        self.assertTrue(updated["game_over"])


if __name__ == "__main__":
    unittest.main()
