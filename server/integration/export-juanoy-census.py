"""Export the Juanoy census worksheet without evaluating formulas or macros.
Usage: python3 export-juanoy-census.py input.xlsx private-output.json
Keep both files out of version control: they contain personal data.
"""
import json
import re
import sys
import zipfile
from decimal import Decimal
from pathlib import Path
import xml.etree.ElementTree as ET

ns = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
with zipfile.ZipFile(sys.argv[1]) as workbook:
    strings = [''.join(s.itertext()) for s in ET.fromstring(workbook.read('xl/sharedStrings.xml')).findall('m:si', ns)]
    rows = []
    for row in ET.fromstring(workbook.read('xl/worksheets/sheet1.xml')).findall('.//m:sheetData/m:row', ns):
        if int(row.get('r')) < 4:
            continue
        record = {'row': int(row.get('r'))}
        for cell in row.findall('m:c', ns):
            if cell.find('m:f', ns) is not None:
                raise ValueError('Formula in census; review source before import')
            value = cell.find('m:v', ns)
            if value is None:
                continue
            text = strings[int(value.text)].strip() if cell.get('t') == 's' else format(Decimal(value.text), 'f').removesuffix('.0')
            record[re.sub(r'\d', '', cell.get('r'))] = text
        if record.get('C'):
            rows.append(record)
    Path(sys.argv[2]).write_text(json.dumps(rows, ensure_ascii=False, indent=2))
