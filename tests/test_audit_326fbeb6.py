import csv
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parents[1] / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import generate_static_api as g  # noqa: E402


class CsvMirrorColumnsTest(unittest.TestCase):
    def test_keys_missing_from_first_row_are_kept(self):
        records = [
            {'variable': None, 'value': 1},
            {'variable': 'shweal_p99p100_992_j', 'value': 2},
        ]
        records = g._postprocess_wealth_shares(records)
        self.assertEqual(records[1].get('percentile'), 'p99p100')
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            g._write_csv_mirror(out, 'wealth-shares', records, None)
            with (out / 'wealth-shares.csv').open(encoding='utf-8', newline='') as fh:
                rows = list(csv.DictReader(fh))
        self.assertEqual(len(rows), 2)
        self.assertIn('percentile', rows[1])
        self.assertEqual(rows[1]['percentile'], 'p99p100')


if __name__ == '__main__':
    unittest.main()
