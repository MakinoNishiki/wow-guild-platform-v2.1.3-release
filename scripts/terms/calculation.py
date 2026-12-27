"""Player-facing arithmetic from the same operands used for the tooltip."""
import ast
import re


def decimal(x):
    # Limit float32 noise in the explanation, never in the calculation.
    return format(float(format(x, '.7g')), '.10f').rstrip('0').rstrip('.')


class Calculation:
    def __init__(self, spell, effects, duration):
        self.spell = spell
        self.effects = effects
        self.duration = duration
        self.labels = {}
        self.sources = []
        self.tree = None
        self.without_versatility = False
        self.base_only = False

    def record(self, key, match, unit, number):
        op, factor, other, code, index = match.groups()
        sid, idx = int(other or self.spell), int(index or 1)
        prefix = f'法术 {sid}'
        label = decimal(number)
        if code in ('s', 'm', 'S', 'M', 'sw', 'o'):
            prefix += f' · 效果 {idx}'
            if code == 'o':
                period = self.effects[sid, idx]['EffectAuraPeriod'] / 1000
                seconds = self.duration(sid)
                count = round(seconds / period)
                if count==1:
                    prefix += f'（每 {decimal(period)} 秒）'
                else:
                    prefix += f'（{decimal(seconds)} 秒 ÷ {decimal(period)} 秒 = {count} 跳）'
                number /= count
            if unit:
                scale = 1 if unit == '精通点数' else 100
                label = decimal(number * scale) + '%'
                prefix += (' 每跳' if code == 'o' else ' ') + ('每点精通' if unit == '精通点数' else unit + '系数')
            else:
                prefix += ' 基础值'
            self.sources.append(prefix + ' ' + label)
            if code == 'o' and count > 1:
                label = f'({label} × {count})'
        else:
            code = code.lower()
            name = {'d':'持续时间', 't':'周期', 'u':'叠加上限', 'x':'连锁目标数',
                    'e':'倍率', 'a':'半径', 'r':'距离', 'i':'目标上限',
                    'h':'触发几率', 'proccooldown':'触发冷却','n':'触发次数',
                    'b':'每点资源对应的数值','f':'弹射倍率'}[code]
            if code in ('t', 'x', 'a', 'e', 'b', 'f'):
                prefix += f' · 效果 {idx}'
            self.sources.append(prefix + ' ' + name + ' ' + label + (' 秒' if code in ('t','d','proccooldown') else ''))
        if op:
            label = '(' + label + (' × ' if op == '*' else ' ÷ ') + factor + ')'
        self.labels[key] = label

    def finish(self, result, unit, value):
        # The expression has already been validated and evaluated by walk().
        # Never publish a template, execute its text or parse a rendered value.
        expression = ast.unparse(self.tree.body) if self.tree else 'single'
        cap = unit == '折算攻击强度'
        if cap:
            # AP × CAP / AP changes the stat, without changing the multiplier.
            assert expression.endswith(' * CAP / AP'), expression
            expression = expression.removesuffix(' * CAP / AP')
            self.sources.append('按武器类型将攻击强度替换为折算攻击强度')
        if not self.sources:
            self.sources.append(f'法术 {self.spell} · 技能说明中的固定倍率')
        if self.without_versatility:
            self.sources.append('基础系数未计全能，原式中（1 + 全能加成）按 1 计算')
        if self.spell in (35395,24275) and len(self.labels)==1:
            # Identical neutral PvE branches share a single source trace.
            key=next(iter(self.labels))
            if expression in (key+' * 1',key+' * (1.0 * 1)'):
                expression=key
        labels = {'min':'较小值', 'max':'较大值', 'abs':'绝对值', 'floor':'向下取整', 'ceil':'向上取整',
                  'STR':'100%', 'AGI':'100%', 'INT':'100%', 'SP':'100%', 'AP':'100%', 'MHP':'100%', **self.labels}
        if expression in self.labels and self.labels[expression].endswith('%'):
            # One DB2 coefficient with no further operations.
            expression = (decimal(abs(value)) + ' × 100%' if unit != '精通点数'
                          else '1 点精通 × ' + decimal(abs(value)) + '%')
        else:
            # Simplify only neutral literals in the validated expression.
            expression = re.sub(r'(?<!\d)\b(\d+)\.0\b', r'\1', expression)
            expression = re.sub(r' \+ 0(?= \+ |\)|$)| \* 1(?= \* |\)|$)', '', expression)
            expression = re.sub(r'(?<!\w)\((\d+)\)', r'\1', expression)
            expression = re.sub(r'\b[A-Za-z]\w*\b', lambda m: labels[m[0]], expression)
            expression = expression.replace('*','×').replace('/','÷')
            if expression.startswith('(') and expression.count('(') == 1 and expression.endswith(')'):
                expression = expression[1:-1]
            if value < 0:
                expression = '取绝对值(' + expression + ')'
        final = result.split(' × ')[1][:-1]
        return dict(result=result, equation=expression + ' ≈ ' + final, sources=list(dict.fromkeys(self.sources)))
