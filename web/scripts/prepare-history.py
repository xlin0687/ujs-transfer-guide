"""Extract the supplied historical application snapshot without changing the workbook."""
from pathlib import Path
import json
import openpyxl

root = Path(__file__).resolve().parents[1]
filename = '2026江苏大学转专业数据.xlsx'
book = openpyxl.load_workbook(root.parent / '转专业相关文件' / filename, read_only=True, data_only=True)
rows = []
for number, row in enumerate(book['全部专业详情'].values, start=1):
    if not isinstance(row[0], (int, float)) or not row[2]:
        continue
    rank, college, name, applicants, places = row[:5]
    assert isinstance(applicants, int) and applicants >= 0
    assert isinstance(places, int) and places >= 0
    rows.append(dict(rank=rank, college=college, name=name, applicants=applicants, places=places, sourceRow=number))
assert len(rows) == 88
assert sum(row['applicants'] for row in rows) == 2130
assert sum(row['places'] for row in rows) == 2249
data = dict(year=2026, asOf='2026-07-01 00:00', source=filename, sheet='全部专业详情', rows=rows)
(root / 'src/history-2026.json').write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
book.close()
print(f'Prepared {len(rows)} historical program records from the detail sheet.')
