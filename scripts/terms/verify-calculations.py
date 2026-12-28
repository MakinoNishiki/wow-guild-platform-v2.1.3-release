"""Recompute the published explanation using only its displayed operands."""
import ast
from decimal import Decimal
import json
import math
from pathlib import Path
import re
import sys


def evaluate(node):
    if isinstance(node, ast.Constant) and type(node.value) in (int, float):
        return Decimal(str(node.value))
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
        return -evaluate(node.operand)
    if isinstance(node, ast.BinOp):
        a, b = evaluate(node.left), evaluate(node.right)
        if isinstance(node.op, ast.Add):
            return a + b
        if isinstance(node.op, ast.Sub):
            return a - b
        if isinstance(node.op, ast.Mult):
            return a * b
        if isinstance(node.op, ast.Div):
            return a / b
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and not node.keywords:
        fn = {'向上取整':math.ceil, '向下取整':math.floor, '较小值':min, '较大值':max,
              '取绝对值':abs, '绝对值':abs}[node.func.id]
        return Decimal(fn(*(evaluate(x) for x in node.args)))
    raise ValueError('Unexpected calculation token')


def check(item):
    expression, goal = item['equation'].split(' ≈ ')
    assert item['result'].endswith(' × ' + goal + '〕') and goal.endswith('%')
    text = expression.replace(' 点精通','').replace('×','*').replace('÷','/')
    text = re.sub(r'(\d+(?:\.\d+)?)%', r'(\1/100)', text)
    value = evaluate(ast.parse(text, mode='eval').body) * 100
    # All published percentages use 2 decimals, except mastery (4).
    tolerance = Decimal('0.00005') if '精通点数' in item['result'] else Decimal('0.005')
    return abs(value - Decimal(goal[:-1])) <= tolerance


data = json.loads((Path(sys.argv[1])/'mechanics.json').read_bytes())
assert data.get('calculations') == 1
count = 0
failures = []
for key, row in data['rows'].items():
    for part in row['parts']:
        results = re.findall('〔[^〕]+〕', part['text'])
        if not results:
            continue
        for path in part['calculations']:
            assert results == [item['result'] for item in path['items']]
            for item in path['items']:
                count += 1
                if not check(item):
                    failures.append((key, item['equation']))
if failures:
    raise ValueError((len(failures),failures[:10]))
if data['version'] == '12.1.7.71586':
    assert count == 1129
print('PASS calculations replayed:', count)
